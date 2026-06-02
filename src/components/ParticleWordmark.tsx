import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

/* ============================================================
   INTRO TIMING KNOBS — milliseconds. Tune these to adjust the
   feel of the loading screen. Everything else derives from them.
   BLOOM_MS sits INSIDE HOLD_MS (HOLD_MS - BLOOM_MS is the breathing
   alive tail before dissipate).
   ============================================================ */
const INFLOW_MS = 1800         // particles swirl in via vortex paths (easeOutQuart)
const SWIRL = 1.5              // swirl strength: 0 = straight, higher = more curve
const BLOOM_MS = 800           // one-shot subtle "expand" bubble — 1 → BLOOM_SCALE → 1
const BLOOM_SCALE = 1.06       // bubble peak scale (1.06 = +6%)
const HOLD_MS = 2400           // total HOLD-phase duration (≥ BLOOM_MS)
const DISSIPATE_MS = 3000      // upward-and-outward dissipate (unchanged)
/* ============================================================ */

/* ------------------------------------------------------------------ *
 * One-shot intro particle splash. Phase durations come from the four
 * top-of-file MS knobs (INFLOW_MS / BLOOM_MS / HOLD_MS / DISSIPATE_MS)
 * plus SWIRL and BLOOM_SCALE. ~46k particles total, sampled in two
 * passes for density — both waves swirl in together during INFLOW.
 *
 * Timeline (forward, non-looping) with the current knob values:
 *   INFLOW    1.8s — uProgress 0→1 (easeOutQuart). Particles swirl in
 *                    via a vortex curve: each particle's offset-from-
 *                    target is rotated by an angle that peaks mid-flight
 *                    (sin(πp)) with per-particle sign and magnitude
 *                    (aRand-driven) so it reads as a gentle organic
 *                    vortex, not a uniform straight-line gather. Lands
 *                    cleanly at base-size LORAVO. SWIRL tunes the arc.
 *   HOLD (2.4s) = BLOOM (0.8s) + breathing alive (1.6s):
 *     • BLOOM 0.8s — one-shot subtle bubble: group scale 1 → BLOOM_SCALE
 *                    (1.06) → 1 via sin(πe), centred on wordmark origin
 *                    (no lurch), with a small +10% brightness lift at
 *                    peak. The only "expand" — small and graceful.
 *     • HOLD 1.6s  — wordmark stays at base size, alive: per-particle
 *                    sine drift (≤0.022 amplitude), per-particle opacity
 *                    shimmer (±10%), and very slow overall breathing
 *                    group scale (±1%, period ~7.85s). All subtle enough
 *                    that the word stays perfectly readable.
 *   DISSIPATE 3.0s — uProgress 1→0 (smoothstep ease-in-out). Particles
 *                    drift upward-and-outward via aScatter (60% up + 40%
 *                    radial-out, ±63° variance). Linear uFade 1→0.
 * Total: 7.2s. LoravoIntro begins the hero cross-fade at TOTAL - 0.7s
 * so the overlay fade and hero reveal overlap only the LAST 0.7s of
 * the dissipate — no empty black moment.
 *
 * Sampling: first pass at SAMPLE_STEP=3 (~30k particles), second pass at
 * SECOND_SAMPLE_STEP=4 with offset 2 (~16k particles → ~46k total). Both
 * passes' particles swirl in together during INFLOW. A separate
 * AmbientMotes component renders ~120 sparse champagne motes drifting
 * slowly behind the wordmark for restrained background richness.
 *
 * Fragment shader splits each dot into a tight bright core + wide soft
 * bloom halo — the halo gives the gold its luminous radiance while the
 * core stays bounded so dense overlap on letter strokes never clips to
 * white. Cores remain champagne; halos blend gently into space.
 * ------------------------------------------------------------------ */

/* Derived from the top-of-file MS knobs above. Do not edit these. */
const INFLOW = INFLOW_MS / 1000
const HOLD = HOLD_MS / 1000         // total hold-phase duration
const BLOOM = BLOOM_MS / 1000       // bloom sub-phase at start of HOLD
const DISSIPATE = DISSIPATE_MS / 1000
const TOTAL = INFLOW + HOLD + DISSIPATE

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
uniform float uProgress;     // 0→1 inflow, 1 hold, 1→0 dissipate
uniform float uTime;
uniform float uSize;
varying vec3 vCol;
varying float vA;

const float SWIRL = ${SWIRL.toFixed(3)};

