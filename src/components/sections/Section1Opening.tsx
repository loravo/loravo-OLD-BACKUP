import { lazy, Suspense } from 'react'
import { motion } from 'framer-motion'
import SectionShell, { type SectionState } from './SectionShell'

const WireframeGlobe = lazy(() => import('../WireframeGlobe'))

const EASE_OUT_QUART: [number, number, number, number] = [0.22, 1, 0.36, 1]

type Props = {
  state: SectionState
  revealing: boolean
  interactive: boolean
  heroAnimating: boolean
  introDone: boolean
  loaderExiting: boolean
}

export default function Section1Opening({
  state,
  revealing,
  interactive,
  heroAnimating,
  introDone,
  loaderExiting,
}: Props) {
  // Reveal starts as soon as the loader BEGINS its exit (t=2.9s), not when
  // the loader is fully gone — the hero's opacity ramps while the loader bg
  // still covers it, so when the bg dissolves the hero emerges through the
  // fade with no empty-black frame between them.
  const shouldReveal = loaderExiting || introDone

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
      <div className="opening-left">
        <motion.p className="section-label" {...reveal(0)}>
          I &mdash; Opening
        </motion.p>
        <motion.h1 className="wordmark" {...reveal(0.10)}>
          LORAVO
        </motion.h1>
        <div className="tagline">
          <motion.p {...reveal(0.25)}>Global awareness.</motion.p>
          <motion.p {...reveal(0.40)}>Real-time intelligence.</motion.p>
          <motion.p {...reveal(0.55)}>Only what matters.</motion.p>
        </div>
      </div>
      <div className="opening-right" aria-hidden="true">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={shouldReveal ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
          transition={{ duration: 1.4, delay: 0, ease: EASE_OUT_QUART }}
          style={{ width: '100%', height: '100%' }}
        >
          <Suspense fallback={null}>
            <WireframeGlobe animating={heroAnimating} />
          </Suspense>
        </motion.div>
      </div>
    </SectionShell>
  )
}
