import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'

const HOLD_MS = 2900
const RM_TOTAL_MS = 300

type Props = {
  onComplete: () => void
  // Fires the instant the wordmark begins its exit (phase -> leaving).
  // Parent uses this to start the hero/page reveal so its opacity is already
  // rising while the loader bg is still solid — the hero then emerges as
  // the bg dissolves over it.
  onExitStart?: () => void
  // Fires the instant the wordmark exit lands and the background dissolve
  // begins — used by the parent to start the hero/starfield reveal so it
  // overlaps the dissolve instead of waiting for it to finish.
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

  const [phase, setPhase] = useState<'in' | 'leaving'>('in')

  // Reduced-motion: brisk, single-shot timer — no chaining needed at 300ms.
  // All signals fire together since RM skips the dissolve/overlap altogether.
  useEffect(() => {
    if (!reducedMotion) return
    const t = window.setTimeout(() => {
      onExitStart?.()
      onDissolveStart?.()
      onComplete()
    }, RM_TOTAL_MS)
    return () => window.clearTimeout(t)
  }, [onComplete, onDissolveStart, onExitStart, reducedMotion])

  // Non-RM: the ONLY timer is the hold -> leaving trigger. After that, both
  // the wordmark exit and the background dissolve start together but with
  // different built-in delays, so they overlap. Their onAnimationComplete
  // handlers chain onDissolveStart (wordmark lands at t=3.8s) and onComplete
  // (dissolve lands at t=4.4s) — no timer drift past the visible end.
  useEffect(() => {
    if (reducedMotion) return
    const t = window.setTimeout(() => {
      setPhase('leaving')
      onExitStart?.()
    }, HOLD_MS)
    return () => window.clearTimeout(t)
  }, [reducedMotion, onExitStart])

  const dotDelay = reducedMotion ? 0 : 0.3
  const dotFadeDur = reducedMotion ? 0.05 : 1.1
  const dotBreathDur = reducedMotion ? 0 : 0.55
  const wordDelay = reducedMotion ? 0.05 : 0.9
  const wordDur = reducedMotion ? 0.05 : 1.2
  const dissolveDur = reducedMotion ? 0.2 : 1.1
  // 0.4s delay so the bg dissolve starts during the LORAVO fade's last 0.5s.
  const dissolveDelay = reducedMotion ? 0 : 0.4
  const fadeOutDur = reducedMotion ? 0.05 : 0.9

  const isLeaving = phase === 'leaving'
  const easeOut: [number, number, number, number] = [0.16, 1, 0.3, 1]

  return (
    <motion.div
      className="loravo-intro"
      initial={{ opacity: 1 }}
      animate={{ opacity: isLeaving ? 0 : 1 }}
      transition={
        isLeaving
          ? { duration: dissolveDur, delay: dissolveDelay, ease: easeOut }
          : { duration: 0 }
      }
      onAnimationComplete={() => {
        if (isLeaving) onComplete()
      }}
      aria-hidden="true"
    >
      <motion.span
        className="loravo-intro-dot"
        initial={{ opacity: 0, scale: 1, y: 0, filter: 'blur(0px)' }}
        animate={
          !isLeaving
            ? {
                opacity: 1,
                scale: reducedMotion ? 1 : [1, 1.08, 1],
                y: 0,
                filter: 'blur(0px)',
              }
            : { opacity: 0, scale: 1, y: -8, filter: 'blur(5px)' }
        }
        transition={
          !isLeaving
            ? {
                opacity: { duration: dotFadeDur, delay: dotDelay, ease: 'easeOut' },
                scale: { duration: dotBreathDur, delay: dotDelay + 0.55, ease: 'easeInOut' },
              }
            : { duration: fadeOutDur, delay: 0.1, ease: easeOut }
        }
      />
      <motion.h1
        className="wordmark"
        initial={{
          opacity: 0,
          y: 12,
          filter: reducedMotion ? 'blur(0px)' : 'blur(8px)',
        }}
        animate={
          !isLeaving
            ? { opacity: 1, y: 0, filter: 'blur(0px)' }
            : { opacity: 0, y: -8, filter: 'blur(5px)' }
        }
        transition={
          !isLeaving
            ? { duration: wordDur, delay: wordDelay, ease: [0.22, 1, 0.36, 1] }
            : { duration: fadeOutDur, ease: easeOut }
        }
        onAnimationComplete={() => {
          // Wordmark exit just landed — kick off the parent's hero/starfield
          // reveal. The bg dissolve has already been running for ~0.5s; the
          // hero will overlap its remaining ~0.6s.
          if (isLeaving) onDissolveStart?.()
        }}
      >
        LORAVO
      </motion.h1>
    </motion.div>
  )
}
