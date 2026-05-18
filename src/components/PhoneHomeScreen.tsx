import { motion } from 'framer-motion'
import {
  IoCall,
  IoCameraOutline,
  IoChatbubble,
  IoCompass,
  IoMail,
  IoMusicalNote,
  IoVideocam,
} from 'react-icons/io5'

type Props = {
  onLaunchApp: () => void
  /** False while the app is mounted — drops layoutId so Framer has a single
   *  owner for the shared-element transition. */
  showLaunchLayoutId: boolean
}

// Exit collapse transition (icon receives the layoutId when app unmounts).
// Spring with mild iOS-style overshoot — the icon "receives" the dismissed app.
const EXIT_SPRING = {
  type: 'spring' as const,
  duration: 0.55,
  bounce: 0.2,
}

// === Custom inline icon glyphs (where react-icons lacks a faithful match) ===

function GlyphPhotos() {
  // 6 colored teardrops radiating from center — iOS Photos pinwheel
  const colors = ['#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#007AFF', '#AF52DE']
  return (
    <svg viewBox="0 0 60 60" className="ios-glyph">
      {colors.map((c, i) => (
        <ellipse
          key={c}
          cx="30"
          cy="14"
          rx="6"
          ry="13"
          fill={c}
          transform={`rotate(${i * 60} 30 30)`}
          opacity="0.95"
        />
      ))}
    </svg>
  )
}

function GlyphNotes() {
  // White top strip + yellow body with horizontal rules
  return (
    <svg viewBox="0 0 60 60" className="ios-glyph ios-glyph-fill">
      <rect x="0" y="0" width="60" height="12" fill="#ffffff" />
      <rect x="0" y="12" width="60" height="48" fill="#FFCC00" />
      <line x1="6" y1="22" x2="54" y2="22" stroke="#fff" strokeOpacity="0.55" strokeWidth="1" />
      <line x1="6" y1="32" x2="54" y2="32" stroke="#fff" strokeOpacity="0.55" strokeWidth="1" />
      <line x1="6" y1="42" x2="54" y2="42" stroke="#fff" strokeOpacity="0.55" strokeWidth="1" />
      <line x1="6" y1="52" x2="40" y2="52" stroke="#fff" strokeOpacity="0.55" strokeWidth="1" />
    </svg>
  )
}

function GlyphReminders() {
  // Vertical dot list with horizontal lines next to each
  const rows = [
    { y: 14, color: '#FF3B30' },
    { y: 26, color: '#FF9500' },
    { y: 38, color: '#007AFF' },
    { y: 50, color: '#8E8E93' },
  ]
  return (
    <svg viewBox="0 0 60 60" className="ios-glyph">
      {rows.map(({ y, color }) => (
        <g key={y}>
          <circle cx="14" cy={y} r="3.5" fill={color} />
          <line
            x1="22"
            y1={y}
            x2="50"
            y2={y}
            stroke="#C7C7CC"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      ))}
    </svg>
  )
}

function GlyphClock() {
  // Analog clock face — black ring, ticks, hands at 10:09
  return (
    <svg viewBox="0 0 60 60" className="ios-glyph">
      <circle cx="30" cy="30" r="26" fill="#fff" stroke="#000" strokeWidth="2.5" />
      {/* tick marks at 12/3/6/9 */}
      <line x1="30" y1="5" x2="30" y2="10" stroke="#000" strokeWidth="2" />
      <line x1="55" y1="30" x2="50" y2="30" stroke="#000" strokeWidth="2" />
      <line x1="30" y1="55" x2="30" y2="50" stroke="#000" strokeWidth="2" />
      <line x1="5" y1="30" x2="10" y2="30" stroke="#000" strokeWidth="2" />
      {/* hour hand → 10 (≈ -60deg from 12) */}
      <line
        x1="30"
        y1="30"
        x2="18"
        y2="22"
        stroke="#000"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* minute hand → 9 ≈ 54deg ≈ 10:09 */}
      <line
        x1="30"
        y1="30"
        x2="42"
        y2="13"
        stroke="#000"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="30" cy="30" r="1.8" fill="#FF3B30" />
    </svg>
  )
}

