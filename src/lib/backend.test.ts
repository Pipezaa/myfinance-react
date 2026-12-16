import { describe, expect, it } from 'vitest'
import { buildMasterPayload } from './backend'

describe('buildMasterPayload', () => {
  it('includes the liability monthly payment and due day columns', () => {
    const payload = buildMasterPayload(
      'liability',
      {
        id: 'lia-1',
        name: 'ทดสอบสินเชื่อ',
        type: 'personal',
        status: 'Active',
        principal: 100_000,
        remaining: 50_000,
        rate: 3.5,
        monthly: 2_500,
        dueDay: 15,
        notes: 'note',
      },
      true
    )

    expect(payload.id).toBe('lia-1')
    expect(payload.monthly_payment).toBe(2500)
    expect(payload.due_day).toBe(15)
    expect(payload.principal_amount).toBe(100_000)
    expect(payload.current_balance).toBe(50_000)
    expect(payload.interest_rate).toBe(3.5)
  })

  it('keeps a URL image instead of re-uploading it', () => {
    const payload = buildMasterPayload(
      'liability',
      {
        name: 'มีรูป',
        principal: 1,
        remaining: 1,
        rate: 0,
        monthly: 0,
        dueDay: 1,
        image: 'https://example.com/image.png',
      },
      false
    )

    expect(payload.image_url).toBe('https://example.com/image.png')
    expect(payload.fileData).toBeUndefined()
  })
})
