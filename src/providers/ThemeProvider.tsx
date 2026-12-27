'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { VISUAL_THEMES, VISUAL_THEME_IDS } from '@/lib/themes'
import { ensureThemeFonts } from '@/lib/fonts'

type ThemeMode = 'light' | 'dark' | 'system'

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> }
}

/** Crossfade theme changes with the View Transitions API when available. */
function transitionTheme(apply: () => void) {
  if (typeof document === 'undefined') {
    apply()
    return
  }
  const doc = document as DocumentWithViewTransition
  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!doc.startViewTransition || reduced) {
    apply()
    return
  }
  try {
    doc.startViewTransition(() => flushSync(apply))
  } catch {
    apply()
  }
}

interface ThemeContextType {
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
  resolvedTheme: 'light' | 'dark'
  visualTheme: string
  setVisualTheme: (theme: string) => void
  /** User-uploaded background image (data URL); overrides theme artwork */
  customBackground: string | null
  setCustomBackground: (background: string | null) => void
  clearCustomBackground: () => void
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

const MODE_KEY = 'theme'
const VISUAL_KEY = 'myfin_visual_theme'
const CUSTOM_BG_KEY = 'myfin_custom_background'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem(MODE_KEY) as ThemeMode) || 'system'
    }
    return 'system'
  })

  const [visualTheme, setVisualThemeState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(VISUAL_KEY)
      if (stored && VISUAL_THEME_IDS.includes(stored)) return stored
    }
    return 'ios'
  })

  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light')
  const [customBackground, setCustomBackgroundState] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        return localStorage.getItem(CUSTOM_BG_KEY)
      } catch {
        return null
      }
    }
    return null
  })

  useEffect(() => {
    const applyTheme = (mode: ThemeMode) => {
      const root = window.document.documentElement
      if (mode === 'system') {
        const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
        root.classList.toggle('dark', systemTheme === 'dark')
        setResolvedTheme(systemTheme)
      } else {
        root.classList.toggle('dark', mode === 'dark')
        setResolvedTheme(mode)
      }
    }

    applyTheme(theme)

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (e: MediaQueryListEvent) => {
      if (theme === 'system') {
        const systemTheme = e.matches ? 'dark' : 'light'
        document.documentElement.classList.toggle('dark', e.matches)
        setResolvedTheme(systemTheme)
      }
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [theme])

  const applyVisualDom = (
    themeId: string,
    mode: 'light' | 'dark',
    background: string | null
  ) => {
    const root = document.documentElement
    const meta = VISUAL_THEMES.find((item) => item.id === themeId)
    root.dataset.theme = themeId

    const artwork = background || meta?.bg
    if (artwork) {
      // Artwork background (custom upload takes precedence), with a readability veil.
      const useDarkVeil = mode === 'dark' || Boolean(meta?.dark)
      const veil = useDarkVeil
        ? 'linear-gradient(rgba(0,0,0,0.42), rgba(0,0,0,0.42)), '
        : 'linear-gradient(rgba(255,255,255,0.08), rgba(255,255,255,0.08)), '
      const fallback = meta?.thumb ? `, ${meta.thumb}` : ''
      root.style.setProperty('--theme-bg-image', `${veil}url("${artwork}")${fallback}`)
    } else {
      // No artwork: restore the theme's CSS gradient fallback.
      root.style.removeProperty('--theme-bg-image')
    }
  }

  useEffect(() => {
    const root = document.documentElement
    const meta = VISUAL_THEMES.find((item) => item.id === visualTheme)
    root.dataset.theme = visualTheme
    ensureThemeFonts(visualTheme)

    const artwork = customBackground || meta?.bg
    if (artwork) {
      // Artwork background (custom upload takes precedence), with a readability veil.
      const useDarkVeil = resolvedTheme === 'dark' || Boolean(meta?.dark)
      const veil = useDarkVeil
        ? 'linear-gradient(rgba(0,0,0,0.42), rgba(0,0,0,0.42)), '
        : 'linear-gradient(rgba(255,255,255,0.08), rgba(255,255,255,0.08)), '
      const fallback = meta?.thumb ? `, ${meta.thumb}` : ''
      root.style.setProperty('--theme-bg-image', `${veil}url("${artwork}")${fallback}`)
    } else {
      // No artwork: restore the theme's CSS gradient fallback.
      root.style.removeProperty('--theme-bg-image')
    }

    // Keep the mobile status bar / browser chrome in sync with the active theme.
    const background = getComputedStyle(root).getPropertyValue('--color-ios-bg-primary').trim()
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', background || (resolvedTheme === 'dark' ? '#000000' : '#ffffff'))
  }, [visualTheme, resolvedTheme, customBackground])

  const setTheme = (newTheme: ThemeMode) => {
    transitionTheme(() => {
      const nextResolved =
        newTheme === 'system'
          ? window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light'
          : newTheme
      document.documentElement.classList.toggle('dark', nextResolved === 'dark')
      setResolvedTheme(nextResolved)
      setThemeState(newTheme)
      localStorage.setItem(MODE_KEY, newTheme)
      applyVisualDom(visualTheme, nextResolved, customBackground)
    })
  }

  const setVisualTheme = (nextTheme: string) => {
    const safe = VISUAL_THEME_IDS.includes(nextTheme) ? nextTheme : 'ios'
    transitionTheme(() => {
      setVisualThemeState(safe)
      localStorage.setItem(VISUAL_KEY, safe)
      applyVisualDom(safe, resolvedTheme, customBackground)
    })
  }

  const setCustomBackground = (background: string | null) => {
    transitionTheme(() => {
      setCustomBackgroundState(background)
      try {
        if (background) localStorage.setItem(CUSTOM_BG_KEY, background)
        else localStorage.removeItem(CUSTOM_BG_KEY)
      } catch {
        /* Storage may be full — the background still applies for this session. */
      }
      applyVisualDom(visualTheme, resolvedTheme, background)
    })
  }

  const clearCustomBackground = () => setCustomBackground(null)

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        resolvedTheme,
        visualTheme,
        setVisualTheme,
        customBackground,
        setCustomBackground,
        clearCustomBackground,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return context
}
