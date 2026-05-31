import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import ParticleWordmark, { INTRO_TIMELINE } from './ParticleWordmark'

const OVERLAY_FADE_S = 0.45 // reduced-motion overlay cross-fade duration

type Props = {
  onComplete: () => void
  // Fires the instant the particle dissipate phase begins. Parent uses
  // this to start the hero/page reveal so its opacity is already rising
  // while the intro overlay is mid-cross-fade — no black gap.
  onExitStart?: () => void
  // Fires when the particle dissipate phase lands (also when the overlay
  // cross-fade lands, since both run concurrently for the same duration).
  // Used by parent to unlock scroll input + reveal the starfield.
  onDissolveStart?: () => void
}

export default function LoravoIntro({
  onComplete,
  onDissolveStart,
  onExitStart,
}: Props) {
  const [reducedMotion] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  // Drives the overlay's opacity 1 → 0 cross-fade. Flipped at
  // dissipate-start so it runs CONCURRENTLY with the particle dissipate
  // and the hero reveal — they cross over for a continuous hand-off.
  const [fadeOverlay, setFadeOverlay] = useState(false)

  useEffect(() => {
    if (reducedMotion) {
      // RM: hold static, then everything fires together and the overlay
      // cross-fades on the standard fallback duration.
      const t = window.setTimeout(() => {
        onExitStart?.()
        onDissolveStart?.()
        setFadeOverlay(true)
      }, INTRO_TIMELINE.RM_HOLD * 1000)
      return () => window.clearTimeout(t)
    }

    // Cross-fade fires in the LAST HERO_OVERLAP_S of dissipate, not at
    // dissipate-start — gives the full-screen warp clear runway to be
    // seen before the hero takes over. Overlay fade duration matches that
    // window so it lands on the same frame as dissipate-end.
    const crossFadeStartMs =
      (INTRO_TIMELINE.ASSEMBLE +
        INTRO_TIMELINE.EXPAND +
        INTRO_TIMELINE.DISSIPATE -
        INTRO_TIMELINE.HERO_OVERLAP_S) *
      1000
    const dissipateEndMs = INTRO_TIMELINE.TOTAL * 1000

    const t1 = window.setTimeout(() => {
      onExitStart?.()
      setFadeOverlay(true)
    }, crossFadeStartMs)

    const t2 = window.setTimeout(() => {
      onDissolveStart?.()
    }, dissipateEndMs)

    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [onExitStart, onDissolveStart, reducedMotion])

  // Overlay fade duration: HERO_OVERLAP_S in normal motion (so it lands
  // exactly on the dissipate-end frame); standard fallback under RM.
  const overlayFadeS = reducedMotion
    ? OVERLAY_FADE_S
    : INTRO_TIMELINE.HERO_OVERLAP_S

  return (
    <motion.div
      className="loravo-intro"
      initial={{ opacity: 1 }}
      animate={{ opacity: fadeOverlay ? 0 : 1 }}
      transition={
        fadeOverlay
          ? { duration: overlayFadeS, ease: [0.16, 1, 0.3, 1] }
          : { duration: 0 }
      }
      onAnimationComplete={() => {
        if (fadeOverlay) onComplete()
      }}
      aria-hidden="true"
    >
      <div className="loravo-intro-canvas-wrap">
        <ParticleWordmark />
      </div>
    </motion.div>
  )
}
