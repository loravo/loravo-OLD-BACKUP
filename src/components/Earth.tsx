import { Suspense, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'

function EarthScene() {
  const earthRef = useRef<THREE.Mesh>(null)
  const texture = useTexture('/textures/earth_night.jpg')

  useFrame(() => {
    if (earthRef.current) {
      earthRef.current.rotation.y += 0.0003
    }
  })

  return (
    <group position={[2.5, 0, 0]}>
      <mesh ref={earthRef}>
        <sphereGeometry args={[2.2, 48, 48]} />
        <meshStandardMaterial
          color="#000000"
          emissive="#D4A85A"
          emissiveMap={texture}
          emissiveIntensity={1.5}
          toneMapped={false}
        />
      </mesh>
      <mesh scale={1.03}>
        <sphereGeometry args={[2.2, 48, 48]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.BackSide}
          uniforms={{
            glowColor: { value: new THREE.Color('#D4A85A') },
            power: { value: 3.5 },
            intensity: { value: 0.6 },
          }}
          vertexShader={`
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              vNormal = normalize(normalMatrix * normal);
              vec4 worldPos = modelViewMatrix * vec4(position, 1.0);
              vViewDir = normalize(-worldPos.xyz);
              gl_Position = projectionMatrix * worldPos;
            }
          `}
          fragmentShader={`
            uniform vec3 glowColor;
            uniform float power;
            uniform float intensity;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              float fresnel = pow(1.0 - dot(vNormal, vViewDir), power);
              float alpha = fresnel * intensity;
              gl_FragColor = vec4(glowColor * alpha, alpha);
            }
          `}
        />
      </mesh>
    </group>
  )
}

type Props = {
  animating?: boolean
}

export default function Earth(_props: Props) {
  return (
    <Canvas
      className="earth-canvas"
      camera={{ position: [0, 0, 6], fov: 50 }}
      gl={{ antialias: true, toneMappingExposure: 0.85, alpha: true }}
      dpr={[1, 2]}
    >
      <Suspense fallback={null}>
        <EarthScene />
      </Suspense>
    </Canvas>
  )
}
