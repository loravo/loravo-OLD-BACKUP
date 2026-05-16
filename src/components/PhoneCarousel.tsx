import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { motion, useMotionValue, animate, type PanInfo } from 'framer-motion'

type Props = { screens: ReactNode[] }

export default function PhoneCarousel({ screens }: Props) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [viewportWidth, setViewportWidth] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)

  // Track the viewport width so dragConstraints update on resize.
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

  const handleDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (!viewportWidth) return
    const offset = info.offset.x
    const velocity = info.velocity.x

    let next = activeIndex
    if (Math.abs(offset) > viewportWidth * 0.2 || Math.abs(velocity) > 400) {
      if (offset < 0 || velocity < -400) {
        next = Math.min(activeIndex + 1, screens.length - 1)
      } else if (offset > 0 || velocity > 400) {
        next = Math.max(activeIndex - 1, 0)
      }
    }

    setActiveIndex(next)
    animate(x, -next * viewportWidth, {
      type: 'spring',
      stiffness: 280,
      damping: 32,
      mass: 0.8,
    })
  }

  return (
    <div ref={containerRef} className="phone-carousel-viewport">
      <motion.div
        className="phone-carousel-track"
        drag="x"
        dragConstraints={{
          left: -(screens.length - 1) * viewportWidth,
          right: 0,
        }}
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

      <div className="phone-carousel-dots" aria-hidden="true">
        {screens.map((_, i) => (
          <span
            key={i}
            className={`phone-carousel-dot${i === activeIndex ? ' active' : ''}`}
          />
        ))}
      </div>
    </div>
  )
}
