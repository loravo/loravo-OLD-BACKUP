import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

/* ============================================================
   INTRO TIMING KNOBS — milliseconds. Tune these three values
   to adjust the feel of the loading screen. Everything else in
   the file derives from them.
   ============================================================ */
const ASSEMBLE_MS = 1500    // particles snap together (easeOutCubic)
const HOLD_MS = 2400         // assembled wordmark holds + breathes
const DISSIPATE_MS = 3000    // upward-and-outward dissipate
/* ============================================================ */

/* ------------------------------------------------------------------ *
 * One-shot intro particle splash. Phase durations come from the three
 * top-of-file MS knobs (ASSEMBLE_MS / HOLD_MS / DISSIPATE_MS).
 * Timeline (forward, non-looping) with the current knob values:
 *   ASSEMBLE  1.5s — uProgress 0 → 1 (easeOutCubic — quick gather with a
 *                    soft tail). Small uniform per-particle stagger 0.15
 *                    so letters coalesce together cleanly. Traveling
 *                    opacity floor 0.35 keeps particles visible the whole
 *                    drift inward.
 *   EXPAND    2.4s — uProgress held at 1; group scale 1 → 1.06
 *                    (easeOutCubic) and brightness 1 → 1.12 — the breath.
 *                    Subtle ±0.03 world group drift + shader opacity
 *                    shimmer give a quiet "living" quality.
 *   DISSIPATE 3.0s — uProgress 1 → 0 (smoothstep ease-in-out — smooth
 *                    gradual acceleration). Per-particle scatter
 *                    direction is 60% straight up + 40% radial-out with
 *                    ±63° variance — drifts upward-and-outward like
 *                    dust. Linear uFade 1 → 0. Slow so the dispersal
 *                    lingers.
 * Total: 6.9s. LoravoIntro begins the hero cross-fade at TOTAL - 0.7s
 * so the overlay fade and hero reveal overlap only the LAST 0.7s of
 * the dissipate — no empty black moment.
 * onSequenceComplete fires once at t = TOTAL.
 *
 * Sampling step 3 → ~30k wordmark particles. A separate AmbientMotes
 * component renders ~120 sparse champagne motes drifting slowly behind
 * the wordmark for restrained background richness.
 *
 * Fragment shader splits each dot into a tight bright core + wide soft
 * bloom halo — the halo gives the gold its luminous radiance while the
 * core stays bounded so dense overlap on letter strokes never clips to
 * white. Cores remain champagne; halos blend gently into space.
 * ------------------------------------------------------------------ */

/* Derived from the top-of-file MS knobs above. Do not edit these — they
 * read from ASSEMBLE_MS / HOLD_MS / DISSIPATE_MS. */
const ASSEMBLE = ASSEMBLE_MS / 1000
const EXPAND = HOLD_MS / 1000
const DISSIPATE = DISSIPATE_MS / 1000
const TOTAL = ASSEMBLE + EXPAND + DISSIPATE
const EXPAND_PEAK_SCALE = 1.06
/* Brightness peak during EXPAND — multiplied into fragment colour for a
 * subtle "breath" lift before dissipate. */
const EXPAND_PEAK_BRIGHTNESS = 1.12

/* Reduced-motion: skip the animated phases. Hold the assembled wordmark
 * briefly, then fire onSequenceComplete so the overlay can cross-fade. */
const RM_HOLD = 0.6

/* Lower sampling step → denser letterforms (~75% more particles than
 * step=4). 30k-ish particles renders comfortably in modern WebGL. */
const SAMPLE_STEP = 3
/* Splash-sized particle: bigger than the hero version (was 25) so the
 * letterforms still read as filled gold at viewport-splash scale. */
const PARTICLE_SIZE = 38
/* Substantially increased so particles fly well past every viewport edge
 * during dissipate — a full-bleed radial warp, not a contained scatter. */
const SCATTER_DIST = 40
const SPREAD = 3.5
const COLOR_CORE = '#e3cfa0'
const COLOR_EDGE = '#b08a3c'

const TEX_W = 1700
const TEX_H = 420
/* Reference world width built into the geometry. The group is dynamically
 * scaled in useFrame so the on-screen wordmark always spans
 * VIEWPORT_FILL_RATIO of viewport width regardless of aspect ratio. */
