import { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { SceneErrorBoundary, SceneFallback } from './SceneErrorBoundary';

function HologramAssembly({ reducedMotion }: { reducedMotion: boolean }) {
  const coreRef = useRef<THREE.Mesh>(null);
  const shellRef = useRef<THREE.Mesh>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const ring3Ref = useRef<THREE.Mesh>(null);
  const rootRef = useRef<THREE.Group>(null);

  useFrame(({ clock, pointer }) => {
    if (!rootRef.current) return;
    if (reducedMotion) return;

    const t = clock.getElapsedTime();
    if (coreRef.current) {
      coreRef.current.rotation.y = t * 0.45;
      coreRef.current.rotation.x = t * 0.22;
      const pulse = 1 + Math.sin(t * 2.1) * 0.04;
      coreRef.current.scale.setScalar(pulse);
    }
    if (shellRef.current) {
      shellRef.current.rotation.y = -t * 0.2;
      shellRef.current.rotation.z = t * 0.12;
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z = t * 0.55;
      ring1Ref.current.rotation.x = Math.PI / 2.3 + Math.sin(t * 0.6) * 0.08;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y = -t * 0.45;
      ring2Ref.current.rotation.x = Math.PI / 3;
    }
    if (ring3Ref.current) {
      ring3Ref.current.rotation.x = t * 0.35;
      ring3Ref.current.rotation.z = -Math.PI / 4;
    }

    rootRef.current.rotation.y = THREE.MathUtils.lerp(
      rootRef.current.rotation.y,
      pointer.x * 0.28,
      0.04
    );
    rootRef.current.rotation.x = THREE.MathUtils.lerp(
      rootRef.current.rotation.x,
      -pointer.y * 0.16,
      0.04
    );
  });

  return (
    <group ref={rootRef}>
      {/* Glowing inner crystalline core */}
      <mesh ref={coreRef}>
        <icosahedronGeometry args={[1.25, 1]} />
        <meshStandardMaterial
          color="#0ea5e9"
          emissive="#22d3ee"
          emissiveIntensity={0.85}
          metalness={0.6}
          roughness={0.18}
          transparent
          opacity={0.78}
        />
      </mesh>
      {/* Outer geodesic wireframe shell */}
      <mesh ref={shellRef}>
        <icosahedronGeometry args={[1.75, 1]} />
        <meshBasicMaterial color="#a855f7" wireframe transparent opacity={0.42} />
      </mesh>
      {/* Counter-rotating orbital rings */}
      <mesh ref={ring1Ref}>
        <torusGeometry args={[2.55, 0.032, 16, 100]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.72} />
      </mesh>
      <mesh ref={ring2Ref}>
        <torusGeometry args={[3.15, 0.022, 16, 100]} />
        <meshBasicMaterial color="#3b82f6" transparent opacity={0.55} />
      </mesh>
      <mesh ref={ring3Ref}>
        <torusGeometry args={[3.7, 0.018, 16, 100]} />
        <meshBasicMaterial color="#a855f7" transparent opacity={0.42} />
      </mesh>
    </group>
  );
}

export function HologramCore({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <SceneErrorBoundary variant="auth">
      <div className="pointer-events-none absolute inset-0">
        <Suspense fallback={<SceneFallback variant="auth" />}>
          <Canvas
            dpr={[1, 1.5]}
            camera={{ position: [0, 0, 9.2], fov: 42 }}
            gl={{ antialias: true, powerPreference: 'high-performance', alpha: true }}
          >
            <color attach="background" args={['#020617']} />
            <ambientLight intensity={0.45} />
            <pointLight position={[5, 4, 6]} intensity={2.2} color="#22d3ee" />
            <pointLight position={[-6, -4, 4]} intensity={2.1} color="#a855f7" />
            <pointLight position={[0, 6, -4]} intensity={1.5} color="#3b82f6" />

            <HologramAssembly reducedMotion={reducedMotion} />

            <Sparkles
              count={reducedMotion ? 35 : 95}
              scale={[14, 10, 10]}
              size={1.7}
              speed={reducedMotion ? 0 : 0.35}
              color="#38bdf8"
              opacity={0.58}
            />
            <Sparkles
              count={reducedMotion ? 20 : 50}
              scale={[12, 8, 8]}
              size={2}
              speed={reducedMotion ? 0 : 0.25}
              color="#a855f7"
              opacity={0.45}
            />
          </Canvas>
        </Suspense>
      </div>
    </SceneErrorBoundary>
  );
}
