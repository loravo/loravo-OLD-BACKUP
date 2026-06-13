import SectionShell, { type SectionState } from './SectionShell'

type Props = {
  state: SectionState
  revealing: boolean
  interactive: boolean
}

export default function Section4Engine({
  state,
  revealing,
  interactive,
}: Props) {
  return (
    <SectionShell
      state={state}
      revealing={revealing}
      interactive={interactive}
      className="engine"
    >
      <div className="engine-headline">
        <h2
          className="statement-line reveal"
          style={{ ['--reveal-delay' as string]: '0.7s' }}
        >
          From noise,
        </h2>
        <h2
          className="statement-line italic reveal"
          style={{ ['--reveal-delay' as string]: '0.84s' }}
        >
          a single line.
        </h2>
        <span
          className="engine-underline"
          aria-hidden="true"
        />
      </div>
      <div className="engine-feed reveal" style={{ ['--reveal-delay' as string]: '1.15s' }}>
        <div className="engine-signal">
          <span className="engine-signal-meta">0937Z · 48.85°N 2.35°E</span>
          <span className="engine-signal-body">EU energy desks repositioning ahead of session</span>
          <span className="engine-signal-conf">conf 0.84</span>
        </div>
        <div className="engine-signal">
          <span className="engine-signal-meta">0941Z · 1.35°N 103.82°E</span>
          <span className="engine-signal-body">Shipping lane congestion easing through the strait</span>
          <span className="engine-signal-conf">conf 0.79</span>
        </div>
        <div className="engine-signal">
          <span className="engine-signal-meta">0944Z · 51.51°N 0.13°W</span>
          <span className="engine-signal-body">Weather window opens 11:00–14:00 local</span>
          <span className="engine-signal-conf">conf 0.91</span>
        </div>
        <div className="engine-signal">
          <span className="engine-signal-meta">0946Z · INBOX</span>
          <span className="engine-signal-body">Correspondence from Hadley flagged — awaiting your standing</span>
          <span className="engine-signal-conf">conf 0.88</span>
        </div>
      </div>
      <div
        className="engine-foot reveal"
        style={{ ['--reveal-delay' as string]: '1.4s' }}
      >
        <span>Thousands in.</span>
        <span className="engine-foot-rule" aria-hidden="true" />
        <span>One out.</span>
      </div>
    </SectionShell>
  )
}
