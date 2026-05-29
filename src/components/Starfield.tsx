import { useEffect, useMemo, useRef, useState } from 'react'

type Star = {
  left: number
  top: number
  size: 'sm' | 'md' | 'lg'
}

const STAR_COUNT = 56
const REVEAL_MS = 1400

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

type Props = {
  introDone: boolean
}

export default function Starfield({ introDone }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [driftActive, setDriftActive] = useState(false)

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

  // Drift must NOT run during the opacity reveal — a translating layer
  // alpha-blended through the loader's dissolve produces uneven, clumpy
  // star reveal. Gate it behind a single-shot timer that fires only after
  // the reveal fade completes, so the starfield stays a static plane while
  // it's being faded in.
  useEffect(() => {
    if (!introDone) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setTimeout(() => setDriftActive(true), REVEAL_MS)
    return () => window.clearTimeout(t)
  }, [introDone])

  useEffect(() => {
    if (!driftActive) return
    const el = ref.current
    if (!el) return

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
  }, [driftActive])

  return (
    <div
      className="starfield"
      ref={ref}
      aria-hidden="true"
      style={{
        opacity: introDone ? 1 : 0,
        transition: `opacity ${REVEAL_MS}ms cubic-bezier(0.16, 1, 0.3, 1)`,
      }}
    >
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
