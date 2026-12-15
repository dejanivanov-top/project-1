import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_SCREENSHOT_BYTES } from '../../src/lib/constants'
import { validateScreenshot } from '../../src/lib/validation'

// Storage and table calls, recorded so each test can check what was sent.
const calls = vi.hoisted(() => ({ upload: [], remove: [], update: [], signed: [] }))
const fail = vi.hoisted(() => ({ upload: null, update: null }))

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
          return { error: null }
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
  it('builds the path from the author, the use case and the file type', () => {
    expect(api.screenshotPathFor({ userId: 'u', useCaseId: 'c', file: png(), now: 42 })).toBe('u/c/42.png')
  })

  it('uploads to the private bucket, records the path, then removes the old image', async () => {
    const path = await api.attachScreenshot({ userId: 'u', useCaseId: 'c', file: png(), oldPath: 'u/c/1.png' })
    expect(path).toMatch(/^u\/c\/\d+\.png$/)
    expect(calls.upload[0]).toMatchObject({ bucket: 'screenshots', path, opts: { contentType: 'image/png', upsert: false } })
    expect(calls.update[0]).toEqual({ values: { screenshot_path: path }, column: 'id', value: 'c' })
    expect(calls.remove).toEqual([{ bucket: 'screenshots', paths: ['u/c/1.png'] }])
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
    await api.removeScreenshot({ useCaseId: 'c', path: 'u/c/1.png' })
    expect(calls.update[0].values).toEqual({ screenshot_path: null })
    expect(calls.remove[0].paths).toEqual(['u/c/1.png'])
  })

  it('makes a short-lived signed link to view an image', async () => {
    expect(await api.screenshotUrl('u/c/1.png')).toBe('https://signed.example/u/c/1.png')
    expect(calls.signed[0]).toEqual({ bucket: 'screenshots', path: 'u/c/1.png', seconds: 300 })
  })
})
