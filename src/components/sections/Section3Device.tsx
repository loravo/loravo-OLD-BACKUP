import SectionShell, { type SectionState } from './SectionShell'
import PhoneTilt from '../PhoneTilt'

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
        aria-hidden="true"
      >
        <div className="phone-float">
          <PhoneTilt>
            <div className="phone-container">
              <div className="phone-frame">
                <div className="phone-screen">
                  <div className="dynamic-island" aria-hidden="true" />
                  <div className="cc-statusbar" aria-hidden="true">
                    <span className="cc-time">9:41</span>
                    <span className="cc-status-icons">
                      <span className="cc-bars" />
                      <span className="cc-wifi" />
                      <span className="cc-batt" />
                    </span>
                  </div>
                  <div className="command-center-content">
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

            <div className="cc-section-head cc-section-head-plain">
              <span className="cc-section-head-label">
                <span className="cc-section-head-dot" aria-hidden="true" />
                Next Best Actions
              </span>
            </div>
            <ol className="cc-actions">
              <li>
                <span className="cc-action-num">01</span>
                <span className="cc-action-body">
                  Reply to Hadley with the redline by 09:30.
                </span>
                <IconChevron />
              </li>
              <li>
                <span className="cc-action-num">02</span>
                <span className="cc-action-body">
                  Move 11:00 review outdoors — weather opens.
                </span>
              </li>
            </ol>

                  </div>
                  <div className="home-indicator" aria-hidden="true" />
                </div>
              </div>
            </div>
          </PhoneTilt>
        </div>
      </div>
    </SectionShell>
  )
}
