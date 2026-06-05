import { motion } from 'framer-motion'
import SectionShell, { type SectionState } from './SectionShell'
import DottedWorldMap from '../DottedWorldMap'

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
      <DottedWorldMap />
      <div className="opening-left">
        <div className="tagline">
          <motion.p {...reveal(0.20)}>Global awareness.</motion.p>
          <motion.p {...reveal(0.35)}>Real-time intelligence.</motion.p>
          <motion.p {...reveal(0.50)}>Only what matters.</motion.p>
        </div>
      </div>
    </SectionShell>
  )
}
