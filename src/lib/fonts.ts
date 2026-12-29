/**
 * Font loading + the user-facing font list.
 *
 * The app shell ships Prompt+Sarabun; decorative families are fetched on demand
 * (either because the active theme asks for one, or because the user picked it
 * in Settings → รูปลักษณ์ → แบบอักษร).
 */
const FAMILY_QUERY: Record<string, string> = {
  mali: 'Mali:wght@400;500;600;700',
  sriracha: 'Sriracha',
  mono: 'Source+Code+Pro:wght@400;500;600',
}

const THEME_FONT: Record<string, string> = {
  sakura: 'mali',
  sky: 'mali',
  pastel: 'mali',
  vintage: 'sriracha',
  forest: 'sriracha',
  matrix: 'mono',
}

const loaded = new Set<string>()

function loadFamily(key: string, family: string): void {
  if (loaded.has(key)) return
  loaded.add(key)
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`
  document.head.appendChild(link)
}

export function ensureThemeFonts(themeId: string): void {
  const key = THEME_FONT[themeId]
  if (!key) return
  const family = FAMILY_QUERY[key]
  if (!family) return
  loadFamily(key, family)
}

export interface FontChoice {
  id: string
  label: string
  /** CSS stack applied to --font-sans. Empty = follow the visual theme. */
  stack: string
  /** Google Fonts family query, loaded on demand. */
  google?: string
}

/**
 * Font is a separate setting from the visual theme: `theme` follows the theme's
 * typography, everything else overrides `--font-sans` app-wide.
 */
export const FONT_CHOICES: FontChoice[] = [
  { id: 'theme', label: 'ตามธีม', stack: '' },
  { id: 'sarabun', label: 'Sarabun', stack: '"Sarabun", system-ui, -apple-system, sans-serif' },
  { id: 'prompt', label: 'Prompt', stack: '"Prompt", "Sarabun", system-ui, sans-serif' },
  {
    id: 'mali',
    label: 'Mali',
    stack: '"Mali", "Sarabun", system-ui, sans-serif',
    google: FAMILY_QUERY.mali,
  },
  {
    id: 'sriracha',
    label: 'Sriracha',
    stack: '"Sriracha", "Sarabun", cursive',
    google: FAMILY_QUERY.sriracha,
  },
  {
    id: 'source-code',
    label: 'Source Code Pro',
    stack: '"Source Code Pro", ui-monospace, SFMono-Regular, monospace',
    google: FAMILY_QUERY.mono,
  },
]

const FONT_IDS = new Set(FONT_CHOICES.map((choice) => choice.id))

export function isFontId(id: string | null | undefined): boolean {
  return Boolean(id && FONT_IDS.has(id))
}

export function fontChoice(id: string): FontChoice | undefined {
  return FONT_CHOICES.find((choice) => choice.id === id)
}

/** Load the web font for a user-selected family (no-op for already-shipped ones). */
export function ensureFont(id: string): void {
  const choice = fontChoice(id)
  if (!choice?.google) return
  loadFamily(`choice-${choice.id}`, choice.google)
}
