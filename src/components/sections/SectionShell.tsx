import type { ReactNode } from 'react'

export type SectionState = 'active' | 'incoming' | 'outgoing' | 'inactive'

type Props = {
  state: SectionState
  /** Whether content reveals should be playing (kept true through outgoing fade) */
  revealing: boolean
  /** Whether incoming animation has progressed past 0.85 opacity (~0.4s in) */
  interactive: boolean
  className?: string
  children: ReactNode
}

export default function SectionShell({
  state,
  revealing,
  interactive,
  className,
  children,
}: Props) {
  return (
    <section
      className="section"
      data-state={state}
      data-revealing={revealing ? 'true' : 'false'}
      data-interactive={interactive ? 'true' : 'false'}
      aria-hidden={state !== 'active' && state !== 'incoming'}
    >
      <div className={`section-inner ${className ?? ''}`}>{children}</div>
    </section>
  )
}
