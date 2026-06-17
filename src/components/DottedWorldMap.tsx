import { useEffect, useRef } from 'react'

/* ============================================================
   City-node overlay for the Opening map. Renders a single <canvas>
   filling its parent. The dotted-continent silhouette is supplied by
   the .opening-mapbg raster underneath; this canvas draws ONLY the
   six city nodes — a gently breathing glow + crisp core, plus the small
   tuned sonar ring.
   ============================================================ */

const GOLD = '#c9a25f'             // warm-gold node core (per Opening brief)
const GOLD_RGB = '201, 162, 95'    // same colour for rgba() strings
const RED = '#e74c3c'              // active-node accent (halo + ring + core)
const RED_RGB = '231, 76, 60'      // same colour for rgba() strings

/* The image is still loaded so we can read its natural dimensions —
 * city positions are normalised against them, and the canvas uses the
 * same cover-fit transform as .opening-mapbg so the nodes land on the
 * countries they're meant to. */
const MAP_IMG_SRC = '/images/world-map.jpg'

/* ---- City pulse knobs ---- */
const CITY_CORE_RADIUS = 3.2       // CSS px — crisp dot, constant for sharpness
const CITY_HALO_RADIUS = 26        // soft glow

/* ---- Small sonar ring (already tuned — kept small + faint) ---- */
const CITY_PULSE_MIN_R = 3.3       // ~45% smaller — subtler ping
const CITY_PULSE_MAX_R = 7.8       // smaller — ring stays compact
const CITY_PULSE_PERIOD = 6.5      // seconds per pulse — slower travel
const CITY_PULSE_RING_ALPHA = 0.2  // fainter peak ring alpha at t=0

/* ---- Breathing glow ----
   A raised-cosine envelope (ease-in-out, 0 -> 1 -> 0) eases the halo's
   alpha + a subtle swell and the core's opacity up and back down each
   cycle. Dim baseline, gentle peak — a quiet breathing glow, never a
   blink. Each node gets its own period + phase so they never pulse in
   unison. */
const CITY_BREATH_PERIOD_MIN = 2.5 // seconds — slow breath
const CITY_BREATH_PERIOD_MAX = 3.5
const CITY_HALO_ALPHA_MIN = 0.10   // dim baseline
const CITY_HALO_ALPHA_MAX = 0.22   // gentle peak (matte, not neon)
const CITY_HALO_SWELL = 0.12       // subtle halo radius swell at peak
const CITY_CORE_ALPHA_MIN = 0.55   // core never fully dark
const CITY_CORE_ALPHA_MAX = 0.90   // brightest at peak (capped below white)
const CITY_STATIC_ENV = 0.4        // reduced-motion: settled mid-breath glow

/* Normalised hub positions (x and y in 0..1) over clear landmasses in
 * /public/images/world-map.jpg. Index order is stable; later card content is
 * keyed by index. All nodes share one size + glow (see knobs) — no beacon
 * dominates — and the set is spread for genuine global coverage: two over
 * North America, one each over South America, Europe, Asia, Australia.
 * Positions were verified by sampling raster luminance in a window around
 * each coord (land = bright dots, ocean = near-black) and snapping each node
 * to the densest dotted landmass in its region, so none sits on water. */
export const CITY_NODES: ReadonlyArray<{ nx: number; ny: number }> = [
  { nx: 0.2480, ny: 0.3600 }, // NE US (eastern N. America)
  { nx: 0.5203, ny: 0.3698 }, // Europe (central — east of London)
  { nx: 0.7680, ny: 0.4160 }, // E Asia (China/Japan corridor)
  { nx: 0.4180, ny: 0.5880 }, // Brazil (S. America)
  { nx: 0.7880, ny: 0.6960 }, // Australia
  { nx: 0.1760, ny: 0.3000 }, // Western N. America
]

type City = {
  nx: number
  ny: number
  phase: number        // ring-sonar phase offset
  breathPhase: number  // 0..1 fraction — staggered breath start
  breathPeriod: number // seconds per breath cycle
}

type Props = {
  /** Index into CITY_NODES whose node should render in RED instead of GOLD.
   *  Null = no active node (all gold). The rAF loop reads the latest value
   *  via a ref each frame; reduced-motion mode triggers a redraw on change. */
  activeIndex?: number | null
}