void main() {
  vCol = aColor;

  // Gather progress with small per-particle stagger
  float st = 0.15;
  float p = clamp(uProgress * (1.0 + st) - aRand * st, 0.0, 1.0);
  p = p * p * (3.0 - 2.0 * p);

  // Straight scatter→target path
  vec3 target = position;
  vec3 straight = mix(aScatter, target, p);

  // Vortex curve — rotate the offset-from-target by an angle that peaks
  // mid-flight (sin(πp) bell). Per-particle sign and magnitude from
  // aRand give each particle its own arc, organic not uniform.
  // The rotation vanishes at p=0 and p=1, so particles still START at
  // aScatter and END exactly at target.
  vec3 offset = straight - target;
  float arc = sin(p * 3.14159);                  // 0 → 1 → 0
  float swirlSign = (aRand - 0.5) * 2.0;         // -1 → 1
  float swirlAngle = SWIRL * swirlSign * arc * 0.6;
  float c = cos(swirlAngle);
  float s = sin(swirlAngle);
  vec2 rotated = vec2(
    c * offset.x - s * offset.y,
    s * offset.x + c * offset.y
  );
  vec3 pos = vec3(target.xy + rotated, target.z + offset.z);

  // Subtle per-particle drift during hold — "alive" position jitter.
  float hold = smoothstep(0.85, 1.0, uProgress);
  pos += hold * 0.022 * vec3(
    sin(uTime * 1.3 + aRand * 30.0),
    cos(uTime * 1.1 + aRand * 21.0),
    sin(uTime * 0.9 + aRand * 12.0)
  );

  // Per-particle opacity shimmer during hold (±10%).
  float shimmer = 1.0 + hold * 0.10 * sin(uTime * 2.0 + aRand * 40.0);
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
  // Tight bright core + wider soft bloom halo. The halo gives the gold
  // its luminous radiance; the core stays bounded so dense overlap on
  // letter strokes doesn't clip to white. uBrightness lifts gently
  // during BLOOM for a soft bubble glow.
  float core = smoothstep(0.5, 0.0, d);
  float halo = smoothstep(1.0, 0.0, d);
  float colorMag = core * 0.30 + halo * 0.40;
  gl_FragColor = vec4(vCol * colorMag * uBrightness, halo * vA * uFade);
}
`

type Attrs = {
  positions: Float32Array
  scatters: Float32Array
  colors: Float32Array
  rands: Float32Array
}

/* Second sampling pass — adds density by hitting positions between the
 * primary SAMPLE_STEP=3 grid. With offset (2,2) the two grids barely
 * overlap, yielding ~16k extra particles on top of the first pass. */
const SECOND_SAMPLE_STEP = 4
const SECOND_SAMPLE_OFFSET = 2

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

      // Primary pass — SAMPLE_STEP grid, the main density backbone.
      for (let y = 0; y < TEX_H; y += SAMPLE_STEP) {
        const rowBase = y * TEX_W
        for (let x = 0; x < TEX_W; x += SAMPLE_STEP) {
          if (data[(rowBase + x) * 4 + 3] > 128) {
            xs.push(x)
            ys.push(y)
          }
        }
      }

      // Secondary pass — offset grid filling between primary samples for
      // extra density. Both passes swirl in together during INFLOW.
      for (
        let y = SECOND_SAMPLE_OFFSET;
        y < TEX_H;
        y += SECOND_SAMPLE_STEP
      ) {
        const rowBase = y * TEX_W
        for (
          let x = SECOND_SAMPLE_OFFSET;
          x < TEX_W;
          x += SECOND_SAMPLE_STEP
        ) {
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
    let fade = 1
    let brightness = 1
    let groupScale = 1

    if (t < INFLOW) {
      // INFLOW — easeOutQuart: slower start, longer graceful settle.
      // The shader applies the per-particle swirl rotation on top.
      const e = t / INFLOW
      progress = 1 - Math.pow(1 - e, 4)
    } else if (t < INFLOW + HOLD) {
      progress = 1
      const phaseT = t - INFLOW
      if (phaseT < BLOOM) {
        // BLOOM — one-shot subtle bubble: 1 → BLOOM_SCALE → 1 over
        // BLOOM_MS via sin(πe). Centred on group origin (= wordmark
        // true centre), so it grows evenly outward without lurch.
        const e = phaseT / BLOOM
        const bell = Math.sin(e * Math.PI)
        groupScale = 1 + (BLOOM_SCALE - 1) * bell
        brightness = 1 + 0.10 * bell
      } else {
        // BREATHING ALIVE — very slow ±1% overall scale on a soft sine.
        // Phase-aligned so it starts at exactly 1.0 (no jump on entry).
        const breathT = phaseT - BLOOM
        groupScale = 1 + 0.01 * Math.sin(breathT * 0.8)
      }
    } else if (t < TOTAL) {
      // DISSIPATE — unchanged smoothstep ease-in-out.
      const e = (t - INFLOW - HOLD) / DISSIPATE
      const easedE = e * e * (3 - 2 * e)
      progress = 1 - easedE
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
      // Group scale combines responsive viewport scale with the BLOOM
      // bubble and the slow HOLD breathing. Position locked at origin so
      // every scale is centred exactly on the wordmark — no lurch.
      groupRef.current.scale.setScalar(responsiveScale * groupScale)
      groupRef.current.position.set(0, 0, 0)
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
 * on the exact same clock the field uses. The ASSEMBLE / EXPAND names
 * are kept as semantic aliases for back-compat with LoravoIntro's
 * cross-fade math (ASSEMBLE + EXPAND + DISSIPATE − HERO_OVERLAP_S). */
export const INTRO_TIMELINE = {
  ASSEMBLE: INFLOW,
  EXPAND: HOLD,
  DISSIPATE,
  TOTAL,
  RM_HOLD,
  /* The hero cross-fade overlaps only the LAST HERO_OVERLAP_S of the
   * dissipate — the gentle drift gets clear runway first. */
  HERO_OVERLAP_S: 0.7,
} as const
