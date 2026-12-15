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
  if (screenshotPath) {
    // The use case is gone either way; report a file left behind.
    const { error: removeError } = await supabase.storage.from(SCREENSHOT_BUCKET).remove([screenshotPath])
    if (removeError) console.warn('Could not delete the screenshot of the deleted use case', removeError.message)
  }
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

// Auto-categorization. The categorize-use-case Edge Function reads the stored
// title and problem, asks Claude for a category and saves it itself (users
// can't write the column). It runs in the background after a create, and after
// an edit that changes the title or problem: a failure never blocks or undoes
// the save, the use case just keeps its old category or stays "Uncategorized".
const pendingCategories = new Map()

export function categorizeUseCase({ id }) {
  const request = supabase.functions
    .invoke('categorize-use-case', { body: { use_case_id: id } })
    .then(({ data, error }) => (error ? null : (data?.category ?? null)))
    .catch(() => null)
    .finally(() => {
      if (pendingCategories.get(id) === request) pendingCategories.delete(id)
    })
  pendingCategories.set(id, request)
  return request
}

// The categorization still running for a use case, if any (resolves to the
// category or null).
export function pendingCategory(id) {
  return pendingCategories.get(id) ?? null
}

// Screenshots. One image per use case, stored privately at the fixed path
// <author id>/<use case id>/screenshot: Storage accepts no other name, so a new
// upload replaces the one file. Policies let only the author upload or delete,
// and only the author and managers view.
export function screenshotPathFor({ userId, useCaseId }) {
  return `${userId}/${useCaseId}/screenshot`
}

// Uploads (or overwrites) the use case's image and records it on the use case.
// If recording a first image fails, the uploaded file is removed again.
export async function attachScreenshot({ userId, useCaseId, file, oldPath = null }) {
  const bucket = supabase.storage.from(SCREENSHOT_BUCKET)
  const path = screenshotPathFor({ userId, useCaseId })
  const { error: uploadError } = await bucket.upload(path, file, { contentType: file.type, upsert: true })
  if (uploadError) throw uploadError
  if (oldPath !== path) {
    const { error: saveError } = await supabase.from('use_cases').update({ screenshot_path: path }).eq('id', useCaseId)
    if (saveError) {
      await bucket.remove([path])
      throw saveError
    }
  }
  return path
}

export async function removeScreenshot({ useCaseId, path }) {
  const { error } = await supabase.from('use_cases').update({ screenshot_path: null }).eq('id', useCaseId)
  if (error) throw error
  if (path) {
    const { error: removeError } = await supabase.storage.from(SCREENSHOT_BUCKET).remove([path])
    if (removeError) throw removeError
  }
}

// A short-lived link to view a private image. Storage refuses it unless the
// caller is the author or a manager.
export async function screenshotUrl(path, seconds = 300) {
  const { data, error } = await supabase.storage.from(SCREENSHOT_BUCKET).createSignedUrl(path, seconds)
  if (error) throw error
  return data.signedUrl
}
