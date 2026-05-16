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

const SPRING = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 32,
  mass: 0.8,
}

export default function PhoneCarousel({ screens }: Props) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [viewportWidth, setViewportWidth] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)

  // Mirror activeIndex into a ref so the drag handler always reads the latest
  // value (closure captures stale state across rapid back-and-forth swipes).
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

  // Stable reference so framer-motion doesn't reinitialise drag state on every
  // activeIndex change.
  const dragConstraints = useMemo(
    () => ({
      left: -(screens.length - 1) * viewportWidth,
      right: 0,
    }),
    [screens.length, viewportWidth],
  )

  const goTo = (target: number) => {
    if (!viewportWidth) return
    const next = Math.max(0, Math.min(target, screens.length - 1))
    setActiveIndex(next)
    animate(x, -next * viewportWidth, SPRING)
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
    animate(x, -next * viewportWidth, SPRING)
  }

  return (
    <div ref={containerRef} className="phone-carousel-viewport">
      <motion.div
        className="phone-carousel-track"
        drag="x"
        dragConstraints={dragConstraints}
        dragElastic={0.18}
        onDragEnd={handleDragEnd}
        style={{
          x,
          width: `${screens.length * 100}%`,
        }}
        whileTap={{ cursor: 'grabbing' }}
      >
        {screens.map((screen, i) => (
          <div
            key={i}
            className="phone-carousel-slide"
            style={{ width: `${100 / screens.length}%` }}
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
            onClick={() => goTo(i)}
          />
        ))}
      </div>
    </div>
  )
}
