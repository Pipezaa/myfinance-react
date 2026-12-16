import { describe, expect, it } from 'vitest'
import { buildMasterPayload, buildTxPayload, mapServerTransactions, mergeDeltaTransactions } from './backend'
import type { Transaction } from './types'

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

describe('mergeDeltaTransactions', () => {
  const tx = (overrides: Partial<Transaction> & Pick<Transaction, 'id' | 'date' | 'amount'>): Transaction => ({
    type: 'expense',
    accountId: 'cash',
    note: '',
    isPaid: true,
    ...overrides,
  })

  it('keeps old rows, replaces updated rows and adds new rows', () => {
    const base = [
      tx({ id: 'keep', date: '2026-12-01', amount: 100 }),
      tx({ id: 'update', date: '2026-12-02', amount: 200, note: 'old' }),
    ]
    const delta = [tx({ id: 'update', date: '2026-12-02', amount: 200, note: 'new' }), tx({ id: 'new', date: '2026-12-03', amount: 300 })]

    const merged = mergeDeltaTransactions(base, delta, new Set())
    expect(merged.find((item) => item.id === 'keep')?.amount).toBe(100)
    expect(merged.find((item) => item.id === 'update')?.note).toBe('new')
    expect(merged.find((item) => item.id === 'new')?.amount).toBe(300)
  })

  it('removes deleted rows and split groups sharing a deleted server row id', () => {
    const base = [
      tx({ id: 'deleted', date: '2026-12-01', amount: 100 }),
      tx({
        id: 'split-first-row',
        date: '2026-12-02',
        amount: 150,
        serverRowIds: ['row-a', 'row-b'],
        splits: [
          { categoryId: 'food', amount: 100 },
          { categoryId: 'travel', amount: 50 },
        ],
      }),
    ]

    const merged = mergeDeltaTransactions(base, [], new Set(['deleted', 'row-b']))
    expect(merged).toHaveLength(0)
  })
})

describe('mapServerTransactions timestamps', () => {
  const row = (overrides: Record<string, unknown>) => ({
    id: 'tx-1',
    date: '2026-12-01T10:00',
    type: 'expense',
    amount: 100,
    account_from: 'cash',
    description: 'test',
    is_paid: true,
    ...overrides,
  })

  it('keeps the sheet timestamp as an ISO instant', () => {
    const [tx] = mapServerTransactions([row({ timestamp: '2026-12-16T03:05:00.000Z' })])
    expect(tx.recordedAt).toBe('2026-12-16T03:05:00.000Z')
  })

  it('uses the newest timestamp for a collapsed split group', () => {
    const rows = [
      row({ id: 'a', split_parent_id: 'split-1', category: 'food', amount: 40, timestamp: '2026-12-10T00:00:00.000Z' }),
      row({ id: 'b', split_parent_id: 'split-1', category: 'travel', amount: 60, timestamp: '2026-12-15T00:00:00.000Z' }),
    ]

    const [tx] = mapServerTransactions(rows)
    expect(tx.splits).toHaveLength(2)
    expect(tx.recordedAt).toBe('2026-12-15T00:00:00.000Z')
  })

  it('ignores missing or invalid timestamps', () => {
    const [missing] = mapServerTransactions([row({ timestamp: '' })])
    const [invalid] = mapServerTransactions([row({ timestamp: 'not-a-date' })])
    expect(missing.recordedAt).toBeUndefined()
    expect(invalid.recordedAt).toBeUndefined()
  })
})

describe('attachment uploads', () => {
  const image = 'data:image/jpeg;base64,AAAA'

  it('sends the full data URL so Code.gs can decode it', () => {
    const payload = buildTxPayload({
      date: '2026-12-16T10:00',
      type: 'expense',
      accountId: 'cash',
      categoryId: 'food',
      amount: 100,
      note: 'test',
      isPaid: false,
      images: [image],
    })

    const files = JSON.parse(String(payload.fileData))
    expect(files).toHaveLength(1)
    expect(files[0]).toMatchObject({
      base64: image,
      type: 'image/jpeg',
      name: 'attachment-1.jpg',
    })
    expect(payload.attachment_url).toBeUndefined()
  })

  it('keeps existing URLs and appends new uploads on edit', () => {
    const payload = buildTxPayload(
      {
        date: '2026-12-16T10:00',
        type: 'expense',
        accountId: 'cash',
        categoryId: 'food',
        amount: 100,
        note: 'test',
        isPaid: true,
        images: ['https://lh3.googleusercontent.com/d/old', image],
      },
      {
        isEdit: true,
        existingId: 'tx-1',
        existingImages: ['https://lh3.googleusercontent.com/d/old'],
      }
    )

    expect(payload.attachment_url).toBe('https://lh3.googleusercontent.com/d/old')
    const files = JSON.parse(String(payload.fileData))
    expect(files[0].base64).toBe(image)
  })

  it('sends full data URLs for master images too', () => {
    const payload = buildMasterPayload(
      'account',
      { name: '??????????', type: 'cash', status: 'Active', image },
      false
    )
    const file = JSON.parse(String(payload.fileData))
    expect(file.base64).toBe(image)
  })
})
