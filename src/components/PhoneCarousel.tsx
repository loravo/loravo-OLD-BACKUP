import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { motion, useMotionValue, animate, type PanInfo } from 'framer-motion'

type Props = { screens: ReactNode[] }

// iOS-feeling spring — softer + slightly heavier + low rest thresholds so the
// settle is imperceptible rather than abrupt.
const SPRING_BASE = {
  type: 'spring' as const,
  stiffness: 200,
  damping: 28,
  mass: 1.1,
  restDelta: 0.01,
  restSpeed: 0.01,
}

export default function PhoneCarousel({ screens }: Props) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [viewportWidth, setViewportWidth] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)

  // Always-current activeIndex for handleDragEnd to avoid stale closure when
  // user starts a back-swipe before React flushes the previous setState.
  const activeIndexRef = useRef(activeIndex)
  useEffect(() => {
    activeIndexRef.current = activeIndex
  }, [activeIndex])

  // Track viewport width so dragConstraints stay correct on resize.
  useLayoutEffect(() => {
    const update = () => {
      if (containerRef.current) {
        setViewportWidth(containerRef.current.offsetWidth)
      }
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  // Memoised so framer-motion doesn't reinitialise drag state every render.
  const dragConstraints = useMemo(
    () => ({
      left: -(screens.length - 1) * viewportWidth,
      right: 0,
    }),
    [screens.length, viewportWidth],
  )

  const goToScreen = (index: number) => {
    if (!viewportWidth) return
    const next = Math.max(0, Math.min(index, screens.length - 1))
    setActiveIndex(next)
    animate(x, -next * viewportWidth, SPRING_BASE)
  }

  const handleDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (!viewportWidth) return
    const current = activeIndexRef.current
    const offset = info.offset.x
    const velocity = info.velocity.x

    let next = current
    if (offset < -viewportWidth * 0.2 || velocity < -400) {
      next = Math.min(current + 1, screens.length - 1)
    } else if (offset > viewportWidth * 0.2 || velocity > 400) {
      next = Math.max(current - 1, 0)
    }

    setActiveIndex(next)
    // Velocity passthrough is the single most important detail for iOS feel —
    // the snap continues the user's gesture momentum instead of starting from
    // zero velocity at release.
    animate(x, -next * viewportWidth, {
      ...SPRING_BASE,
      velocity,
    })
  }

  return (
    <div ref={containerRef} className="phone-carousel-viewport">
      <motion.div
        className="phone-carousel-track"
        drag="x"
        dragConstraints={dragConstraints}
        dragElastic={0.25}
        dragTransition={{ bounceStiffness: 200, bounceDamping: 28 }}
        onDragEnd={handleDragEnd}
        whileDrag={{ scale: 0.98 }}
        transition={{ scale: { duration: 0.2 } }}
        style={{
          x,
          width: `${screens.length * 100}%`,
        }}
      >
        {screens.map((screen, i) => (
          <div
            key={i}
            className="phone-carousel-slide"
            style={{
              width: `${100 / screens.length}%`,
              pointerEvents: 'auto',
              userSelect: 'none',
            }}
            onDragStart={(e) => e.preventDefault()}
          >
            {screen}
          </div>
        ))}
      </motion.div>

      <div className="phone-carousel-dots">
        {screens.map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Go to screen ${i + 1}`}
            className={`phone-carousel-dot${i === activeIndex ? ' active' : ''}`}
            onClick={() => goToScreen(i)}
          />
        ))}
      </div>
    </div>
  )
}
