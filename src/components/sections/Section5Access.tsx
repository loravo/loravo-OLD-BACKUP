import { useState } from 'react'
import SectionShell, { type SectionState } from './SectionShell'
import LegalOverlay from '../LegalOverlay'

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
  const [openDoc, setOpenDoc] = useState<string | null>(null)

  return (
    <SectionShell
      state={state}
      revealing={revealing}
      interactive={interactive}
      className="access"
    >
      <h2
        className="access-headline reveal"
        style={{ ['--reveal-delay' as string]: '0.7s' }}
      >
        Admission to the House.
      </h2>
      <h2
        className="access-headline italic reveal"
        style={{ ['--reveal-delay' as string]: '0.84s' }}
      >
        Standing precedes access.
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
      <nav
        className="access-footer reveal"
        style={{ ['--reveal-delay' as string]: '1.7s' }}
        aria-label="Legal"
      >
        <button type="button" className="access-legal-link" onClick={() => setOpenDoc('terms-of-service')}>Terms of Service</button>
        <button type="button" className="access-legal-link" onClick={() => setOpenDoc('privacy-policy')}>Privacy Policy</button>
        <button type="button" className="access-legal-link" onClick={() => setOpenDoc('contact')}>Contact</button>
        <button type="button" className="access-legal-link" onClick={() => setOpenDoc('ai-use')}>AI Use</button>
        <button type="button" className="access-legal-link" onClick={() => setOpenDoc('terms-of-disclosure')}>Terms of Disclosure</button>
        <button type="button" className="access-legal-link" onClick={() => setOpenDoc('api-use')}>API Use</button>
      </nav>
      <LegalOverlay doc={openDoc} onClose={() => setOpenDoc(null)} />
    </SectionShell>
  )
}
