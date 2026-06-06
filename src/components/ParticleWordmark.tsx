import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

/* ============================================================
   INTRO TIMING + LOOK KNOBS — opacity-only assembly.
   Total ≈ 4.6s. Sequence (NOTHING translates per-particle):
     1) FADE-IN     — particles fade up (alpha 0→1) at FINAL tight positions
     2) SOLID IN    — solid LORAVO fades up over the particles
     3) SOLID HOLD  — solid sits at full (shine sweeps L→R during this window)
     4) SOLID OUT   — solid fades; tight particle LORAVO remains
     5) DISSIPATE   — particles fade out in place, slight upward GROUP drift only
   The wordmark CANNOT drift horizontally or change size — there is no scatter
   field, no swirl, no convergence, no group-scale tween, no breathing.
   ============================================================ */
/* ---- Phase durations (ms) ------------------------------------------ */
const INFLOW_MS = 1200             // particles fade in at final positions
const HOLD_MS = 1900               // SOLID_IN + SOLID_HOLD + SOLID_OUT (no tail)
const SHINE_MS = 1100              // L→R shine sweep on the solid plane
const SHINE_START_DELAY_MS = 400   // shine starts 0.4s into HOLD (just after SOLID_IN)
const DISSIPATE_MS = 1500          // particles fade out, slight upward drift
/* ---- Motion (opacity-only; no positional motion per particle) ------- */
const FADE_STAGGER = 0.18          // per-particle fade stagger across INFLOW (organic, not uniform)
const SHIMMER_AMP = 0.015          // calm per-particle opacity twinkle
const DISSIPATE_DRIFT = 0.35       // world units the GROUP drifts up during DISSIPATE
/* ---- Colour (warm bright sparkly gold) — DO NOT TOUCH --------------- */
const GOLD_BODY = '#eaa83c'        // bright warm gold — settled particle + solid body
const GOLD_BODY_EDGE = '#985b08'   // darker warm amber — outer ends of the solid gradient
const GOLD_PEAK = '#ffd84d'        // sparkle highlight peak (shine band centre)
const SHINE_BAND = 0.25            // half-width of the shine band (normalised across wordmark)
const SHINE_INTENSITY = 0.55       // band lift toward GOLD_PEAK on the solid plane
const DESATURATE_AMOUNT = 0.05     // gentle desat — keeps saturation ~80-90%
/* ---- Additive-blend "sparkle" --------------------------------------- */
const PARTICLE_BRIGHTNESS = 1.45   // emissive multiplier
const IN_LETTER_FADE = 0.45        // in-letter alpha while solid is visible
/* ---- Particle sampling ---------------------------------------------- */
const SAMPLE_ALPHA_THRESHOLD = 128 // original pre-tightening value — anti-aliased stroke included
/* ---- Solid title envelope (appear → hold → disappear, inside HOLD) -- */
const SOLID_IN_MS = 700            // solid fade-in
const SOLID_HOLD_MS = 500          // solid at full
const SOLID_OUT_MS = 700           // solid fade-out (fully gone before DISSIPATE)
const SOLID_OPACITY = 1.0
const RESIDUAL_PARTICLE_FRACTION = 0.04 // trimmed halo — fewer loose dots outside letters
/* ============================================================ */

