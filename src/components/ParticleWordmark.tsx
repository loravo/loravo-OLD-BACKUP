import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

/* ------------------------------------------------------------------ *
 * One-shot intro particle splash.
 * Timeline (forward, non-looping):
 *   ASSEMBLE  1.6s — uProgress 0 → 1
 *   EXPAND    0.8s — uProgress = 1; group scale 1 → 1.05 (easeOutCubic)
 *   DISSIPATE 1.2s — uProgress 1 → 0; uFade 1 → 0
 * Total: 3.6s. After DISSIPATE, onSequenceComplete fires once.
 * ------------------------------------------------------------------ */

const ASSEMBLE = 2.4
const EXPAND = 1.3
const DISSIPATE = 1.8
const TOTAL = ASSEMBLE + EXPAND + DISSIPATE
const EXPAND_PEAK_SCALE = 1.06
/* Brightness peak during EXPAND — multiplied into fragment colour for a
 * subtle "breath" lift before dissipate. */
const EXPAND_PEAK_BRIGHTNESS = 1.12

/* Reduced-motion: skip the animated phases. Hold the assembled wordmark
 * briefly, then fire onSequenceComplete so the overlay can cross-fade. */
const RM_HOLD = 0.6

const SAMPLE_STEP = 4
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
const VIEWPORT_FILL_RATIO = 0.65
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
  float st = 0.30;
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
  vA = (0.2 + 0.8 * p) * shimmer;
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
  float g = smoothstep(1.0, 0.0, d);
  // 0.6 multiplier keeps additive blending from peaking at white on
  // densely-stacked dots. uBrightness lifts during EXPAND for the
  // "breath" beat. uFade drives the dissipate phase 1 → 0.
  gl_FragColor = vec4(vCol * g * 0.6 * uBrightness, g * vA * uFade);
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
      // Smoothstep ease-in-out on the progress driver — slow start, slow
      // finish. Combined with the shader's per-particle stagger this
      // produces a graceful flow rather than a snap.
      const e = t / ASSEMBLE
      progress = e * e * (3 - 2 * e)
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
  HERO_OVERLAP_S: 0.6,
} as const
