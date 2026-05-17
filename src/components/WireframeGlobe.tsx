import { Suspense, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'

const RADIUS = 1.85
const ROTATION_SPEED = 0.02
const GLOBE_OFFSET: [number, number, number] = [2.0, -2.0, 0]
const ATMOSPHERE_COLOR = '#CFEFFF'

function EarthBase({ radius }: { radius: number }) {
  const earthTexture = useTexture('/textures/earth_night.jpg')
  return (
    <mesh>
      <sphereGeometry args={[radius, 64, 64]} />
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

const ATMOSPHERE_VERTEX = `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`

const ATMOSPHERE_FRAGMENT = `
  uniform vec3 glowColor;
  uniform float power;
  uniform float intensity;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), power);
    float alpha = fresnel * intensity;
    gl_FragColor = vec4(glowColor * alpha, alpha);
  }
`

function AtmosphereRim({ radius }: { radius: number }) {
  const uniforms = useMemo(
    () => ({
      glowColor: { value: new THREE.Color(ATMOSPHERE_COLOR) },
      power: { value: 3.0 },
      intensity: { value: 0.4 },
    }),
    [],
  )
  return (
    <mesh>
      <sphereGeometry args={[radius * 1.06, 64, 64]} />
      <shaderMaterial
        vertexShader={ATMOSPHERE_VERTEX}
        fragmentShader={ATMOSPHERE_FRAGMENT}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        side={THREE.BackSide}
      />
    </mesh>
  )
}

function makeStarField(count: number, radius: number, seed: number) {
  const positions = new Float32Array(count * 3)
  let s = seed + 1
  const rand = () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
  for (let i = 0; i < count; i++) {
    const u = rand()
    const v = rand()
    const theta = 2 * Math.PI * u
    const phi = Math.acos(2 * v - 1)
    const r = radius * (0.85 + 0.15 * rand())
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta)
    positions[i * 3 + 2] = r * Math.cos(phi)
  }
  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  return geom
}

type StarLayerProps = {
  count: number
  radius: number
  size: number
  color: string
  opacity: number
  rotationSpeed: number
  seed: number
}

function StarLayer({
  count,
  radius,
  size,
  color,
  opacity,
  rotationSpeed,
  seed,
}: StarLayerProps) {
  const groupRef = useRef<THREE.Group>(null)
  const geometry = useMemo(
    () => makeStarField(count, radius, seed),
    [count, radius, seed],
  )
  useFrame(({ clock }) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = clock.getElapsedTime() * rotationSpeed
    }
  })
  return (
    <group ref={groupRef}>
      <points geometry={geometry}>
        <pointsMaterial
          color={color}
          size={size}
          sizeAttenuation
          transparent
          opacity={opacity}
          depthWrite={false}
        />
      </points>
    </group>
  )
}

function GlobeScene() {
  const planetRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    if (planetRef.current) {
      planetRef.current.rotation.y = clock.getElapsedTime() * ROTATION_SPEED
    }
  })

  return (
    <>
      <ambientLight intensity={0.6} />

      {/* Far layer — dim, dense, small, very slow drift */}
      <StarLayer
        count={1200}
        radius={80}
        size={0.18}
        color="#9aa3b2"
        opacity={0.55}
        rotationSpeed={ROTATION_SPEED * 0.4}
        seed={11}
      />
      {/* Near layer — brighter, sparser, larger, even slower drift (per brief) */}
      <StarLayer
        count={300}
        radius={40}
        size={0.35}
        color="#FFFFFF"
        opacity={0.9}
        rotationSpeed={ROTATION_SPEED * 0.12}
        seed={37}
      />

      <group position={GLOBE_OFFSET}>
        <group ref={planetRef}>
          <EarthBase radius={RADIUS} />
        </group>
        <AtmosphereRim radius={RADIUS} />
      </group>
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
      style={{ background: 'transparent', cursor: 'default' }}
    >
      <Suspense fallback={null}>
        <GlobeScene />
      </Suspense>
    </Canvas>
  )
}
