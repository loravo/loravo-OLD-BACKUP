import { useEffect, useMemo, useRef, useState } from 'react'

type Star = {
  left: number
  top: number
  size: 'sm' | 'md' | 'lg'
}

const STAR_COUNT = 56
const REVEAL_MS = 1400
// Opacity is driven by an independent rAF tween (see below), NOT by the scroll
// progress, so the deepen can't snap or wobble when the scroll lands.
//  - ARRIVE: quick settle to the faint level while scrolling onto a star page.
//  - DEEPEN: slow, independent ease-out from faint -> full AFTER the scroll
//    settles, so the field deepens gradually instead of snapping with the scroll.
const ARRIVE_FADE_MS = 400
const DEEPEN_MS = 2000
// On a star page the field is already faintly present while scrolling in,
// then ramps up to full once settled — so it never pops.
const FAINT_OPACITY = 0.3

// Cubic ease-out — monotonic, decelerating, so the deepen never replateaus.
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)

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

// Sections that should display the starfield/galaxy at rest. The first two
// pages (idx 0 = Opening, idx 1 = Manifesto) stay starless.
const STARLESS_SECTION_COUNT = 2

type Props = {
  introDone: boolean
  transitioning: boolean
  currentIdx: number
}

export default function Starfield({ introDone, transitioning, currentIdx }: Props) {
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
    const d = window.setTimeout(() => setDriftActive(true), REVEAL_MS)
    return () => window.clearTimeout(d)
  }, [introDone])

  // Independent, scroll-decoupled opacity tween. We drive `opacity` directly on
  // the node via rAF (the drift effect writes `transform`, so the two never
  // collide). Because each phase change starts a fresh tween from the *current*
  // value over a fixed duration, the deepen runs to completion on its own clock
  // — it can't be cut short or jolted when the scroll settles.
  const opacityRef = useRef(0)
  const tweenRaf = useRef(0)
  useEffect(() => {
    const onStarPage = introDone && currentIdx >= STARLESS_SECTION_COUNT
    // Arriving onto a star page (or moving between them): a quick settle to the
    // faint level. Once settled (transitioning === false): a slow ease-out from
    // faint -> full. Leaving the star pages: a quick fade out.
    const target = !onStarPage ? 0 : transitioning ? FAINT_OPACITY : 1
    const duration = !onStarPage || transitioning ? ARRIVE_FADE_MS : DEEPEN_MS

    cancelAnimationFrame(tweenRaf.current)
    const from = opacityRef.current
    if (duration <= 0 || from === target) {
      opacityRef.current = target
      if (ref.current) ref.current.style.opacity = String(target)
      return
    }
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min((now - start) / duration, 1)
      const v = from + (target - from) * easeOutCubic(t)
      opacityRef.current = v
      if (ref.current) ref.current.style.opacity = String(v)
      if (t < 1) tweenRaf.current = requestAnimationFrame(step)
    }
    tweenRaf.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(tweenRaf.current)
  }, [introDone, transitioning, currentIdx])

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
      // Opacity is owned by the rAF tween above (scroll-decoupled). Star pages
      // (III/IV/V) ease faint -> full once settled; pages I/II stay starless.
      style={{ opacity: 0 }}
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
