import { useEffect, useRef, type ReactNode } from 'react'

type Props = { children: ReactNode }

const MAX_TILT = 8 // degrees
const LERP = 0.08

export default function PhoneTilt({ children }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    const inner = innerRef.current
    if (!container || !inner) return

    // Tilt bounding box = the whole section so the phone responds to cursor
    // motion across the entire Section III, not just hover on the phone.
    const section = container.closest('.section') as HTMLElement | null
    if (!section) return

    const target = { rx: 0, ry: 0 }
    const current = { rx: 0, ry: 0 }

    const handleMove = (e: MouseEvent) => {
      const rect = section.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      const dx = (e.clientX - cx) / (rect.width / 2)
      const dy = (e.clientY - cy) / (rect.height / 2)
      target.ry = Math.max(-1, Math.min(1, dx)) * MAX_TILT
      target.rx = -Math.max(-1, Math.min(1, dy)) * MAX_TILT
    }

    const handleLeave = () => {
      target.rx = 0
      target.ry = 0
    }

    let rafId = 0
    const tick = () => {
      current.rx += (target.rx - current.rx) * LERP
      current.ry += (target.ry - current.ry) * LERP
      inner.style.transform = `rotateX(${current.rx.toFixed(2)}deg) rotateY(${current.ry.toFixed(2)}deg)`
      rafId = requestAnimationFrame(tick)
    }

    section.addEventListener('mousemove', handleMove as EventListener)
    section.addEventListener('mouseleave', handleLeave as EventListener)
    rafId = requestAnimationFrame(tick)

    return () => {
      section.removeEventListener('mousemove', handleMove as EventListener)
      section.removeEventListener('mouseleave', handleLeave as EventListener)
      cancelAnimationFrame(rafId)
    }
  }, [])

  return (
    <div ref={containerRef} className="phone-tilt-perspective">
      <div ref={innerRef} className="phone-tilt-inner">
        {children}
      </div>
    </div>
  )
}
