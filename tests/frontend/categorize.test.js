import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildUserMessage,
  CATEGORIES,
  normalizeCategory,
  parseInput,
} from '../../supabase/functions/categorize-use-case/categories.ts'
import { CATEGORIES as FRONTEND_CATEGORIES } from '../../src/lib/constants'

const invoke = vi.fn()
// A request that fails outright is simulated with a plain stub: Vitest reports a
// rejected promise returned by a vi.fn as a test error even when it is caught.
let failRequest = false
vi.mock('../../src/lib/supabase', () => ({
  supabase: {
    functions: {
      invoke: (...args) => (failRequest ? Promise.reject(new Error('network')) : invoke(...args)),
    },
  },
}))

const { categorizeUseCase, pendingCategory } = await import('../../src/lib/api')

describe('categorize-use-case helpers', () => {
  it('uses the same seven categories as the frontend', () => {
    expect([...CATEGORIES]).toEqual(FRONTEND_CATEGORIES)
  })

  it('keeps a valid answer and fixes its case', () => {
    expect(normalizeCategory('Coding')).toBe('Coding')
    expect(normalizeCategory(' customer SUPPORT ')).toBe('Customer support')
  })

  it('maps anything else to a named category or Other', () => {
    expect(normalizeCategory('This is Research.')).toBe('Research')
    expect(normalizeCategory('Poetry')).toBe('Other')
    expect(normalizeCategory(null)).toBe('Other')
    expect(normalizeCategory(42)).toBe('Other')
  })

  it('requires a title and a problem', () => {
    expect(parseInput(null).ok).toBe(false)
    expect(parseInput({ title: ' ', problem: 'x' }).ok).toBe(false)
    expect(parseInput({ title: 'x' }).ok).toBe(false)
    expect(parseInput({ title: ' A ', problem: ' B ' })).toEqual({
      ok: true,
      value: { title: 'A', problem: 'B', use_case_id: null },
    })
  })

  it('rejects text that is too long and a use_case_id that is not a UUID', () => {
    expect(parseInput({ title: 'x'.repeat(301), problem: 'p' }).ok).toBe(false)
    expect(parseInput({ title: 't', problem: 'x'.repeat(4001) }).ok).toBe(false)
    expect(parseInput({ title: 't', problem: 'p', use_case_id: 'nope' }).ok).toBe(false)
    const id = '6d57b4be-2930-4e04-bbff-aa0ee2e0ce59'
    expect(parseInput({ title: 't', problem: 'p', use_case_id: id }).value.use_case_id).toBe(id)
  })

  it('wraps the use case as data for the model', () => {
    expect(buildUserMessage({ title: 'T', problem: 'P' })).toBe(
      '<use_case>\n<title>T</title>\n<problem>P</problem>\n</use_case>',
    )
  })
})

describe('categorizeUseCase (frontend call)', () => {
  beforeEach(() => {
    invoke.mockReset()
    failRequest = false
  })

  it('calls the Edge Function with the id, title and problem and returns the category', async () => {
    invoke.mockResolvedValue({ data: { category: 'Writing' }, error: null })
    const request = categorizeUseCase({ id: 'u1', title: 'T', problem: 'P' })
    expect(pendingCategory('u1')).toBe(request)
    await expect(request).resolves.toBe('Writing')
    expect(invoke).toHaveBeenCalledWith('categorize-use-case', {
      body: { use_case_id: 'u1', title: 'T', problem: 'P' },
    })
    expect(pendingCategory('u1')).toBeNull()
  })

  it('resolves to null when the function returns an error', async () => {
    invoke.mockResolvedValue({ data: null, error: new Error('502') })
    expect(await categorizeUseCase({ id: 'u2', title: 'T', problem: 'P' })).toBeNull()
  })

  it('resolves to null when the request itself fails', async () => {
    failRequest = true
    let result
    try {
      result = await categorizeUseCase({ id: 'u3', title: 'T', problem: 'P' })
    } catch (err) {
      result = 'threw ' + err.message
    }
    expect(result).toBeNull()
  })
})
