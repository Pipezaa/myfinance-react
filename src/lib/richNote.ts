/**
 * Tiny markdown-style formatting for the transaction "บันทึก" field.
 *
 * The sheet column (`description`) stays plain text, so the legacy app, CSV
 * export, search and every one-line list keep working. Only these tokens are
 * understood:
 *
 *   **bold**   *italic*   lines starting with "• " (bullet)
 *
 * Rendering happens through React text nodes (never innerHTML), so a note can
 * never inject markup — no sanitizer needed.
 */

export interface RichNoteToken {
  text: string
  bold: boolean
  italic: boolean
}

export interface RichNoteLine {
  bullet: boolean
  tokens: RichNoteToken[]
}

const INLINE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g

/** Parse a note into lines + inline tokens for rendering. */
export function parseRichNote(note: string): RichNoteLine[] {
  return note.split('\n').map((rawLine) => {
    const bullet = rawLine.startsWith('• ')
    const line = bullet ? rawLine.slice(2) : rawLine
    const tokens: RichNoteToken[] = []
    let lastIndex = 0

    line.replace(INLINE, (match, _group, offset: number) => {
      if (offset > lastIndex) {
        tokens.push({ text: line.slice(lastIndex, offset), bold: false, italic: false })
      }
      if (match.startsWith('**')) {
        tokens.push({ text: match.slice(2, -2), bold: true, italic: false })
      } else {
        tokens.push({ text: match.slice(1, -1), bold: false, italic: true })
      }
      lastIndex = offset + match.length
      return match
    })

    if (lastIndex < line.length) {
      tokens.push({ text: line.slice(lastIndex), bold: false, italic: false })
    }
    return { bullet, tokens }
  })
}

/** True when the note uses any formatting (drives the preview panel). */
export function hasNoteFormatting(note: string): boolean {
  return /\*\*[^*\n]+\*\*|\*[^*\n]+\*|^• /m.test(note)
}

/**
 * Strip formatting for one-line UI, search, CSV and the legacy sheet view.
 * Markers and bullet glyphs are removed; lines are joined so a multi-line note
 * still reads as one row.
 */
export function plainNote(note: string | undefined | null): string {
  if (!note) return ''
  return note
    .split('\n')
    .map((line) =>
      line
        .replace(/^•\s*/, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .trim()
    )
    .filter((line) => line.length > 0)
    .join(' · ')
}

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** Serialize the markdown-lite note into HTML for the `note_html` column. */
export function richNoteToHtml(note: string): string {
  if (!note.trim()) return ''
  const out: string[] = []
  let listOpen = false

  const closeList = () => {
    if (listOpen) {
      out.push('</ul>')
      listOpen = false
    }
  }

  parseRichNote(note).forEach((line) => {
    if (line.bullet) {
      if (!listOpen) {
        out.push('<ul>')
        listOpen = true
      }
      out.push(`<li>${line.tokens.map(tokenToHtml).join('')}</li>`)
      return
    }
    closeList()
    const body = line.tokens.map(tokenToHtml).join('')
    if (body.trim().length > 0) out.push(`<p>${body}</p>`)
  })
  closeList()
  return out.join('')
}

function tokenToHtml(token: RichNoteToken): string {
  let html = escapeHtml(token.text).replace(/\n/g, '<br>')
  if (token.italic) html = `<em>${html}</em>`
  if (token.bold) html = `<strong>${html}</strong>`
  return html
}

const ALLOWED_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'UL', 'OL', 'LI', 'A'])
const DROP_WITH_CONTENT = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'IMG', 'SVG', 'MATH', 'FORM'])

/**
 * Allowlist sanitizer for stored HTML (data comes from the sheet, so it is never
 * trusted). Keeps only formatting tags and safe link hrefs; strips every
 * attribute except `href` on links.
 */
export function sanitizeNoteHtml(html: string | undefined | null): string {
  if (!html) return ''
  if (typeof window === 'undefined' || typeof window.DOMParser === 'undefined') return ''
  const doc = new window.DOMParser().parseFromString(html, 'text/html')
  const body = doc.body

  const walk = (node: Element) => {
    Array.from(node.children).forEach((child) => {
      if (DROP_WITH_CONTENT.has(child.tagName)) {
        child.remove()
        return
      }
      walk(child)
      if (!ALLOWED_TAGS.has(child.tagName)) {
        // Unwrap unknown-but-harmless tags, keeping their text.
        child.replaceWith(...Array.from(child.childNodes))
        return
      }
      Array.from(child.attributes).forEach((attribute) => {
        const keepHref =
          child.tagName === 'A' &&
          attribute.name === 'href' &&
          /^https?:\/\//i.test(attribute.value.trim())
        if (!keepHref) child.removeAttribute(attribute.name)
      })
      if (child.tagName === 'A') {
        child.setAttribute('rel', 'noopener noreferrer')
        child.setAttribute('target', '_blank')
      }
    })
  }

  walk(body)
  return body.innerHTML
}

interface WrapResult {
  value: string
  selectionStart: number
  selectionEnd: number
}

/** Toggle **bold** / *italic* around the current selection. */
export function toggleInline(
  value: string,
  start: number,
  end: number,
  marker: '**' | '*'
): WrapResult {
  const size = marker.length
  const before = value.slice(0, start)
  const selected = value.slice(start, end)
  const after = value.slice(end)

  // Already wrapped (inside or around the selection): unwrap.
  if (before.endsWith(marker) && after.startsWith(marker)) {
    return {
      value: before.slice(0, -size) + selected + after.slice(size),
      selectionStart: start - size,
      selectionEnd: end - size,
    }
  }
  if (selected.startsWith(marker) && selected.endsWith(marker) && selected.length > size * 2) {
    return {
      value: before + selected.slice(size, -size) + after,
      selectionStart: start,
      selectionEnd: end - size * 2,
    }
  }

  const text = selected || 'ข้อความ'
  return {
    value: `${before}${marker}${text}${marker}${after}`,
    selectionStart: start + size,
    selectionEnd: start + size + text.length,
  }
}

/** Toggle the "• " bullet prefix on every line touched by the selection. */
export function toggleBullet(value: string, start: number, end: number): WrapResult {
  const lineStart = value.lastIndexOf('\n', start - 1) + 1
  const lineEndIndex = value.indexOf('\n', end)
  const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex
  const block = value.slice(lineStart, lineEnd)
  const lines = block.split('\n')
  const allBulleted = lines.every((line) => line.startsWith('• '))

  const next = lines
    .map((line) => (allBulleted ? line.replace(/^• /, '') : line.startsWith('• ') ? line : `• ${line}`))
    .join('\n')

  const delta = next.length - block.length
  return {
    value: value.slice(0, lineStart) + next + value.slice(lineEnd),
    selectionStart: start,
    selectionEnd: Math.max(start, end + delta),
  }
}
