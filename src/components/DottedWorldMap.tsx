import { useEffect, useRef } from 'react'

/* ============================================================
   City-node overlay for the Opening map. Renders a single <canvas>
   filling its parent. The dotted-continent silhouette is supplied by
   the .opening-mapbg raster underneath; this canvas draws ONLY the
   six city nodes — soft halo, slow sonar ring, bright matte core.
   ============================================================ */

const GOLD = '#d4a85a'             // matches CSS token --gold
const GOLD_RGB = '212, 168, 90'    // same colour for rgba() strings

/* The image is still loaded so we can read its natural dimensions —
 * city positions are normalised against them, and the canvas uses the
 * same cover-fit transform as .opening-mapbg so the nodes land on the
 * countries they're meant to. */
const MAP_IMG_SRC = '/images/world-map.jpg'

/* ---- City pulse knobs ---- */
const CITY_CORE_RADIUS = 3.2       // CSS px
const CITY_HALO_RADIUS = 26        // soft static glow
const CITY_HALO_ALPHA = 0.18       // matte, not neon
const CITY_PULSE_MIN_R = 6
const CITY_PULSE_MAX_R = 24
const CITY_PULSE_PERIOD = 3.6      // seconds per pulse
const CITY_PULSE_RING_ALPHA = 0.38 // peak ring alpha at t=0

/* Normalised hub positions (x and y in 0..1) measured directly from the
 * bright city glows in /public/images/world-map.jpg by luminance peak
 * detection + non-max suppression. Index order is stable; later card
 * content is keyed by index. NOTE: the image has no Middle East glow —
 * slot 4 was previously "Dubai-ish" and now holds Australia instead. */
const CITY_NODES: ReadonlyArray<{ nx: number; ny: number }> = [
  { nx: 0.3050, ny: 0.3889 }, // NE US (NYC-ish)
  { nx: 0.5203, ny: 0.3698 }, // Europe (central — east of London)
  { nx: 0.7428, ny: 0.4081 }, // E Asia (China/Japan corridor)
  { nx: 0.3983, ny: 0.6376 }, // SE Brazil (São Paulo-ish)
  { nx: 0.7967, ny: 0.7141 }, // Australia (Sydney-ish) — was "Middle East"
  { nx: 0.7464, ny: 0.5802 }, // SE Asia (Singapore-ish)
]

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