/* '#rrggbb' → GLSL vec3 literal for shader template interpolation. */
function hexToVec3(hex: string): string {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16) / 255
  const g = parseInt(h.slice(2, 4), 16) / 255
  const b = parseInt(h.slice(4, 6), 16) / 255
  return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`
}

/* Derived (do not edit) ---------------------------------------------- */
const INFLOW = INFLOW_MS / 1000
const HOLD = HOLD_MS / 1000
const SHINE = SHINE_MS / 1000
const SHINE_START_DELAY = SHINE_START_DELAY_MS / 1000
const SHINE_ABSOLUTE_START = INFLOW + SHINE_START_DELAY
const DISSIPATE = DISSIPATE_MS / 1000
const TOTAL = INFLOW + HOLD + DISSIPATE

/* Reduced-motion: skip animation, hold briefly, fire complete. */
const RM_HOLD = 0.6

// Original pre-tightening sample step — primary on a 3-pixel grid, secondary
// on a 4-pixel grid. With SAMPLE_ALPHA_THRESHOLD=128 this samples tens of
// thousands of stroke pixels — the wordmark reads densely populated.
const SAMPLE_STEP = 3
const PARTICLE_SIZE = 30

const TEX_W = 1700
const TEX_H = 420
const TARGET_WORLD_WIDTH = 8
const VIEWPORT_FILL_RATIO = 0.572
const TARGET_FILL_RATIO = 0.86

const FONT_WEIGHT = 500
const LETTER_SPACING_EM = 0.35
const FONT_LOAD_SPEC = `${FONT_WEIGHT} 220px "Cinzel"`

/* Vertex shader — POSITION-LOCKED. Each particle stays exactly at its
 * sampled letterform target (BufferGeometry `position`). The only animated
 * quantities are alpha (uProgress fade-in, uSolidOpacity in-letter dim,
 * shimmer) and colour magnitude. No scatter, no swirl, no convergence —
 * the wordmark cannot drift or change size. */
const VERTEX_SHADER = /* glsl */ `
attribute vec3 aColor;
attribute float aRand;
uniform float uProgress;     // 0→1 over INFLOW, stays 1 thereafter
uniform float uTime;
uniform float uSize;
uniform float uSolidOpacity; // 0→1 as solid LORAVO fades in
varying vec3 vCol;
varying float vA;

const float FADE_STAGGER = ${FADE_STAGGER.toFixed(3)};
const float RESIDUAL_FRACTION = ${RESIDUAL_PARTICLE_FRACTION.toFixed(3)};
const float IN_LETTER_FADE = ${IN_LETTER_FADE.toFixed(3)};
const float SHIMMER_AMP = ${SHIMMER_AMP.toFixed(3)};

void main() {
  // Per-particle fade stagger across the full INFLOW so the cloud
  // materializes as a soft organic wave, not a uniform on/off pop.
  float p = clamp(uProgress * (1.0 + FADE_STAGGER) - aRand * FADE_STAGGER, 0.0, 1.0);
  p = p * p * (3.0 - 2.0 * p);

  vCol = aColor;

  // Halo selector — top RESIDUAL_FRACTION of particles stay at full alpha
  // while the solid is up, reading as on-stroke sparkle. Pure alpha only.
  float isHalo = step(1.0 - RESIDUAL_FRACTION, aRand);

  // In-letter alpha dim: 1.0 → IN_LETTER_FADE as uSolidOpacity rises,
  // 1.0 again as it returns to 0. Halo particles bypass the dim.
  float inLetterFade = mix(1.0, IN_LETTER_FADE, uSolidOpacity);
  float depositFade = mix(inLetterFade, 1.0, isHalo);

  // Calm per-particle shimmer (±SHIMMER_AMP) — alpha-only twinkle.
  float shimmer = 1.0 + SHIMMER_AMP * sin(uTime * 0.8 + aRand * 30.0);
  vA = p * shimmer * depositFade;

  // POSITION FIXED at sampled target. No mix, no offset, no rotation.
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uSize / -mv.z;
  gl_Position = projectionMatrix * mv;
}
`

const FRAGMENT_SHADER = /* glsl */ `
varying vec3 vCol;
varying float vA;
uniform float uFade;
uniform float uBrightness;
const vec3 GOLD_CEILING = ${hexToVec3(GOLD_PEAK)};
const float DESATURATE_AMOUNT = ${DESATURATE_AMOUNT.toFixed(3)};
void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float d = dot(uv, uv);
  if (d > 1.0) discard;
  float core = smoothstep(0.5, 0.0, d);
  float halo = smoothstep(1.0, 0.0, d);
  float colorMag = core * 0.20 + halo * 0.28;
  vec3 rgb = vCol * colorMag * uBrightness;
  float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
  rgb = mix(rgb, vec3(lum), DESATURATE_AMOUNT);
  rgb = min(rgb, GOLD_CEILING);
  gl_FragColor = vec4(rgb, halo * vA * uFade);
}
`

/* Solid-title shaders — unchanged. Samples the offscreen Cinzel canvas as
 * an alpha mask, tints with a warm-gold gradient (centre brighter, ends
 * darker amber), and lifts the shine-band centre toward GOLD_PEAK. */
const SOLID_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const SOLID_FRAGMENT_SHADER = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uOpacity;
uniform float uShine;
const vec3 BODY = ${hexToVec3(GOLD_BODY)};
const vec3 BODY_EDGE = ${hexToVec3(GOLD_BODY_EDGE)};
const vec3 PEAK = ${hexToVec3(GOLD_PEAK)};
const float SHINE_BAND = ${SHINE_BAND.toFixed(3)};
const float SHINE_INTENSITY = ${SHINE_INTENSITY.toFixed(3)};
const float DESATURATE_AMOUNT = ${DESATURATE_AMOUNT.toFixed(3)};
void main() {
  float mask = texture2D(uTex, vUv).a;
  if (mask < 0.02) discard;
  float centreDist = abs(vUv.x - 0.5) * 2.0;
  vec3 base = mix(BODY, BODY_EDGE, centreDist * 0.6);
  float shineDist = abs(vUv.x - uShine);
  float shineBoost = smoothstep(SHINE_BAND, 0.0, shineDist);
  vec3 col = mix(base, PEAK, shineBoost * SHINE_INTENSITY);
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(lum), DESATURATE_AMOUNT);
  col = min(col, PEAK);
  gl_FragColor = vec4(col, mask * uOpacity);
}
`

