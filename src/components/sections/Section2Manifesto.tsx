import { motion } from 'framer-motion'
import SectionShell, { type SectionState } from './SectionShell'

type Props = {
  state: SectionState
  revealing: boolean
  interactive: boolean
  heroAnimating?: boolean
  introDone?: boolean
  loaderExiting?: boolean
}

export default function Section2Manifesto({
  state,
  revealing,
  interactive,
  introDone,
  loaderExiting,
}: Props) {
  const shouldReveal = revealing || !!loaderExiting || !!introDone

  return (
    <SectionShell
      state={state}
      revealing={shouldReveal}
      interactive={interactive}
      className="statement"
    >
      <motion.div
        className="manifesto-bg"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
        aria-hidden="true"
      >
        <img src="/images/manifesto-hero.jpg" alt="" loading="lazy" />
      </motion.div>

      <div className="manifesto-overlay" aria-hidden="true" />
      <div className="manifesto-vignette" aria-hidden="true" />

      <div className="manifesto-content">
        <div className="manifesto-zone manifesto-zone--hero">
          <h2
            className="manifesto-headline reveal"
            style={{ ['--reveal-delay' as string]: '0.5s' }}
          >
            The world is yours.
          </h2>
        </div>

        <div className="manifesto-zone manifesto-zone--lower-left">
          <div className="manifesto-cluster-row">
            <div className="manifesto-trio">
              <p
                className="manifesto-statement reveal"
                style={{ ['--reveal-delay' as string]: '0.78s' }}
              >
                One intelligent layer.
              </p>
              <p
                className="manifesto-statement reveal"
                style={{ ['--reveal-delay' as string]: '0.88s' }}
              >
                Built for the few who must
              </p>
              <p
                className="manifesto-statement reveal"
                style={{ ['--reveal-delay' as string]: '0.98s' }}
              >
                stay ahead of the room.
              </p>
            </div>
          </div>
        </div>

        <div
          className="manifesto-scroll reveal"
          style={{ ['--reveal-delay' as string]: '1.55s' }}
          aria-hidden="true"
        >
          <span className="manifesto-scroll-line" />
          <span className="manifesto-scroll-label">Scroll</span>
        </div>
      </div>
    </SectionShell>
  )
}
