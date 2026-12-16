import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface EntityAvatarProps {
  image?: string
  fallback: ReactNode
  color?: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  shape?: 'circle' | 'square' | 'rounded'
  className?: string
  alt?: string
}

const SIZES: Record<NonNullable<EntityAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-xs',
  sm: 'h-8 w-8 text-sm',
  md: 'h-10 w-10 text-base',
  lg: 'h-14 w-14 text-2xl',
}

const SHAPES: Record<NonNullable<EntityAvatarProps['shape']>, string> = {
  // Master images are mostly transparent PNGs — use a rounded square, never a circle.
  circle: 'rounded-lg',
  square: 'rounded-md',
  rounded: 'rounded-xl',
}

export function EntityAvatar({
  image,
  fallback,
  color = '#8e8e93',
  size = 'md',
  shape = 'circle',
  className,
  alt = '',
}: EntityAvatarProps) {
  if (image) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center overflow-hidden bg-transparent',
          SIZES[size],
          SHAPES[shape],
          className
        )}
      >
        <img src={image} alt={alt} className="h-full w-full object-contain" loading="lazy" />
      </span>
    )
  }

  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center', SIZES[size], SHAPES[shape], className)}
      style={{ backgroundColor: `${color}1a` }}
      aria-hidden="true"
    >
      {fallback}
    </span>
  )
}
