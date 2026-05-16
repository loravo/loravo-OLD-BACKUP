import { Suspense, useMemo, useRef } from 'react'
import { Canvas, useFrame, useLoader } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import {
  EffectComposer,
  Bloom,
  ToneMapping,
} from '@react-three/postprocessing'
import { KernelSize, ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'

// NASA Black Marble — night-side Earth. Hosted by three.js examples.
const EARTH_NIGHT_URL =
  'https://threejs.org/examples/textures/planets/earth_lights_2048.png'

// 480s per full Y rotation = (2π) / 480
const ROTATION_SPEED = (Math.PI * 2) / 480

function Planet() {
  const meshRef = useRef<THREE.Mesh>(null)
  const texture = useLoader(THREE.TextureLoader, EARTH_NIGHT_URL)

  useMemo(() => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
  }, [texture])

  useFrame((_, dt) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += ROTATION_SPEED * dt
    }
  })

  return (
    <mesh ref={meshRef} rotation={[0, Math.PI / 2 - 0.7, 0]}>
      <sphereGeometry args={[1, 48, 48]} />
      <meshStandardMaterial
        color={0x000000}
        emissive={'#D4A85A'}
        emissiveMap={texture}
        emissiveIntensity={1.5}
        toneMapped={false}
      />
    </mesh>
  )
}

const ATMOSPHERE_VERTEX = `
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
}
`

const ATMOSPHERE_FRAGMENT = `
uniform vec3 glowColor;
uniform float intensity;
uniform float power;
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  float fres = 1.0 - max(dot(vNormal, vViewDir), 0.0);
  float halo = pow(fres, power) * intensity;
  gl_FragColor = vec4(glowColor * halo, halo);
}
`

function Atmosphere() {
  const uniforms = useMemo(
    () => ({
      glowColor: { value: new THREE.Color('#D4A85A') },
      intensity: { value: 0.6 },
      power: { value: 3.5 },
    }),
    [],
  )
  return (
    <mesh scale={1.03}>
      <sphereGeometry args={[1, 48, 48]} />
      <shaderMaterial
        vertexShader={ATMOSPHERE_VERTEX}
        fragmentShader={ATMOSPHERE_FRAGMENT}
        uniforms={uniforms}
        transparent
        blending={THREE.AdditiveBlending}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  )
}

type Props = {
  /** Animate only when this hero is active AND not transitioning */
  animating: boolean
}

export default function Earth({ animating }: Props) {
  return (
    <Canvas
      className="earth-canvas"
      frameloop={animating ? 'always' : 'never'}
      dpr={[1, 2]}
      camera={{ position: [0, 0, 3.2], fov: 35 }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        alpha: true,
        toneMappingExposure: 0.85,
      }}
    >
      <ambientLight intensity={0.05} />
      <Suspense fallback={null}>
        <group position={[0.55, 0, 0]}>
          <Planet />
          <Atmosphere />
        </group>
      </Suspense>
      <OrbitControls
        enableZoom={false}
        enablePan={false}
        enableRotate
        enableDamping
        rotateSpeed={0.5}
        dampingFactor={0.08}
        minPolarAngle={Math.PI / 2 - 0.5}
        maxPolarAngle={Math.PI / 2 + 0.5}
        autoRotate={false}
      />
      <EffectComposer>
        <Bloom
          luminanceThreshold={0.65}
          luminanceSmoothing={0.3}
          intensity={0.4}
          mipmapBlur
          kernelSize={KernelSize.SMALL}
        />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </Canvas>
  )
}
