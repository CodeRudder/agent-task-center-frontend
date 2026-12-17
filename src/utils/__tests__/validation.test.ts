import { describe, it, expect } from 'vitest'
import { validatePassword } from '../validation'

// v1.0.24候选⑤ A2回归锚：specialChar正则字符类转义修正（`\[`→`[`）语义零变更守护
// spec: team-docs/planning/2026-12-18-v1024-fe-eslint-hygiene-spec-dev2.md §A2
describe('validatePassword specialChar (v1024 eslint-b1 A2)', () => {
  it('should_pass_specialChar_when_legal_special_char_present: 合法特殊字符命中specialChar要求', () => {
    const specials = ['!', '@', '#', '$', '%', '^', '&', '*', '(', ')', '_', '+', '-', '=', ']', '}', '|', ';', ':', ',', '.', '<', '>', '?', '[']
    specials.forEach((ch) => {
      const r = validatePassword(`Abcdef1${ch}`)
      expect(r.requirements.specialChar, `special char "${ch}" should pass`).toBe(true)
    })
  })

  it('should_fail_specialChar_when_no_special_char: 无特殊字符时specialChar不命中', () => {
    const r = validatePassword('Abcdefg1')
    expect(r.requirements.specialChar).toBe(false)
  })
})
