import { useRef, useEffect, useMemo } from 'react'
import Globe from 'react-globe.gl'

type Hub = { name: string; lat: number; lng: number }
type Arc = { startLat: number; startLng: number; endLat: number; endLng: number }

const HUBS: Hub[] = [
  { name: 'New York', lat: 40.7128, lng: -74.006 },
  { name: 'London', lat: 51.5074, lng: -0.1278 },
  { name: 'Tokyo', lat: 35.6762, lng: 139.6503 },
  { name: 'Singapore', lat: 1.3521, lng: 103.8198 },
  { name: 'Dubai', lat: 25.2048, lng: 55.2708 },
  { name: 'Hong Kong', lat: 22.3193, lng: 114.1694 },
  { name: 'Zurich', lat: 47.3769, lng: 8.5417 },
  { name: 'Paris', lat: 48.8566, lng: 2.3522 },
  { name: 'Frankfurt', lat: 50.1109, lng: 8.6821 },
  { name: 'San Francisco', lat: 37.7749, lng: -122.4194 },
]

function generateArcs(hubs: Hub[], count = 14): Arc[] {
  const arcs: Arc[] = []
  for (let i = 0; i < count; i++) {
    const start = hubs[Math.floor(Math.random() * hubs.length)]
    let end = hubs[Math.floor(Math.random() * hubs.length)]
    while (end === start) {
      end = hubs[Math.floor(Math.random() * hubs.length)]
    }
    arcs.push({
      startLat: start.lat,
      startLng: start.lng,
      endLat: end.lat,
      endLng: end.lng,
    })
  }
  return arcs
}

type Props = {
  animating?: boolean
}

export default function Earth(_props: Props) {
  // react-globe.gl ref carries imperative methods (controls(), pointOfView(), etc.).
  // Keeping as `any` to avoid pulling in internal types.
  const globeRef = useRef<any>(null)

  const arcs = useMemo(() => generateArcs(HUBS, 14), [])

  useEffect(() => {
    if (!globeRef.current) return

    const controls = globeRef.current.controls()
    controls.autoRotate = true
    controls.autoRotateSpeed = 0.4
    controls.enableZoom = false
    controls.enablePan = false

    globeRef.current.pointOfView({ lat: 30, lng: 10, altitude: 2.2 }, 0)
  }, [])

  return (
    <div style={{ width: '100%', height: '100%' }}>
      <Globe
        ref={globeRef}
        backgroundColor="rgba(0,0,0,0)"
        globeImageUrl="//unpkg.com/three-globe/example/img/earth-night.jpg"
        bumpImageUrl={null as unknown as string}
        showAtmosphere
        atmosphereColor="#E8E8EC"
        atmosphereAltitude={0.18}
        arcsData={arcs}
        arcColor={() => '#E8E8EC'}
        arcAltitude={0.25}
        arcStroke={0.4}
        arcDashLength={0.6}
        arcDashGap={0.3}
        arcDashAnimateTime={2500}
        pointsData={HUBS}
        pointLat="lat"
        pointLng="lng"
        pointColor={() => '#E8E8EC'}
        pointAltitude={0.005}
        pointRadius={0.3}
        ringsData={HUBS}
        ringLat="lat"
        ringLng="lng"
        ringColor={() => (t: number) => `rgba(232, 232, 236, ${1 - t})`}
        ringMaxRadius={3}
        ringPropagationSpeed={2}
        ringRepeatPeriod={2000}
        rendererConfig={{ antialias: true, alpha: true }}
      />
    </div>
  )
}
