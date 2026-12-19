/**
 * Theme fonts are loaded on demand: only Prompt+Sarabun ship with the shell,
 * the decorative families (Mali/Sriracha/mono) are fetched when that theme is used.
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

export function ensureThemeFonts(themeId: string): void {
  const key = THEME_FONT[themeId]
  if (!key || loaded.has(key)) return
  const family = FAMILY_QUERY[key]
  if (!family) return
  loaded.add(key)
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`
  document.head.appendChild(link)
}
