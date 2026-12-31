'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { VISUAL_THEMES, VISUAL_THEME_IDS } from '@/lib/themes'
import { ensureFont, ensureThemeFonts, fontChoice, isFontId } from '@/lib/fonts'
import { withViewTransition } from '@/lib/viewTransition'

type ThemeMode = 'light' | 'dark' | 'system'

/** Crossfade theme changes with the View Transitions API when available. */
function transitionTheme(apply: () => void) {
  void withViewTransition(apply, 'theme')
}

interface ThemeContextType {
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
  resolvedTheme: 'light' | 'dark'
  visualTheme: string
  setVisualTheme: (theme: string) => void
  /** Font chosen independently from the theme (`theme` = follow it). */
  fontId: string
  setFontFamily: (font: string) => void
  /** User-uploaded background image (data URL); overrides theme artwork */
  customBackground: string | null
  setCustomBackground: (background: string | null) => void
  clearCustomBackground: () => void
  /** Subtle per-theme ambient decoration behind the app (petals, bubbles, ...). */
  ambientEffects: boolean
  setAmbientEffects: (enabled: boolean) => void
  /** Optional custom accent hex overriding the theme's primary blue/indigo/purple. */
  accentColor: string | null
  setAccentColor: (color: string | null) => void
  /** Last 4 visual themes the user picked (most recent first). */
  recentThemes: string[]
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

const MODE_KEY = 'theme'
const VISUAL_KEY = 'myfin_visual_theme'
const FONT_KEY = 'myfin_font_family'
const CUSTOM_BG_KEY = 'myfin_custom_background'
const AMBIENT_KEY = 'myfin_ambient_effects'
const ACCENT_KEY = 'myfin_accent_color'
const RECENT_THEMES_KEY = 'myfin_recent_themes'
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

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

  const [fontId, setFontIdState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(FONT_KEY)
      if (stored && isFontId(stored)) return stored
    }
    return 'theme'
  })

  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light')
  const [ambientEffects, setAmbientEffectsState] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        return localStorage.getItem(AMBIENT_KEY) !== 'off'
      } catch {
        return true
      }
    }
    return true
  })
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
  const [accentColor, setAccentColorState] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null
    try {
      const stored = localStorage.getItem(ACCENT_KEY)
      return stored && HEX_COLOR.test(stored) ? stored : null
    } catch {
      return null
    }
  })
  const [recentThemes, setRecentThemes] = useState<string[]>(() => {
    if (typeof window === 'undefined') return []
    try {
      const parsed = JSON.parse(localStorage.getItem(RECENT_THEMES_KEY) ?? '[]')
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => VISUAL_THEME_IDS.includes(id)).slice(0, 4)
        : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    const root = document.documentElement
    if (!accentColor) {
      root.style.removeProperty('--color-ios-blue')
      root.style.removeProperty('--color-ios-indigo')
      root.style.removeProperty('--color-ios-purple')
      return
    }
    root.style.setProperty('--color-ios-blue', accentColor)
    root.style.setProperty('--color-ios-indigo', `color-mix(in srgb, ${accentColor} 72%, #5e5ce6)`)
    root.style.setProperty('--color-ios-purple', `color-mix(in srgb, ${accentColor} 58%, #af52de)`)
  }, [accentColor])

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

  // Font is independent from the theme: an inline `--font-sans` wins over the
  // theme's `:root[data-theme]` token; `theme` removes it so the theme applies.
  useEffect(() => {
    const root = document.documentElement
    const choice = fontChoice(fontId)
    if (fontId !== 'theme' && choice?.stack) {
      ensureFont(fontId)
      root.style.setProperty('--font-sans', choice.stack)
    } else {
      root.style.removeProperty('--font-sans')
    }
  }, [fontId])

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
    setRecentThemes((prev) => {
      const next = [safe, ...prev.filter((id) => id !== safe)].slice(0, 4)
      try {
        localStorage.setItem(RECENT_THEMES_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }

  const setAccentColor = (color: string | null) => {
    const safe = color && HEX_COLOR.test(color) ? color : null
    setAccentColorState(safe)
    try {
      if (safe) localStorage.setItem(ACCENT_KEY, safe)
      else localStorage.removeItem(ACCENT_KEY)
    } catch {
      /* ignore */
    }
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

  const setAmbientEffects = (enabled: boolean) => {
    setAmbientEffectsState(enabled)
    try {
      localStorage.setItem(AMBIENT_KEY, enabled ? 'on' : 'off')
    } catch {
      /* ignore */
    }
  }

  const setFontFamily = (next: string) => {
    const safe = isFontId(next) ? next : 'theme'
    setFontIdState(safe)
    try {
      localStorage.setItem(FONT_KEY, safe)
    } catch {
      /* ignore */
    }
    // Apply immediately (don't wait for the effect): the button always produces a
    // visible change even if a later render is pending.
    const choice = fontChoice(safe)
    const root = document.documentElement
    if (safe !== 'theme' && choice?.stack) {
      ensureFont(safe)
      root.style.setProperty('--font-sans', choice.stack)
    } else {
      root.style.removeProperty('--font-sans')
    }
  }

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        resolvedTheme,
        visualTheme,
        setVisualTheme,
        fontId,
        setFontFamily,
        customBackground,
        setCustomBackground,
        clearCustomBackground,
        ambientEffects,
        setAmbientEffects,
        accentColor,
        setAccentColor,
        recentThemes,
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
