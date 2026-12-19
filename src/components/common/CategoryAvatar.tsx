import { ArrowLeftRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useCachedImage } from '@/lib/imageCache'
import type { Category, TxType } from '@/lib/types'
import { DEFAULT_CATEGORY_ICONS, categoryColor } from '@/lib/types'

interface CategoryAvatarProps {
  category?: Category | null
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
  /** Transaction type — transfers without a category get a directional icon instead of 📦. */
  type?: TxType
}

const SIZES: Record<NonNullable<CategoryAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-xs',
  sm: 'h-8 w-8 text-sm',
  md: 'h-10 w-10 text-lg',
  lg: 'h-14 w-14 text-2xl',
}

const ICON_SIZES: Record<NonNullable<CategoryAvatarProps['size']>, string> = {
  xs: 'h-3.5 w-3.5',
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-7 w-7',
}

export function CategoryAvatar({ category, size = 'md', className, type }: CategoryAvatarProps) {
  const color = categoryColor(category)
  const emoji = category?.icon || DEFAULT_CATEGORY_ICONS[category?.name ?? ''] || '📦'
  const src = useCachedImage(category?.image)

  if (src) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[24%] bg-transparent',
          SIZES[size],
          className
        )}
      >
        <img src={src} alt={category?.name} className="h-full w-full object-contain" loading="lazy" />
      </span>
    )
  }

  if (!category && type === 'transfer') {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-[24%] bg-ios-blue/10 text-ios-blue ring-1 ring-inset ring-ios-blue/15',
          SIZES[size],
          className
        )}
        title="โอนเงิน"
        aria-label="โอนเงิน"
      >
        <ArrowLeftRight className={ICON_SIZES[size]} strokeWidth={2.4} />
      </span>
    )
  }

  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-[24%]', SIZES[size], className)}
      style={{ backgroundColor: `${color}1a` }}
      aria-hidden="true"
    >
      {emoji}
    </span>
  )
}