const TARGET_WORLD_WIDTH = 8
/* Wordmark spans ~57% of viewport width — ~12% smaller than the previous
 * 0.65, slightly more contained while still hero-sized. */
const VIEWPORT_FILL_RATIO = 0.572
const TARGET_FILL_RATIO = 0.86

const FONT_WEIGHT = 500
const LETTER_SPACING_EM = 0.35
const FONT_LOAD_SPEC = `${FONT_WEIGHT} 220px "Cinzel"`

const VERTEX_SHADER = /* glsl */ `
attribute vec3 aScatter;
attribute vec3 aColor;
attribute float aRand;
uniform float uProgress;
uniform float uTime;
uniform float uSize;
varying vec3 vCol;
varying float vA;
void main() {
  vCol = aColor;
  // Small uniform per-particle stagger so all letters gather together
  // cleanly even at the much faster assemble pace — no stragglers, no
  // chaotic pop, just a quick clean coalesce.
  float st = 0.15;
  float p = clamp(uProgress * (1.0 + st) - aRand * st, 0.0, 1.0);
  p = p * p * (3.0 - 2.0 * p);
  vec3 pos = mix(aScatter, position, p);
  float hold = smoothstep(0.85, 1.0, uProgress);
  pos += hold * 0.022 * vec3(
    sin(uTime * 1.3 + aRand * 30.0),
    cos(uTime * 1.1 + aRand * 21.0),
    sin(uTime * 0.9 + aRand * 12.0)
  );
  // Per-particle opacity shimmer (±10%) during hold — a quiet "living"
  // quality that stays subtle enough not to disturb readability.
  float shimmer = 1.0 + hold * 0.10 * sin(uTime * 2.0 + aRand * 40.0);
  // Higher traveling opacity floor (was 0.2) — particles stay clearly
  // visible the whole time they drift inward, so the gather reads from
  // the very first frame instead of just the final settle.
  vA = (0.35 + 0.65 * p) * shimmer;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = uSize * (0.55 + 0.6 * p) / -mv.z;
  gl_Position = projectionMatrix * mv;
}
`

const FRAGMENT_SHADER = /* glsl */ `
varying vec3 vCol;
varying float vA;
uniform float uFade;
uniform float uBrightness;
void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float d = dot(uv, uv);
  if (d > 1.0) discard;
  // Split into a tight bright core and a wider soft bloom halo. The
  // halo is what gives the gold its luminous radiance; the core stays
  // bounded so dense overlap on letter strokes doesn't clip to white.
  float core = smoothstep(0.5, 0.0, d);  // tight inner dot
  float halo = smoothstep(1.0, 0.0, d);  // wide soft glow
  float colorMag = core * 0.30 + halo * 0.40;  // peak ~0.70 at centre (was 0.6)
  // Alpha uses the wide halo so the bloom blends gently into space and
  // the dots stay readable as dots with a glowing aura.
  // uBrightness lifts during EXPAND for the "breath" beat. uFade drives
  // the dissipate phase 1 → 0.
  gl_FragColor = vec4(vCol * colorMag * uBrightness, halo * vA * uFade);
}
`

type Attrs = {
  positions: Float32Array
  scatters: Float32Array
  colors: Float32Array
  rands: Float32Array
}

type FieldProps = {
  onSequenceComplete: () => void
}

