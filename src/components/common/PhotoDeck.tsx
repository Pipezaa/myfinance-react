import type { CSSProperties } from 'react'
import { Maximize2 } from 'lucide-react'
import { CardStack } from '@/components/common/CardStack'
import { imageDisplayUrl } from '@/components/common/AttachmentThumb'

export interface PhotoDeckItem {
  url: string
  caption?: string
  alt?: string
}

interface PhotoDeckProps {
  items: PhotoDeckItem[]
  onOpen: (index: number) => void
  className?: string
}

/** Single photo attachment: same transparent frame + tilted rounded print as the photo deck. */
export function SinglePhotoCard({
  item,
  onOpen,
  className,
}: {
  item: PhotoDeckItem
  onOpen: () => void
  className?: string
}) {
  const src = imageDisplayUrl(item.url)
  const { tilt, offset } = deckTilt(`single:${item.url.slice(0, 40)}`)
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`photo-single-card ${className ?? ''}`}
      aria-label="เปิดรูปเต็มจอ"
    >
      <img
        src={src}
        alt={item.alt ?? item.caption ?? 'รูปภาพ'}
        className="photo-single-img"
        draggable={false}
        style={
          {
            '--photo-tilt': `${tilt.toFixed(2)}deg`,
            '--photo-offset': `${offset}px`,
          } as CSSProperties
        }
      />
      <span className="photo-deck-badge">1 รูป</span>
      <span className="photo-deck-zoom">
        <Maximize2 className="h-3 w-3" />
        แตะเพื่อดูเต็มจอ
      </span>
    </button>
  )
}

/** Deterministic ±2.6° tilt + tiny vertical offset so stacked photos look scattered. */
function deckTilt(seed: string): { tilt: number; offset: number } {
  let hash = 7
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 100000
  }
  const tilt = (((hash % 13) - 6) / 6) * 2.6
  const offset = ((Math.floor(hash / 13) % 3) - 1) * 3
  return { tilt, offset }
}

/** Stacked photo deck for attachment previews; tap the front photo to open the lightbox. */
export function PhotoDeck({ items, onOpen, className }: PhotoDeckProps) {
  const indexed = items.map((item, index) => ({ ...item, index }))
  return (
    <CardStack
      className={className}
      items={indexed}
      getKey={(item) => `${item.index}-${item.url.slice(0, 40)}`}
      getLabel={(item) => `รูปที่ ${item.index + 1} / ${items.length}`}
      renderItem={(item, _index, active) => {
        const { tilt, offset } = deckTilt(`${item.index}:${item.url.slice(0, 32)}`)
        return (
        <button
          type="button"
          tabIndex={active ? 0 : -1}
          onClick={() => onOpen(item.index)}
          className="photo-deck-card"
          aria-label={`เปิดรูปที่ ${item.index + 1} เต็มจอ`}
        >
          <img
            src={imageDisplayUrl(item.url)}
            alt={item.alt ?? item.caption ?? `รูปที่ ${item.index + 1}`}
            className="photo-deck-img"
            loading="lazy"
            draggable={false}
            style={
              {
                '--photo-tilt': `${tilt.toFixed(2)}deg`,
                '--photo-offset': `${offset}px`,
              } as CSSProperties
            }
          />
          {active && (
            <>
              <span className="photo-deck-badge">
                {item.index + 1} / {items.length}
              </span>
              <span className="photo-deck-zoom">
                <Maximize2 className="h-3 w-3" />
                แตะเพื่อดูเต็มจอ
              </span>
            </>
          )}
        </button>
        )
      }}
    />
  )
}
