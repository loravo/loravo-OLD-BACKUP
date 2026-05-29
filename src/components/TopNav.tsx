import { motion } from 'framer-motion'

type Props = {
  currentIdx: number
  onJump: (idx: number) => void
  transitioning: boolean
  introDone: boolean
}

const NAV_ITEMS: { label: string; sectionIdx: number }[] = [
  { label: 'Philosophy', sectionIdx: 1 },
  { label: 'Product', sectionIdx: 2 },
  { label: 'Intelligence', sectionIdx: 3 },
  { label: 'Access', sectionIdx: 4 },
]

export default function TopNav({ currentIdx, onJump, transitioning, introDone }: Props) {
  const activeLabel =
    NAV_ITEMS.find((item) => item.sectionIdx === currentIdx)?.label ?? null

  return (
    <motion.nav
      className="top-nav"
      aria-label="Primary"
      initial={{ opacity: 0, y: 12 }}
      animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
      transition={{ duration: 0.5, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
    >
      <button
        type="button"
        className="top-nav-brand"
        onClick={() => onJump(0)}
        disabled={transitioning}
      >
        <span className="top-nav-dot" aria-hidden="true" />
        <span className="top-nav-brand-text">Loravo</span>
      </button>
      <ul className="top-nav-links">
        {NAV_ITEMS.map((item) => {
          const isActive = activeLabel === item.label
          return (
            <li key={item.label}>
              <button
                type="button"
                className={`top-nav-link${isActive ? ' active' : ''}`}
                onClick={() => onJump(item.sectionIdx)}
                disabled={transitioning}
              >
                <span className="top-nav-label">{item.label}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" className="top-nav-cta">
        Join
      </button>
    </motion.nav>
  )
}