function IntroParticleField({ onSequenceComplete }: FieldProps) {
  const [attrs, setAttrs] = useState<Attrs | null>(null)
  const matRef = useRef<THREE.ShaderMaterial>(null)
  const groupRef = useRef<THREE.Group>(null)
  const elapsedRef = useRef(0)
  const doneFiredRef = useRef(false)
  const reducedMotionRef = useRef(false)
  // useThree subscribes the component to viewport changes (resize) so the
  // responsive scale recomputes naturally when the window changes size.
  useThree()

  useEffect(() => {
    if (typeof window === 'undefined') return
    reducedMotionRef.current = window
      .matchMedia('(prefers-reduced-motion: reduce)')
      .matches
  }, [])

  useEffect(() => {
    let cancelled = false

    async function ensureCinzel(): Promise<void> {
      if (typeof document === 'undefined' || !document.fonts) return
      try {
        await document.fonts.ready
        await document.fonts.load(FONT_LOAD_SPEC)
      } catch {
        /* fall through */
      }
      if (!document.fonts.check(FONT_LOAD_SPEC)) {
        await new Promise((r) => setTimeout(r, 200))
        try {
          await document.fonts.load(FONT_LOAD_SPEC)
        } catch {
          /* still might miss; the canvas will use the next fallback */
        }
      }
    }

    async function build() {
      await ensureCinzel()
      if (cancelled) return

      const canvas = document.createElement('canvas')
      canvas.width = TEX_W
      canvas.height = TEX_H
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return

      type CtxWithLetterSpacing = CanvasRenderingContext2D & {
        letterSpacing?: string
      }
      const ctxLs = ctx as CtxWithLetterSpacing

      ctx.fillStyle = '#fff'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'

      let fontSize = 220
      const targetW = TEX_W * TARGET_FILL_RATIO
      while (fontSize > 60) {
        ctx.font = `${FONT_WEIGHT} ${fontSize}px "Cinzel", "Times New Roman", serif`
        ctxLs.letterSpacing = `${LETTER_SPACING_EM * fontSize}px`
        const m = ctx.measureText('LORAVO')
        if (m.width <= targetW) break
        fontSize -= 4
      }

      ctx.font = `${FONT_WEIGHT} ${fontSize}px "Cinzel", "Times New Roman", serif`
      ctxLs.letterSpacing = `${LETTER_SPACING_EM * fontSize}px`
      ctx.fillText('LORAVO', TEX_W / 2, TEX_H / 2)

      const img = ctx.getImageData(0, 0, TEX_W, TEX_H)
      const data = img.data

      const xs: number[] = []
      const ys: number[] = []
      for (let y = 0; y < TEX_H; y += SAMPLE_STEP) {
        const rowBase = y * TEX_W
        for (let x = 0; x < TEX_W; x += SAMPLE_STEP) {
          if (data[(rowBase + x) * 4 + 3] > 128) {
            xs.push(x)
            ys.push(y)
          }
        }
      }

      const N = xs.length
      if (N === 0 || cancelled) return

      let minX = Infinity
      let maxX = -Infinity
      let minY = Infinity
      let maxY = -Infinity
      for (let i = 0; i < N; i++) {
        const x = xs[i]
        const y = ys[i]
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
      const cx = (minX + maxX) / 2
      const cy = (minY + maxY) / 2
      const scale = TARGET_WORLD_WIDTH / Math.max(1, maxX - minX)

      const positions = new Float32Array(N * 3)
      const scatters = new Float32Array(N * 3)
      const colors = new Float32Array(N * 3)
      const rands = new Float32Array(N)

      const core = new THREE.Color(COLOR_CORE)
      const edge = new THREE.Color(COLOR_EDGE)
      const tmp = new THREE.Color()

      for (let i = 0; i < N; i++) {
        const wx = (xs[i] - cx) * scale
        const wy = -(ys[i] - cy) * scale
        const wz = (Math.random() - 0.5) * 0.5

        positions[i * 3] = wx
        positions[i * 3 + 1] = wy
        positions[i * 3 + 2] = wz

        // Per-particle drift direction biased gently upward-and-outward:
        //   60% straight up (π/2) + 40% radial-out (atan2 of particle's
        //   position from centre) → graceful "lift", not a torn explosion.
        // ±63° random variance per particle keeps it dust-like and even.
        const radialAngle = Math.atan2(wy, wx)
        const baseAngle = (Math.PI / 2) * 0.6 + radialAngle * 0.4
        const angle =
          baseAngle + (Math.random() - 0.5) * Math.PI * 0.7
        const r = SCATTER_DIST * (0.5 + Math.random())
        scatters[i * 3] =
          Math.cos(angle) * r + (Math.random() - 0.5) * SPREAD
        scatters[i * 3 + 1] =
          Math.sin(angle) * r + (Math.random() - 0.5) * SPREAD
        scatters[i * 3 + 2] = (Math.random() - 0.5) * SCATTER_DIST * 0.4

        tmp.lerpColors(core, edge, Math.random())
        colors[i * 3] = tmp.r
        colors[i * 3 + 1] = tmp.g
        colors[i * 3 + 2] = tmp.b

        rands[i] = Math.random()
      }

      if (!cancelled) {
        setAttrs({ positions, scatters, colors, rands })
      }
    }

    build()
    return () => {
      cancelled = true
    }
  }, [])

  const geometry = useMemo(() => {
    if (!attrs) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(attrs.positions, 3))
    g.setAttribute('aScatter', new THREE.BufferAttribute(attrs.scatters, 3))
    g.setAttribute('aColor', new THREE.BufferAttribute(attrs.colors, 3))
    g.setAttribute('aRand', new THREE.BufferAttribute(attrs.rands, 1))
    return g
  }, [attrs])

  useEffect(() => {
    return () => {
      if (geometry) geometry.dispose()
    }
  }, [geometry])

  const uniforms = useMemo(
    () => ({
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uSize: { value: PARTICLE_SIZE },
      uFade: { value: 1 },
      uBrightness: { value: 1 },
    }),
    [],
  )

  useFrame((state, delta) => {
    const mat = matRef.current
    if (!mat || doneFiredRef.current) return

    // Responsive scale — the wordmark always spans
    // VIEWPORT_FILL_RATIO of viewport width regardless of aspect ratio.
    // Read each frame from state.viewport so it tracks resize live.
    const responsiveScale =
      (state.viewport.width * VIEWPORT_FILL_RATIO) / TARGET_WORLD_WIDTH

    if (reducedMotionRef.current) {
      mat.uniforms.uProgress.value = 1
      mat.uniforms.uTime.value = state.clock.elapsedTime
      mat.uniforms.uFade.value = 1
      mat.uniforms.uBrightness.value = 1
      if (groupRef.current) {
        groupRef.current.scale.setScalar(responsiveScale)
        groupRef.current.position.set(0, 0, 0)
      }
      elapsedRef.current += delta
      if (elapsedRef.current >= RM_HOLD) {
        doneFiredRef.current = true
        onSequenceComplete()
      }
      return
    }

    elapsedRef.current += delta
    const t = elapsedRef.current

    let progress: number
    let beatScale = 1
    let fade = 1
    let brightness = 1
    let driftX = 0
    let driftY = 0

    if (t < ASSEMBLE) {
      // easeOutCubic on the assemble driver — quick start so particles
      // snap together rapidly, soft tail so the final settle isn't
      // jarring. Combined with the higher vA floor (0.35) the gather
      // reads cleanly the whole time even at sub-second pace.
      const e = t / ASSEMBLE
      progress = 1 - Math.pow(1 - e, 3)
    } else if (t < ASSEMBLE + EXPAND) {
      progress = 1
      const e = (t - ASSEMBLE) / EXPAND
      const eased = 1 - Math.pow(1 - e, 3) // easeOutCubic
      beatScale = 1 + (EXPAND_PEAK_SCALE - 1) * eased
      brightness = 1 + (EXPAND_PEAK_BRIGHTNESS - 1) * eased
      // Very gentle group drift during the hold — a tiny "living" sway,
      // small enough that the wordmark stays perfectly readable.
      driftX = Math.cos(state.clock.elapsedTime * 0.6) * 0.03
      driftY = Math.sin(state.clock.elapsedTime * 0.5) * 0.03
    } else if (t < TOTAL) {
      // Smoothstep ease-in-out on the dissipate progress — smooth
      // gradual acceleration, not an instant burst. Particles peak
      // velocity in mid-dissipate.
      const e = (t - ASSEMBLE - EXPAND) / DISSIPATE
      const easedE = e * e * (3 - 2 * e)
      progress = 1 - easedE
      beatScale = EXPAND_PEAK_SCALE
      brightness = EXPAND_PEAK_BRIGHTNESS
      // Linear uFade so particles stay visible while they drift, fading
      // evenly across the cloud. Shader's per-particle staggered vA gives
      // the per-particle fade variation.
      fade = 1 - e
    } else {
      progress = 0
      fade = 0
      doneFiredRef.current = true
      onSequenceComplete()
    }

    mat.uniforms.uProgress.value = Math.max(0, progress)
    mat.uniforms.uTime.value = state.clock.elapsedTime
    mat.uniforms.uFade.value = Math.max(0, fade)
    mat.uniforms.uBrightness.value = brightness

    if (groupRef.current) {
      groupRef.current.scale.setScalar(responsiveScale * beatScale)
      groupRef.current.position.set(driftX, driftY, 0)
    }
  })

  if (!geometry) return null

  return (
    <group ref={groupRef}>
      <points geometry={geometry}>
        <shaderMaterial
          ref={matRef}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          vertexShader={VERTEX_SHADER}
          fragmentShader={FRAGMENT_SHADER}
          uniforms={uniforms}
        />
      </points>
    </group>
  )
}