function GlyphPodcasts() {
  // Broadcast source at the base + three nested concentric arcs opening
  // upward. Reads as radio waves spreading from the dot.
  return (
    <svg viewBox="0 0 60 60" className="ios-glyph">
      <circle cx="30" cy="42" r="3.6" fill="#fff" />
      <path
        d="M16 42 A14 14 0 0 1 44 42"
        fill="none"
        stroke="#fff"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M9 42 A21 21 0 0 1 51 42"
        fill="none"
        stroke="#fff"
        strokeWidth="2.8"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        d="M3 42 A27 27 0 0 1 57 42"
        fill="none"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.65"
      />
    </svg>
  )
}

function GlyphAppStore() {
  // Stylized "A" formed from three crossing strokes (pencil/brush/ruler vibe)
  return (
    <svg viewBox="0 0 60 60" className="ios-glyph">
      <path
        d="M30 14 L18 44"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M30 14 L42 44"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M22 34 L38 34"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  )
}

function GlyphSafariCompass() {
  // Outer white ring + tick marks at 12/3/6/9 + iconic red/white needle
  // rotated -45° so red points top-right, white points bottom-left.
  return (
    <svg
      viewBox="0 0 60 60"
      className="ios-glyph ios-glyph-fill"
      aria-hidden="true"
    >
      {/* outer ring */}
      <circle
        cx="30"
        cy="30"
        r="26"
        fill="none"
        stroke="rgba(255,255,255,0.6)"
        strokeWidth="1.5"
      />
      {/* tick marks at 12/3/6/9 */}
      <line x1="30" y1="6" x2="30" y2="9" stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
      <line x1="54" y1="30" x2="51" y2="30" stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
      <line x1="30" y1="54" x2="30" y2="51" stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
      <line x1="6" y1="30" x2="9" y2="30" stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
      {/* needle rotated -45 — red top-right, white bottom-left */}
      <g transform="rotate(-45 30 30)">
        <polygon points="30,10 35,30 25,30" fill="#FF3B30" />
        <polygon points="30,50 35,30 25,30" fill="#fff" />
      </g>
      {/* center cap */}
      <circle cx="30" cy="30" r="1.4" fill="#fff" />
    </svg>
  )
}

// === Reusable app tile ===

function AppTile({
  name,
  className,
  children,
}: {
  name: string
  className: string
  children: React.ReactNode
}) {
  return (
    <div className="ios-app ios-app-static" aria-hidden="true">
      <div className={`ios-icon ${className}`}>{children}</div>
      <span className="ios-app-label">{name}</span>
    </div>
  )
}

