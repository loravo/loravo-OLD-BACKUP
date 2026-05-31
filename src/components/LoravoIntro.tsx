import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import ParticleWordmark, { INTRO_TIMELINE } from './ParticleWordmark'

const OVERLAY_FADE_S = 0.45 // reduced-motion overlay cross-fade duration

type Props = {
  onComplete: () => void
  // Fires the instant the particle dissipate begins. Parent uses this to
  // start the hero/page reveal so its opacity is already rising while the
  // intro overlay is mid-cross-fade — no black gap.
  onExitStart?: () => void
  // Fires when the particle dissipate phase lands (also when the overlay
  // cross-fade lands, since both run concurrently for the same duration).
  // Parent uses this to flip introDone — which unlocks the TopNav reveal
  // and the wheel/keyboard/touch input gating.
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

  // Drives the overlay's opacity 1 → 0 cross-fade. Flipped at the start of
  // the cross-fade window (last HERO_OVERLAP_S of dissipate) so the overlay
  // fades out concurrently with the hero fading in.
  const [fadeOverlay, setFadeOverlay] = useState(false)

  // Latest-callback refs so the timer-scheduling effect below doesn't
  // depend on callback identity. The parent (App) passes inline arrows
  // like `() => setIntroDone(true)` — those are a new function on every
  // re-render. If they were in the effect's dep list, the parent's state
  // change at onExitStart (sets loaderExiting=true) would re-render App,
  // pass new callback identities, tear down our setTimeouts, and the
  // dissipate-end timer (which fires onDissolveStart) would never get to
  // run — introDone would never flip, the TopNav would stay hidden, and
  // wheel/keyboard input would stay locked.
  const exitStartRef = useRef(onExitStart)
  const dissolveStartRef = useRef(onDissolveStart)

  // Keep the refs synced to the latest props each render. This is the
  // standard "latest ref" pattern; the assignment effect runs on every
  // render without re-running the timer effect.
  useEffect(() => {
    exitStartRef.current = onExitStart
    dissolveStartRef.current = onDissolveStart
  })

  useEffect(() => {
    if (reducedMotion) {
      // RM: hold static, then everything fires together and the overlay
      // cross-fades on the standard fallback duration.
      const t = window.setTimeout(() => {
        exitStartRef.current?.()
        dissolveStartRef.current?.()
        setFadeOverlay(true)
      }, INTRO_TIMELINE.RM_HOLD * 1000)
      return () => window.clearTimeout(t)
    }

    // The cross-fade window is the LAST HERO_OVERLAP_S of dissipate. The
    // overlay fade duration matches HERO_OVERLAP_S so it lands exactly on
    // the dissipate-end frame — same moment as onDissolveStart.
    const crossFadeStartMs =
      (INTRO_TIMELINE.ASSEMBLE +
        INTRO_TIMELINE.EXPAND +
        INTRO_TIMELINE.DISSIPATE -
        INTRO_TIMELINE.HERO_OVERLAP_S) *
      1000
    const dissipateEndMs = INTRO_TIMELINE.TOTAL * 1000

    const t1 = window.setTimeout(() => {
      exitStartRef.current?.()
      setFadeOverlay(true)
    }, crossFadeStartMs)

    const t2 = window.setTimeout(() => {
      dissolveStartRef.current?.()
    }, dissipateEndMs)

    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
    // ↓ ONLY reducedMotion as dep — reading callbacks via refs above.
  }, [reducedMotion])

  // Overlay fade duration: HERO_OVERLAP_S in normal motion (lands on the
  // dissipate-end frame); standard fallback under RM.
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
        if (fadeOverlay) {
          // Safety net: also fire onDissolveStart here in case the
          // dissipate-end timer was torn down by a parent re-render.
          // setIntroDone(true) is idempotent, and React 18 batches this
          // with onComplete so the TopNav reveal (introDone flips) and
          // the unmount (loaderMounted flips) happen in the same pass.
          dissolveStartRef.current?.()
          onComplete()
        }
      }}
      aria-hidden="true"
    >
      <div className="loravo-intro-canvas-wrap">
        <ParticleWordmark />
      </div>
    </motion.div>
  )
}
