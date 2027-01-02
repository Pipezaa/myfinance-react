export interface VisualTheme {
  id: string
  name: string
  thumb: string
  /** Optional original artwork background (fallback = CSS gradient thumb) */
  bg?: string
  dark?: boolean
}

export const VISUAL_THEMES: VisualTheme[] = [
  { id: 'ios', name: 'iOS', thumb: 'linear-gradient(135deg,#f5f5f7 0%,#dbeafe 55%,#007aff 100%)' },
  { id: 'ocean', name: 'Ocean', thumb: 'linear-gradient(135deg,#0abab5 0%,#0a4d68 100%)' },
  {
    id: 'vintage',
    name: 'Vintage',
    thumb: 'linear-gradient(135deg,#f6d79c 0%,#cd853f 100%)',
    bg: 'https://lh3.googleusercontent.com/d/15c9SZSKNc0QY6TJ5LoC19IbacOmkDdlW',
  },
  {
    id: 'minimal',
    name: 'Minimal',
    thumb: 'linear-gradient(135deg,#ffffff 0%,#d4d4d8 60%,#52525b 100%)',
    bg: 'https://wallpapercave.com/wp/wp16284656.webp',
  },
  {
    id: 'sakura',
    name: 'Sakura',
    thumb: 'linear-gradient(135deg,#ffeaf4 0%,#ffb6c1 60%,#ff8fab 100%)',
    bg: 'https://lh3.googleusercontent.com/d/1SDI9o5QC0jQ5N-iAjOktMxzQgc0nV2CZ',
  },
  {
    id: 'sky',
    name: 'Sky',
    thumb: 'linear-gradient(135deg,#bbd7f8 0%,#7cc4f8 55%,#0fbcf9 100%)',
    bg: 'https://wallpapercave.com/wp/wp16407535.webp',
  },
  {
    id: 'forest',
    name: 'Forest',
    thumb: 'linear-gradient(135deg,#f4f7f5 0%,#9cc5a8 55%,#4a7c59 100%)',
    bg: 'https://lh3.googleusercontent.com/d/1BQeLOUvTgydAf2su92G5UJ3uJ9BzUNIW',
  },
  {
    id: 'luxury',
    name: 'Luxury',
    thumb: 'linear-gradient(135deg,#1a1c23 0%,#3a3426 60%,#d4af37 100%)',
    bg: 'https://lh3.googleusercontent.com/d/1Kpju0UsQXeyuZonYGtvbfATotDcb6JsW',
    dark: true,
  },
  {
    id: 'wood',
    name: 'Timber',
    thumb: 'linear-gradient(135deg,#6b4a33 0%,#3d2b1f 60%,#a67c52 100%)',
    bg: 'https://lh3.googleusercontent.com/d/1KKm0CuQ17ZlLejJKqr2ZMdR1mYh01pnK',
    dark: true,
  },
  {
    id: 'matrix',
    name: 'Matrix',
    thumb: 'linear-gradient(135deg,#000000 0%,#003b0f 60%,#00ff00 100%)',
    bg: 'https://wallpapercave.com/wp/wp3210893.jpg',
    dark: true,
  },
  {
    id: 'cosmic',
    name: 'Cosmic',
    thumb: 'linear-gradient(135deg,#0f0c29 0%,#302b63 50%,#543d8f 100%)',
    bg: 'https://lh3.googleusercontent.com/d/13VuX6mWbKcQcbo7KXlM9PX_cv26c-QUh',
    dark: true,
  },
  {
    id: 'aurora',
    name: 'Aurora',
    thumb: 'linear-gradient(135deg,#07111f 0%,#123047 45%,#3b2a6b 100%)',
    dark: true,
  },
  {
    id: 'sand',
    name: 'Sand',
    thumb: 'linear-gradient(135deg,#faf5ec 0%,#e8d7c0 55%,#b08968 100%)',
  },
  {
    id: 'neon',
    name: 'Neon',
    thumb: 'linear-gradient(135deg,#0a0618 0%,#2a0f4a 55%,#d946ef 100%)',
    dark: true,
  },
  { id: 'pastel', name: 'Pastel', thumb: 'linear-gradient(135deg,#ffeaf4 0%,#f3ecff 40%,#e6f7ff 100%)' },
  { id: 'midnight', name: 'Midnight', thumb: 'linear-gradient(135deg,#10163a 0%,#2a2260 45%,#543d8f 100%)', dark: true },
  // Ocean-slate architectural glass: deep slate navy + cyan/teal glow + warm ember wash.
  {
    id: 'tide',
    name: 'Tide Glass',
    thumb: 'linear-gradient(135deg,#0a1420 0%,#102335 45%,#2bb8d0 78%,#ff9f6b 100%)',
    dark: true,
  },
  // Soft-UI pair: dual (light/dark) shadows — no glass blur, same surface colour as the page.
  {
    id: 'neumorph',
    name: 'Neumorph',
    thumb: 'linear-gradient(135deg,#eef1fa 0%,#dfe4f2 55%,#5a50e6 100%)',
  },
  // Puffy 3D cards: outer drop shadow + inset highlight + inset shade, rounded corners.
  {
    id: 'clay',
    name: 'Clay',
    thumb: 'linear-gradient(135deg,#f4f5ff 0%,#c9b8ff 45%,#ffb199 100%)',
  },
]

export const VISUAL_THEME_IDS = VISUAL_THEMES.map((theme) => theme.id)

export type VisualThemeGroup = 'light' | 'photo' | 'dark'

export const VISUAL_THEME_GROUPS: Array<{ id: VisualThemeGroup; label: string }> = [
  { id: 'light', label: 'สว่าง' },
  { id: 'photo', label: 'ภาพพื้นหลัง' },
  { id: 'dark', label: 'มืด' },
]

export function visualThemeGroup(theme: VisualTheme): VisualThemeGroup {
  if (theme.dark) return 'dark'
  return theme.bg ? 'photo' : 'light'
}

export function visualThemeBackground(theme: VisualTheme): string {
  return theme.bg ? `url("${theme.bg}"), ${theme.thumb}` : theme.thumb
}
