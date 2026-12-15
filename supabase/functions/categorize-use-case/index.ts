// categorize-use-case: asks Claude for one category for a use case and, when a
// use_case_id is given, saves it in use_cases.category.
//
// Request (POST, JSON, with the user's Authorization: Bearer <access token>):
//   { "title": "...", "problem": "...", "use_case_id": "<uuid, optional>" }
// Response: { "category": "Writing" }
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
    return json({ error: 'Send a JSON body with title and problem.' }, 400)
  }
  const input = parseInput(body)
  if (!input.ok) return json({ error: input.error }, 400)
  let { title, problem } = input.value
  const useCaseId = input.value.use_case_id

  // When saving, categorize the stored row, not what the request says, and only
  // rows the caller can read (their own, or any row for a manager).
  if (useCaseId) {
    const { data: row, error } = await userClient
      .from('use_cases')
      .select('id, title, problem')
      .eq('id', useCaseId)
      .maybeSingle()
    if (error) return json({ error: 'Could not load the use case.' }, 500)
    if (!row) return json({ error: 'Use case not found.' }, 404)
    title = row.title
    problem = row.problem
  }

  let category: string
  try {
    category = normalizeCategory(await askClaude(title, problem))
  } catch (err) {
    const name = err instanceof Error ? err.name : 'Error'
    const status = err instanceof Anthropic.APIError ? err.status : undefined
    console.error('categorize failed', name, status ?? '')
    return json({ error: 'The AI service could not categorize this use case right now.' }, 502)
  }

  if (useCaseId) {
    // The category column is locked for users; only the server writes it.
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    })
    const { error } = await admin.from('use_cases').update({ category }).eq('id', useCaseId)
    if (error) {
      console.error('save category failed', error.code)
      return json({ error: 'Could not save the category.' }, 500)
    }
  }

  return json({ category })
})