export default function DottedWorldMap({ activeIndex = null }: Props) {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const activeIndexRef = useRef<number | null>(activeIndex)
  const reduceMotionRef = useRef<boolean>(false)
  const drawStaticRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    const wrapper = wrapperRef.current
    const canvas = canvasRef.current
    if (!wrapper || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    reduceMotionRef.current = reduceMotion

    let mounted = true
    let rafId: number | null = null
    let cities: City[] = []
    let imgW = 0
    let imgH = 0
    const size = { w: 0, h: 0, dpr: 1 }

    const resize = () => {
      const rect = wrapper.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const w = Math.max(1, Math.round(rect.width))
      const h = Math.max(1, Math.round(rect.height))
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      size.w = w
      size.h = h
      size.dpr = dpr
    }

    /* Cover-fit transform — same behaviour as background-size:cover on
     * .opening-mapbg underneath, so city nodes align with the raster. */
    const cover = () => {
      if (imgW === 0 || imgH === 0) return { scale: 1, offX: 0, offY: 0 }
      const scale = Math.max(size.w / imgW, size.h / imgH)
      return {
        scale,
        offX: (size.w - imgW * scale) * 0.5,
        offY: (size.h - imgH * scale) * 0.5,
      }
    }

    const drawDotsFrame = (tSec: number) => {
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
      ctx.clearRect(0, 0, size.w, size.h)
      const { scale, offX, offY } = cover()

      // --- City nodes: breathing glow + small sonar ring + crisp core ---
      const active = activeIndexRef.current
      for (let i = 0; i < cities.length; i++) {
        const c = cities[i]
        const isActive = i === active
        const color = isActive ? RED : GOLD
        const rgb = isActive ? RED_RGB : GOLD_RGB
        const cx = c.nx * imgW * scale + offX
        const cy = c.ny * imgH * scale + offY

        // Breathing envelope: raised cosine, 0 -> 1 -> 0 over one cycle.
        // Inherently ease-in-out at both ends; staggered per node.
        let bp = (tSec / c.breathPeriod + c.breathPhase) % 1
        if (bp < 0) bp += 1
        const env = 0.5 - 0.5 * Math.cos(bp * Math.PI * 2)

        // Soft glow halo — alpha + a subtle swell breathe with env.
        const haloR = CITY_HALO_RADIUS * (1 + env * CITY_HALO_SWELL)
        const haloAlpha =
          CITY_HALO_ALPHA_MIN + env * (CITY_HALO_ALPHA_MAX - CITY_HALO_ALPHA_MIN)
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloR)
        grad.addColorStop(0, `rgba(${rgb}, ${haloAlpha})`)
        grad.addColorStop(1, `rgba(${rgb}, 0)`)
        ctx.globalAlpha = 1
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(cx, cy, haloR, 0, Math.PI * 2)
        ctx.fill()

        // Small sonar ring — the tuned, slow, compact pulse (kept small).
        let phase = (tSec / CITY_PULSE_PERIOD + c.phase) % 1
        if (phase < 0) phase += 1
        const r = CITY_PULSE_MIN_R + (CITY_PULSE_MAX_R - CITY_PULSE_MIN_R) * phase
        ctx.globalAlpha = (1 - phase) * CITY_PULSE_RING_ALPHA
        ctx.strokeStyle = color
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
        ctx.stroke()

        // Crisp core — constant radius; opacity breathes dim -> gentle peak.
        ctx.globalAlpha =
          CITY_CORE_ALPHA_MIN + env * (CITY_CORE_ALPHA_MAX - CITY_CORE_ALPHA_MIN)
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(cx, cy, CITY_CORE_RADIUS, 0, Math.PI * 2)
        ctx.fill()
      }

      ctx.globalAlpha = 1
    }

    const drawStatic = () => {
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
      ctx.clearRect(0, 0, size.w, size.h)
      const { scale, offX, offY } = cover()
      const active = activeIndexRef.current
      // Settle every node at a fixed mid-breath glow (no motion).
      const env = CITY_STATIC_ENV
      const haloAlpha =
        CITY_HALO_ALPHA_MIN + env * (CITY_HALO_ALPHA_MAX - CITY_HALO_ALPHA_MIN)
      const coreAlpha =
        CITY_CORE_ALPHA_MIN + env * (CITY_CORE_ALPHA_MAX - CITY_CORE_ALPHA_MIN)
      for (let i = 0; i < cities.length; i++) {
        const c = cities[i]
        const isActive = i === active
        const color = isActive ? RED : GOLD
        const rgb = isActive ? RED_RGB : GOLD_RGB
        const cx = c.nx * imgW * scale + offX
        const cy = c.ny * imgH * scale + offY
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, CITY_HALO_RADIUS)
        grad.addColorStop(0, `rgba(${rgb}, ${haloAlpha})`)
        grad.addColorStop(1, `rgba(${rgb}, 0)`)
        ctx.globalAlpha = 1
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(cx, cy, CITY_HALO_RADIUS, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = coreAlpha
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(cx, cy, CITY_CORE_RADIUS, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    drawStaticRef.current = drawStatic

    resize()

    // Load the source image only to read its natural dimensions, which
    // anchor the cover-fit math for the city nodes.
    const img = new Image()
    img.decoding = 'async'
    img.src = MAP_IMG_SRC
    img.onload = () => {
      if (!mounted) return
      imgW = img.naturalWidth
      imgH = img.naturalHeight
      cities = CITY_NODES.map((c) => ({
        nx: c.nx,
        ny: c.ny,
        phase: Math.random() * Math.PI * 2,
        breathPhase: Math.random(), // 0..1 — random start within the cycle
        breathPeriod:
          CITY_BREATH_PERIOD_MIN +
          Math.random() * (CITY_BREATH_PERIOD_MAX - CITY_BREATH_PERIOD_MIN),
      }))
      if (reduceMotion) drawStatic()
    }

    const startedAt = performance.now()
    const tick = (nowMs: number) => {
      if (!mounted) return
      drawDotsFrame((nowMs - startedAt) / 1000)
      rafId = requestAnimationFrame(tick)
    }
    if (!reduceMotion) {
      rafId = requestAnimationFrame(tick)
    }

    const ro = new ResizeObserver(() => {
      resize()
      if (reduceMotion) drawStatic()
    })
    ro.observe(wrapper)

    return () => {
      mounted = false
      if (rafId != null) cancelAnimationFrame(rafId)
      ro.disconnect()
      drawStaticRef.current = null
    }
  }, [])

  // Sync the latest activeIndex into the ref the rAF loop reads. In
  // reduced-motion mode the canvas only paints on resize/load, so we
  // trigger a one-shot redraw here to reflect the colour change.
  useEffect(() => {
    activeIndexRef.current = activeIndex
    if (reduceMotionRef.current) drawStaticRef.current?.()
  }, [activeIndex])

  return (
    <div ref={wrapperRef} className="opening-dotmap" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  )
}
