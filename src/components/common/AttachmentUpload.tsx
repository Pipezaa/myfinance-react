import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { ImagePlus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { AttachmentThumb, isImageAttachmentUrl } from './AttachmentThumb'
import { useLightbox } from './ImageLightbox'

interface AttachmentUploadProps {
  value: string[]
  onChange: (next: string[]) => void
  label?: string
  maxFiles?: number
}

async function fileToDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })

  if (!file.type.startsWith('image/')) return dataUrl

  return new Promise<string>((resolve) => {
    const image = new Image()
    image.onload = () => {
      const maxSize = 1600
      const scale = Math.min(1, maxSize / Math.max(image.width, image.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(dataUrl)
        return
      }
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', 0.8))
    }
    image.onerror = () => resolve(dataUrl)
    image.src = dataUrl
  })
}

/** Compact multi-file attachment picker shared by non-transaction forms. */
export function AttachmentUpload({ value, onChange, label = 'แนบไฟล์', maxFiles = 6 }: AttachmentUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragActive, setDragActive] = useState(false)
  const { openLightbox } = useLightbox()

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return
    const remaining = Math.max(0, maxFiles - value.length)
    const picked = Array.from(files).slice(0, remaining)
    if (picked.length === 0) {
      toast.error(`แนบได้สูงสุด ${maxFiles} ไฟล์`)
      return
    }

    const encoded: string[] = []
    for (const file of picked) {
      if (!file.type.startsWith('image/') && file.size > 4 * 1024 * 1024) {
        toast.error('ไฟล์ PDF ต้องมีขนาดไม่เกิน 4 MB')
        continue
      }
      encoded.push(await fileToDataUrl(file))
    }
    if (encoded.length > 0) onChange([...value, ...encoded])
    if (inputRef.current) inputRef.current.value = ''
  }

  const images = value
    .map((url, index) => ({ url, index }))
    .filter((item) => isImageAttachmentUrl(item.url))

  return (
    <div
      className={cn(
        'space-y-2 rounded-xl border-2 border-dashed p-2 transition-colors',
        dragActive ? 'border-ios-blue bg-ios-blue/5' : 'border-ios-gray-5/80 dark:border-gray-800'
      )}
      onDragOver={(event) => {
        if (!Array.from(event.dataTransfer.types).includes('Files')) return
        event.preventDefault()
        if (!dragActive) setDragActive(true)
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
        setDragActive(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setDragActive(false)
        void handleFiles(event.dataTransfer.files)
      }}
      onPaste={(event) => {
        const files = Array.from(event.clipboardData?.files ?? [])
        if (files.length === 0) return
        event.preventDefault()
        void handleFiles(files)
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/*,.pdf"
          multiple
          className="hidden"
          onChange={(event) => void handleFiles(event.target.files)}
        />
        <Button type="button" variant="outline" size="sm" className="gap-2" onClick={() => inputRef.current?.click()}>
          <ImagePlus className="h-4 w-4" />
          {label}
          {value.length > 0 ? ` (${value.length})` : ''}
        </Button>
        <span className="text-[11px] text-ios-label-tertiary">
          {dragActive ? 'วางไฟล์เพื่อแนบได้เลย' : 'รูปภาพหรือ PDF • ลากมาวางได้'}
        </span>
      </div>

      {value.length > 0 && (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {value.map((attachment, index) => {
            const previewIndex = images.findIndex((item) => item.index === index)
            return (
              <div key={`${index}-${attachment.slice(0, 24)}`} className="relative">
                <AttachmentThumb
                  url={attachment}
                  alt={`ไฟล์แนบ ${index + 1}`}
                  clickable={false}
                  fallbackLabel="ไฟล์แนบ"
                  fallbackClassName="h-20 w-full flex-col justify-center gap-1 rounded-xl text-[10px] text-ios-label-secondary ring-1 ring-black/5"
                  iconClassName="h-5 w-5 text-ios-red"
                  imageClassName="h-20 w-full rounded-xl object-cover ring-1 ring-black/5 transition hover:opacity-90"
                  onPreview={
                    previewIndex >= 0
                      ? () =>
                          openLightbox(
                            images.map((item) => item.url),
                            previewIndex,
                            images.map((item) => `ไฟล์แนบ ${item.index + 1}`)
                          )
                      : undefined
                  }
                />
                <button
                  type="button"
                  onClick={() => onChange(value.filter((_, itemIndex) => itemIndex !== index))}
                  className="absolute -right-2 -top-2 rounded-full bg-ios-red p-1.5 text-white shadow-md"
                  aria-label={`ลบไฟล์แนบ ${index + 1}`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
