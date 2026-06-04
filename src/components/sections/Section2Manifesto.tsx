import { useState } from 'react'
import { motion } from 'framer-motion'
import SectionShell, { type SectionState } from './SectionShell'
import LegalOverlay from '../LegalOverlay'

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
  const [openDoc, setOpenDoc] = useState<string | null>(null)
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
          <p
            className="section-label gold reveal"
            style={{ ['--reveal-delay' as string]: '0.65s' }}
          >
            I &mdash; Manifesto
          </p>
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
            <div className="manifesto-feature-list">
              <button type="button" className="manifesto-feature-item reveal" style={{ ['--reveal-delay' as string]: '1.10s' }} onClick={() => setOpenDoc('terms-of-service')}>
                <span className="manifesto-feature-label" data-text="Terms of Service">Terms of Service</span>
                <span className="manifesto-feature-plus" aria-hidden="true">+</span>
              </button>
              <button type="button" className="manifesto-feature-item reveal" style={{ ['--reveal-delay' as string]: '1.18s' }} onClick={() => setOpenDoc('privacy-policy')}>
                <span className="manifesto-feature-label" data-text="Privacy Policy">Privacy Policy</span>
                <span className="manifesto-feature-plus" aria-hidden="true">+</span>
              </button>
              <button type="button" className="manifesto-feature-item reveal" style={{ ['--reveal-delay' as string]: '1.26s' }} onClick={() => setOpenDoc('contact')}>
                <span className="manifesto-feature-label" data-text="Contact">Contact</span>
                <span className="manifesto-feature-plus" aria-hidden="true">+</span>
              </button>
              <button type="button" className="manifesto-feature-item reveal" style={{ ['--reveal-delay' as string]: '1.34s' }} onClick={() => setOpenDoc('ai-use')}>
                <span className="manifesto-feature-label" data-text="AI Use">AI Use</span>
                <span className="manifesto-feature-plus" aria-hidden="true">+</span>
              </button>
              <button type="button" className="manifesto-feature-item reveal" style={{ ['--reveal-delay' as string]: '1.42s' }} onClick={() => setOpenDoc('terms-of-disclosure')}>
                <span className="manifesto-feature-label" data-text="Terms of Disclosure">Terms of Disclosure</span>
                <span className="manifesto-feature-plus" aria-hidden="true">+</span>
              </button>
              <button type="button" className="manifesto-feature-item reveal" style={{ ['--reveal-delay' as string]: '1.50s' }} onClick={() => setOpenDoc('api-use')}>
                <span className="manifesto-feature-label" data-text="API Use">API Use</span>
                <span className="manifesto-feature-plus" aria-hidden="true">+</span>
              </button>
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
      <LegalOverlay doc={openDoc} onClose={() => setOpenDoc(null)} />
    </SectionShell>
  )
}
