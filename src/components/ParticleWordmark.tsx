import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

/* ============================================================
   INTRO TIMING + LOOK KNOBS — cinematic film-title pacing.
   Total ≈ 9.0s. Every transition slow and smooth, never hurried.
   Wordmark stays FINAL SIZE the whole time — no accretion/feed scaling.
   ============================================================ */
/* ---- Phase durations (ms) ------------------------------------------ */
const INFLOW_MS = 3400             // slow dust gather + positional convergence
const HOLD_MS = 2400               // alive hold — float + breathing (breathing starts later)
const SHINE_MS = 2000              // L→R shine sweep within HOLD; peak = GOLD_PEAK, never white
const SHINE_START_DELAY_MS = 600   // shine starts 0.6s into HOLD
const DISSIPATE_MS = 3200          // title dissolves back into particles + drift up-and-out
const BREATH_START_DELAY_MS = 500  // breathing begins 500ms AFTER title fully formed
/* ---- Motion ---------------------------------------------------------- */
const SWIRL = 1.5                  // vortex inflow swirl strength
const INFLOW_STAGGER = 0.45        // ±45% per-particle arrival stagger across full INFLOW
const FLOAT_AMP = 0.04             // positional float amplitude (Y bob; X sway = half) — primary "life"
const FLOAT_SPEED = 1.3            // float angular speed; period ≈ 4.8s
const BREATH_AMP = 0.015           // HOLD breathing scale (±1.5%) — ONLY scale motion allowed
const BREATH_SPEED = 0.9           // breathing angular speed; period ≈ 7s
/* ---- Colour (locked spec) ------------------------------------------- */
const DUST_COLOR = '#6e5a3a'       // incoming dust start
const GOLD_BODY = '#9a7a36'        // dominant letter + settled particle color ("dark gold", L≈41%, S≈48%)
const GOLD_PEAK = '#c9a25f'        // brightest point anything ever reaches; shine ceiling (L≈58%)
const SHINE_BAND = 0.25            // half-width of the shine band (normalised 0–1 across wordmark)
const SHINE_INTENSITY = 0.55       // particles lift this much toward GOLD_PEAK at band centre
const DESATURATE_AMOUNT = 0.05     // gentle pull toward grey — target saturation ~50%
/* ---- Additive-blend taming ------------------------------------------ */
const PARTICLE_BRIGHTNESS = 1.55   // emissive multiplier during INFLOW (full visible cloud)
const IN_LETTER_FADE = 0.35        // in-letter particle alpha when solid title is fully formed
const IN_LETTER_BRIGHTNESS_HOLD = 0.10 // additional rgb dim for in-letter particles during HOLD
                                       // (math: without this, even 0.35 alpha × additive overlap on
                                       // letter cores sums past GOLD_PEAK and lemon-yellows the title)
/* ---- Solid title plane ----------------------------------------------- */
const SOLID_FADE_START = 0.80      // fraction of INFLOW where solid LORAVO begins fading in
const SOLID_FADE_MS = 1100         // crossfade duration: solid up, in-letter particles down
const SOLID_OPACITY = 1.0          // final opacity of the solid LORAVO during HOLD
const RESIDUAL_PARTICLE_FRACTION = 0.25 // fraction of particles reserved as halo OUTSIDE strokes
const HALO_OUTWARD_OFFSET = 0.25   // world-units the halo drifts radially outward during HOLD
const SOLID_DISSOLVE_FRACTION = 0.45 // fraction of DISSIPATE over which solid dissolves back into particles
/* ============================================================ */

/* Convert '#rrggbb' to a GLSL vec3(...) literal for shader template
 * interpolation, so colour knobs above propagate into the shader. */
