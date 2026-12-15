import { SCREENSHOT_BUCKET } from './constants'
import { supabase } from './supabase'

function unwrap({ data, error }) {
  if (error) throw error
  return data
}

export async function fetchDepartments() {
  return unwrap(await supabase.from('departments').select('id, name').order('name'))
}

export async function fetchProfile(userId) {
  return unwrap(
    await supabase
      .from('profiles')
      .select('id, full_name, role, department_id, departments(name)')
      .eq('id', userId)
      .maybeSingle(),
  )
}

// Filtered by author as well as by RLS: a manager can read every use case,
// but "My use cases" must show only their own.
export async function fetchMyUseCases(userId) {
  return unwrap(
    await supabase
      .from('use_cases')
      .select('id, title, ai_tool, category, hours_saved_per_week, status, manager_comment, screenshot_path, created_at, departments(name)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  )
}

export async function fetchMyUseCase(id, userId) {
  return unwrap(
    await supabase.from('use_cases').select('*').eq('id', id).eq('user_id', userId).maybeSingle(),
  )
}

export async function createUseCase(payload) {
  return unwrap(await supabase.from('use_cases').insert(payload).select('id').single())
}

export async function updateUseCase(id, payload) {
  return unwrap(await supabase.from('use_cases').update(payload).eq('id', id).select('id').single())
}

// Deletes the row first, then its screenshot (if any), so a failed delete
// never loses the image. A leftover file is harmless: only its author can see it.
export async function deleteUseCase(id, screenshotPath = null) {
  const { error, count } = await supabase.from('use_cases').delete({ count: 'exact' }).eq('id', id)
  if (error) throw error
  if (count === 0) throw Object.assign(new Error('This use case was not found.'), { code: 'PGRST116' })
  if (screenshotPath) await supabase.storage.from(SCREENSHOT_BUCKET).remove([screenshotPath])
}

// Manager review: every use case with its author's name. RLS returns all
// rows only to managers; employees get just their own.
export async function fetchAllUseCases() {
  return unwrap(
    await supabase
      .from('use_cases')
      .select(
        'id, title, problem, ai_tool, category, hours_saved_per_week, status, manager_comment, screenshot_path, created_at, department_id, ' +
          'author:profiles(full_name), departments(name)',
      )
      .order('created_at', { ascending: false }),
  )
}

// Sends only the two review fields. The database trigger refuses any other
// change a manager tries to make to someone else's use case.
export async function reviewUseCase(id, review) {
  const { data, error } = await supabase
    .from('use_cases')
    .update(review)
    .eq('id', id)
    .select('id, status, manager_comment')
  if (error) throw error
  if (!data?.length) throw Object.assign(new Error('This use case was not found.'), { code: 'PGRST116' })
  return data[0]
}

// Auto-categorization. The categorize-use-case Edge Function asks Claude for a
// category and saves it itself (users can't write the column). It runs in the
// background after a create: a failure never blocks or undoes the create, the
// use case just stays "Uncategorized".
const pendingCategories = new Map()

export function categorizeUseCase({ id, title, problem }) {
  const request = supabase.functions
    .invoke('categorize-use-case', { body: { use_case_id: id, title, problem } })
    .then(({ data, error }) => (error ? null : (data?.category ?? null)))
    .catch(() => null)
    .finally(() => pendingCategories.delete(id))
  pendingCategories.set(id, request)
  return request
}

// The categorization still running for a use case, if any (resolves to the
// category or null).
export function pendingCategory(id) {
  return pendingCategories.get(id) ?? null
}

// Screenshots. One image per use case, stored privately at
// <author id>/<use case id>/<file>. Storage policies let only the author
// upload or delete, and only the author and managers view.
const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }

export function screenshotPathFor({ userId, useCaseId, file, now = Date.now() }) {
  return `${userId}/${useCaseId}/${now}.${EXTENSIONS[file.type] ?? 'img'}`
}

// Uploads a new image, records it on the use case, then removes the old one.
// If recording fails the new file is removed again, so nothing is orphaned.
export async function attachScreenshot({ userId, useCaseId, file, oldPath = null }) {
  const bucket = supabase.storage.from(SCREENSHOT_BUCKET)
  const path = screenshotPathFor({ userId, useCaseId, file })
  const { error: uploadError } = await bucket.upload(path, file, { contentType: file.type, upsert: false })
  if (uploadError) throw uploadError
  const { error: saveError } = await supabase.from('use_cases').update({ screenshot_path: path }).eq('id', useCaseId)
  if (saveError) {
    await bucket.remove([path])
    throw saveError
  }
  if (oldPath && oldPath !== path) await bucket.remove([oldPath])
  return path
}

export async function removeScreenshot({ useCaseId, path }) {
  const { error } = await supabase.from('use_cases').update({ screenshot_path: null }).eq('id', useCaseId)
  if (error) throw error
  if (path) await supabase.storage.from(SCREENSHOT_BUCKET).remove([path])
}

// A short-lived link to view a private image. Storage refuses it unless the
// caller is the author or a manager.
export async function screenshotUrl(path, seconds = 300) {
  const { data, error } = await supabase.storage.from(SCREENSHOT_BUCKET).createSignedUrl(path, seconds)
  if (error) throw error
  return data.signedUrl
}
