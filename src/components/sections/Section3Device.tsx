import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import SectionShell, { type SectionState } from './SectionShell'
import PhoneTilt from '../PhoneTilt'
import PhoneCarousel from '../PhoneCarousel'

type PhoneState = 'splash' | 'app'

// Canonical pixel viewport — matches the phone-container 9:19.5 aspect so the
// fit doesn't have vertical slack: 311 × (19.5/9) ≈ 674.
const SCREEN_VIEWPORT = { w: 311, h: 674 }

// Splash held long enough that it's still on screen after the section's
// 1.8s defocus cross-fade finishes — the user perceives the splash as
// "already there" when the phone first becomes visually clear.
const SPLASH_HOLD_MS = 1500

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
  // Cellular: four 3px-wide bars, 1.5px gaps, increasing height 4/6/8/10.
  // Bars 1-3 active (bright); bar 4 dim/inactive but clearly visible — reads
  // as "3 of 4 bars" signal, iPhone-style. Fill set per-rect (not inherited)
  // so neither state can drop to black.
  return (
    <svg
      width="14"
      height="9"
      viewBox="0 0 17 11"
      shape-rendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="0" y="7" width="3" height="4" rx="0.5" fill="rgba(255,255,255,0.95)" />
      <rect x="4.5" y="5" width="3" height="6" rx="0.5" fill="rgba(255,255,255,0.95)" />
      <rect x="9" y="3" width="3" height="8" rx="0.5" fill="rgba(255,255,255,0.95)" />
      <rect x="13.5" y="1" width="3" height="10" rx="0.5" fill="rgba(255,255,255,0.4)" />
    </svg>
  )
}

function IconWifi() {
  // Three thin arcs + dot — concentric, opening downward
  return (
    <svg
      width="13"
      height="9"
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
      width="20"
      height="9"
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
  const [phoneState, setPhoneState] = useState<PhoneState>('splash')
  const splashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const phoneScreenRef = useRef<HTMLDivElement>(null)

  // Viewport scale: fit the fixed iOS layout into the actual phone-screen rect.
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

  // Splash → app sequence. Triggered whenever the section becomes visible.
  // Splash held for SPLASH_HOLD_MS, then setState('app') drives the fade
  // (splash fades out 200ms; content fades in 200ms with 200ms delay).
  useEffect(() => {
    if (state === 'active' || state === 'incoming') {
      setPhoneState('splash')
      if (splashTimer.current) clearTimeout(splashTimer.current)
      splashTimer.current = setTimeout(
        () => setPhoneState('app'),
        SPLASH_HOLD_MS,
      )
    } else {
      // Section left — reset so re-entry shows the splash again.
      setPhoneState('splash')
      if (splashTimer.current) clearTimeout(splashTimer.current)
    }
    return () => {
      if (splashTimer.current) clearTimeout(splashTimer.current)
    }
  }, [state])

  return (
    <SectionShell
      state={state}
      revealing={revealing}
      interactive={interactive}
      className="device"
    >
      <div className="device-left">
        <h2
          className="statement-line reveal"
          style={{ ['--reveal-delay' as string]: '0.7s' }}
        >
          Built to decide.
        </h2>
        <h2
          className="statement-line italic reveal"
          style={{ ['--reveal-delay' as string]: '0.84s' }}
        >
          What reaches you was chosen.
        </h2>
        <p
          className="device-subtitle reveal"
          style={{ ['--reveal-delay' as string]: '0.98s' }}
        >
          The rest stays quiet.
        </p>
        <ol className="device-list">
          <li
            className="reveal"
            style={{ ['--reveal-delay' as string]: '1.1s' }}
          >
            <span className="device-list-mark">i</span>
            <span>
              <strong>Priority Signals</strong> — what deserves you.
            </span>
          </li>
          <li
            className="reveal"
            style={{ ['--reveal-delay' as string]: '1.2s' }}
          >
            <span className="device-list-mark">ii</span>
            <span>
              <strong>Noise</strong> — filtered out.
            </span>
          </li>
          <li
            className="reveal"
            style={{ ['--reveal-delay' as string]: '1.3s' }}
          >
            <span className="device-list-mark">iii</span>
            <span>
              <strong>Focus</strong> — a live read on your standing.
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
                    {/* App view always mounted — no home screen, no layoutId,
                        no drag-to-exit. Just a #000 surface that holds the
                        splash overlay + the Loravo Command Center carousel. */}
                    <div
                      className="phone-app-view"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        zIndex: 2,
                        overflow: 'hidden',
                        backgroundColor: '#000',
                      }}
                    >
                      {/* Splash overlay — gold dot + LORAVO wordmark, opaque
                          #0a0a0a surface. Fades out 200ms when phoneState
                          flips to 'app' after the SPLASH_HOLD_MS timer. */}
                      <motion.div
                        className="loravo-splash"
                        initial={{ opacity: 1 }}
                        animate={{ opacity: phoneState === 'splash' ? 1 : 0 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        style={{
                          pointerEvents:
                            phoneState === 'splash' ? 'auto' : 'none',
                        }}
                      >
                        <span
                          className="loravo-splash-dot"
                          aria-hidden="true"
                        />
                        <span className="loravo-splash-wm">LORAVO</span>
                      </motion.div>

                      {/* Content — fades in 200ms with 200ms delay so the
                          splash is fully gone before content appears. */}
                      <motion.div
                        className="phone-app-content"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{
                          opacity: phoneState === 'splash' ? 0 : 1,
                          y: phoneState === 'splash' ? 6 : 0,
                        }}
                        transition={{
                          duration: 0.2,
                          ease: [0, 0, 0.2, 1],
                          delay: phoneState === 'splash' ? 0 : 0.2,
                        }}
                      >
                        <div
                          className="phone-app-content-fit"
                          style={{
                            width: SCREEN_VIEWPORT.w,
                            height: SCREEN_VIEWPORT.h,
                            marginLeft: -SCREEN_VIEWPORT.w / 2,
                            transform: `scale(${vpScale})`,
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
                        </div>
                      </motion.div>
                    </div>
                    {/* Hardware overlay — Dynamic Island, status bar, and home
                        indicator are all part of the phone hardware. Mounted
                        at the .ios-screen-viewport level (above .phone-app-view)
                        so they're statically visible across splash + app with
                        no animation, no mount/unmount, no state-driven changes. */}
                    <div className="dynamic-island" aria-hidden="true" />
                    <div className="cc-statusbar" aria-hidden="true">
                      <span className="cc-time">9:41</span>
                      <span className="cc-status-icons">
                        <IconSignal />
                        <IconWifi />
                        <IconBattery />
                      </span>
                    </div>
                    <div
                      className="home-indicator"
                      style={{ transform: 'translateX(-50%)' }}
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>
            </div>
          </PhoneTilt>
        </div>
      </div>
    </SectionShell>
  )
}
