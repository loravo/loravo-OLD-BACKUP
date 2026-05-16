import { useState } from 'react'
import SectionShell, { type SectionState } from './SectionShell'

type Props = {
  state: SectionState
  revealing: boolean
  interactive: boolean
}

export default function Section5Access({
  state,
  revealing,
  interactive,
}: Props) {
  const [email, setEmail] = useState('')

  return (
    <SectionShell
      state={state}
      revealing={revealing}
      interactive={interactive}
      className="access"
    >
      <p
        className="section-label gold reveal"
        style={{ ['--reveal-delay' as string]: '0.6s' }}
      >
        V &mdash; Access
      </p>
      <h2
        className="access-headline reveal"
        style={{ ['--reveal-delay' as string]: '0.7s' }}
      >
        Be first.
      </h2>
      <h2
        className="access-headline italic reveal"
        style={{ ['--reveal-delay' as string]: '0.84s' }}
      >
        Stay ahead.
      </h2>
      <p
        className="access-subtitle reveal"
        style={{ ['--reveal-delay' as string]: '1.1s' }}
      >
        By invitation only.
      </p>
      <form
        className="access-form reveal"
        style={{ ['--reveal-delay' as string]: '1.4s' }}
        onSubmit={(e) => {
          e.preventDefault()
        }}
      >
        <input
          type="email"
          className="access-input"
          placeholder="you@domain.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Email address"
        />
        <button type="submit" className="access-button">
          Request access &rarr;
        </button>
      </form>
      <footer
        className="access-footer reveal"
        style={{ ['--reveal-delay' as string]: '1.7s' }}
        aria-hidden="true"
      >
        LORAVO · MMXXVI · LXT
      </footer>
    </SectionShell>
  )
}
