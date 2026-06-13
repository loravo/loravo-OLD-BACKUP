import { motion } from 'framer-motion'
import DottedWorldMap from '../DottedWorldMap'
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
      <div className="opening-mapbg" aria-hidden="true" />
      <DottedWorldMap />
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
