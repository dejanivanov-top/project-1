// categorize-use-case: asks Claude for one category for a stored use case and
// saves it in use_cases.category.
//
// Request (POST, JSON, with the user's Authorization: Bearer <access token>):
//   { "use_case_id": "<uuid>" }
// Response: { "category": "Writing", "cached": false }
//
// The title and problem always come from the database (only rows the caller
// can read). If the category already belongs to the current text, it is
// returned without calling Claude, so a user causes at most one call per edit.
//
// Secrets: ANTHROPIC_API_KEY (set with `supabase secrets set`), optional
// CATEGORIZE_MODEL. SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY
// are provided by Supabase to every Edge Function. None of them reach the browser.

import Anthropic from 'npm:@anthropic-ai/sdk@1.21.0'
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@1.21.0/helpers/zod'
import { z } from 'npm:zod@4'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { buildUserMessage, CATEGORIES, normalizeCategory, parseInput, SYSTEM_PROMPT } from './categories.ts'

const DEFAULT_MODEL = 'claude-opus-5-5'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

const CategoryAnswer = z.object({ category: z.enum(CATEGORIES) })

async function askClaude(title: string, problem: string): Promise<string> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set')
  const client = new Anthropic({ apiKey, timeout: 30_000, maxRetries: 1 })

  const response = await client.messages.parse({
    model: Deno.env.get('CATEGORIZE_MODEL') || DEFAULT_MODEL,
    max_tokens: 2000,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserMessage({ title, problem }) }],
    output_config: { effort: 'low', format: zodOutputFormat(CategoryAnswer) },
  })

  // A refusal or a cut-off answer has no usable category: file it under Other.
  if (response.stop_reason !== 'end_turn' || !response.parsed_output) return 'Other'
  return response.parsed_output.category
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
  const authHeader = req.headers.get('Authorization') ?? ''

  // Only logged-in users may call this. The client below acts as that user, so
  // RLS applies to everything it reads.
  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  })
  const token = authHeader.replace(/^Bearer\s+/i, '')
  const { data: userData, error: userError } = await userClient.auth.getUser(token)
  if (userError || !userData?.user) return json({ error: 'Log in first.' }, 401)

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Send a JSON body with use_case_id.' }, 400)
  }
  const input = parseInput(body)
  if (!input.ok) return json({ error: input.error }, 400)
  const useCaseId = input.value.use_case_id

  // Read as the caller, so RLS decides which use cases they may categorize.
  const { data: row, error: readError } = await userClient
    .from('use_cases')
    .select('id, title, problem, category, text_hash, categorized_hash')
    .eq('id', useCaseId)
    .maybeSingle()
  if (readError) return json({ error: 'Could not load the use case.' }, 500)
  if (!row) return json({ error: 'Use case not found.' }, 404)

  // Already categorized for this exact text: no new Claude call.
  if (row.category && row.categorized_hash === row.text_hash) {
    return json({ category: row.category, cached: true })
  }

  let category: string
  try {
    category = normalizeCategory(await askClaude(row.title, row.problem))
  } catch (err) {
    const name = err instanceof Error ? err.name : 'Error'
    const status = err instanceof Anthropic.APIError ? err.status : undefined
    console.error('categorize failed', name, status ?? '')
    return json({ error: 'The AI service could not categorize this use case right now.' }, 502)
  }

  // The category column is locked for users; only the server writes it. Save
  // only if the title and problem are still the text Claude categorized, so an
  // old answer never overwrites the category of newer text.
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })
  const { data: saved, error: saveError } = await admin
    .from('use_cases')
    .update({ category, categorized_hash: row.text_hash })
    .eq('id', useCaseId)
    .eq('text_hash', row.text_hash)
    .select('id')
  if (saveError) {
    console.error('save category failed', saveError.code)
    return json({ error: 'Could not save the category.' }, 500)
  }
  if (!saved?.length) return json({ error: 'The use case text changed while it was being categorized.' }, 409)

  return json({ category, cached: false })
})
