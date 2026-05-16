import { useEffect, useMemo, useRef } from 'react'

type Star = {
  left: number
  top: number
  size: 'sm' | 'md' | 'lg'
}

const STAR_COUNT = 56

function seededRandom(seed: number) {
  // mulberry32 — deterministic so SSR/hydration don't mismatch and
  // hot-reload doesn't reshuffle the sky every keystroke
  let t = seed
  return () => {
    t |= 0
    t = (t + 0x6d2b79f5) | 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

export default function Starfield() {
  const ref = useRef<HTMLDivElement>(null)

  const stars = useMemo<Star[]>(() => {
    const rand = seededRandom(0x10ad70)
    const out: Star[] = []
    for (let i = 0; i < STAR_COUNT; i++) {
      const r = rand()
      out.push({
        left: rand() * 100,
        top: rand() * 100,
        size: r < 0.65 ? 'sm' : r < 0.92 ? 'md' : 'lg',
      })
    }
    return out
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el) return

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let raf = 0
    let last = performance.now()
    let drift = 0

    const tick = (now: number) => {
      const dt = Math.min(now - last, 100) // cap so a tab-resume doesn't jump
      last = now
      drift -= dt * 0.001 // 1px / 1000ms upward
      el.style.transform = `translate3d(0, ${drift.toFixed(2)}px, 0)`
      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame((t) => {
      last = t
      tick(t)
    })

    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className="starfield" ref={ref} aria-hidden="true">
      {stars.map((s, i) => (
        <span
          key={i}
          className={`star s-${s.size}`}
          style={{ left: `${s.left}%`, top: `${s.top}%` }}
        />
      ))}
    </div>
  )
}