function hexToVec3(hex: string): string {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16) / 255
  const g = parseInt(h.slice(2, 4), 16) / 255
  const b = parseInt(h.slice(4, 6), 16) / 255
  return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`
}

/* ------------------------------------------------------------------ *
 * One-shot intro particle splash. Phase durations come from the top-of-
 * file MS knobs. ~46k particles total, sampled in two passes for density.
 *
 * Timeline (forward, non-looping) with the locked spec values:
 *   INFLOW    3.4s — uProgress 0→1. Particles travel from aScatter to
 *                    fixed letter positions (position-only convergence;
 *                    NO scale tween). They ramp from DUST_COLOR to
 *                    GOLD_BODY based on their own arrival p. Group
 *                    stays at FINAL SIZE the whole time. Solid title
 *                    plane begins fading in at SOLID_FADE_START × INFLOW
 *                    and reaches full opacity SOLID_FADE_MS later.
 *                    As it rises, in-letter particles ease alpha 1.0→
 *                    IN_LETTER_FADE and dim brightness to
 *                    IN_LETTER_BRIGHTNESS_HOLD, so the solid emerges
 *                    THROUGH them with no visible swap.
 *   HOLD      2.4s — primary "life" is positional float (Y bob ±FLOAT_AMP,
 *                    X sway half), ramped in over the first 0.4s.
 *                    Breathing scale (±BREATH_AMP=1.5%) is the ONLY scale
 *                    motion, and it only begins BREATH_START_DELAY_MS
 *                    after the title is fully formed. Halo particles
 *                    (top RESIDUAL_PARTICLE_FRACTION by aRand) drift
 *                    radially OUTSIDE the strokes by HALO_OUTWARD_OFFSET.
 *                    SHINE starts at INFLOW + SHINE_START_DELAY, sweeps
 *                    L→R over SHINE_MS, lifts the band centre toward
 *                    GOLD_PEAK on both layers — never beyond.
 *   DISSIPATE 3.2s — uProgress 1→0. Solid plane dissolves back into
 *                    particles over the first SOLID_DISSOLVE_FRACTION of
 *                    DISSIPATE (uSolidOpacity drops, so in-letter
 *                    particles re-emerge), then ALL particles drift
 *                    along aScatter through the rest. Linear uFade.
 * Total: 9.0s. LoravoIntro begins the hero cross-fade at TOTAL − 0.6s
 * so the overlay fade and hero reveal overlap ONLY the LAST 0.6s of
 * dissipate.
 *
 * Sampling: first pass at SAMPLE_STEP=3 (~30k particles), second pass at
 * SECOND_SAMPLE_STEP=4 with offset 2 (~16k particles → ~46k total).
 *
 * Colour spec: DUST_COLOR (#6e5a3a) start → GOLD_BODY (#9a7a36) settled
 * → GOLD_PEAK (#c9a25f) hard ceiling reached only at the shine band peak.
 * Particle fragment clamps to GOLD_PEAK per channel; solid plane is
 * NORMAL-blended at GOLD_BODY with shine ramp toward GOLD_PEAK. Particles
 * and title must be the same colour at all times.
 * ------------------------------------------------------------------ */

/* Derived from the top-of-file MS knobs above. Do not edit these. */
const INFLOW = INFLOW_MS / 1000
const HOLD = HOLD_MS / 1000
const SHINE = SHINE_MS / 1000
const SHINE_START_DELAY = SHINE_START_DELAY_MS / 1000
const SHINE_ABSOLUTE_START = INFLOW + SHINE_START_DELAY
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
/* Particles start ~2.2× viewport-width away — still well past every edge for
 * the dissipate radial warp, but close enough that they're already on-screen
 * by mid-INFLOW, so the wordmark visibly forms from dust rather than the
 * particles rushing in only in the last second. Was 40 (4× viewport-width
 * away), which left the stage near-empty for the first 60% of INFLOW. */
const SCATTER_DIST = 22
const SPREAD = 3.5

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
attribute float aShineX;     // normalised horizontal position 0 (left) → 1 (right)
uniform float uProgress;     // 0→1 inflow, 1 hold, 1→0 dissipate
uniform float uTime;
uniform float uSize;
uniform float uShine;        // shine band centre; driven -SHINE_BAND → 1+SHINE_BAND
uniform float uSolidOpacity; // 0→1 as solid LORAVO fades in
varying vec3 vCol;
varying float vA;

const float SWIRL = ${SWIRL.toFixed(3)};
const float SHINE_BAND = ${SHINE_BAND.toFixed(3)};
const float SHINE_INTENSITY = ${SHINE_INTENSITY.toFixed(3)};
const float RESIDUAL_FRACTION = ${RESIDUAL_PARTICLE_FRACTION.toFixed(3)};
const float INFLOW_STAGGER = ${INFLOW_STAGGER.toFixed(3)};
const float HALO_OUTWARD_OFFSET = ${HALO_OUTWARD_OFFSET.toFixed(3)};
const float IN_LETTER_FADE = ${IN_LETTER_FADE.toFixed(3)};
const float IN_LETTER_BRIGHTNESS_HOLD = ${IN_LETTER_BRIGHTNESS_HOLD.toFixed(3)};
const vec3 DUST = ${hexToVec3(DUST_COLOR)};      // incoming dust start
const vec3 PEAK = ${hexToVec3(GOLD_PEAK)};       // shine peak ceiling — never exceeded

void main() {
  // Per-particle arrival stagger spread across the FULL INFLOW so the cloud
  // gathers continuously throughout rather than arriving in a rush.
  float st = INFLOW_STAGGER;
  float p = clamp(uProgress * (1.0 + st) - aRand * st, 0.0, 1.0);
  p = p * p * (3.0 - 2.0 * p);

  // DUST → GOLD_BODY: each particle ramps from DUST to its settled GOLD_BODY
  // (aColor — all particles share this, so dust-endpoint = solid-title color
  // with no handoff seam). Shine band then lifts band-centre particles
  // toward GOLD_PEAK — capped there, never beyond.
  vec3 settledGold = aColor;
  vec3 dustyGold = mix(DUST, settledGold, p);
  float shineDist = abs(aShineX - uShine);
  float shineBoost = smoothstep(SHINE_BAND, 0.0, shineDist);
  vCol = mix(dustyGold, PEAK, shineBoost * SHINE_INTENSITY);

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

  // Halo selector — top RESIDUAL_FRACTION of particles (by aRand) are reserved
  // as the halo that drifts OUTSIDE the letter strokes during HOLD. Others
  // are "in-letter" particles that ease their alpha (and brightness) as the
  // solid title emerges through them.
  float isHalo = step(1.0 - RESIDUAL_FRACTION, aRand);

  // Halo radial outward drift as the solid title rises: halo particles slide
  // away from the strokes (along their dissipate-scatter direction) by up to
  // HALO_OUTWARD_OFFSET world units. This keeps the halo OUTSIDE the letter
  // pixels — its additive contribution then falls on the dark BG rather than
  // brightening the solid plane past the gold ceiling.
  vec2 scatterDir = length(aScatter.xy) > 0.001
    ? normalize(aScatter.xy)
    : vec2(0.0, 1.0);
  pos.xy += scatterDir * isHalo * uSolidOpacity * HALO_OUTWARD_OFFSET;

  // Subtle per-particle position jitter during hold — "alive" liveliness.
  // Halo particles jitter wider once the solid plane has settled.
  float hold = smoothstep(0.85, 1.0, uProgress);
  float haloAmp = mix(1.0, 3.2, isHalo * uSolidOpacity);
  pos += hold * 0.022 * haloAmp * vec3(
    sin(uTime * 1.3 + aRand * 30.0),
    cos(uTime * 1.1 + aRand * 21.0),
    sin(uTime * 0.9 + aRand * 12.0)
  );

  // In-letter alpha fade: 1.0 → IN_LETTER_FADE (0.35) over the SOLID_FADE
  // window. The solid plane emerges THROUGH the dimming particles — smooth
  // crossfade with no visible swap. Halo particles keep full alpha.
  float inLetterFade = mix(1.0, IN_LETTER_FADE, uSolidOpacity);
  float depositFade = mix(inLetterFade, 1.0, isHalo);

  // In-letter brightness ALSO dims during HOLD. This isn't in the user-stated
  // spec but the math demands it: even at 0.35 alpha, additive overlap on
  // letter cores sums past GOLD_PEAK and lemon-yellows the title. Dimming
  // rgb to IN_LETTER_BRIGHTNESS_HOLD (10%) keeps the per-particle contribution
  // small enough that the solid plane's GOLD_BODY remains the dominant pixel
  // color where particles overlay it.
  float inLetterBright = mix(1.0, IN_LETTER_BRIGHTNESS_HOLD, uSolidOpacity);
  float brightnessFactor = mix(inLetterBright, 1.0, isHalo);
  vCol *= brightnessFactor;

  // Per-particle opacity shimmer during hold (±10%).
  float shimmer = 1.0 + hold * 0.10 * sin(uTime * 2.0 + aRand * 40.0);
  vA = (0.35 + 0.65 * p) * shimmer * depositFade;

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
// Per-particle ceiling — clamps each fragment's RGB to GOLD_PEAK. Combined
// with the IN_LETTER_BRIGHTNESS_HOLD dim in the vertex shader, this keeps
// additive overlap from summing past the gold and producing lemon yellow.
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
  // Desaturate ~9% — pulls toward grey, NOT toward red/orange. Reads aged.
  float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
  rgb = mix(rgb, vec3(lum), DESATURATE_AMOUNT);
  // Per-channel clamp at the gold ceiling — preserves gold ratios even when
  // a single particle's emission would push past them.
  rgb = min(rgb, GOLD_CEILING);
  gl_FragColor = vec4(rgb, halo * vA * uFade);
}
`

