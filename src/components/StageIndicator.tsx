import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'

const ROMANS = ['I', 'II', 'III', 'IV', 'V'] as const
const LABELS = ['MANIFESTO', 'OPENING', 'DEVICE', 'ENGINE', 'ACCESS'] as const

type Props = {
  currentIdx: number
  transitioning: boolean
  onJump: (idx: number) => void
  introDone: boolean
}

export default function StageIndicator({
  currentIdx,
  transitioning,
  onJump,
  introDone,
}: Props) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [markerY, setMarkerY] = useState(0)

  // The label slot crossfades: old fades out (0.5s ease-in), new fades in
  // (0.5s ease-out) starting 0.4s after the section transition begins.
  const [displayedLabel, setDisplayedLabel] = useState<string>(
    LABELS[currentIdx],
  )
  const [labelVisible, setLabelVisible] = useState(true)
  const swapTimer = useRef<number | null>(null)

  useEffect(() => {
    if (LABELS[currentIdx] === displayedLabel) return

    setLabelVisible(false) // 0.5s fade-out
    if (swapTimer.current) window.clearTimeout(swapTimer.current)
    swapTimer.current = window.setTimeout(() => {
      setDisplayedLabel(LABELS[currentIdx])
      setLabelVisible(true) // 0.5s fade-in starts at +0.4s
    }, 400)

    return () => {
      if (swapTimer.current) window.clearTimeout(swapTimer.current)
    }
  }, [currentIdx, displayedLabel])

  // Measure the active button's offsetTop so the marker lines up at any zoom.
  // Row 0's offsetTop is 0; we add half its height so the marker sits at the
  // row's vertical center.
  useLayoutEffect(() => {
    const btn = buttonRefs.current[currentIdx]
    const first = buttonRefs.current[0]
    if (!btn || !first) return
    const halfH = btn.offsetHeight / 2
    const halfFirst = first.offsetHeight / 2
    setMarkerY(btn.offsetTop + halfH - halfFirst)
  }, [currentIdx])

  // Re-measure on resize so the marker stays correct on viewport changes.
  useEffect(() => {
    const onResize = () => {
      const btn = buttonRefs.current[currentIdx]
      const first = buttonRefs.current[0]
      if (!btn || !first) return
      setMarkerY(btn.offsetTop + btn.offsetHeight / 2 - first.offsetHeight / 2)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [currentIdx])

  return (
    <motion.div
      className="stage-indicator"
      data-locked={transitioning ? 'true' : 'false'}
      aria-label="Section navigation"
      initial={{ opacity: 0, y: 12 }}
      animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
      transition={{ duration: 0.5, delay: 0.62, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="stage-label-slot" aria-hidden="true">
        <span
          className="stage-label"
          data-visible={labelVisible ? 'true' : 'false'}
        >
          {displayedLabel}
        </span>
      </div>
      <div className="stage-numbers">
        <span
          className="stage-marker"
          style={{ transform: `translateY(${markerY}px)` }}
          aria-hidden="true"
        />
        {ROMANS.map((r, i) => (
          <button
            key={r}
            type="button"
            ref={(el) => {
              buttonRefs.current[i] = el
            }}
            className="stage-number"
            data-active={i === currentIdx ? 'true' : 'false'}
            onClick={() => onJump(i)}
            disabled={transitioning}
            aria-current={i === currentIdx ? 'true' : undefined}
            aria-label={`Go to section ${r}, ${LABELS[i]}`}
          >
            {r}
          </button>
        ))}
      </div>
    </motion.div>
  )
}
