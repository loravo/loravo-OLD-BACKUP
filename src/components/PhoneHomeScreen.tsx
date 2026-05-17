import { motion } from 'framer-motion'

type Props = {
  onLaunchApp: () => void
}

const LAUNCH_SPRING = {
  type: 'spring' as const,
  stiffness: 110,
  damping: 22,
}

export default function PhoneHomeScreen({ onLaunchApp }: Props) {
  return (
    <div className="ios-home">
      <div className="ios-wallpaper" aria-hidden="true" />
      <div className="ios-home-content">
        {/* --- Widget row: calendar widget + 2x2 app quad --- */}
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
            <div className="ios-quad-icon ios-quad-facetime">
              <span className="ios-quad-glyph">FT</span>
            </div>
            <div className="ios-quad-icon ios-quad-calendar">
              <span className="ios-quad-cal-day">WED</span>
              <span className="ios-quad-cal-date">27</span>
            </div>
            <div className="ios-quad-icon ios-quad-photos" aria-hidden="true" />
            <div className="ios-quad-icon ios-quad-camera">
              <span className="ios-quad-glyph ios-quad-camera-glyph">○</span>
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

        {/* --- App grid (2 rows + Loravo) --- */}
        <div className="ios-app-grid">
          <AppTile name="Mail" icon={<span className="ios-icon ios-icon-mail">✉</span>} />
          <AppTile name="Notes" icon={<span className="ios-icon ios-icon-notes">≡</span>} />
          <AppTile name="Reminders" icon={<span className="ios-icon ios-icon-reminders">•</span>} />
          <AppTile name="Clock" icon={<span className="ios-icon ios-icon-clock">◐</span>} />
          <AppTile name="News" icon={<span className="ios-icon ios-icon-news">N</span>} />
          <AppTile name="TV" icon={<span className="ios-icon ios-icon-tv">tv</span>} />
          <AppTile name="Podcasts" icon={<span className="ios-icon ios-icon-podcasts">▶</span>} />

          {/* Loravo — the one interactive app */}
          <motion.button
            type="button"
            layoutId="loravo-app"
            transition={LAUNCH_SPRING}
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
          <span className="ios-dock-icon ios-dock-phone">☎</span>
          <span className="ios-dock-icon ios-dock-safari">◉</span>
          <span className="ios-dock-icon ios-dock-messages">◑</span>
          <span className="ios-dock-icon ios-dock-music">♪</span>
        </div>
      </div>
    </div>
  )
}

function AppTile({ name, icon }: { name: string; icon: React.ReactNode }) {
  return (
    <div className="ios-app ios-app-static" aria-hidden="true">
      {icon}
      <span className="ios-app-label">{name}</span>
    </div>
  )
}