/* Solid-title shaders. The plane samples the (white-on-transparent) Cinzel
 * canvas as an alpha mask, then tints with a UNIFORM GOLD_BODY across the
 * letters (no gradient — that was producing varying lightness). The shine
 * band lifts the band-centre pixels toward GOLD_PEAK at the spec ceiling.
 * NORMAL blending; the title body is locked to GOLD_BODY and never goes
 * past GOLD_PEAK — additive bloom from the particle layer no longer reaches
 * the solid plane (in-letter particles are dimmed during HOLD, halo drifts
 * outside the strokes). */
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
const vec3 BODY = ${hexToVec3(GOLD_BODY)}; // uniform letter body color (the spec "dark gold")
const vec3 PEAK = ${hexToVec3(GOLD_PEAK)}; // shine highlight peak — hard ceiling
const float SHINE_BAND = ${SHINE_BAND.toFixed(3)};
// Lift toward PEAK at the band centre. Math at peak: mix(BODY, PEAK, 0.45)
// = (0.690, 0.549, 0.291) → L ≈ 49%, H ≈ 38°, S ≈ 41%. Readable warm gleam,
// never approaches white.
const float SHINE_LIFT = 0.45;
const float DESATURATE_AMOUNT = ${DESATURATE_AMOUNT.toFixed(3)};
void main() {
  float mask = texture2D(uTex, vUv).a;
  if (mask < 0.02) discard;
  // Uniform body — no letter-edge gradient. Letters all read at GOLD_BODY.
  vec3 base = BODY;
  // L→R shine band, same uniform as the particle field so the sweep is one
  // continuous band across both layers.
  float shineDist = abs(vUv.x - uShine);
  float shineBoost = smoothstep(SHINE_BAND, 0.0, shineDist);
  vec3 col = mix(base, PEAK, shineBoost * SHINE_LIFT);
  // Gentle desat to keep saturation around 50% — pulls toward grey only,
  // no hue shift.
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(lum), DESATURATE_AMOUNT);
  // Hard PEAK clamp — defensive; the mix() above already bounds col to PEAK
  // since SHINE_LIFT < 1.0, but make the ceiling explicit so any future
  // additive sources can't push past it.
  col = min(col, PEAK);
  gl_FragColor = vec4(col, mask * uOpacity);
}
`

type Attrs = {
  positions: Float32Array
  scatters: Float32Array
  colors: Float32Array
  rands: Float32Array
  shineXs: Float32Array
  // Solid title plane — texture and world-space dimensions aligned to the
  // particle target bounding box so the letters sit pixel-aligned with where
  // the particles converge.
  solidTexture: THREE.CanvasTexture
  solidPlaneWidth: number
  solidPlaneHeight: number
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
      const shineXs = new Float32Array(N)
      const rangeX = Math.max(1, maxX - minX)

      // All particles settle at GOLD_BODY — same color as the solid title,
      // so dust-endpoint == title color with no handoff seam.
      const body = new THREE.Color(GOLD_BODY)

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

        // Settled color = GOLD_BODY exactly. The shine band lifts band-centre
        // particles toward GOLD_PEAK in the vertex shader; the settle color
        // itself is uniform so particles and solid title read identically.
        colors[i * 3] = body.r
        colors[i * 3 + 1] = body.g
        colors[i * 3 + 2] = body.b

        rands[i] = Math.random()
        shineXs[i] = (xs[i] - minX) / rangeX
      }

      // Crop the offscreen Cinzel canvas to the text bounding box so the
      // resulting plane occupies EXACTLY the particle target region — the
      // solid letters land pixel-aligned with where the particles converge.
      // Padding gives the soft-edge antialiasing a little breathing room.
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
      // World-space plane size matches the cropped bounding box × the same
      // per-pixel scale used for the particles, so the plane is centred at
      // group origin and overlays the converged particle target exactly.
      const solidPlaneWidth = cropW * scale
      const solidPlaneHeight = cropH * scale

      if (!cancelled) {
        setAttrs({
          positions,
          scatters,
          colors,
          rands,
          shineXs,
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
    g.setAttribute('aScatter', new THREE.BufferAttribute(attrs.scatters, 3))
    g.setAttribute('aColor', new THREE.BufferAttribute(attrs.colors, 3))
    g.setAttribute('aRand', new THREE.BufferAttribute(attrs.rands, 1))
    g.setAttribute('aShineX', new THREE.BufferAttribute(attrs.shineXs, 1))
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
      uBrightness: { value: PARTICLE_BRIGHTNESS },
      uShine: { value: -SHINE_BAND }, // band initially fully off-screen left
      uSolidOpacity: { value: 0 },    // 0 until SOLID_FADE_START; drives deposit fade
    }),
    [],
  )

  // Uniforms for the solid title plane. Recomputed when attrs lands so the
  // texture is bound SYNCHRONOUSLY before the mesh first renders. Previously
  // the texture was being attached via useEffect AFTER mount — which in
  // React 18 StrictMode caused the cleanup to dispose the GL texture between
  // strict-mode mount passes, killing the plane. We also no longer dispose
  // here; the texture lives until the parent unmounts the Canvas (which
  // tears down the WebGL context and frees everything).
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

    // Responsive scale — the wordmark always spans
    // VIEWPORT_FILL_RATIO of viewport width regardless of aspect ratio.
    // Read each frame from state.viewport so it tracks resize live.
    const responsiveScale =
      (state.viewport.width * VIEWPORT_FILL_RATIO) / TARGET_WORLD_WIDTH

    if (reducedMotionRef.current) {
      mat.uniforms.uProgress.value = 1
      mat.uniforms.uTime.value = state.clock.elapsedTime
      mat.uniforms.uFade.value = 1
      mat.uniforms.uBrightness.value = PARTICLE_BRIGHTNESS
      mat.uniforms.uShine.value = 1 + SHINE_BAND // band fully past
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

    let progress: number
    let fade = 1
    let groupScale = 1
    let floatAmount = 0

    if (t < INFLOW) {
      // INFLOW — positional convergence only. NO scale tween. The wordmark
      // is FINAL SIZE the whole time; particles travel from aScatter to
      // their fixed target positions to form it.
      const e = t / INFLOW
      progress = e * e * (3 - 2 * e)
      groupScale = 1
    } else if (t < INFLOW + HOLD) {
      // HOLD — primary "life" is positional float (ramps in over the first
      // 0.4s). Breathing scale (±BREATH_AMP) only begins AFTER the title is
      // fully formed + BREATH_START_DELAY_MS, so the formation has zero
      // scale motion and the breath is the lone tasteful pulse.
      progress = 1
      const phaseT = t - INFLOW
      const rampIn = Math.min(1, phaseT / 0.4)
      floatAmount = rampIn * rampIn * (3 - 2 * rampIn)
      const titleFormedT = SOLID_FADE_START * INFLOW + SOLID_FADE_MS / 1000
      const breathStartT = titleFormedT + BREATH_START_DELAY_MS / 1000
      if (t > breathStartT) {
        groupScale = 1 + BREATH_AMP * Math.sin(state.clock.elapsedTime * BREATH_SPEED)
      } else {
        groupScale = 1
      }
    } else if (t < TOTAL) {
      // DISSIPATE — smoothstep ease-in-out, the full 3.2s. Particles
      // drift outward and the alpha fades — uses the WHOLE duration
      // (no compression). Float ramps OUT over the first 1/3 of
      // dissipate so the group sits at origin while dust drifts.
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

    // Shine driver — independent of phase: runs from SHINE_ABSOLUTE_START
    // (= end of INFLOW + 0.6s into HOLD) for SHINE seconds. Continues
    // smoothly past the HOLD→DISSIPATE boundary if it hasn't finished;
    // particles fade with uFade either way. Smoothstep across the sweep.
    let shine: number
    if (t < SHINE_ABSOLUTE_START) shine = 0
    else if (t < SHINE_ABSOLUTE_START + SHINE) {
      const e = (t - SHINE_ABSOLUTE_START) / SHINE
      shine = e * e * (3 - 2 * e)
    } else shine = 1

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

    // Solid LORAVO opacity timeline.
    //   Fades 0→SOLID_OPACITY starting at SOLID_FADE_START × INFLOW,
    //   over SOLID_FADE_MS (~last 20% of INFLOW into early HOLD).
    //   Holds at SOLID_OPACITY through the rest of HOLD.
    //   During DISSIPATE: fades SOLID_OPACITY→0 over the FIRST
    //   SOLID_DISSOLVE_FRACTION of DISSIPATE. As uSolidOpacity drops, the
    //   non-halo particles re-emerge (depositFade reverses), so the title
    //   visibly DISSOLVES back into particles which then drift outward
    //   through the remaining dissipate. No more "title lingering after
    //   particles are gone" — by mid-dissipate the title is already
    //   particles again.
    const solidFadeStartT = SOLID_FADE_START * INFLOW
    const solidFadeMsS = SOLID_FADE_MS / 1000
    let solidOpacity: number
    if (t < solidFadeStartT) {
      solidOpacity = 0
    } else if (t < solidFadeStartT + solidFadeMsS) {
      const e = (t - solidFadeStartT) / solidFadeMsS
      const eased = e * e * (3 - 2 * e)
      solidOpacity = SOLID_OPACITY * eased
    } else if (t < INFLOW + HOLD) {
      solidOpacity = SOLID_OPACITY
    } else if (t < TOTAL) {
      const e = (t - INFLOW - HOLD) / DISSIPATE
      const solidE = Math.min(1, e / SOLID_DISSOLVE_FRACTION)
      const eased = solidE * solidE * (3 - 2 * solidE)
      solidOpacity = SOLID_OPACITY * (1 - eased)
    } else {
      solidOpacity = 0
    }

    // Map shine 0→1 onto a band centre that starts fully off the left
    // (-SHINE_BAND) and ends fully past the right (1 + SHINE_BAND) so
    // the highlight enters and exits cleanly, never sitting on an edge.
    const shineCenter = -SHINE_BAND + shine * (1 + 2 * SHINE_BAND)

    mat.uniforms.uProgress.value = Math.max(0, progress)
    mat.uniforms.uTime.value = state.clock.elapsedTime
    mat.uniforms.uFade.value = Math.max(0, fade)
    mat.uniforms.uBrightness.value = PARTICLE_BRIGHTNESS
    mat.uniforms.uShine.value = shineCenter
    mat.uniforms.uSolidOpacity.value = solidOpacity

    if (solidMatRef.current) {
      solidMatRef.current.uniforms.uOpacity.value = solidOpacity
      solidMatRef.current.uniforms.uShine.value = shineCenter
    }

    if (groupRef.current) {
      // Group scale = viewport scale × feed-up. Position carries the
      // float — applied in world space so the scale (which pivots on
      // group origin in LOCAL space) is centred exactly on the wordmark
      // regardless of the float offset. No lurch.
      groupRef.current.scale.setScalar(responsiveScale * groupScale)
      groupRef.current.position.set(floatX, floatY, 0)
    }
  })

  if (!geometry || !attrs) return null

  return (
    <group ref={groupRef}>
      {/* Solid LORAVO — rendered first (behind), uses NORMAL blending so the
          letters never blow out, and the additive halo particles glint on
          top during HOLD. z = -0.01 keeps it just behind the particle
          plane so additive points sit forward in depth order. */}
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
  HERO_OVERLAP_S: 0.6,
} as const
