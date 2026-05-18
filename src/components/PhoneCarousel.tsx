import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { animate, motion, useMotionValue, type PanInfo } from 'framer-motion'

type Props = { screens: ReactNode[] }

// Quick-but-settled iOS-style snap.
const SLIDE_SPRING = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 30,
}

export default function PhoneCarousel({ screens }: Props) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [viewportWidth, setViewportWidth] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)

  // Always-current activeIndex for handleDragEnd (avoid stale closure on
  // rapid back-and-forth swipes).
  const activeIndexRef = useRef(activeIndex)
  useEffect(() => {
    activeIndexRef.current = activeIndex
  }, [activeIndex])

  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => {
      const w = el.offsetWidth
      setViewportWidth(w)
      // keep x positioned on the current slide on resize
      x.set(-activeIndexRef.current * w)
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const dragConstraints = useMemo(
    () => ({
      left: -(screens.length - 1) * viewportWidth,
      right: 0,
    }),
    [screens.length, viewportWidth],
  )

  const goToScreen = (idx: number) => {
    if (!viewportWidth) return
    const next = Math.max(0, Math.min(idx, screens.length - 1))
    setActiveIndex(next)
    animate(x, -next * viewportWidth, SLIDE_SPRING)
  }

  const handleDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (!viewportWidth) return
    const current = activeIndexRef.current
    const offset = info.offset.x
    const velocity = info.velocity.x
    // Easy-swipe thresholds — short flicks (low offset, high velocity) commit;
    // a small 12%-of-viewport drag also commits.
    let next = current
    if (offset < -viewportWidth * 0.12 || velocity < -250) {
      next = Math.min(current + 1, screens.length - 1)
    } else if (offset > viewportWidth * 0.12 || velocity > 250) {
      next = Math.max(current - 1, 0)
    }
    setActiveIndex(next)
    animate(x, -next * viewportWidth, SLIDE_SPRING)
  }

  return (
    <div ref={containerRef} className="phone-carousel-viewport">
      <motion.div
        className="phone-carousel-track"
        drag="x"
        dragConstraints={dragConstraints}
        dragElastic={0.15}
        dragMomentum={false}
        onDragEnd={handleDragEnd}
        style={{
          x,
          width: `${screens.length * 100}%`,
          display: 'flex',
          height: '100%',
        }}
      >
        {screens.map((screen, i) => (
          <div
            key={i}
            className="phone-carousel-slide"
            style={{
              width: `${100 / screens.length}%`,
              flexShrink: 0,
              height: '100%',
              backgroundColor: '#000',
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
