import { Suspense, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, useTexture } from '@react-three/drei'
import * as THREE from 'three'

type Hub = { name: string; lat: number; lng: number }

const HUBS: Hub[] = [
  { name: 'New York', lat: 40.7128, lng: -74.006 },
  { name: 'London', lat: 51.5074, lng: -0.1278 },
  { name: 'Tokyo', lat: 35.6762, lng: 139.6503 },
  { name: 'Singapore', lat: 1.3521, lng: 103.8198 },
  { name: 'Dubai', lat: 25.2048, lng: 55.2708 },
  { name: 'Hong Kong', lat: 22.3193, lng: 114.1694 },
  { name: 'Zurich', lat: 47.3769, lng: 8.5417 },
  { name: 'San Francisco', lat: 37.7749, lng: -122.4194 },
]

const RADIUS = 1.85
const LINE_COLOR = '#E8E8EC'

function latLngToVec3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180)
  const theta = (lng + 180) * (Math.PI / 180)
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  )
}

function buildLatitudeLines(radius: number, latLines: number): THREE.Line[] {
  const lines: THREE.Line[] = []
  const segments = 96
  for (let i = 1; i < latLines; i++) {
    const phi = (Math.PI * i) / latLines
    const ringR = radius * Math.sin(phi)
    const y = radius * Math.cos(phi)
    const points: THREE.Vector3[] = []
    for (let j = 0; j <= segments; j++) {
      const theta = (Math.PI * 2 * j) / segments
      points.push(
        new THREE.Vector3(ringR * Math.cos(theta), y, ringR * Math.sin(theta)),
      )
    }
    const isEquator = i === Math.floor(latLines / 2)
    const geometry = new THREE.BufferGeometry().setFromPoints(points)
    const material = new THREE.LineBasicMaterial({
      color: LINE_COLOR,
      transparent: true,
      opacity: isEquator ? 0.55 : 0.22,
    })
    lines.push(new THREE.Line(geometry, material))
  }
  return lines
}

function buildLongitudeLines(radius: number, lngLines: number): THREE.Line[] {
  const lines: THREE.Line[] = []
  const segments = 96
  for (let i = 0; i < lngLines; i++) {
    const theta = (Math.PI * 2 * i) / lngLines
    const points: THREE.Vector3[] = []
    for (let j = 0; j <= segments; j++) {
      const phi = (Math.PI * j) / segments
      points.push(
        new THREE.Vector3(
          radius * Math.sin(phi) * Math.cos(theta),
          radius * Math.cos(phi),
          radius * Math.sin(phi) * Math.sin(theta),
        ),
      )
    }
    const isPrime = i === 0
    const geometry = new THREE.BufferGeometry().setFromPoints(points)
    const material = new THREE.LineBasicMaterial({
      color: LINE_COLOR,
      transparent: true,
      opacity: isPrime ? 0.42 : 0.2,
    })
    lines.push(new THREE.Line(geometry, material))
  }
  return lines
}

type HubGeom = {
  pos: THREE.Vector3
  rotation: [number, number, number]
}

function EarthBase({ radius }: { radius: number }) {
  const earthTexture = useTexture('/textures/earth_night.jpg')
  return (
    <mesh>
      <sphereGeometry args={[radius * 0.985, 64, 64]} />
      <meshStandardMaterial
        color="#000000"
        emissive="#E8E8EC"
        emissiveMap={earthTexture}
        emissiveIntensity={0.85}
        toneMapped={false}
      />
    </mesh>
  )
}

function GlobeScene() {
  const groupRef = useRef<THREE.Group>(null)

  const latLines = useMemo(() => buildLatitudeLines(RADIUS, 9), [])
  const lngLines = useMemo(() => buildLongitudeLines(RADIUS, 18), [])

  // Precompute each ring's rotation so its +Z faces outward from sphere center
  // (replaces the brief's non-functional `lookAt` JSX prop).
  const cityHubs = useMemo<HubGeom[]>(() => {
    const orienter = new THREE.Object3D()
    return HUBS.map((h) => {
      const pos = latLngToVec3(h.lat, h.lng, RADIUS)
      orienter.position.copy(pos)
      orienter.lookAt(0, 0, 0)
      return {
        pos,
        rotation: [
          orienter.rotation.x,
          orienter.rotation.y,
          orienter.rotation.z,
        ],
      }
    })
  }, [])

  useFrame(({ clock }) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = clock.getElapsedTime() * 0.05
    }
  })

  return (
    <>
      <ambientLight intensity={0.6} />

      <group ref={groupRef}>
        <EarthBase radius={RADIUS} />

        {latLines.map((line, i) => (
          <primitive key={`lat-${i}`} object={line} />
        ))}
        {lngLines.map((line, i) => (
          <primitive key={`lng-${i}`} object={line} />
        ))}

        {cityHubs.map(({ pos, rotation }, i) => (
          <group key={`hub-${i}`} position={pos}>
            <mesh>
              <sphereGeometry args={[0.034, 16, 16]} />
              <meshBasicMaterial color="#FFFFFF" />
            </mesh>
            <mesh rotation={rotation}>
              <ringGeometry args={[0.048, 0.066, 32]} />
              <meshBasicMaterial
                color={LINE_COLOR}
                transparent
                opacity={0.45}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        ))}
      </group>

      <OrbitControls
        enableZoom={false}
        enablePan={false}
        enableRotate
        rotateSpeed={0.4}
        enableDamping
        dampingFactor={0.08}
      />
    </>
  )
}

type Props = {
  animating?: boolean
}

export default function WireframeGlobe(_props: Props) {
  return (
    <Canvas
      camera={{ position: [0, 0, 5.8], fov: 38 }}
      gl={{ antialias: true, alpha: true }}
      dpr={[1, 2]}
      style={{ background: 'transparent' }}
    >
      <Suspense fallback={null}>
        <GlobeScene />
      </Suspense>
    </Canvas>
  )
}
