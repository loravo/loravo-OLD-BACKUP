import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
} from 'framer-motion'
import SectionShell, { type SectionState } from './SectionShell'
import PhoneTilt from '../PhoneTilt'
import PhoneCarousel from '../PhoneCarousel'
import PhoneHomeScreen from '../PhoneHomeScreen'

type PhoneState = 'app' | 'home'

// Canonical pixel viewport — the iOS layout is designed to fit this exact size,
// then scaled to whatever the actual rendered phone-screen is.
const SCREEN_VIEWPORT = { w: 270, h: 596 }

const DRAG_THRESHOLD = 200 // px upward to commit to 'home'
const FLICK_VELOCITY = 0.5 // px/ms upward at release also commits

const LAUNCH_SPRING = {
  type: 'spring' as const,
  stiffness: 110,
  damping: 22,
}

// Tight spring for the drag-release snap — feels iOS-quick, not jittery.
const COMMIT_SPRING = {
  type: 'spring' as const,
  stiffness: 220,
  damping: 26,
}

// iOS-feeling launch (icon → app and back). Spring chosen per spec — quick but
// not bouncy. Drives the layoutId-shared transform between the Loravo icon and
// the full app view.
const LAYOUT_SPRING = {
  type: 'spring' as const,
  stiffness: 200,
  damping: 28,
}

type Props = {
  state: SectionState
  revealing: boolean
  interactive: boolean
}

// Score arc geometry: 220° sweep, gold fill proportion = 87 / 100.
const ARC_RADIUS = 32
const ARC_CIRC = 2 * Math.PI * ARC_RADIUS
const ARC_SWEEP_FRACTION = 220 / 360
const SCORE_FRACTION = 0.87
const ARC_BG_DASH = ARC_CIRC * ARC_SWEEP_FRACTION
const ARC_FILL_DASH = ARC_BG_DASH * SCORE_FRACTION

