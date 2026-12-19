import { useEffect, useRef } from 'react'
import { motionProgress } from '../lib/homeMotion'

export function useHomeMotion() {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const page = root.current
    if (!page || !window.matchMedia) return
    const hero = page.querySelector<HTMLElement>('.heroFrame')
    const portraits = page.querySelector<HTMLElement>('.departments')
    const header = document.querySelector('header')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const update = () => {
      frame = 0
      const height = window.innerHeight
      const banner = hero?.getBoundingClientRect()
      const strip = portraits?.getBoundingClientRect()
      const scroll = window.scrollY
      const total = document.documentElement.scrollHeight - height
      const drift = reduced.matches || !banner ? 0 : motionProgress(scroll, banner.height)
      const position =
        reduced.matches || !strip ? 0.5 : motionProgress(height - strip.top, height + strip.height)
      if (banner && banner.bottom >= -height) hero?.style.setProperty('--drift', drift.toFixed(4))
      portraits?.style.setProperty('--portrait', (position - 0.5).toFixed(4))
      header?.style.setProperty('--progress', motionProgress(scroll, total).toFixed(4))
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
    observer?.observe(page)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    reduced.addEventListener?.('change', schedule)
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      reduced.removeEventListener?.('change', schedule)
      header?.style.removeProperty('--progress')
    }
  }, [])
  return root
}
