import { useEffect, useId, useRef, useState } from 'react'
import {
  Bold,
  Eraser,
  Italic,
  Link2,
  List,
  ListOrdered,
  Strikethrough,
  Underline,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { parseRichNote, sanitizeNoteHtml } from '@/lib/richNote'

interface RichNoteEditorProps {
  id?: string
  /** Sanitized HTML (the same value stored in the `note_html` column). */
  html: string
  /** `html` is the editor content, `text` is the plain-text projection. */
  onChange: (html: string, text: string) => void
  placeholder?: string
  className?: string
}

/**
 * WYSIWYG note editor built on `contentEditable` + `execCommand` (still the only
 * dependency-free way to get real rich text). Output is sanitized by our own
 * allowlist before it is rendered or stored, so nothing a user pastes can inject
 * markup.
 */
export function RichNoteEditor({
  id,
  html,
  onChange,
  placeholder = 'รายละเอียด',
  className,
}: RichNoteEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  const fallbackId = useId()
  const inputId = id ?? fallbackId
  const [active, setActive] = useState<Record<string, boolean>>({})

  // Keep the DOM in sync when the value changes from outside (open/edit/reset),
  // but never while the user is typing — that would move the caret.
  useEffect(() => {
    const editor = editorRef.current
    if (!editor) return
    if (document.activeElement === editor) return
    const next = sanitizeNoteHtml(html)
    if (editor.innerHTML !== next) editor.innerHTML = next
  }, [html])

  const emit = () => {
    const editor = editorRef.current
    if (!editor) return
    onChange(sanitizeNoteHtml(editor.innerHTML), editor.innerText.replace(/\n{3,}/g, '\n\n').trim())
    refreshActive()
  }

  const refreshActive = () => {
    try {
      setActive({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strikeThrough: document.queryCommandState('strikeThrough'),
        insertUnorderedList: document.queryCommandState('insertUnorderedList'),
        insertOrderedList: document.queryCommandState('insertOrderedList'),
      })
    } catch {
      /* queryCommandState can throw in some browsers */
    }
  }

  const run = (command: string, value?: string) => {
    editorRef.current?.focus()
    try {
      document.execCommand(command, false, value)
    } catch {
      /* ignore unsupported commands */
    }
    emit()
  }

  const addLink = () => {
    const url = window.prompt('ใส่ลิงก์ (https://…)')
    if (!url) return
    if (!/^https?:\/\//i.test(url.trim())) return
    run('createLink', url.trim())
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-ios border border-ios-gray-5 bg-background focus-within:border-ios-blue dark:border-gray-800',
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-0.5 border-b border-ios-gray-5 px-1.5 py-1 dark:border-gray-800">
        <ToolbarButton label="ตัวหนา" active={active.bold} onClick={() => run('bold')}>
          <Bold className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton label="ตัวเอียง" active={active.italic} onClick={() => run('italic')}>
          <Italic className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton label="ขีดเส้นใต้" active={active.underline} onClick={() => run('underline')}>
          <Underline className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          label="ขีดฆ่า"
          active={active.strikeThrough}
          onClick={() => run('strikeThrough')}
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </ToolbarButton>
        <span className="mx-1 h-4 w-px bg-ios-gray-5 dark:bg-gray-800" />
        <ToolbarButton
          label="รายการหัวข้อย่อย"
          active={active.insertUnorderedList}
          onClick={() => run('insertUnorderedList')}
        >
          <List className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          label="รายการลำดับเลข"
          active={active.insertOrderedList}
          onClick={() => run('insertOrderedList')}
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton label="ใส่ลิงก์" onClick={addLink}>
          <Link2 className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton label="ล้างรูปแบบ" onClick={() => run('removeFormat')}>
          <Eraser className="h-3.5 w-3.5" />
        </ToolbarButton>
      </div>

      <div
        id={inputId}
        ref={editorRef}
        role="textbox"
        aria-multiline="true"
        aria-label="รายละเอียด"
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={emit}
        onBlur={emit}
        onKeyUp={refreshActive}
        onMouseUp={refreshActive}
        onPaste={(event) => {
          // Paste as plain text: avoids dragging styles/markup from other apps.
          const text = event.clipboardData.getData('text/plain')
          if (!text) return
          event.preventDefault()
          document.execCommand('insertText', false, text)
          emit()
        }}
        className="rich-editor max-h-56 min-h-[76px] w-full overflow-y-auto px-3 py-2 text-base text-foreground outline-none sm:text-sm"
      />
    </div>
  )
}

function ToolbarButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      aria-label={label}
      aria-pressed={Boolean(active)}
      title={label}
      className={cn(
        'flex h-7 w-7 items-center justify-center rounded-md transition-colors active:scale-95',
        active
          ? 'bg-ios-blue/15 text-ios-blue'
          : 'text-ios-label-secondary hover:bg-ios-gray-6 dark:hover:bg-gray-800'
      )}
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
          'break-words [&_a]:text-ios-blue [&_a]:underline [&_em]:italic [&_li]:my-0.5 [&_ol]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-4 [&_p]:my-0.5 [&_strong]:font-semibold [&_u]:underline [&_ul]:my-0.5 [&_ul]:list-disc [&_ul]:pl-4',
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
