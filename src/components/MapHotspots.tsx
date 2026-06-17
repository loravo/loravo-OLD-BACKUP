import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CITY_NODES } from './DottedWorldMap'

/* ============================================================
   Interactive hotspot overlay for the Opening map.

   - Sits inside .opening as a sibling of <DottedWorldMap />.
   - One transparent <button> per WIRED city node (currently only
     index 1 / London — Phase 2 mechanism proof).
   - Computes hotspot positions using the SAME cover-fit math as the
     canvas (and CSS background-size:cover on .opening-mapbg), so each
     button sits on top of its node and on top of the raster's bright
     glow at all viewport sizes.
   - Active state is owned by Section1Opening (lifted) and round-trips
     here via props so DottedWorldMap can render the active node red.
   - The card popup is portaled to #root to escape any ancestor
     stacking/overflow context.
   ============================================================ */

const MAP_IMG_SRC = '/images/world-map.jpg'

/* Accessible name for each node (index-aligned with CITY_NODES). */
const CITY_LABELS: ReadonlyArray<string> = [
  'NE US',
  'London',
  'East Asia',
  'São Paulo',
  'Sydney',
  'Western US',
]

type CardContent = { headline: string; detail: string }

/* Per-index card content. `null` = the node is not yet interactive
 * (renders no hotspot, no card). Phase 2 only wires index 1; the rest
 * land in a later phase once the mechanism is proven. */
const CITY_CARDS: ReadonlyArray<CardContent | null> = [
  {
    headline: 'New York',
    detail: 'Capital repositioning ahead of the open. Quietly.',
  },
  {
    headline: 'London',
    detail: 'Markets shifting overnight. You should see this.',
  },
  {
    headline: 'Tokyo',
    detail: 'Supply lines tightening before the announcement.',
  },
  {
    headline: 'São Paulo',
    detail: "Commodity flows turning. The desks haven't noticed yet.",
  },
  {
    headline: 'Sydney',
    detail: 'A policy signal, twelve hours before the wire.',
  },
  {
    headline: 'Singapore',
    detail: 'Shipping lanes clearing. Someone moved early.',
  },
]

type Props = {
  activeIndex: number | null
  onActivate: (index: number | null) => void
}