type Attrs = {
  positions: Float32Array
  colors: Float32Array
  rands: Float32Array
  solidTexture: THREE.CanvasTexture
  solidPlaneWidth: number
  solidPlaneHeight: number
}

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
          /* still might miss; canvas falls back to Times */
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
      // CENTER-ANCHORED: textAlign='center' draws the wordmark centred on the
      // x coordinate passed to fillText. Combined with the bounding-box
      // recentering below (cx = midpoint of sampled pixels), the wordmark
      // sits dead-centre in world space — cannot drift left of centre.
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

      // Primary sampling pass.
      for (let y = 0; y < TEX_H; y += SAMPLE_STEP) {
        const rowBase = y * TEX_W
        for (let x = 0; x < TEX_W; x += SAMPLE_STEP) {
          if (data[(rowBase + x) * 4 + 3] > SAMPLE_ALPHA_THRESHOLD) {
            xs.push(x)
            ys.push(y)
          }
        }
      }

      // Secondary offset pass for density.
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
          if (data[(rowBase + x) * 4 + 3] > SAMPLE_ALPHA_THRESHOLD) {
            xs.push(x)
            ys.push(y)
          }
        }
      }

      const N = xs.length
      // Verify particle count. With SAMPLE_STEP=3 + SECOND_SAMPLE_STEP=4 and
      // SAMPLE_ALPHA_THRESHOLD=128 (original pre-tightening values) over the
      // ~1700×420 Cinzel canvas, expect tens of thousands. If this logs near
      // zero the <points> layer renders empty — confirm canvas text alpha
      // and threshold before any other change.
      // eslint-disable-next-line no-console
      console.log(`[ParticleWordmark] sampled particle count: ${N}`)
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
      // Re-centre on the sampled pixel bounding box. Symmetric LORAVO means
      // cx ≈ TEX_W/2; using sampled pixels directly is robust against any
      // browser letter-spacing oddities. World centroid lands at x=0.
      const cx = (minX + maxX) / 2
      const cy = (minY + maxY) / 2
      const scale = TARGET_WORLD_WIDTH / Math.max(1, maxX - minX)

      const positions = new Float32Array(N * 3)
      const colors = new Float32Array(N * 3)
      const rands = new Float32Array(N)

      const body = new THREE.Color(GOLD_BODY)

      for (let i = 0; i < N; i++) {
        // Zero positional jitter: each particle sits EXACTLY on its sampled
        // pixel (no random X/Y/Z offset). Combined with the tighter alpha
        // threshold above, this keeps every particle inside the stroke core
        // and the edges crisp.
        const wx = (xs[i] - cx) * scale
        const wy = -(ys[i] - cy) * scale

        positions[i * 3] = wx
        positions[i * 3 + 1] = wy
        positions[i * 3 + 2] = 0

        colors[i * 3] = body.r
        colors[i * 3 + 1] = body.g
        colors[i * 3 + 2] = body.b

        rands[i] = Math.random()
      }

      // Crop the Cinzel canvas to the text bounding box so the solid plane
      // overlays the converged particle target exactly.
      const cropPad = 6
      const cropX = Math.max(0, Math.floor(minX) - cropPad)
      const cropY = Math.max(0, Math.floor(minY) - cropPad)
      const cropW = Math.min(TEX_W - cropX, Math.ceil(maxX - minX) + cropPad * 2)
      const cropH = Math.min(TEX_H - cropY, Math.ceil(maxY - minY) + cropPad * 2)
      const solidCanvas = document.createElement('canvas')
      solidCanvas.width = cropW
      solidCanvas.height = cropH
      const sctx = solidCanvas.getContext('2d')
      if (!sctx) return
      sctx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH)
      const solidTexture = new THREE.CanvasTexture(solidCanvas)
      solidTexture.colorSpace = THREE.SRGBColorSpace
      solidTexture.minFilter = THREE.LinearFilter
      solidTexture.magFilter = THREE.LinearFilter
      solidTexture.anisotropy = 4
      const solidPlaneWidth = cropW * scale
      const solidPlaneHeight = cropH * scale

      if (!cancelled) {
        setAttrs({
          positions,
          colors,
          rands,
          solidTexture,
          solidPlaneWidth,
          solidPlaneHeight,
        })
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
      uProgress: { value: 0 },        // 0→1 over INFLOW (fade-in), then 1
      uTime: { value: 0 },
      uSize: { value: PARTICLE_SIZE },
      uFade: { value: 1 },             // 1 throughout, 1→0 during DISSIPATE
      uBrightness: { value: PARTICLE_BRIGHTNESS },
      uSolidOpacity: { value: 0 },     // tracks solid envelope; drives in-letter dim
    }),
    [],
  )

  const solidUniforms = useMemo(
    () => ({
      uTex: { value: attrs?.solidTexture ?? null },
      uOpacity: { value: 0 },
      uShine: { value: -SHINE_BAND },
    }),
    [attrs],
  )
  const solidMatRef = useRef<THREE.ShaderMaterial>(null)

  useFrame((state, delta) => {
    const mat = matRef.current
    if (!mat || doneFiredRef.current) return

    // Responsive group scale — viewport-width fill ratio. This is the ONLY
    // scale applied: no breathing, no motion tween. Read each frame so a
    // window resize during the intro doesn't desync the wordmark size.
    const responsiveScale =
      (state.viewport.width * VIEWPORT_FILL_RATIO) / TARGET_WORLD_WIDTH

    if (reducedMotionRef.current) {
      mat.uniforms.uProgress.value = 1
      mat.uniforms.uTime.value = state.clock.elapsedTime
      mat.uniforms.uFade.value = 1
      mat.uniforms.uBrightness.value = PARTICLE_BRIGHTNESS
      mat.uniforms.uSolidOpacity.value = SOLID_OPACITY
      if (solidMatRef.current) {
        solidMatRef.current.uniforms.uOpacity.value = SOLID_OPACITY
        solidMatRef.current.uniforms.uShine.value = 1 + SHINE_BAND
      }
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

    // progress: per-particle fade-in ramp (0→1 over INFLOW, then 1).
    // fade: global multiplier (1 through INFLOW+HOLD, 1→0 over DISSIPATE).
    // dissipateY: small upward GROUP drift during DISSIPATE only.
    let progress: number
    let fade = 1
    let dissipateY = 0

    if (t < INFLOW) {
      const e = t / INFLOW
      progress = e * e * (3 - 2 * e)
    } else if (t < INFLOW + HOLD) {
      progress = 1
    } else if (t < TOTAL) {
      progress = 1
      const e = (t - INFLOW - HOLD) / DISSIPATE
      const eased = e * e * (3 - 2 * e)
      fade = 1 - eased
      dissipateY = DISSIPATE_DRIFT * eased
    } else {
      progress = 1
      fade = 0
      dissipateY = DISSIPATE_DRIFT
      doneFiredRef.current = true
      onSequenceComplete()
    }

    // Shine driver — runs from SHINE_ABSOLUTE_START for SHINE seconds.
    let shine: number
    if (t < SHINE_ABSOLUTE_START) shine = 0
    else if (t < SHINE_ABSOLUTE_START + SHINE) {
      const e = (t - SHINE_ABSOLUTE_START) / SHINE
      shine = e * e * (3 - 2 * e)
    } else shine = 1

    // Solid LORAVO envelope (entirely inside HOLD; gone before DISSIPATE).
    const solidInStartT = INFLOW
    const solidInS = SOLID_IN_MS / 1000
    const solidHoldS = SOLID_HOLD_MS / 1000
    const solidOutS = SOLID_OUT_MS / 1000
    const solidInEndT = solidInStartT + solidInS
    const solidHoldEndT = solidInEndT + solidHoldS
    const solidOutEndT = solidHoldEndT + solidOutS
    let solidOpacity: number
    if (t < solidInStartT) {
      solidOpacity = 0
    } else if (t < solidInEndT) {
      const e = (t - solidInStartT) / solidInS
      const eased = e * e * (3 - 2 * e)
      solidOpacity = SOLID_OPACITY * eased
    } else if (t < solidHoldEndT) {
      solidOpacity = SOLID_OPACITY
    } else if (t < solidOutEndT) {
      const e = (t - solidHoldEndT) / solidOutS
      const eased = e * e * (3 - 2 * e)
      solidOpacity = SOLID_OPACITY * (1 - eased)
    } else {
      solidOpacity = 0
    }

    // Shine band centre slides from -SHINE_BAND to 1+SHINE_BAND so the
    // highlight enters and exits cleanly.
    const shineCenter = -SHINE_BAND + shine * (1 + 2 * SHINE_BAND)

    mat.uniforms.uProgress.value = progress
    mat.uniforms.uTime.value = state.clock.elapsedTime
    mat.uniforms.uFade.value = Math.max(0, fade)
    mat.uniforms.uBrightness.value = PARTICLE_BRIGHTNESS
    mat.uniforms.uSolidOpacity.value = solidOpacity

    if (solidMatRef.current) {
      solidMatRef.current.uniforms.uOpacity.value = solidOpacity
      solidMatRef.current.uniforms.uShine.value = shineCenter
    }

    if (groupRef.current) {
      // Scale: viewport-only. Position: dead-centre X, slight UP drift only
      // during DISSIPATE. Group X stays at 0 throughout — the wordmark
      // cannot drift left or right.
      groupRef.current.scale.setScalar(responsiveScale)
      groupRef.current.position.set(0, dissipateY, 0)
    }
  })

  if (!geometry || !attrs) return null

  return (
    <group ref={groupRef}>
      {/* Solid LORAVO — NORMAL blending, behind the additive particle layer. */}
      <mesh position={[0, 0, -0.01]}>
        <planeGeometry args={[attrs.solidPlaneWidth, attrs.solidPlaneHeight]} />
        <shaderMaterial
          ref={solidMatRef}
          transparent
          depthWrite={false}
          blending={THREE.NormalBlending}
          vertexShader={SOLID_VERTEX_SHADER}
          fragmentShader={SOLID_FRAGMENT_SHADER}
          uniforms={solidUniforms}
        />
      </mesh>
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
 * behind the wordmark for visual richness.
 * ------------------------------------------------------------------ */

const MOTE_COUNT = 120

const MOTE_VERT = /* glsl */ `
attribute float aRand;
uniform float uTime;
varying float vA;
void main() {
  vec3 pos = position;
  pos.y += sin(uTime * 0.08 + aRand * 25.0) * 0.6;
  pos.x += cos(uTime * 0.05 + aRand * 17.0) * 0.4;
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
      onCreated={({ gl }) => gl.setClearColor('#05060a', 1)}
      style={{
        background: '#05060a',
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

/* Timeline constants for LoravoIntro's cross-fade math. ASSEMBLE/EXPAND
 * are semantic aliases retained for back-compat; ASSEMBLE+EXPAND+DISSIPATE
 * still equals TOTAL. */
export const INTRO_TIMELINE = {
  ASSEMBLE: INFLOW,
  EXPAND: HOLD,
  DISSIPATE,
  TOTAL,
  RM_HOLD,
  HERO_OVERLAP_S: 0.6,
} as const
