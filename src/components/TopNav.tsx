import { useState } from 'react'
import { motion } from 'framer-motion'

type Props = {
  currentIdx: number
  onJump: (idx: number) => void
  transitioning: boolean
}

// Section → nav item mapping.
//   Section II (idx 1, MANIFESTO)   → Philosophy
//   Section III (idx 2, DEVICE)     → Product
//   Section IV (idx 3, ENGINE)      → Intelligence
//   Section V (idx 4, ACCESS)       → Access
//   Section I (idx 0, OPENING)      → no nav match — pill hidden
const NAV_ITEMS: { label: string; sectionIdx: number }[] = [
  { label: 'Philosophy', sectionIdx: 1 },
  { label: 'Product', sectionIdx: 2 },
  { label: 'Intelligence', sectionIdx: 3 },
  { label: 'Access', sectionIdx: 4 },
]

const PILL_TRANSITION = {
  layout: {
    type: 'spring' as const,
    stiffness: 350,
    damping: 30,
    mass: 0.8,
  },
  opacity: { duration: 0.2, ease: 'easeOut' as const },
}

export default function TopNav({ currentIdx, onJump, transitioning }: Props) {
  const [hovered, setHovered] = useState<string | null>(null)

  const activeLabel =
    NAV_ITEMS.find((item) => item.sectionIdx === currentIdx)?.label ?? null

  // Pill target: hovered item wins; otherwise active section's item; else none.
  const pillTarget = hovered ?? activeLabel

  return (
    <nav className="top-nav" aria-label="Primary">
      <button
        type="button"
        className="top-nav-brand"
        onClick={() => onJump(0)}
        disabled={transitioning}
      >
        <span className="top-nav-dot" aria-hidden="true" />
        <span className="top-nav-brand-text">Loravo</span>
      </button>
      <ul
        className="top-nav-links"
        onMouseLeave={() => setHovered(null)}
      >
        {NAV_ITEMS.map((item) => {
          const isPillHere = pillTarget === item.label
          const isActive = activeLabel === item.label
          return (
            <li key={item.label} onMouseEnter={() => setHovered(item.label)}>
              <button
                type="button"
                className={`top-nav-link${isActive ? ' active' : ''}`}
                onClick={() => onJump(item.sectionIdx)}
                disabled={transitioning}
              >
                {isPillHere && (
                  <motion.span
                    layoutId="nav-pill"
                    className="top-nav-pill"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={PILL_TRANSITION}
                    aria-hidden="true"
                  />
                )}
                <span className="top-nav-label">{item.label}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" className="top-nav-cta">
        Join
      </button>
    </nav>
  )
}