export default function MapHotspots({ activeIndex, onActivate }: Props) {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const imgSizeRef = useRef<{ w: number; h: number } | null>(null)
  const containerSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 })
  const [positions, setPositions] = useState<
    ReadonlyArray<{ x: number; y: number } | null>
  >(() => CITY_NODES.map(() => null))

  // Recompute screen positions from cover-fit math. Called on image load
  // and on container resize — NOT per-frame. Cities are anchored, not
  // animated, so a stale position is impossible between events.
  const recompute = () => {
    const img = imgSizeRef.current
    const c = containerSizeRef.current
    if (!img || c.w === 0 || c.h === 0) return
    const scale = Math.max(c.w / img.w, c.h / img.h)
    const offX = (c.w - img.w * scale) * 0.5
    const offY = (c.h - img.h * scale) * 0.5
    setPositions(
      CITY_NODES.map((n) => ({
        x: n.nx * img.w * scale + offX,
        y: n.ny * img.h * scale + offY,
      })),
    )
  }

  // Independent preload of /images/world-map.jpg purely for its natural
  // dimensions. The browser HTTP-caches the image (already requested by
  // .opening-mapbg's background and by DottedWorldMap), so this is free.
  // Keeps MapHotspots self-contained — no surgery on DottedWorldMap's
  // prop surface to expose imgW/imgH.
  useEffect(() => {
    let mounted = true
    const img = new Image()
    img.decoding = 'async'
    img.src = MAP_IMG_SRC
    img.onload = () => {
      if (!mounted) return
      imgSizeRef.current = { w: img.naturalWidth, h: img.naturalHeight }
      recompute()
    }
    return () => {
      mounted = false
    }
  }, [])

  // Track wrapper rect. The wrapper is inset:0 inside .opening, which is
  // a fixed-position section filling the viewport, so this rect doubles
  // as the on-screen origin for the portaled card (screen coords).
  useLayoutEffect(() => {
    const el = wrapperRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const rect = el.getBoundingClientRect()
      containerSizeRef.current = { w: rect.width, h: rect.height }
      recompute()
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const activeAnchor = activeIndex != null ? positions[activeIndex] : null
  const activeCard = activeIndex != null ? CITY_CARDS[activeIndex] : null

  return (
    <>
      <div ref={wrapperRef} className="opening-hotspots">
        {CITY_NODES.map((_, i) => {
          if (!CITY_CARDS[i]) return null
          const pos = positions[i]
          if (!pos) return null
          const isActive = i === activeIndex
          return (
            <button
              key={i}
              type="button"
              className="opening-hotspot"
              data-active={isActive ? 'true' : 'false'}
              style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
              aria-label={CITY_LABELS[i]}
              aria-pressed={isActive}
              onClick={() => onActivate(isActive ? null : i)}
            />
          )
        })}
      </div>
      {createPortal(
        <AnimatePresence>
          {activeIndex != null && activeCard && activeAnchor && (
            <CardPopup
              key={activeIndex}
              anchorX={activeAnchor.x}
              anchorY={activeAnchor.y}
              headline={activeCard.headline}
              detail={activeCard.detail}
              onClose={() => onActivate(null)}
            />
          )}
        </AnimatePresence>,
        document.getElementById('root') ?? document.body,
      )}
    </>
  )
}

type CardPopupProps = {
  anchorX: number
  anchorY: number
  headline: string
  detail: string
  onClose: () => void
}

function CardPopup({ anchorX, anchorY, headline, detail, onClose }: CardPopupProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<{
    left: number
    top: number
    transformOrigin: string
  } | null>(null)
  const reduceMotion = useReducedMotion() ?? false

  // Two-pass layout: first render is invisible at scale 0.85; we measure
  // with offsetWidth/Height (which ignore the framer-motion transform),
  // pick the side, clamp into the viewport, then set state. Second render
  // applies left/top + transform-origin and the spring animates in.
  useLayoutEffect(() => {
    const el = cardRef.current
    if (!el) return
    const cardW = el.offsetWidth
    const cardH = el.offsetHeight
    const vw = window.innerWidth
    const vh = window.innerHeight
    const GAP = 16

    // Default: card to the right of the node, vertically centred on it.
    let left = anchorX + GAP
    let top = anchorY - cardH / 2
    let placement: 'left' | 'right' = 'right'

    // Flip horizontally if it would overflow the right edge.
    if (left + cardW > vw - GAP) {
      left = anchorX - cardW - GAP
      placement = 'left'
    }
    // Final clamp into the viewport.
    left = Math.max(GAP, Math.min(left, vw - cardW - GAP))
    top = Math.max(GAP, Math.min(top, vh - cardH - GAP))

    // Origin points TOWARD the node so the card appears to grow out of it.
    setLayout({
      left,
      top,
      transformOrigin: placement === 'right' ? 'left center' : 'right center',
    })
  }, [anchorX, anchorY])

  // Close on Esc, on outside-click, and on the card's own X. The
  // mousedown handler skips clicks on .opening-hotspot — otherwise
  // tapping the active node would close here and immediately re-open
  // via the button's own click handler, causing a flicker.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const onDown = (e: MouseEvent) => {
      const target = e.target as Element | null
      if (cardRef.current?.contains(e.target as Node)) return
      if (target?.closest?.('.opening-hotspot')) return
      onClose()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [onClose])

  // Spring stiffness/damping per the Apple-popover brief (tasteful bounce).
  // Exit uses a duration so the close feels quick + decisive, not floppy.
  const enterTransition = reduceMotion
    ? { duration: 0.18, ease: [0, 0, 0.2, 1] as [number, number, number, number] }
    : { type: 'spring' as const, stiffness: 260, damping: 22 }
  const exitTransition = {
    duration: 0.16,
    ease: [0.4, 0, 1, 1] as [number, number, number, number],
  }

  const style: CSSProperties = layout
    ? {
        left: layout.left,
        top: layout.top,
        transformOrigin: layout.transformOrigin,
      }
    : { visibility: 'hidden', left: 0, top: 0 }

  return (
    <motion.div
      ref={cardRef}
      className="opening-card"
      role="dialog"
      aria-label={headline}
      style={style}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
      exit={
        reduceMotion
          ? { opacity: 0, transition: exitTransition }
          : { opacity: 0, scale: 0.92, transition: exitTransition }
      }
      transition={enterTransition}
    >
      <button
        type="button"
        className="opening-card-close"
        aria-label="Close"
        onClick={onClose}
      >
        ×
      </button>
      <div className="opening-card-image" aria-hidden="true" />
      <h3 className="opening-card-headline">{headline}</h3>
      <p className="opening-card-detail">{detail}</p>
    </motion.div>
  )
}
