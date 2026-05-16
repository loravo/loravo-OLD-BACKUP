import { Suspense, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import {
  EffectComposer,
  Bloom,
  ToneMapping,
} from '@react-three/postprocessing'
import { KernelSize, ToneMappingMode } from 'postprocessing'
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
    <group position={[2.8, 0, 0]}>
      <mesh ref={earthRef} rotation={[0, -Math.PI / 9, 0]}>
        <sphereGeometry args={[1.9, 48, 48]} />
        <meshStandardMaterial
          color="#000000"
          emissive="#D4A85A"
          emissiveMap={texture}
          emissiveIntensity={1.7}
          toneMapped={false}
        />
      </mesh>
      <mesh scale={1.025}>
        <sphereGeometry args={[1.9, 48, 48]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.BackSide}
          uniforms={{
            glowColor: { value: new THREE.Color('#E0BC7A') },
            power: { value: 4.5 },
            intensity: { value: 0.45 },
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
              float alpha = smoothstep(0.0, 1.0, fresnel) * intensity;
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
      <EffectComposer>
        <Bloom
          intensity={0.45}
          luminanceThreshold={0.55}
          luminanceSmoothing={0.35}
          mipmapBlur
          kernelSize={KernelSize.SMALL}
        />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </Canvas>
  )
}
