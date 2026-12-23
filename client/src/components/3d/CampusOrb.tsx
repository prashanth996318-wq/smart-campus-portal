import { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { isWebGLAvailable } from '@/utils/webgl';

function MiniOrb({ reducedMotion }: { reducedMotion: boolean }) {
  const core = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.getElapsedTime();
    if (core.current) {
      core.current.rotation.y = t * 0.7;
      core.current.rotation.x = t * 0.35;
    }
    if (ring.current) {
      ring.current.rotation.z = -t * 0.9;
    }
  });

  return (
    <group>
      <mesh ref={core}>
        <octahedronGeometry args={[0.9, 0]} />
        <meshStandardMaterial
          color="#22d3ee"
          emissive="#0ea5e9"
          emissiveIntensity={1.1}
          wireframe
        />
      </mesh>
      <mesh ref={ring} rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[1.35, 0.05, 10, 48]} />
        <meshBasicMaterial color="#a855f7" transparent opacity={0.8} />
      </mesh>
    </group>
  );
}

export function CampusOrb({ size = 44 }: { size?: number }) {
  const reducedMotion = useReducedMotion();

  if (typeof window === 'undefined' || !isWebGLAvailable()) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-full border border-cyan-400/50 bg-cyan-400/15"
      />
    );
  }

  return (
    <div style={{ width: size, height: size }} className="shrink-0">
      <Suspense fallback={null}>
        <Canvas camera={{ position: [0, 0, 4], fov: 40 }} gl={{ alpha: true, antialias: true }}>
          <ambientLight intensity={0.6} />
          <pointLight position={[3, 3, 3]} intensity={1.8} color="#22d3ee" />
          <MiniOrb reducedMotion={reducedMotion} />
        </Canvas>
      </Suspense>
    </div>
  );
}
