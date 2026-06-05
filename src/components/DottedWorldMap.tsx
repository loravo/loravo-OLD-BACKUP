import { useEffect, useRef } from 'react'

/* ============================================================
   Living dotted world map. Renders a single <canvas> filling
   its parent. Dots are sampled ONCE from public/images/world-map.jpg
   so the silhouette matches the original image exactly, then a slow
   per-dot twinkle and a handful of "city" pulses are animated on
   rAF. No signal arcs. Matte gold, restrained motion.
   ============================================================ */

const GOLD = '#d4a85a'             // matches CSS token --gold
const GOLD_RGB = '212, 168, 90'    // same colour for rgba() strings

const MAP_IMG_SRC = '/images/world-map.jpg'

/* ---- Sampling knobs ---- */
const SAMPLE_MAX_W = 800           // downscale source image to this width for sampling
const GRID_STEP = 6                // pixels in sampled space — 6-8 reads as "dotted, not dense"
const LUM_THRESHOLD = 110          // 0-255; pixels brighter than this become a dot
const GRID_JITTER = 0.5            // ±half a step of randomness so dots don't read as a lattice

/* ---- Look knobs ---- */
const BASE_DOT_RADIUS = 1.4        // CSS pixels (canvas scales by DPR at draw time)
const BASE_ALPHA_MIN = 0.32
const BASE_ALPHA_MAX = 0.72
const TWINKLE_AMPL = 0.15          // ±this around each dot's baseAlpha
const TWINKLE_FREQ_MIN = 0.22      // radians/sec — slow, multi-second periods
const TWINKLE_FREQ_MAX = 0.55

/* ---- City pulse knobs ---- */
const CITY_CORE_RADIUS = 3.2       // CSS px
const CITY_HALO_RADIUS = 26        // soft static glow
const CITY_HALO_ALPHA = 0.18       // matte, not neon
const CITY_PULSE_MIN_R = 6
const CITY_PULSE_MAX_R = 24
const CITY_PULSE_PERIOD = 3.6      // seconds per pulse
const CITY_PULSE_RING_ALPHA = 0.38 // peak ring alpha at t=0

/* Approximate normalised hub positions on the world-map image
 * (x and y in 0..1). Tunable once we see it in the browser. */
const CITY_NODES: ReadonlyArray<{ nx: number; ny: number }> = [
  { nx: 0.26, ny: 0.38 }, // NE US (NYC-ish)
  { nx: 0.48, ny: 0.32 }, // W Europe (London-ish)
  { nx: 0.83, ny: 0.42 }, // E Asia (Tokyo-ish)
  { nx: 0.34, ny: 0.68 }, // SE Brazil (São Paulo)
  { nx: 0.60, ny: 0.46 }, // Middle East (Dubai-ish)
  { nx: 0.77, ny: 0.58 }, // SE Asia (Singapore-ish)
]

type Dot = {
  sx: number      // source-image pixel x
  sy: number      // source-image pixel y
  baseA: number   // baseline alpha
  phase: number   // 0..2π
  freq: number    // rad/sec
}

type City = { nx: number; ny: number; phase: number }

