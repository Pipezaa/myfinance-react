import type { CSSProperties } from 'react'
import { useTheme } from '@/providers/ThemeProvider'

const AMBIENT_THEMES = new Set(['sakura', 'ocean', 'sky', 'forest', 'matrix', 'neon'])

/**
 * Optional per-theme ambient decoration behind the app (petals, bubbles, clouds,
 * leaves, matrix rain, neon motes). Purely transform/opacity; hidden for reduced motion.
 */
export function ThemeAmbience() {
  const { visualTheme, ambientEffects } = useTheme()
  if (!ambientEffects || !AMBIENT_THEMES.has(visualTheme)) return null

  const count = visualTheme === 'matrix' ? 14 : 10
  return (
    <div className="theme-ambience" data-kind={visualTheme} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => {
        const seed = index * 37.7
        const left = (seed * 7.3) % 100
        const size = 6 + ((index * 13) % 9)
        const duration = 9 + ((index * 7) % 12)
        const delay = -((index * 3.1) % duration)
        const drift = -24 + ((index * 19) % 48)
        const top = (index * 23 + 7) % 88
        const style = {
          '--x': `${left}%`,
          '--y': `${top}%`,
          '--size': `${size}px`,
          '--dur': `${duration}s`,
          '--delay': `${delay}s`,
          '--drift': `${drift}px`,
        } as CSSProperties
        return <i key={index} style={style} />
      })}
    </div>
  )
}
