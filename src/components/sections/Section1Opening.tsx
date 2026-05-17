import { lazy, Suspense } from 'react'
import SectionShell, { type SectionState } from './SectionShell'

const WireframeGlobe = lazy(() => import('../WireframeGlobe'))

type Props = {
  state: SectionState
  revealing: boolean
  interactive: boolean
  heroAnimating: boolean
}

export default function Section1Opening({
  state,
  revealing,
  interactive,
  heroAnimating,
}: Props) {
  return (
    <SectionShell
      state={state}
      revealing={revealing}
      interactive={interactive}
      className="opening"
    >
      <div className="opening-left">
        <p
          className="section-label reveal"
          style={{ ['--reveal-delay' as string]: '0.6s' }}
        >
          I &mdash; Opening
        </p>
        <h1
          className="wordmark reveal"
          style={{ ['--reveal-delay' as string]: '0.84s' }}
        >
          LORAVO
        </h1>
        <div
          className="tagline reveal"
          style={{ ['--reveal-delay' as string]: '0.98s' }}
        >
          <p>Global awareness.</p>
          <p>Real-time intelligence.</p>
          <p>Only what matters.</p>
        </div>
      </div>
      <div className="opening-right" aria-hidden="true">
        <Suspense fallback={null}>
          <WireframeGlobe animating={heroAnimating} />
        </Suspense>
      </div>
    </SectionShell>
  )
}
