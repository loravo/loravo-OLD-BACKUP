import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import DottedWorldMap from '../DottedWorldMap'
import MapHotspots from '../MapHotspots'
import SectionShell, { type SectionState } from './SectionShell'

const EASE_OUT_QUART: [number, number, number, number] = [0.22, 1, 0.36, 1]

/* Independent, scroll-decoupled reveal for the map + nodes layer. The section
   cross-fade snaps fast when the scroll settles, which made the map step
   (0 -> ~65% -> 100%). Instead we own the layer's opacity via an rAF tween:
   arrive faint, then a slow ease-OUT up to full AFTER the section settles, so
   the map deepens gradually on its own clock. The map's resting dimness lives
   in .opening-mapbg's own opacity, so "full" here = layer opacity 1.0. */
const ARRIVE_FADE_MS = 400 // quick settle to faint while scrolling in
const DEEPEN_MS = 2200 // slow, independent deepen once settled (~2s)
const FAINT_OPACITY = 0.28 // faintly visible on arrival

// Cubic ease-out — monotonic, decelerating, so the deepen never re-plateaus.
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)

type Props = {
  state: SectionState
  revealing: boolean
  interactive: boolean
  heroAnimating?: boolean
  introDone?: boolean
  loaderExiting?: boolean
}

export default function Section1Opening({
  state,
  revealing,
  interactive,
}: Props) {
  const shouldReveal = revealing
  const [activeNode, setActiveNode] = useState<number | null>(null)

  // Independent opacity tween for the map + nodes layer (see notes above).
  // Each state change starts a fresh tween from the *current* value over a
  // fixed duration, so the slow deepen runs to completion on its own clock —
  // it can't be cut short or jolted when the section transition lands.
  const mapLayerRef = useRef<HTMLDivElement>(null)
  const mapOpacityRef = useRef(0)
  const mapTweenRaf = useRef(0)
  useEffect(() => {
    // Leaving: hold the current value and let the section's own cross-fade
    // carry the map out, so it doesn't pop away faster than the text.
    if (state === 'outgoing') {
      cancelAnimationFrame(mapTweenRaf.current)
      return
    }

    let target: number
    let duration: number
    if (state === 'active') {
      target = 1 // settled — slow ease-out deepen to full
      duration = DEEPEN_MS
    } else if (state === 'incoming') {
      target = FAINT_OPACITY // arriving — quick settle to faint
      duration = ARRIVE_FADE_MS
    } else {
      target = 0 // inactive / off-screen — reset for the next arrival
      duration = 0
    }

    cancelAnimationFrame(mapTweenRaf.current)
    const from = mapOpacityRef.current
    if (duration <= 0 || from === target) {
      mapOpacityRef.current = target
      if (mapLayerRef.current) mapLayerRef.current.style.opacity = String(target)
      return
    }
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min((now - start) / duration, 1)
      const v = from + (target - from) * easeOutCubic(t)
      mapOpacityRef.current = v
      if (mapLayerRef.current) mapLayerRef.current.style.opacity = String(v)
      if (t < 1) mapTweenRaf.current = requestAnimationFrame(step)
    }
    mapTweenRaf.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(mapTweenRaf.current)
  }, [state])

  const reveal = (delay: number) => ({
    initial: { opacity: 0, y: 14 },
    animate: shouldReveal ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 },
    transition: { duration: 1.2, delay, ease: EASE_OUT_QUART },
  })

  return (
    <SectionShell
      state={state}
      revealing={revealing}
      interactive={interactive}
      className="opening"
    >
      <div
        className="opening-maplayer"
        ref={mapLayerRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
      >
        <div className="opening-mapbg" />
        <DottedWorldMap activeIndex={activeNode} />
      </div>
      <MapHotspots activeIndex={activeNode} onActivate={setActiveNode} />
      <div className="opening-left">
        <motion.p className="section-label" {...reveal(0.05)}>II — Opening</motion.p>
        <motion.h2 className="opening-statement" {...reveal(0.16)}>We have always watched.</motion.h2>
        <div className="tagline">
          <motion.p {...reveal(0.34)}>Global awareness.</motion.p>
          <motion.p {...reveal(0.46)}>Real-time intelligence.</motion.p>
          <motion.p {...reveal(0.58)}>Only what matters.</motion.p>
        </div>
      </div>
    </SectionShell>
  )
}
