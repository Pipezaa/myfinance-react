import { flushSync } from 'react-dom'

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> }
}

/**
 * Run a layout change inside a View Transition so elements with matching
 * `view-transition-name`s glide between their old and new positions.
 *
 * Falls back to an instant update when the API is missing, when the user asked
 * for reduced motion, or if the transition cannot start.
 */
export function withViewTransition(apply: () => void, scope?: 'theme' | 'widgets' | 'card'): Promise<void> {
  if (typeof document === 'undefined') {
    apply()
    return Promise.resolve()
  }

  const doc = document as DocumentWithViewTransition
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!doc.startViewTransition || reduced) {
    apply()
    return Promise.resolve()
  }

  const root = document.documentElement
  if (scope) root.dataset.vtScope = scope
  const cleanup = () => {
    if (scope) delete root.dataset.vtScope
  }

  try {
    const transition = doc.startViewTransition(() => flushSync(apply))
    const finished = transition.finished.catch(() => undefined)
    // Safety net: a throttled/background tab can keep `finished` pending, and we
    // must not leave `view-transition-name` on the page (it would split the next
    // theme crossfade into per-element transitions).
    const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 900))
    return Promise.race([finished, timeout]).finally(cleanup)
  } catch {
    cleanup()
    apply()
    return Promise.resolve()
  }
}