export default function PhoneHomeScreen({
  onLaunchApp,
  showLaunchLayoutId,
}: Props) {
  return (
    <div className="ios-home">
      {/* Wallpaper + vignettes moved to the viewport level so they fill the
          bezel edge-to-edge. .ios-home is now a transparent content holder. */}
      <div className="ios-home-content">
        {/* --- Top row: calendar widget + 2x2 app quad --- */}
        <div className="ios-widget-row">
          <div className="ios-cal-widget">
            <div className="ios-cal-day">Wednesday 27</div>
            <div className="ios-cal-events">
              <div className="ios-cal-event ios-cal-event-green">
                <div className="ios-cal-event-title">Gym</div>
                <div className="ios-cal-event-time">10:00 – 11:30 AM</div>
              </div>
              <div className="ios-cal-event ios-cal-event-yellow">
                <div className="ios-cal-event-title">Lunch &amp; Learn</div>
                <div className="ios-cal-event-time">12 – 1 PM</div>
              </div>
            </div>
          </div>

          <div className="ios-quad-grid">
            <div className="ios-icon ios-icon-facetime">
              <IoVideocam size="55%" color="#fff" />
            </div>
            <div className="ios-icon ios-icon-cal-quad">
              <span className="ios-quad-cal-day">WED</span>
              <span className="ios-quad-cal-date">27</span>
            </div>
            <div className="ios-icon ios-icon-photos">
              <GlyphPhotos />
            </div>
            <div className="ios-icon ios-icon-camera">
              <IoCameraOutline size="55%" color="#fff" />
            </div>
          </div>
        </div>

        {/* --- Weather widget (wide) --- */}
        <div className="ios-weather-widget">
          <div className="ios-weather-top">
            <span className="ios-weather-loc">San Francisco</span>
            <span className="ios-weather-cond">Mostly Cloudy</span>
          </div>
          <div className="ios-weather-mid">
            <span className="ios-weather-temp">58°</span>
            <span className="ios-weather-hl">H:66° L:56°</span>
          </div>
          <div className="ios-weather-hours">
            {[
              ['10AM', '☁', '57°'],
              ['11AM', '☁', '58°'],
              ['12PM', '⛅', '59°'],
              ['1PM', '☀', '61°'],
              ['2PM', '⛅', '62°'],
              ['3PM', '☁', '60°'],
            ].map(([t, ic, deg]) => (
              <div key={t} className="ios-weather-hour">
                <span className="ios-weather-h-time">{t}</span>
                <span className="ios-weather-h-ic">{ic}</span>
                <span className="ios-weather-h-deg">{deg}</span>
              </div>
            ))}
          </div>
        </div>

        {/* --- App grid: 4 cols × 2 rows + Loravo as the 8th tile --- */}
        <div className="ios-app-grid">
          <AppTile name="Mail" className="ios-icon-mail">
            <IoMail size="55%" color="#fff" />
          </AppTile>
          <AppTile name="Notes" className="ios-icon-notes">
            <GlyphNotes />
          </AppTile>
          <AppTile name="Reminders" className="ios-icon-reminders">
            <GlyphReminders />
          </AppTile>
          <AppTile name="Clock" className="ios-icon-clock">
            <GlyphClock />
          </AppTile>
          <AppTile name="News" className="ios-icon-news">
            <span className="ios-news-N">N</span>
          </AppTile>
          <AppTile name="TV" className="ios-icon-tv">
            <span className="ios-tv-text">
              tv<sup>+</sup>
            </span>
          </AppTile>
          <AppTile name="Podcasts" className="ios-icon-podcasts">
            <GlyphPodcasts />
          </AppTile>

          {/* Loravo — the interactive tile. layoutId only present while the
              app is unmounted, so Framer has exactly one element per id.
              The transition applies when the icon receives layoutId during
              app→home (exit), giving the collapse its iOS-tactile overshoot. */}
          <motion.button
            type="button"
            {...(showLaunchLayoutId
              ? { layoutId: 'loravo-app', transition: EXIT_SPRING }
              : {})}
            className="ios-app ios-app-loravo"
            onClick={onLaunchApp}
            aria-label="Open Loravo"
          >
            <span className="ios-icon ios-icon-loravo">
              <span className="ios-icon-loravo-dot" aria-hidden="true" />
              <span className="ios-icon-loravo-wm">LORAVO</span>
            </span>
            <span className="ios-app-label">Loravo</span>
          </motion.button>
        </div>

        {/* --- Search pill --- */}
        <div className="ios-search">
          <span className="ios-search-glyph">⌕</span>
          <span>Search</span>
        </div>

        {/* --- Dock --- */}
        <div className="ios-dock">
          <div className="ios-icon ios-icon-phone-dock" aria-label="Phone">
            <IoCall size="55%" color="#fff" />
          </div>
          <div className="ios-icon ios-icon-safari" aria-label="Safari">
            <GlyphSafariCompass />
          </div>
          <div className="ios-icon ios-icon-messages" aria-label="Messages">
            <IoChatbubble size="55%" color="#fff" />
          </div>
          <div className="ios-icon ios-icon-music" aria-label="Music">
            <IoMusicalNote size="55%" color="#fff" />
          </div>
        </div>
      </div>
    </div>
  )
}
