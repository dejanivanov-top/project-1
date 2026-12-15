import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_SCREENSHOT_BYTES } from '../../src/lib/constants'
import { validateScreenshot } from '../../src/lib/validation'

// Storage and table calls, recorded so each test can check what was sent.
const calls = vi.hoisted(() => ({ upload: [], remove: [], update: [], signed: [] }))
const fail = vi.hoisted(() => ({ upload: null, update: null, remove: null }))

vi.mock('../../src/lib/supabase', () => ({
  supabase: {
    storage: {
      from: (bucket) => ({
        upload: async (path, file, opts) => {
          calls.upload.push({ bucket, path, file, opts })
          return { error: fail.upload }
        },
        remove: async (paths) => {
          calls.remove.push({ bucket, paths })
          return { error: fail.remove }
        },
        createSignedUrl: async (path, seconds) => {
          calls.signed.push({ bucket, path, seconds })
          return { data: { signedUrl: `https://signed.example/${path}` }, error: null }
        },
      }),
    },
    from: () => ({
      update: (values) => ({
        eq: async (column, value) => {
          calls.update.push({ values, column, value })
          return { error: fail.update }
        },
      }),
    }),
  },
}))

const api = await import('../../src/lib/api')

const png = (size = 10) => new File([new Uint8Array(size)], 'shot.png', { type: 'image/png' })

beforeEach(() => {
  for (const key of Object.keys(calls)) calls[key].length = 0
  fail.upload = null
  fail.update = null
  fail.remove = null
})

describe('validateScreenshot', () => {
  it('accepts no file and a small image', () => {
    expect(validateScreenshot(null)).toBe('')
    expect(validateScreenshot(png())).toBe('')
  })

  it('refuses other file types and images over 5 MB', () => {
    expect(validateScreenshot(new File(['x'], 'notes.pdf', { type: 'application/pdf' }))).toMatch(/PNG, JPEG/)
    expect(validateScreenshot({ type: 'image/png', size: MAX_SCREENSHOT_BYTES + 1 })).toMatch(/5 MB/)
  })
})

describe('screenshot storage calls', () => {
  it('uses one fixed path per use case, so there is only ever one file', () => {
    expect(api.screenshotPathFor({ userId: 'u', useCaseId: 'c' })).toBe('u/c/screenshot')
  })

  it('uploads a first image to the private bucket and records its path', async () => {
    const path = await api.attachScreenshot({ userId: 'u', useCaseId: 'c', file: png() })
    expect(path).toBe('u/c/screenshot')
    expect(calls.upload[0]).toMatchObject({ bucket: 'screenshots', path, opts: { contentType: 'image/png', upsert: true } })
    expect(calls.update[0]).toEqual({ values: { screenshot_path: path }, column: 'id', value: 'c' })
    expect(calls.remove).toEqual([])
  })

  it('replaces an image by overwriting the same file, with nothing to clean up', async () => {
    await api.attachScreenshot({ userId: 'u', useCaseId: 'c', file: png(), oldPath: 'u/c/screenshot' })
    expect(calls.upload[0].path).toBe('u/c/screenshot')
    expect(calls.update).toEqual([])
    expect(calls.remove).toEqual([])
  })

  it('removes the new file again if recording it on the use case fails', async () => {
    fail.update = new Error('denied')
    await expect(api.attachScreenshot({ userId: 'u', useCaseId: 'c', file: png() })).rejects.toThrow('denied')
    expect(calls.remove[0].paths[0]).toBe(calls.upload[0].path)
  })

  it('does not record anything when the upload is refused', async () => {
    fail.upload = new Error('mime type not supported')
    await expect(api.attachScreenshot({ userId: 'u', useCaseId: 'c', file: png() })).rejects.toThrow()
    expect(calls.update).toEqual([])
  })

  it('removing clears the path first, then deletes the file', async () => {
    await api.removeScreenshot({ useCaseId: 'c', path: 'u/c/screenshot' })
    expect(calls.update[0].values).toEqual({ screenshot_path: null })
    expect(calls.remove[0].paths).toEqual(['u/c/screenshot'])
  })

  it('reports a file that could not be deleted', async () => {
    fail.remove = new Error('storage down')
    await expect(api.removeScreenshot({ useCaseId: 'c', path: 'u/c/screenshot' })).rejects.toThrow('storage down')
  })

  it('makes a short-lived signed link to view an image', async () => {
    expect(await api.screenshotUrl('u/c/1.png')).toBe('https://signed.example/u/c/1.png')
    expect(calls.signed[0]).toEqual({ bucket: 'screenshots', path: 'u/c/1.png', seconds: 300 })
  })
})
