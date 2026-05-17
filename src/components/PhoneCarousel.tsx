import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

type Props = { screens: ReactNode[] }

// Slow editorial crossfade with a gentle vertical drift — no horizontal slide,
// no scale. Old slide fades down 12px as the new one rises into place.
const VARIANTS = {
  enter: { opacity: 0, y: 12 },
  active: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -12 },
}

const TRANSITION = {
  duration: 1.2,
  ease: [0, 0, 0.2, 1] as [number, number, number, number],
}

export default function PhoneCarousel({ screens }: Props) {
  const [activeIndex, setActiveIndex] = useState(0)

  return (
    <div className="phone-carousel-viewport">
      <AnimatePresence mode="sync" initial={false}>
        <motion.div
          key={activeIndex}
          variants={VARIANTS}
          initial="enter"
          animate="active"
          exit="exit"
          transition={TRANSITION}
          className="phone-carousel-slide"
          style={{
            position: 'absolute',
            inset: 0,
            willChange: 'transform, opacity',
            backfaceVisibility: 'hidden',
          }}
        >
          {screens[activeIndex]}
        </motion.div>
      </AnimatePresence>

      <div className="phone-carousel-dots">
        {screens.map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Go to screen ${i + 1}`}
            className={`phone-carousel-dot${i === activeIndex ? ' active' : ''}`}
            onClick={() => setActiveIndex(i)}
          />
        ))}
      </div>
    </div>
  )
}
