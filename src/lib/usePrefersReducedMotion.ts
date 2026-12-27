import { useEffect, useState } from 'react'

/**
 * Tracks the OS "reduce motion" setting for code that animates through JS
 * (Recharts, count-ups). CSS animations are handled by the media query in
 * `src/index.css`.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(query.matches)
    const onChange = () => setReduced(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  return reduced
}
