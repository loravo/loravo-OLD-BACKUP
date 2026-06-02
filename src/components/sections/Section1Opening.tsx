import { motion } from 'framer-motion'
import SectionShell, { type SectionState } from './SectionShell'

const EASE_OUT_QUART: [number, number, number, number] = [0.22, 1, 0.36, 1]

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
          II &mdash; Opening
        </motion.p>
        <div className="tagline">
          <motion.p {...reveal(0.20)}>Global awareness.</motion.p>
          <motion.p {...reveal(0.35)}>Real-time intelligence.</motion.p>
          <motion.p {...reveal(0.50)}>Only what matters.</motion.p>
        </div>
      </div>
      <div className="opening-right" aria-hidden="true">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={shouldReveal ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
          transition={{ duration: 1.4, delay: 0, ease: EASE_OUT_QUART }}
          style={{ width: '100%', height: '100%' }}
        >
          <video className="opening-right-video" src="/videos/earth-rotating.mp4" autoPlay muted loop playsInline />
        </motion.div>
      </div>
    </SectionShell>
  )
}
