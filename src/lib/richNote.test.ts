import { describe, expect, it } from 'vitest'
import {
  hasNoteFormatting,
  parseRichNote,
  plainNote,
  richNoteToHtml,
  toggleBullet,
  toggleInline,
} from './richNote'

describe('parseRichNote', () => {
  it('splits bold, italic and bullets into tokens', () => {
    const lines = parseRichNote('**ค่าอาหาร** กลางวัน\n*ส่วนตัว*\n• กาแฟ')
    expect(lines).toHaveLength(3)
    expect(lines[0].tokens).toEqual([
      { text: 'ค่าอาหาร', bold: true, italic: false },
      { text: ' กลางวัน', bold: false, italic: false },
    ])
    expect(lines[1].tokens[0]).toEqual({ text: 'ส่วนตัว', bold: false, italic: true })
    expect(lines[2].bullet).toBe(true)
    expect(lines[2].tokens[0].text).toBe('กาแฟ')
  })

  it('leaves plain text untouched', () => {
    const lines = parseRichNote('ซื้อของที่โลตัส')
    expect(lines).toHaveLength(1)
    expect(lines[0].tokens).toEqual([{ text: 'ซื้อของที่โลตัส', bold: false, italic: false }])
  })

  it('detects whether formatting is used', () => {
    expect(hasNoteFormatting('**หนา**')).toBe(true)
    expect(hasNoteFormatting('• รายการ')).toBe(true)
    expect(hasNoteFormatting('ข้อความธรรมดา')).toBe(false)
  })
})

describe('plainNote', () => {
  it('removes markers and flattens lines for lists and CSV', () => {
    expect(plainNote('**ค่าอาหาร** กลางวัน')).toBe('ค่าอาหาร กลางวัน')
    expect(plainNote('• กาแฟ\n• ขนม')).toBe('กาแฟ · ขนม')
    expect(plainNote('')).toBe('')
    expect(plainNote(undefined)).toBe('')
  })
})

describe('richNoteToHtml', () => {
  it('serializes bold, italic and bullets', () => {
    expect(richNoteToHtml('**ค่าอาหาร** กลางวัน')).toBe('<p><strong>ค่าอาหาร</strong> กลางวัน</p>')
    expect(richNoteToHtml('*ส่วนตัว*')).toBe('<p><em>ส่วนตัว</em></p>')
    expect(richNoteToHtml('• กาแฟ\n• ขนม')).toBe('<ul><li>กาแฟ</li><li>ขนม</li></ul>')
  })

  it('escapes user text so it can never inject markup', () => {
    expect(richNoteToHtml('<script>alert(1)</script>')).toBe(
      '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>'
    )
  })

  it('returns an empty string for an empty note', () => {
    expect(richNoteToHtml('   ')).toBe('')
  })
})

describe('toggleInline', () => {
  const text = 'ค่าอาหาร'
  const bolded = `**${text}**`

  it('wraps the selection with the marker', () => {
    expect(toggleInline(text, 0, text.length, '**')).toEqual({
      value: bolded,
      selectionStart: 2,
      selectionEnd: 2 + text.length,
    })
  })

  it('unwraps when the selection is already bolded', () => {
    expect(toggleInline(bolded, 0, bolded.length, '**')).toEqual({
      value: text,
      selectionStart: 0,
      selectionEnd: text.length,
    })
  })

  it('inserts a placeholder for an empty selection', () => {
    const result = toggleInline('', 0, 0, '**')
    expect(result.value).toBe('**ข้อความ**')
    expect(result.selectionStart).toBe(2)
  })
})

describe('toggleBullet', () => {
  it('adds a bullet to the current line', () => {
    expect(toggleBullet('กาแฟ', 0, 0).value).toBe('• กาแฟ')
  })

  it('bullets every selected line, then removes them again', () => {
    const added = toggleBullet('กาแฟ\nขนม', 0, 8)
    expect(added.value).toBe('• กาแฟ\n• ขนม')
    const removed = toggleBullet(added.value, 0, added.value.length)
    expect(removed.value).toBe('กาแฟ\nขนม')
  })
})