export default function DottedWorldMap() {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const wrapper = wrapperRef.current
    const canvas = canvasRef.current
    if (!wrapper || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let mounted = true
    let rafId: number | null = null
    let dots: Dot[] = []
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

    /* Cover-fit transform — same behaviour as background-size:cover on the
     * original .opening-mapbg, so the dot field crops/scales identically. */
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

      // --- Field of twinkling dots ---
      ctx.fillStyle = GOLD
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i]
        let a = d.baseA + Math.sin(tSec * d.freq + d.phase) * TWINKLE_AMPL
        if (a < 0) a = 0
        else if (a > 1) a = 1
        ctx.globalAlpha = a
        const cx = d.sx * scale + offX
        const cy = d.sy * scale + offY
        ctx.beginPath()
        ctx.arc(cx, cy, BASE_DOT_RADIUS, 0, Math.PI * 2)
        ctx.fill()
      }

      // --- City nodes: soft static halo + expanding ring + bright core ---
      for (let i = 0; i < cities.length; i++) {
        const c = cities[i]
        const cx = c.nx * imgW * scale + offX
        const cy = c.ny * imgH * scale + offY

        // Soft static halo behind the core for a matte glow.
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, CITY_HALO_RADIUS)
        grad.addColorStop(0, `rgba(${GOLD_RGB}, ${CITY_HALO_ALPHA})`)
        grad.addColorStop(1, `rgba(${GOLD_RGB}, 0)`)
        ctx.globalAlpha = 1
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(cx, cy, CITY_HALO_RADIUS, 0, Math.PI * 2)
        ctx.fill()

        // Expanding ring — sonar-style pulse, slow and gentle.
        let phase = (tSec / CITY_PULSE_PERIOD + c.phase) % 1
        if (phase < 0) phase += 1
        const r = CITY_PULSE_MIN_R + (CITY_PULSE_MAX_R - CITY_PULSE_MIN_R) * phase
        ctx.globalAlpha = (1 - phase) * CITY_PULSE_RING_ALPHA
        ctx.strokeStyle = GOLD
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
        ctx.stroke()

        // Bright matte core (still capped well below white).
        ctx.globalAlpha = 0.82
        ctx.fillStyle = GOLD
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
      ctx.fillStyle = GOLD
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i]
        ctx.globalAlpha = d.baseA
        const cx = d.sx * scale + offX
        const cy = d.sy * scale + offY
        ctx.beginPath()
        ctx.arc(cx, cy, BASE_DOT_RADIUS, 0, Math.PI * 2)
        ctx.fill()
      }
      for (let i = 0; i < cities.length; i++) {
        const c = cities[i]
        const cx = c.nx * imgW * scale + offX
        const cy = c.ny * imgH * scale + offY
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, CITY_HALO_RADIUS)
        grad.addColorStop(0, `rgba(${GOLD_RGB}, ${CITY_HALO_ALPHA})`)
        grad.addColorStop(1, `rgba(${GOLD_RGB}, 0)`)
        ctx.globalAlpha = 1
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(cx, cy, CITY_HALO_RADIUS, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = 0.82
        ctx.fillStyle = GOLD
        ctx.beginPath()
        ctx.arc(cx, cy, CITY_CORE_RADIUS, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    resize()

    // Sample the map image into a dot field on first load.
    const img = new Image()
    img.decoding = 'async'
    img.src = MAP_IMG_SRC
    img.onload = () => {
      if (!mounted) return
      imgW = img.naturalWidth
      imgH = img.naturalHeight

      const scale = Math.min(1, SAMPLE_MAX_W / imgW)
      const sw = Math.max(1, Math.round(imgW * scale))
      const sh = Math.max(1, Math.round(imgH * scale))
      const off = document.createElement('canvas')
      off.width = sw
      off.height = sh
      const offCtx = off.getContext('2d', { willReadFrequently: true })
      if (!offCtx) return
      offCtx.drawImage(img, 0, 0, sw, sh)
      let data: ImageData
      try {
        data = offCtx.getImageData(0, 0, sw, sh)
      } catch {
        // Same-origin so this shouldn't throw, but if it does we just stay blank.
        return
      }
      const bytes = data.data
      const invScale = 1 / scale
      const collected: Dot[] = []
      for (let y = 0; y < sh; y += GRID_STEP) {
        for (let x = 0; x < sw; x += GRID_STEP) {
          const i = (y * sw + x) * 4
          // Rec.709 luminance — picks the lit parts of the map.
          const lum = 0.2126 * bytes[i] + 0.7152 * bytes[i + 1] + 0.0722 * bytes[i + 2]
          if (lum < LUM_THRESHOLD) continue
          const jx = (Math.random() - 0.5) * GRID_STEP * GRID_JITTER
          const jy = (Math.random() - 0.5) * GRID_STEP * GRID_JITTER
          collected.push({
            sx: (x + jx) * invScale,
            sy: (y + jy) * invScale,
            baseA: BASE_ALPHA_MIN + Math.random() * (BASE_ALPHA_MAX - BASE_ALPHA_MIN),
            phase: Math.random() * Math.PI * 2,
            freq: TWINKLE_FREQ_MIN + Math.random() * (TWINKLE_FREQ_MAX - TWINKLE_FREQ_MIN),
          })
        }
      }
      dots = collected
      cities = CITY_NODES.map((c) => ({
        nx: c.nx,
        ny: c.ny,
        phase: Math.random() * Math.PI * 2,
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
    }
  }, [])

  return (
    <div ref={wrapperRef} className="opening-dotmap" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  )
}
