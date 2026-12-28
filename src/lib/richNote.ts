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

const ALLOWED_TAGS = new Set([
  'P',
  'BR',
  'STRONG',
  'B',
  'EM',
  'I',
  'U',
  'S',
  'UL',
  'OL',
  'LI',
  'A',
  'SPAN',
  'DIV',
  'FONT',
])
const DROP_WITH_CONTENT = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'IMG', 'SVG', 'MATH', 'FORM'])

/** Colours the toolbar can produce (readable on both light and dark cards). */
export const NOTE_COLORS = [
  '#007aff',
  '#34c759',
  '#ff3b30',
  '#ff9f0a',
  '#af52de',
  '#0ea5e9',
  '#ff2d55',
  '#8e8e93',
] as const

/** Fonts loaded by the app (index.html) — anything else is dropped. */
export const NOTE_FONTS = ['Sarabun', 'Prompt', 'Mali', 'Source Code Pro'] as const

export const NOTE_FONT_SIZES = [
  { label: 'ปกติ', px: 16 },
  { label: 'ใหญ่', px: 18 },
  { label: 'ใหญ่พิเศษ', px: 22 },
] as const

const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})$/i
const FONT_SIZE_RE = /^\d{1,2}(\.\d+)?px$/
const FONT_WEIGHT_RE = /^(normal|bold|[1-9]00)$/
const TEXT_DECORATION_RE = /^(underline|line-through|none)(\s+(underline|line-through))?$/i

/**
 * Validate a single inline style declaration. Only the properties the toolbar
 * can produce survive, and only with values from a safe grammar (no `url(`,
 * `expression`, `var(` or anything that can load a resource).
 */
export function safeStyleValue(property: string, rawValue: string): string | null {
  const propertyName = property.trim().toLowerCase()
  const value = rawValue.trim()
  if (!value || /url\s*\(|expression|javascript:|@import/i.test(value)) return null

  switch (propertyName) {
    case 'color':
    case 'background-color':
      return COLOR_RE.test(value) ? value.toLowerCase() : null
    case 'font-size':
      return FONT_SIZE_RE.test(value) ? value.toLowerCase() : null
    case 'font-family': {
      const first = value.split(',')[0].replace(/["']/g, '').trim()
      const match = NOTE_FONTS.find((font) => font.toLowerCase() === first.toLowerCase())
      return match ? `"${match}", sans-serif` : null
    }
    case 'font-weight':
      return FONT_WEIGHT_RE.test(value) ? value : null
    case 'font-style':
      return /^(normal|italic)$/i.test(value) ? value.toLowerCase() : null
    case 'text-decoration':
      return TEXT_DECORATION_RE.test(value) ? value.toLowerCase() : null
    default:
      return null
  }
}

/** Filter a `style` attribute down to the safe declarations above. */
export function filterSafeStyle(style: string): string {
  return style
    .split(';')
    .map((declaration) => {
      const index = declaration.indexOf(':')
      if (index < 0) return ''
      const property = declaration.slice(0, index)
      const value = safeStyleValue(property, declaration.slice(index + 1))
      return value ? `${property.trim().toLowerCase()}: ${value}` : ''
    })
    .filter(Boolean)
    .join('; ')
}

/** Map the legacy `<font size>` attribute onto an allowed px size. */
const LEGACY_FONT_SIZES: Record<string, number> = {
  '1': 12,
  '2': 14,
  '3': 16,
  '4': 18,
  '5': 22,
  '6': 26,
  '7': 32,
}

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
      // Legacy <font color face size> → <span style>, so the style filter below
      // is the single place that decides what formatting survives.
      let element: Element = child
      if (child.tagName === 'FONT') {
        const span = doc.createElement('span')
        Array.from(child.attributes).forEach((attribute) => {
          const map: Record<string, string> = {
            color: 'color',
            face: 'font-family',
            size: 'font-size',
          }
          const property = map[attribute.name]
          if (!property) return
          if (property === 'font-size') {
            const px = LEGACY_FONT_SIZES[attribute.value]
            if (px) span.style.setProperty(property, `${px}px`)
            return
          }
          span.style.setProperty(property, attribute.value)
        })
        while (child.firstChild) span.appendChild(child.firstChild)
        child.replaceWith(span)
        element = span
      }

      Array.from(element.attributes).forEach((attribute) => {
        if (attribute.name === 'style') {
          const safe = filterSafeStyle(attribute.value)
          if (safe) element.setAttribute('style', safe)
          else element.removeAttribute('style')
          return
        }
        const keepHref =
          element.tagName === 'A' &&
          attribute.name === 'href' &&
          /^https?:\/\//i.test(attribute.value.trim())
        if (!keepHref) element.removeAttribute(attribute.name)
      })
      if (element.tagName === 'A') {
        element.setAttribute('rel', 'noopener noreferrer')
        element.setAttribute('target', '_blank')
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
