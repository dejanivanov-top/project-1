import { describe, expect, it } from 'vitest'
import { buildSignUpMetadata, buildUseCasePayload, validateSignUp, validateUseCase } from '../../src/lib/validation'

const good = { title: 'Draft emails', problem: 'Slow', ai_tool: 'Claude', department_id: 'd1', hours_saved_per_week: '1.5' }

describe('validateUseCase', () => {
  it('accepts a valid use case, including decimal hours and zero', () => {
    expect(validateUseCase(good)).toEqual({})
    expect(validateUseCase({ ...good, hours_saved_per_week: '0' })).toEqual({})
  })

  it('requires title and problem, ignoring blank space', () => {
    const errors = validateUseCase({ ...good, title: '   ', problem: '' })
    expect(errors.title).toBeTruthy()
    expect(errors.problem).toBeTruthy()
  })

  it('rejects an unknown AI tool and a missing department', () => {
    const errors = validateUseCase({ ...good, ai_tool: 'Grok', department_id: '' })
    expect(errors.ai_tool).toBeTruthy()
    expect(errors.department_id).toBeTruthy()
  })

  it('rejects negative, empty and non-numeric hours', () => {
    for (const h of ['-1', '', 'abc']) {
      expect(validateUseCase({ ...good, hours_saved_per_week: h }).hours_saved_per_week).toBeTruthy()
    }
  })
})

describe('buildUseCasePayload', () => {
  it('never sends status or manager_comment', () => {
    const payload = buildUseCasePayload({ ...good, status: 'In use', manager_comment: 'ok', user_id: 'x' })
    expect(Object.keys(payload).sort()).toEqual(
      ['ai_tool', 'department_id', 'hours_saved_per_week', 'problem', 'title'].sort(),
    )
    expect(payload.hours_saved_per_week).toBe(1.5)
  })
})

describe('sign-up', () => {
  it('requires name, a valid email and a long enough password', () => {
    const errors = validateSignUp({ fullName: '', email: 'nope', password: '123' })
    expect(Object.keys(errors).sort()).toEqual(['email', 'fullName', 'password'])
  })

  it('sends only the full name as metadata, never a role', () => {
    const meta = buildSignUpMetadata({ fullName: ' Ana ', email: 'a@b.co', password: 'secret1', role: 'manager' })
    expect(meta).toEqual({ full_name: 'Ana' })
  })
})