/* ------------------------------------------------------------------ *
 * Ambient gold motes — sparse field of faint particles drifting slowly
 * behind the wordmark for visual richness. Low count, low opacity, slow
 * drift — restrained, not obvious, never competes with the wordmark.
 * ------------------------------------------------------------------ */

const MOTE_COUNT = 120

const MOTE_VERT = /* glsl */ `
attribute float aRand;
uniform float uTime;
varying float vA;
void main() {
  vec3 pos = position;
  // Slow per-particle drift — each mote follows its own gentle path.
  pos.y += sin(uTime * 0.08 + aRand * 25.0) * 0.6;
  pos.x += cos(uTime * 0.05 + aRand * 17.0) * 0.4;
  // Subtle opacity shimmer so the field "breathes" gently.
  vA = 0.12 + 0.08 * sin(uTime * 0.3 + aRand * 30.0);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = 7.0 / -mv.z;
  gl_Position = projectionMatrix * mv;
}
`

const MOTE_FRAG = /* glsl */ `
varying float vA;
void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float d = dot(uv, uv);
  if (d > 1.0) discard;
  float g = smoothstep(1.0, 0.0, d);
  // Champagne gold matching the wordmark core, additively blended at low
  // intensity so the motes register as faint glints, not bright sparks.
  vec3 col = vec3(0.89, 0.81, 0.63);
  gl_FragColor = vec4(col * g * 0.5, g * vA);
}
`

