import { useId, useRef, useState } from 'react'
import { Bold, Italic, List } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  hasNoteFormatting,
  parseRichNote,
  sanitizeNoteHtml,
  toggleBullet,
  toggleInline,
} from '@/lib/richNote'

interface RichNoteEditorProps {
  id?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  /** Show the live preview under the textarea. */
  preview?: boolean
  className?: string
}

/**
 * Markdown-lite note editor: a multi-line field with a formatting toolbar.
 * The stored value stays plain text (see `lib/richNote.ts`), so searching,
 * CSV export and the legacy app keep working.
 */
export function RichNoteEditor({
  id,
  value,
  onChange,
  placeholder = 'รายละเอียด',
  preview = true,
  className,
}: RichNoteEditorProps) {
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const [pending, setPending] = useState<{ start: number; end: number } | null>(null)
  const fallbackId = useId()
  const inputId = id ?? fallbackId

  const apply = (result: { value: string; selectionStart: number; selectionEnd: number }) => {
    onChange(result.value)
    setPending({ start: result.selectionStart, end: result.selectionEnd })
    // Restore the caret after React commits the new value.
    requestAnimationFrame(() => {
      const area = areaRef.current
      if (!area) return
      area.focus()
      area.setSelectionRange(result.selectionStart, result.selectionEnd)
    })
  }

  const withSelection = (run: (value: string, start: number, end: number) => ReturnType<typeof toggleInline>) => {
    const area = areaRef.current
    if (!area) return
    const start = area.selectionStart ?? value.length
    const end = area.selectionEnd ?? value.length
    apply(run(value, start, end))
  }

  const lines = value ? value.split('\n').length : 1
  const showPreview = preview && value.trim().length > 0 && hasNoteFormatting(value)

  return (
    <div className={cn('overflow-hidden rounded-ios border border-ios-gray-5 bg-background focus-within:border-ios-blue dark:border-gray-800', className)}>
      <div className="flex items-center gap-0.5 border-b border-ios-gray-5 px-1.5 py-1 dark:border-gray-800">
        <ToolbarButton label="ตัวหนา" onClick={() => withSelection((v, s, e) => toggleInline(v, s, e, '**'))}>
          <Bold className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton label="ตัวเอียง" onClick={() => withSelection((v, s, e) => toggleInline(v, s, e, '*'))}>
          <Italic className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton label="รายการ" onClick={() => withSelection(toggleBullet)}>
          <List className="h-3.5 w-3.5" />
        </ToolbarButton>
        <span className="ml-auto pr-1 text-[10px] text-ios-label-tertiary">เลือกข้อความแล้วกดปุ่ม</span>
      </div>

      <textarea
        id={inputId}
        ref={areaRef}
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
          setPending(null)
        }}
        rows={Math.min(7, Math.max(3, lines))}
        placeholder={placeholder}
        className="w-full resize-none bg-transparent px-3 py-2 text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
        data-pending={pending ? '1' : undefined}
      />

      {showPreview && (
        <div className="border-t border-ios-gray-5 bg-ios-bg-secondary/60 px-3 py-2 dark:border-gray-800 dark:bg-gray-900/60">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
            ตัวอย่าง
          </p>
          <RichNoteView value={value} className="text-sm text-ios-label-primary" />
        </div>
      )}
    </div>
  )
}

function ToolbarButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-7 w-7 items-center justify-center rounded-md text-ios-label-secondary transition-colors hover:bg-ios-gray-6 active:scale-95 dark:hover:bg-gray-800"
    >
      {children}
    </button>
  )
}

/**
 * Renders a note: sanitized HTML when the row has `note_html`, otherwise the
 * markdown-lite fallback built from text nodes (no innerHTML at all).
 */
export function RichNoteView({
  value,
  html,
  className,
}: {
  value?: string
  html?: string
  className?: string
}) {
  const safeHtml = html ? sanitizeNoteHtml(html) : ''
  if (safeHtml) {
    return (
      <div
        className={cn(
          'break-words [&_a]:text-ios-blue [&_a]:underline [&_em]:italic [&_li]:my-0.5 [&_p]:my-0.5 [&_strong]:font-semibold [&_ul]:my-0.5 [&_ul]:list-disc [&_ul]:pl-4',
          className
        )}
        dangerouslySetInnerHTML={{ __html: safeHtml }}
      />
    )
  }

  const lines = parseRichNote(value ?? '')
  return (
    <div className={cn('space-y-0.5 whitespace-pre-wrap break-words', className)}>
      {lines.map((line, index) =>
        line.bullet ? (
          <div key={index} className="flex gap-1.5">
            <span className="text-ios-label-tertiary">•</span>
            <span className="min-w-0 flex-1">
              {line.tokens.map((token, tokenIndex) => (
                <Token key={tokenIndex} token={token} />
              ))}
            </span>
          </div>
        ) : (
          <p key={index} className="min-h-[1em]">
            {line.tokens.map((token, tokenIndex) => (
              <Token key={tokenIndex} token={token} />
            ))}
          </p>
        )
      )}
    </div>
  )
}

function Token({ token }: { token: { text: string; bold: boolean; italic: boolean } }) {
  if (!token.bold && !token.italic) return <>{token.text}</>
  return (
    <span className={cn(token.bold && 'font-semibold', token.italic && 'italic')}>{token.text}</span>
  )
}
