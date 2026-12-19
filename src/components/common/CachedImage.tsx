import type { ImgHTMLAttributes } from 'react'
import { useCachedImage } from '@/lib/imageCache'

interface CachedImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  src?: string
}

/**
 * <img> backed by the local master-image cache (IndexedDB), so remote images
 * render from a blob instantly on the next app open.
 */
export function CachedImage({ src, loading = 'lazy', decoding = 'async', ...props }: CachedImageProps) {
  const resolved = useCachedImage(src)
  if (!resolved) return null
  return <img {...props} src={resolved} loading={loading} decoding={decoding} />
}
