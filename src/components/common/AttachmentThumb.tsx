import { useState } from 'react'
import { FileText } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Detect whether an attachment URL likely points to an image.
 * Google Drive image uploads are stored as https://lh3.googleusercontent.com/d/<id>
 * with no file extension, so host-based detection is required (same as the original app).
 */
export function isImageAttachmentUrl(url: string): boolean {
  if (!url) return false
  const lower = url.toLowerCase()
  if (lower.startsWith('data:image/')) return true
  if (lower.startsWith('data:application/pdf')) return false
  if (/\.(jpeg|jpg|gif|png|webp|bmp|heic)($|\?)/.test(lower)) return true
  if (/[?&](format|fm)=(jpeg|jpg|gif|png|webp)/.test(lower)) return true
  if (lower.includes('googleusercontent.com')) {
    // lh3/lh4 etc. — used by uploadFileToDrive for images (and sometimes other files; onError falls back)
    return true
  }
  if (lower.includes('drive.google.com/thumbnail') || lower.includes('drive.google.com/uc?')) {
    return true
  }
  return false
}

/** Convert common Google Drive share links to a direct image url suitable for <img>. */
export function imageDisplayUrl(url: string): string {
  if (!url || url.startsWith('data:')) return url
  if (url.includes('googleusercontent.com')) return url
  const match = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?[^#]*id=)([^&/?#]+)/.exec(url)
  if (match && match[1]) return `https://lh3.googleusercontent.com/d/${match[1]}`
  return url
}

interface AttachmentThumbProps {
  url: string
  alt?: string
  imageClassName?: string
  fallbackClassName?: string
  fallbackLabel?: string
  clickable?: boolean
  iconClassName?: string
  /** When provided, clicking an image opens the in-app lightbox instead of navigating */
  onPreview?: () => void
}

/**
 * Renders an attachment preview: images (including Google Drive lh3 URLs) are shown inline,
 * non-images or failed image loads fall back to a link/icon card.
 */
export function AttachmentThumb({
  url,
  alt = 'เอกสารแนบ',
  imageClassName,
  fallbackClassName,
  fallbackLabel = 'เปิดเอกสารแนบ',
  clickable = true,
  iconClassName,
  onPreview,
}: AttachmentThumbProps) {
  const [failed, setFailed] = useState(false)
  const showImage = isImageAttachmentUrl(url) && !failed

  const content = showImage ? (
    <img
      src={imageDisplayUrl(url)}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={imageClassName}
    />
  ) : (
    <span
      className={cn(
        'flex items-center gap-2 rounded-ios bg-ios-bg-secondary p-3 text-xs text-ios-blue dark:bg-gray-900',
        fallbackClassName
      )}
    >
      <FileText className={cn('h-4 w-4 shrink-0', iconClassName)} />
      <span className="truncate">{fallbackLabel}</span>
    </span>
  )

  if (showImage && onPreview) {
    return (
      <button
        type="button"
        onClick={onPreview}
        className="block w-full cursor-zoom-in text-left"
        title="คลิกเพื่อดูรูป"
      >
        {content}
      </button>
    )
  }

  if (!clickable) return content
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block" title={fallbackLabel}>
      {content}
    </a>
  )
}
