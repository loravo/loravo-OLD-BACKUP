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
      <p
        className="section-label gold engine-label reveal"
        style={{ ['--reveal-delay' as string]: '0.6s' }}
      >
        IV &mdash; Engine
      </p>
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