function AmbientMotes() {
  const matRef = useRef<THREE.ShaderMaterial>(null)

  const geometry = useMemo(() => {
    const positions = new Float32Array(MOTE_COUNT * 3)
    const rands = new Float32Array(MOTE_COUNT)
    for (let i = 0; i < MOTE_COUNT; i++) {
      // Wide 3D spread — the motes can sit on either side of the
      // wordmark and behind it; -mv.z scaling makes farther ones smaller.
      positions[i * 3] = (Math.random() - 0.5) * 16
      positions[i * 3 + 1] = (Math.random() - 0.5) * 10
      positions[i * 3 + 2] = (Math.random() - 0.5) * 6 - 2
      rands[i] = Math.random()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('aRand', new THREE.BufferAttribute(rands, 1))
    return g
  }, [])

  useEffect(() => {
    return () => {
      geometry.dispose()
    }
  }, [geometry])

  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), [])

  useFrame((state) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = state.clock.elapsedTime
    }
  })

  return (
    <points geometry={geometry}>
      <shaderMaterial
        ref={matRef}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        vertexShader={MOTE_VERT}
        fragmentShader={MOTE_FRAG}
        uniforms={uniforms}
      />
    </points>
  )
}

type Props = {
  onSequenceComplete?: () => void
}

export default function ParticleWordmark({ onSequenceComplete }: Props) {
  return (
    <Canvas
      camera={{ position: [0, 0, 5], fov: 50 }}
      gl={{ alpha: true, antialias: true }}
      dpr={[1, 2]}
      style={{
        background: 'transparent',
        cursor: 'default',
        width: '100%',
        height: '100%',
      }}
    >
      <AmbientMotes />
      <IntroParticleField onSequenceComplete={onSequenceComplete ?? (() => {})} />
    </Canvas>
  )
}

/* Re-export the timeline constants so LoravoIntro can fire its callbacks
 * on the exact same clock the field uses. */
export const INTRO_TIMELINE = {
  ASSEMBLE,
  EXPAND,
  DISSIPATE,
  TOTAL,
  RM_HOLD,
  /* The hero cross-fade overlaps only the LAST HERO_OVERLAP_S of the
   * dissipate — the gentle drift gets clear runway first. */
  HERO_OVERLAP_S: 0.7,
} as const
