import Link from 'next/link'
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react'
import { LuChevronRight } from 'react-icons/lu'
import { productPhotos } from '../lib/cardPhotos'
import { moveIndex } from '../lib/homeMotion'
import type { Offer, Variant } from '../lib/shop'

type Props = {
  offer: Offer
  variant: Variant
  arrival?: boolean
  href?: string
  onOpen?: () => void
  actions: ReactNode
  children: ReactNode
}

export function ProductCard({ offer, variant, arrival, href, onOpen, actions, children }: Props) {
  const [failed, setFailed] = useState<string[]>([])
  const images = productPhotos(offer, variant).filter((src) => !failed.includes(src))
  const [target, request] = useState('')
  const [loaded, display] = useState<string[]>([])
  const [playing, play] = useState(false)
  const cover = images[0] || '/placeholder.svg'
  const index = Math.max(0, images.indexOf(target))
  const visible = index ? loaded.find((src) => images.includes(src)) || cover : cover
  const active = Math.max(0, images.indexOf(visible))
  const multiple = images.length > 1
  const next = images[active + 1]

  // Hold the current view until its replacement has loaded. Preview each extra view once.
  useEffect(() => {
    if (!playing || !next || active !== index) return
    const timer = window.setTimeout(() => request(next), 2200)
    return () => window.clearTimeout(timer)
  }, [playing, next, active, index])

  function step(direction: number) {
    play(false)
    const url = images[moveIndex(index, direction, images.length)]
    request(url)
    if (url === cover) display([])
    else if (loaded.includes(url)) display([url, visible])
  }

  function keys(e: KeyboardEvent) {
    if (!multiple || e.altKey || e.metaKey || e.ctrlKey) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      step(e.key === 'ArrowLeft' ? -1 : 1)
    }
    if (e.key === 'Escape') reset()
  }

  function reset() {
    play(false)
    request('')
    display([])
  }

  return (
    <article
      onPointerEnter={(event) => {
        if (
          !multiple ||
          event.pointerType === 'touch' ||
          (event.target instanceof Element && event.target.closest('button'))
        )
          return
        request(images[1])
        play(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'touch') reset()
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) reset()
      }}
    >
      <div className={arrival ? 'arrivalPhoto' : 'photo'}>
        <Link
          className="cardGallery"
          href={href || '/product/' + offer.id}
          aria-label={offer.name}
          onClick={onOpen}
          onKeyDown={keys}
        >
          {[...new Set([cover, ...loaded, images[index]])].map(
            (src) =>
              src && (
                <img
                  key={src}
                  src={src}
                  loading={src === cover ? 'lazy' : 'eager'}
                  alt={src === cover ? offer.name : ''}
                  data-landscape={
                    ['/studio/edit-objects.webp', '/studio/edit-linen.webp', '/studio/editorial.webp'].includes(
                      src,
                    ) || undefined
                  }
                  className={src === visible ? 'isShowing' : ''}
                  onLoad={() => {
                    if (src === target) display([src, visible])
                  }}
                  onError={() => {
                    if (src === '/placeholder.svg') return
                    setFailed((prev) => [...prev, src])
                    if (src === target) {
                      const fallback = images[index + 1] || visible
                      request(fallback)
                      if (fallback === visible) play(false)
                    }
                  }}
                />
              ),
          )}
        </Link>
        {multiple && (
          <button
            type="button"
            className="cardAdvance"
            aria-label={'Next photo of ' + offer.name + ', showing ' + (active + 1) + ' of ' + images.length}
            onClick={() => step(1)}
            onKeyDown={keys}
            onPointerEnter={() => play(false)}
          >
            <span aria-hidden>
              {active + 1} / {images.length} <LuChevronRight />
            </span>
          </button>
        )}
        {actions}
      </div>
      {children}
    </article>
  )
}
