import SectionShell, { type SectionState } from './SectionShell'

type Props = {
  state: SectionState
  revealing: boolean
  interactive: boolean
}

export default function Section2Manifesto({
  state,
  revealing,
  interactive,
}: Props) {
  return (
    <SectionShell
      state={state}
      revealing={revealing}
      interactive={interactive}
      className="statement"
    >
      <div className="statement-left">
        <p
          className="section-label gold reveal"
          style={{ ['--reveal-delay' as string]: '0.6s' }}
        >
          II &mdash; Manifesto
        </p>
        <h2
          className="statement-line reveal"
          style={{ ['--reveal-delay' as string]: '0.7s' }}
        >
          Most people drown
        </h2>
        <h2
          className="statement-line italic reveal"
          style={{ ['--reveal-delay' as string]: '0.84s' }}
        >
          in information.
        </h2>
      </div>
      <aside className="manifesto-block" aria-label="Manifesto">
        <p
          className="manifesto-eyebrow reveal"
          style={{ ['--reveal-delay' as string]: '0.9s' }}
        >
          Manifesto
        </p>
        <span
          className="manifesto-rule reveal"
          style={{ ['--reveal-delay' as string]: '1.0s' }}
          aria-hidden="true"
        />
        <p
          className="manifesto-line reveal"
          style={{ ['--reveal-delay' as string]: '1.1s' }}
        >
          One intelligent layer.
        </p>
        <p
          className="manifesto-line reveal"
          style={{ ['--reveal-delay' as string]: '1.2s' }}
        >
          Built for the few who must
        </p>
        <p
          className="manifesto-line reveal"
          style={{ ['--reveal-delay' as string]: '1.3s' }}
        >
          stay ahead of the room.
        </p>
      </aside>
    </SectionShell>
  )
}
