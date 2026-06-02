import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

/* ============================================================
   INTRO TIMING KNOBS — milliseconds. Tune these to adjust the
   feel of the loading screen. Everything else derives from them.
   The group scale during INFLOW is LOCKED to particle arrival
   progress (feed-up from FEED_START_SCALE to 1.0). During HOLD
   the wordmark gently FLOATS — no scale animation, no bounce.
   ============================================================ */
const INFLOW_MS = 1800           // particles swirl in (easeOutQuart) — scale feeds up in lockstep
const SWIRL = 1.5                // swirl strength: 0 = straight, higher = more curve
const FEED_START_SCALE = 0.82    // wordmark starts smaller, grows as particles feed in
const HOLD_MS = 2000             // ambient FLOAT hold at max size — slow, beautiful beat
const FLOAT_AMP = 0.04           // float amplitude in world units (Y bob; X sway = half)
const FLOAT_SPEED = 1.3          // float angular speed; period ≈ 2π/FLOAT_SPEED ≈ 4.8s
const DISSIPATE_MS = 3000        // upward-and-outward dissipate (slow, gradual)
/* ============================================================ */

/* ------------------------------------------------------------------ *
 * One-shot intro particle splash. Phase durations come from the three
 * top-of-file MS knobs (INFLOW_MS / HOLD_MS / DISSIPATE_MS) plus SWIRL,
 * FEED_START_SCALE, FLOAT_AMP, FLOAT_SPEED. ~46k particles total,
 * sampled in two passes for density.
 *
 * Timeline (forward, non-looping) with the current knob values:
 *   INFLOW    1.8s — uProgress 0→1 (easeOutQuart). Particles swirl in
 *                    via a vortex curve: each particle's offset-from-
 *                    target is rotated by an angle that peaks mid-flight
 *                    (sin(πp)) with per-particle sign and magnitude.
 *                    Lands cleanly at the (currently smaller) wordmark.
 *                    FEEDING: the group scale is locked to uProgress —
 *                    FEED_START_SCALE → 1.0 — so the wordmark visibly
 *                    grows BECAUSE particles are arriving, not as a
 *                    decoupled tween. Max scale (1.0) is reached the
 *                    instant the last particles settle. No position
 *                    float yet — the gather lands on a stationary point.
 *   HOLD      2.0s — group scale held at 1.0. FLOAT: the whole group
 *                    drifts on a slow sine — vertical bob ±FLOAT_AMP
 *                    and horizontal sway ±FLOAT_AMP/2 at 65% of the
 *                    base frequency, so it traces a lazy elongated
 *                    Lissajous curve. Period ≈ 4.8s, so the HOLD shows
 *                    about half a float cycle. Float ramps in over
 *                    0.4s at the start of HOLD so it doesn't appear
 *                    abruptly. Shader's per-particle drift (≤0.022) and
 *                    opacity shimmer (±10%) continue underneath — the
 *                    float is the macro motion, the shader is the micro.
 *   DISSIPATE 3.0s — uProgress 1→0 (smoothstep ease-in-out). Particles
 *                    drift upward-and-outward via aScatter. Linear uFade.
 *                    The float ramps out over the first ~1.0s of
 *                    dissipate so the group is back at origin while the
 *                    particles drift out — no lingering positional bias.
 * Total: 6.8s. LoravoIntro begins the hero cross-fade at TOTAL - 1.4s
 * so the overlay fade and hero reveal overlap the LAST 1.4s of the
 * dissipate — matching the home section's blur+opacity in-transition
 * duration so they land together. No empty black moment.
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
const HOLD = HOLD_MS / 1000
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
    let groupScale = 1
    let floatAmount = 0 // 0 → 1 multiplier on the FLOAT amplitude

    if (t < INFLOW) {
      // INFLOW + FEEDING — uProgress eased via easeOutQuart and the
      // group scale is locked to it: FEED_START_SCALE → 1.0. The
      // wordmark visibly grows because particles are arriving, not as
      // a decoupled tween. Max scale (1.0) lands the instant the last
      // particles settle. No float yet — gather lands on a still point.
      const e = t / INFLOW
      progress = 1 - Math.pow(1 - e, 4)
      groupScale = FEED_START_SCALE + (1 - FEED_START_SCALE) * progress
    } else if (t < INFLOW + HOLD) {
      // HOLD — max size, no scale animation. The FLOAT ramps in over
      // the first 0.4s of HOLD so it doesn't appear abruptly. Shader's
      // per-particle drift + opacity shimmer continue underneath.
      progress = 1
      groupScale = 1
      const phaseT = t - INFLOW
      const rampIn = Math.min(1, phaseT / 0.4)
      floatAmount = rampIn * rampIn * (3 - 2 * rampIn) // smoothstep
    } else if (t < TOTAL) {
      // DISSIPATE — unchanged smoothstep ease-in-out. Float ramps OUT
      // over the first 1/3 of dissipate so the group is back at origin
      // while particles drift outward — no lingering positional bias.
      const e = (t - INFLOW - HOLD) / DISSIPATE
      const easedE = e * e * (3 - 2 * e)
      progress = 1 - easedE
      fade = 1 - e
      const rampOut = Math.max(0, 1 - e * 3)
      floatAmount = rampOut * rampOut * (3 - 2 * rampOut)
    } else {
      progress = 0
      fade = 0
      doneFiredRef.current = true
      onSequenceComplete()
    }

    // Ambient float — slow sine drift on the whole group. Y is the
    // vertical bob (full amplitude); X is the horizontal sway at half
    // amplitude and 65% frequency for a lazy elongated curve. Driven by
    // the global clock so it's continuous across phases — only the
    // floatAmount multiplier gates when it's visible.
    const clk = state.clock.elapsedTime
    const floatY =
      Math.sin(clk * FLOAT_SPEED) * FLOAT_AMP * floatAmount
    const floatX =
      Math.cos(clk * FLOAT_SPEED * 0.65) * FLOAT_AMP * 0.5 * floatAmount

    mat.uniforms.uProgress.value = Math.max(0, progress)
    mat.uniforms.uTime.value = state.clock.elapsedTime
    mat.uniforms.uFade.value = Math.max(0, fade)
    mat.uniforms.uBrightness.value = 1

    if (groupRef.current) {
      // Group scale = viewport scale × feed-up. Position carries the
      // float — applied in world space so the scale (which pivots on
      // group origin in LOCAL space) is centred exactly on the wordmark
      // regardless of the float offset. No lurch.
      groupRef.current.scale.setScalar(responsiveScale * groupScale)
      groupRef.current.position.set(floatX, floatY, 0)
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
 * cross-fade math (ASSEMBLE + EXPAND + DISSIPATE − HERO_OVERLAP_S).
 * With PULSE removed, EXPAND = HOLD so the cross-fade math still
 * equals TOTAL. */
export const INTRO_TIMELINE = {
  ASSEMBLE: INFLOW,
  EXPAND: HOLD,
  DISSIPATE,
  TOTAL,
  RM_HOLD,
  /* The hero cross-fade overlaps only the LAST HERO_OVERLAP_S of the
   * dissipate — the gentle drift gets clear runway first. */
  HERO_OVERLAP_S: 1.4,
} as const