const SVG_STROKE = {
  fill: 'none' as const,
  stroke: 'currentColor',
  strokeWidth: 1,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

function IconDoc() {
  return (
    <svg
      className="cc-icon"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      aria-hidden="true"
      {...SVG_STROKE}
    >
      <path d="M3 1.5h4.5L11 5v6.5a1.5 1.5 0 0 1-1.5 1.5h-6.5A1.5 1.5 0 0 1 1.5 11.5V3A1.5 1.5 0 0 1 3 1.5Z" />
      <path d="M7.5 1.5V5H11" />
      <path d="M3.75 7.5h5.5M3.75 9.5h3.5" />
    </svg>
  )
}

function IconMail() {
  return (
    <svg
      className="cc-icon"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      aria-hidden="true"
      {...SVG_STROKE}
    >
      <rect x="1.5" y="3" width="11" height="8" rx="1.5" />
      <path d="M1.8 3.6 7 7.5l5.2-3.9" />
    </svg>
  )
}

function IconCalendar() {
  return (
    <svg
      className="cc-icon"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      aria-hidden="true"
      {...SVG_STROKE}
    >
      <rect x="1.5" y="3" width="11" height="9" rx="1.5" />
      <path d="M4.5 1.5v3M9.5 1.5v3M1.5 6h11" />
    </svg>
  )
}

function IconSignal() {
  // Four 3px-wide bars, 2px gaps, increasing height left-to-right
  return (
    <svg
      width="18"
      height="11"
      viewBox="0 0 18 11"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="0" y="7" width="3" height="4" rx="0.6" />
      <rect x="5" y="5" width="3" height="6" rx="0.6" />
      <rect x="10" y="3" width="3" height="8" rx="0.6" />
      <rect x="15" y="0" width="3" height="11" rx="0.6" />
    </svg>
  )
}

function IconWifi() {
  // Three thin arcs + dot — concentric, opening downward
  return (
    <svg
      width="15"
      height="11"
      viewBox="0 0 15 11"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M1 3.2 A10 10 0 0 1 14 3.2" />
      <path d="M3 5.7 A6.5 6.5 0 0 1 12 5.7" />
      <circle cx="7.5" cy="9.2" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  )
}

function IconBattery() {
  // Thin outline + ~85% inner charge fill + small nub on the right
  return (
    <svg
      width="24"
      height="11"
      viewBox="0 0 24 11"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="0.75"
        y="0.75"
        width="20.5"
        height="9.5"
        rx="2.5"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="1"
      />
      <rect
        x="2"
        y="2"
        width="18.36"
        height="7"
        rx="1.4"
        fill="currentColor"
        fillOpacity="0.95"
      />
      <rect
        x="22"
        y="3.5"
        width="1.6"
        height="4"
        rx="0.6"
        fill="currentColor"
        fillOpacity="0.5"
      />
    </svg>
  )
}

function IconChevron() {
  return (
    <svg
      className="cc-chevron-svg"
      width="6"
      height="10"
      viewBox="0 0 6 10"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M1 1L5 5L1 9"
        stroke="rgba(255,255,255,0.3)"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function Section3Device({
  state,
  revealing,
  interactive,
}: Props) {
  const [phoneState, setPhoneState] = useState<PhoneState>('app')
  const phoneScreenRef = useRef<HTMLDivElement>(null)

  // === Drag-up-the-bar gesture ===
  // progress: 0 = no drag, 1 = at threshold, 1..1.5 = post-commit animation
  const progress = useMotionValue(0)
  const isDragging = useRef(false)
  const startY = useRef(0)
  const lastY = useRef(0)
  const lastT = useRef(0)
  const velocity = useRef(0)

  // Drag visuals — piecewise: in [0,1] interpolate the iOS app-card shrink,
  // in (1, 2] continue toward the commit values (scale 0.6, opacity 0).
  const dragY = useTransform(progress, (p) => {
    if (p <= 1) return p * -180
    return -180 - 40 * Math.min(p - 1, 1)
  })
  const dragScale = useTransform(progress, (p) => {
    if (p <= 1) return 1 - 0.3 * p
    return 0.7 - 0.1 * Math.min(p - 1, 1)
  })
  // Linear opacity 1 → 0 across the drag, clamped 0 past progress=1. Bug-fix:
  // the previous formula kept opacity ≥ 0.85 throughout the drag, so the
  // Loravo cards rendered as a ghost over the home screen. Now the entire
  // app layer fades cleanly as a single opaque #000 surface.
  const dragOpacity = useTransform(progress, (p) =>
    Math.max(0, Math.min(1, 1 - p)),
  )
  const dragRadius = useTransform(progress, (p) => Math.min(p, 1) * 24)
  const barScaleY = useTransform(progress, (p) => 1 + 0.3 * Math.min(p, 1))

  // === Viewport scale: fit the fixed 270×596 iOS layout into the actual
  // rendered phone-screen rectangle. Recomputed on resize. ===
  const [vpScale, setVpScale] = useState(1)
  useLayoutEffect(() => {
    const el = phoneScreenRef.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      const sx = rect.width / SCREEN_VIEWPORT.w
      const sy = rect.height / SCREEN_VIEWPORT.h
      setVpScale(Math.min(sx, sy))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Reset to 'app' whenever the section becomes inactive — predictable re-entry.
  useEffect(() => {
    if (state !== 'active' && state !== 'incoming') {
      setPhoneState('app')
      progress.set(0)
    }
  }, [state, progress])

  // Launch is now driven by AnimatePresence + layoutId (no manual fade-in
  // sequence). The motion-value drag transforms must be neutral during that
  // layoutId animation so they don't multiply on top of the layout transform —
  // we reset progress to 0 the instant the app mounts.

  const onBarPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (phoneState !== 'app') return
    isDragging.current = true
    startY.current = e.clientY
    lastY.current = e.clientY
    lastT.current = performance.now()
    velocity.current = 0
    e.currentTarget.setPointerCapture(e.pointerId)
    document.body.style.userSelect = 'none'
  }

  const onBarPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDragging.current) return
    const delta = startY.current - e.clientY // positive = upward
    let prog: number
    if (delta >= 0) {
      prog = delta / DRAG_THRESHOLD
    } else {
      // Rubber-band: only 30% of downward delta, capped at -15px past origin
      const limited = Math.max(delta * 0.3, -15)
      prog = limited / DRAG_THRESHOLD
    }
    progress.set(prog)

    const now = performance.now()
    const dt = now - lastT.current
    if (dt > 0) {
      velocity.current = (lastY.current - e.clientY) / dt
    }
    lastY.current = e.clientY
    lastT.current = now
  }

  const onBarPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDragging.current) return
    isDragging.current = false
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // pointer was already released
    }
    document.body.style.userSelect = ''

    const delta = startY.current - e.clientY
    const commit = delta >= DRAG_THRESHOLD || velocity.current > FLICK_VELOCITY

    if (commit) {
      animate(progress, 1.5, {
        ...COMMIT_SPRING,
        onComplete: () => {
          // App unmounts via AnimatePresence; layoutId animates it back to the
          // Loravo icon's position. The motion-value transforms (scale 0.6 +
          // opacity 0) are still applied — opacity 0 hides the visual residue
          // during the layoutId collapse.
          setPhoneState('home')
        },
      })
    } else {
      animate(progress, 0, COMMIT_SPRING)
    }
  }

  const launchApp = () => {
    // Reset drag transforms instantly so the layoutId expansion isn't fighting
    // a scale 0.6 / opacity 0 from the previous commit.
    progress.set(0)
    setPhoneState('app')
  }

  return (
    <SectionShell
      state={state}
      revealing={revealing}
      interactive={interactive}
      className="device"
    >
      <div className="device-left">
        <p
          className="section-label gold reveal"
          style={{ ['--reveal-delay' as string]: '0.6s' }}
        >
          III &mdash; Device
        </p>
        <h2
          className="statement-line reveal"
          style={{ ['--reveal-delay' as string]: '0.7s' }}
        >
          Built for those
        </h2>
        <h2
          className="statement-line italic reveal"
          style={{ ['--reveal-delay' as string]: '0.84s' }}
        >
          who decide.
        </h2>
        <p
          className="device-subtitle reveal"
          style={{ ['--reveal-delay' as string]: '0.98s' }}
        >
          The Command Center distills your day into three.
        </p>
        <ol className="device-list">
          <li
            className="reveal"
            style={{ ['--reveal-delay' as string]: '1.1s' }}
          >
            <span className="device-list-mark">i</span>
            <span>
              <strong>Priority Signals</strong> — What deserves you.
            </span>
          </li>
          <li
            className="reveal"
            style={{ ['--reveal-delay' as string]: '1.2s' }}
          >
            <span className="device-list-mark">ii</span>
            <span>
              <strong>Noise Filtered</strong> — Everything else, dismissed.
            </span>
          </li>
          <li
            className="reveal"
            style={{ ['--reveal-delay' as string]: '1.3s' }}
          >
            <span className="device-list-mark">iii</span>
            <span>
              <strong>Focus Score</strong> — A live read on your edge.
            </span>
          </li>
        </ol>
        <p
          className="device-lxt reveal"
          style={{ ['--reveal-delay' as string]: '1.45s' }}
        >
          <span className="device-lxt-dot" aria-hidden="true" />
          LXT V4.2 · Real-time
        </p>
      </div>
      <div
        className="phone-rig reveal"
        style={{ ['--reveal-delay' as string]: '0.85s' }}
      >
        <div className="phone-contact-shadow" aria-hidden="true" />
        <div className="phone-float">
          <PhoneTilt>
            <div className="phone-container">
              <div className="phone-frame">
                <span className="phone-btn phone-btn-mute" aria-hidden="true" />
                <span className="phone-btn phone-btn-vol-up" aria-hidden="true" />
                <span className="phone-btn phone-btn-vol-down" aria-hidden="true" />
                <span className="phone-btn phone-btn-power" aria-hidden="true" />
                <div className="phone-screen" ref={phoneScreenRef}>
                  <div className="ios-screen-viewport">
                    {/* Full-bleed wallpaper layer (Layer 0). Reaches every
                        corner of the inner screen — status bar + home indicator
                        float on top instead of pushing it inward. */}
                    <div className="ios-wallpaper" aria-hidden="true" />
                    <div className="ios-vignette ios-vignette-top" aria-hidden="true" />
                    <div className="ios-vignette ios-vignette-bottom" aria-hidden="true" />
                    <div
                      className="ios-screen-fit"
                      style={{
                        width: SCREEN_VIEWPORT.w,
                        height: SCREEN_VIEWPORT.h,
                        marginLeft: -SCREEN_VIEWPORT.w / 2,
                        transform: `scale(${vpScale})`,
                      }}
                    >
                      {/* Layer 1 — Home screen, always rendered, opaque.
                          Loravo icon drops its layoutId while app is mounted
                          so the shared-element transition has a single owner. */}
                      <div
                        className="ios-home-layer"
                        style={{
                          pointerEvents: phoneState === 'home' ? 'auto' : 'none',
                          zIndex: 1,
                        }}
                      >
                        <PhoneHomeScreen
                          onLaunchApp={launchApp}
                          showLaunchLayoutId={phoneState === 'home'}
                        />
                      </div>

                      {/* Layer 2 — Loravo app, conditionally mounted so
                          layoutId animates icon ↔ app via Framer's shared
                          layout system. */}
                      <AnimatePresence mode="popLayout" initial={false}>
                        {phoneState === 'app' && (
                          <motion.div
                            key="app-view"
                            layoutId="loravo-app"
                            transition={LAYOUT_SPRING}
                            className="phone-app-view"
                            style={{
                              position: 'absolute',
                              inset: 0,
                              zIndex: 2,
                              y: dragY,
                              scale: dragScale,
                              opacity: dragOpacity,
                              borderRadius: dragRadius,
                              overflow: 'hidden',
                              backgroundColor: '#000',
                            }}
                          >
                  <PhoneCarousel
                    screens={[
                      <div key="cc" className="command-center-content">
            <header className="cc-header">
              <div className="cc-brand">
                <span className="cc-dot" />
                <span className="cc-brand-text">LORAVO</span>
              </div>
              <div className="cc-title">Command Center</div>
              <div className="cc-sub">Tuesday · 06 May</div>
              <span className="cc-avatar">AS</span>
            </header>

            <div className="cc-score">
              <svg viewBox="0 0 80 80" className="cc-score-arc">
                <circle
                  cx="40"
                  cy="40"
                  r={ARC_RADIUS}
                  className="cc-score-arc-bg"
                  strokeDasharray={`${ARC_BG_DASH} ${ARC_CIRC}`}
                  transform="rotate(160 40 40)"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={ARC_RADIUS}
                  className="cc-score-arc-fg"
                  strokeDasharray={`${ARC_FILL_DASH} ${ARC_CIRC}`}
                  transform="rotate(160 40 40)"
                />
              </svg>
              <div className="cc-score-value">
                <span className="cc-score-num">87</span>
                <span className="cc-score-denom">/ 100</span>
              </div>
            </div>

            <div className="cc-section-head">
              <span>Priority Signals</span>
              <span className="cc-badge">3</span>
            </div>

            <ul className="cc-signals">
              <li>
                <IconDoc />
                <div className="cc-signal-body">
                  <div className="cc-signal-title">
                    EU energy desks shifting overnight
                  </div>
                  <div className="cc-signal-meta">
                    2 corroborating sources · 0.84
                  </div>
                </div>
                <IconChevron />
              </li>
              <li>
                <IconMail />
                <div className="cc-signal-body">
                  <div className="cc-signal-title">
                    Contract you asked Loravo to watch arrived
                  </div>
                  <div className="cc-signal-meta">From: Hadley · 04:12</div>
                </div>
                <IconChevron />
              </li>
              <li>
                <IconCalendar />
                <div className="cc-signal-body">
                  <div className="cc-signal-title">
                    Weather window opens 11:00–14:00 in Paris
                  </div>
                  <div className="cc-signal-meta">
                    Reschedule outdoor block?
                  </div>
                </div>
                <IconChevron />
              </li>
            </ul>

            <div className="cc-stats">
              <div className="cc-stat">
                <div className="cc-stat-head">
                  <span>Noise Filtered</span>
                  <span className="cc-stat-num">847</span>
                </div>
                <div className="cc-stat-sub">in the last hour</div>
                <svg viewBox="0 0 80 16" className="cc-sparkline">
                  <polyline
                    points="0,12 8,9 16,11 24,7 32,8 40,4 48,6 56,3 64,5 72,2 80,4"
                    fill="none"
                  />
                </svg>
              </div>
              <div className="cc-stat">
                <div className="cc-stat-head">
                  <span>Confidence</span>
                  <span className="cc-stat-num">0.91</span>
                </div>
                <div className="cc-stat-sub">across 14 sources</div>
                <div className="cc-bars-chart" aria-hidden="true">
                  <span style={{ height: '40%' }} />
                  <span style={{ height: '62%' }} />
                  <span style={{ height: '52%' }} />
                  <span style={{ height: '78%' }} />
                  <span style={{ height: '66%' }} />
                  <span style={{ height: '90%' }} />
                  <span style={{ height: '74%' }} />
                </div>
              </div>
            </div>

                      </div>,
                      <div
                        key="signal"
                        className="screen-priority-signal"
                      >
                        <span className="ps-label">Priority Signal</span>
                        <p className="ps-line">
                          Markets shifting.
                          <br />
                          You should read this.
                        </p>
                        <span className="ps-divider" aria-hidden="true" />
                        <span className="ps-meta">09:41 · Live</span>
                      </div>,
                    ]}
                  />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                    {/* Hardware overlay — Dynamic Island + Status bar persist
                        across home and app views. Mounted at the viewport
                        wrapper level (above .ios-screen-fit) at the highest
                        z-index so they're never covered. */}
                    <div className="dynamic-island" aria-hidden="true" />
                    <div className="cc-statusbar" aria-hidden="true">
                      <span className="cc-time">9:41</span>
                      <span className="cc-status-icons">
                        <IconSignal />
                        <IconWifi />
                        <IconBattery />
                      </span>
                    </div>
                  </div>
                  <motion.button
                    type="button"
                    className="home-indicator"
                    style={{ x: '-50%', scaleY: barScaleY }}
                    onPointerDown={onBarPointerDown}
                    onPointerMove={onBarPointerMove}
                    onPointerUp={onBarPointerUp}
                    onPointerCancel={onBarPointerUp}
                    aria-label="Drag up to leave the app"
                  />
                </div>
              </div>
            </div>
          </PhoneTilt>
        </div>
      </div>
    </SectionShell>
  )
}
