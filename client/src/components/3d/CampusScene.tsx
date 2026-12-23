import React, { Suspense, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { SceneErrorBoundary, SceneFallback } from './SceneErrorBoundary';

export type LandmarkId = 'spire' | 'lab' | 'library' | 'auditorium';

export interface CampusLandmark {
  id: LandmarkId;
  name: string;
  subtitle: string;
  description: string;
  accent: string;
  position: [number, number, number];
}

export const CAMPUS_LANDMARKS: CampusLandmark[] = [
  {
    id: 'spire',
    name: 'Academic Block',
    subtitle: 'Central Command Hub',
    description: 'Real-time student records, courses, departments, timetables & unified role analytics.',
    accent: '#22D3EE',
    position: [0, 0, 0],
  },
  {
    id: 'lab',
    name: 'Innovation Lab',
    subtitle: 'AI & Research Wing',
    description: 'Interactive attendance tracking, course rosters, smart scheduling & faculty workflows.',
    accent: '#3B82F6',
    position: [-4.4, 0, -1.6],
  },
  {
    id: 'library',
    name: 'Digital Library',
    subtitle: 'Knowledge & Exams Dome',
    description: 'Examination scheduling, grade publication, digital notices & student academic transcripts.',
    accent: '#A855F7',
    position: [4.3, 0, -1.4],
  },
  {
    id: 'auditorium',
    name: 'Auditorium',
    subtitle: 'Student Life & Events',
    description: 'Campus event RSVPs, fee ledgers, receipts & tracked student complaint resolution.',
    accent: '#38BDF8',
    position: [0.2, 0, 4.1],
  },
];

interface BuildingProps {
  selected: LandmarkId | null;
  hovered: LandmarkId | null;
  onSelect: (id: LandmarkId) => void;
  onHover: (id: LandmarkId | null) => void;
  reducedMotion: boolean;
}

function CampusPlatform({ reducedMotion }: { reducedMotion: boolean }) {
  const outerRingRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.getElapsedTime();
    if (outerRingRef.current) outerRingRef.current.rotation.z = t * 0.08;
    if (innerRingRef.current) innerRingRef.current.rotation.z = -t * 0.12;
  });

  return (
    <group position={[0, -0.35, 0]}>
      {/* Main floating island disc */}
      <mesh receiveShadow position={[0, -0.1, 0]}>
        <cylinderGeometry args={[7.8, 7.1, 0.55, 64]} />
        <meshStandardMaterial color="#071127" metalness={0.78} roughness={0.28} />
      </mesh>
      {/* Lower beveled chassis */}
      <mesh position={[0, -0.68, 0]}>
        <cylinderGeometry args={[6.9, 4.2, 0.72, 48]} />
        <meshStandardMaterial color="#030816" metalness={0.85} roughness={0.35} />
      </mesh>
      {/* Underglow core disc */}
      <mesh position={[0, -1.06, 0]}>
        <cylinderGeometry args={[3.4, 2.2, 0.12, 40]} />
        <meshBasicMaterial color="#22D3EE" transparent opacity={0.45} />
      </mesh>
      {/* Glowing perimeter ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.19, 0]}>
        <ringGeometry args={[7.58, 7.78, 96]} />
        <meshBasicMaterial color="#22D3EE" transparent opacity={0.75} side={THREE.DoubleSide} />
      </mesh>
      {/* Secondary violet perimeter ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.19, 0]}>
        <ringGeometry args={[6.3, 6.38, 96]} />
        <meshBasicMaterial color="#8B5CF6" transparent opacity={0.5} side={THREE.DoubleSide} />
      </mesh>
      {/* Subtle architectural grid */}
      <gridHelper args={[13.2, 22, '#0ea5e9', '#0f274e']} position={[0, 0.2, 0]} />

      {/* Slow orbiting data halo rings */}
      <mesh ref={outerRingRef} rotation={[Math.PI / 2.25, 0.12, 0]} position={[0, 2.1, 0]}>
        <torusGeometry args={[8.9, 0.035, 12, 120]} />
        <meshBasicMaterial color="#22D3EE" transparent opacity={0.32} />
      </mesh>
      <mesh ref={innerRingRef} rotation={[Math.PI / 1.9, -0.22, 0]} position={[0, 3.2, 0]}>
        <torusGeometry args={[7.2, 0.025, 12, 120]} />
        <meshBasicMaterial color="#A855F7" transparent opacity={0.28} />
      </mesh>
    </group>
  );
}

function AcademicSpire({ selected, hovered, onSelect, onHover, reducedMotion }: BuildingProps) {
  const haloRef = useRef<THREE.Mesh>(null);
  const active = selected === 'spire' || hovered === 'spire';
  const glow = active ? 2.1 : 1.05;

  useFrame(({ clock }) => {
    if (reducedMotion || !haloRef.current) return;
    const t = clock.getElapsedTime();
    haloRef.current.rotation.z = t * 0.6;
    haloRef.current.position.y = 5.65 + Math.sin(t * 1.4) * 0.1;
  });

  const strips = [0.7, 1.35, 2.0, 2.65, 3.3, 3.95];

  return (
    <group
      position={[0, 0, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect('spire');
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover('spire');
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        onHover(null);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Plinth */}
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.1, 2.4, 0.34, 8]} />
        <meshStandardMaterial color="#0b1a3b" metalness={0.8} roughness={0.25} />
      </mesh>
      {/* Main tower core */}
      <mesh position={[0, 2.4, 0]} castShadow>
        <cylinderGeometry args={[0.92, 1.38, 4.5, 8]} />
        <meshStandardMaterial
          color="#0a1f44"
          emissive="#0891b2"
          emissiveIntensity={active ? 0.35 : 0.14}
          metalness={0.86}
          roughness={0.18}
        />
      </mesh>
      {/* Horizontal illuminated window bands */}
      {strips.map((y, idx) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[1.34 - idx * 0.075, 1.36 - idx * 0.075, 0.08, 8]} />
          <meshStandardMaterial
            color="#22D3EE"
            emissive="#22D3EE"
            emissiveIntensity={glow}
            toneMapped={false}
          />
        </mesh>
      ))}
      {/* Crown & antenna */}
      <mesh position={[0, 4.95, 0]}>
        <coneGeometry args={[0.95, 0.9, 8]} />
        <meshStandardMaterial color="#10244d" metalness={0.9} roughness={0.16} />
      </mesh>
      <mesh position={[0, 5.75, 0]}>
        <cylinderGeometry args={[0.04, 0.08, 1.25, 12]} />
        <meshStandardMaterial
          color="#22D3EE"
          emissive="#22D3EE"
          emissiveIntensity={glow * 1.1}
          toneMapped={false}
        />
      </mesh>
      {/* Floating rooftop halo */}
      <mesh ref={haloRef} rotation={[Math.PI / 2, 0, 0]} position={[0, 5.65, 0]}>
        <torusGeometry args={[1.35, 0.055, 14, 64]} />
        <meshStandardMaterial
          color="#38BDF8"
          emissive="#22D3EE"
          emissiveIntensity={glow}
          toneMapped={false}
        />
      </mesh>
      {/* Vertical holographic beacon beam */}
      <mesh position={[0, 6.8, 0]}>
        <cylinderGeometry args={[0.08, 0.45, 2.8, 24, 1, true]} />
        <meshBasicMaterial
          color="#22D3EE"
          transparent
          opacity={active ? 0.28 : 0.12}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function InnovationLab({ selected, hovered, onSelect, onHover, reducedMotion }: BuildingProps) {
  const prismRef = useRef<THREE.Mesh>(null);
  const active = selected === 'lab' || hovered === 'lab';
  const glow = active ? 2.1 : 1.05;

  useFrame(({ clock }) => {
    if (reducedMotion || !prismRef.current) return;
    const t = clock.getElapsedTime();
    prismRef.current.rotation.y = t * 0.85;
    prismRef.current.rotation.x = t * 0.35;
    prismRef.current.position.y = 3.25 + Math.sin(t * 1.8) * 0.14;
  });

  return (
    <group
      position={[-4.4, 0, -1.6]}
      rotation={[0, 0.38, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect('lab');
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover('lab');
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        onHover(null);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Base wing */}
      <mesh position={[0, 0.95, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.5, 1.9, 1.75]} />
        <meshStandardMaterial
          color="#0a1938"
          emissive="#1d4ed8"
          emissiveIntensity={active ? 0.34 : 0.12}
          metalness={0.82}
          roughness={0.22}
        />
      </mesh>
      {/* Cantilevered upper lab bay */}
      <mesh position={[0.45, 2.05, 0]} castShadow>
        <boxGeometry args={[2.25, 0.72, 1.45]} />
        <meshStandardMaterial color="#0e244f" metalness={0.88} roughness={0.18} />
      </mesh>
      {/* Glowing blue louver strips */}
      {[0.5, 1.0, 1.5].map((y) => (
        <mesh key={y} position={[0, y, 0.89]}>
          <boxGeometry args={[2.15, 0.08, 0.04]} />
          <meshStandardMaterial
            color="#3B82F6"
            emissive="#3B82F6"
            emissiveIntensity={glow}
            toneMapped={false}
          />
        </mesh>
      ))}
      <mesh position={[0.45, 2.05, 0.74]}>
        <boxGeometry args={[1.95, 0.24, 0.05]} />
        <meshStandardMaterial
          color="#38BDF8"
          emissive="#22D3EE"
          emissiveIntensity={glow * 0.9}
          toneMapped={false}
        />
      </mesh>
      {/* Floating hologram octahedron */}
      <mesh ref={prismRef} position={[0.45, 3.25, 0]}>
        <octahedronGeometry args={[0.48, 0]} />
        <meshStandardMaterial
          color="#38BDF8"
          emissive="#3B82F6"
          emissiveIntensity={glow}
          wireframe
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

function QuantumLibrary({ selected, hovered, onSelect, onHover, reducedMotion }: BuildingProps) {
  const wireRef = useRef<THREE.Mesh>(null);
  const active = selected === 'library' || hovered === 'library';
  const glow = active ? 2.2 : 1.1;

  useFrame(({ clock }) => {
    if (reducedMotion || !wireRef.current) return;
    wireRef.current.rotation.y = clock.getElapsedTime() * 0.22;
  });

  return (
    <group
      position={[4.3, 0, -1.4]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect('library');
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover('library');
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        onHover(null);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Stepped plinth */}
      <mesh position={[0, 0.2, 0]} receiveShadow>
        <cylinderGeometry args={[1.95, 2.2, 0.4, 32]} />
        <meshStandardMaterial color="#0b1535" metalness={0.8} roughness={0.28} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.42, 0]}>
        <ringGeometry args={[1.7, 1.88, 48]} />
        <meshStandardMaterial
          color="#A855F7"
          emissive="#A855F7"
          emissiveIntensity={glow}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Luminous inner dome */}
      <mesh position={[0, 0.42, 0]}>
        <sphereGeometry args={[1.45, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial
          color="#4c1d95"
          emissive="#8B5CF6"
          emissiveIntensity={active ? 0.85 : 0.42}
          transparent
          opacity={0.78}
          metalness={0.4}
          roughness={0.18}
        />
      </mesh>
      {/* Geodesic outer wireframe shell */}
      <mesh ref={wireRef} position={[0, 0.42, 0]}>
        <icosahedronGeometry args={[1.66, 2]} />
        <meshStandardMaterial
          color="#C084FC"
          emissive="#A855F7"
          emissiveIntensity={glow}
          wireframe
          transparent
          opacity={0.55}
          toneMapped={false}
        />
      </mesh>
      {/* Core floating knowledge orb */}
      <Float speed={reducedMotion ? 0 : 2.2} floatIntensity={reducedMotion ? 0 : 0.35}>
        <mesh position={[0, 2.55, 0]}>
          <sphereGeometry args={[0.24, 24, 24]} />
          <meshStandardMaterial
            color="#E879F9"
            emissive="#A855F7"
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
      </Float>
    </group>
  );
}

function GrandAuditorium({ selected, hovered, onSelect, onHover }: BuildingProps) {
  const active = selected === 'auditorium' || hovered === 'auditorium';
  const glow = active ? 2.1 : 1.05;

  return (
    <group
      position={[0.2, 0, 4.1]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect('auditorium');
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover('auditorium');
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        onHover(null);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Base */}
      <mesh position={[0, 0.16, 0]} receiveShadow>
        <cylinderGeometry args={[2.25, 2.45, 0.32, 48]} />
        <meshStandardMaterial color="#071630" metalness={0.82} roughness={0.26} />
      </mesh>
      {/* Glass cylinder hall */}
      <mesh position={[0, 0.92, 0]} castShadow>
        <cylinderGeometry args={[1.62, 1.78, 1.24, 48]} />
        <meshStandardMaterial
          color="#0c264e"
          emissive="#0284c7"
          emissiveIntensity={active ? 0.55 : 0.22}
          metalness={0.75}
          roughness={0.2}
        />
      </mesh>
      {/* Sweeping tilted canopy roof */}
      <mesh position={[0, 1.68, -0.05]} rotation={[-0.1, 0, 0.04]} castShadow>
        <cylinderGeometry args={[2.18, 2.02, 0.24, 48]} />
        <meshStandardMaterial color="#10244d" metalness={0.9} roughness={0.18} />
      </mesh>
      {/* Glowing canopy rim */}
      <mesh position={[0, 1.66, -0.05]} rotation={[Math.PI / 2 - 0.1, 0.04, 0]}>
        <torusGeometry args={[2.12, 0.055, 12, 72]} />
        <meshStandardMaterial
          color="#38BDF8"
          emissive="#22D3EE"
          emissiveIntensity={glow}
          toneMapped={false}
        />
      </mesh>
      {/* Colonnade accent pillars */}
      {[-1.1, -0.55, 0.55, 1.1].map((x) => (
        <mesh key={x} position={[x, 0.92, 1.65]}>
          <boxGeometry args={[0.08, 1.22, 0.08]} />
          <meshStandardMaterial
            color="#38BDF8"
            emissive="#22D3EE"
            emissiveIntensity={glow * 0.85}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function DataBridges({ reducedMotion }: { reducedMotion: boolean }) {
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);

  const paths = useMemo(() => {
    const definitions: Array<{ start: [number, number, number]; mid: [number, number, number]; end: [number, number, number]; color: string }> = [
      { start: [0, 0.45, 0], mid: [-2.2, 1.25, -0.9], end: [-4.4, 0.65, -1.6], color: '#3B82F6' },
      { start: [0, 0.45, 0], mid: [2.15, 1.35, -0.8], end: [4.3, 0.65, -1.4], color: '#A855F7' },
      { start: [0, 0.45, 0], mid: [0.1, 1.15, 2.05], end: [0.2, 0.55, 4.1], color: '#22D3EE' },
    ];
    return definitions.map((d) => {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(...d.start),
        new THREE.Vector3(...d.mid),
        new THREE.Vector3(...d.end)
      );
      return { curve, geometry: new THREE.TubeGeometry(curve, 32, 0.055, 8, false), color: d.color };
    });
  }, []);

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.getElapsedTime();
    paths.forEach((p, idx) => {
      const mesh = pulseRefs.current[idx];
      if (!mesh) return;
      const u = (t * 0.28 + idx * 0.33) % 1;
      const pos = p.curve.getPointAt(u);
      mesh.position.copy(pos);
    });
  });

  return (
    <group>
      {paths.map((p, idx) => (
        <group key={p.color}>
          <mesh geometry={p.geometry}>
            <meshBasicMaterial color={p.color} transparent opacity={0.55} />
          </mesh>
          <mesh
            ref={(el) => {
              pulseRefs.current[idx] = el;
            }}
          >
            <sphereGeometry args={[0.13, 16, 16]} />
            <meshBasicMaterial color="#e0f2fe" toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function OrbitingSatellites({ reducedMotion }: { reducedMotion: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (reducedMotion || !groupRef.current) return;
    groupRef.current.rotation.y = clock.getElapsedTime() * 0.16;
  });

  const nodes = [
    { angle: 0, radius: 6.4, y: 4.5, color: '#22D3EE' },
    { angle: 2.1, radius: 7.1, y: 3.7, color: '#A855F7' },
    { angle: 4.2, radius: 6.6, y: 5.0, color: '#38BDF8' },
  ];

  return (
    <group ref={groupRef}>
      {nodes.map((n, i) => (
        <mesh
          key={i}
          position={[Math.cos(n.angle) * n.radius, n.y, Math.sin(n.angle) * n.radius]}
        >
          <octahedronGeometry args={[0.16, 0]} />
          <meshStandardMaterial
            color={n.color}
            emissive={n.color}
            emissiveIntensity={2}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function CampusRig({
  selected,
  hovered,
  onSelect,
  onHover,
  reducedMotion,
}: BuildingProps) {
  const rootRef = useRef<THREE.Group>(null);

  useFrame(({ pointer }) => {
    if (!rootRef.current || reducedMotion) return;
    rootRef.current.rotation.y = THREE.MathUtils.lerp(
      rootRef.current.rotation.y,
      pointer.x * 0.08,
      0.03
    );
    rootRef.current.rotation.x = THREE.MathUtils.lerp(
      rootRef.current.rotation.x,
      pointer.y * 0.03,
      0.03
    );
  });

  return (
    <group ref={rootRef}>
      <CampusPlatform reducedMotion={reducedMotion} />
      <DataBridges reducedMotion={reducedMotion} />
      <AcademicSpire
        selected={selected}
        hovered={hovered}
        onSelect={onSelect}
        onHover={onHover}
        reducedMotion={reducedMotion}
      />
      <InnovationLab
        selected={selected}
        hovered={hovered}
        onSelect={onSelect}
        onHover={onHover}
        reducedMotion={reducedMotion}
      />
      <QuantumLibrary
        selected={selected}
        hovered={hovered}
        onSelect={onSelect}
        onHover={onHover}
        reducedMotion={reducedMotion}
      />
      <GrandAuditorium
        selected={selected}
        hovered={hovered}
        onSelect={onSelect}
        onHover={onHover}
        reducedMotion={reducedMotion}
      />
      <OrbitingSatellites reducedMotion={reducedMotion} />
    </group>
  );
}

interface CampusSceneProps {
  selectedLandmark: LandmarkId | null;
  onSelectLandmark: (id: LandmarkId | null) => void;
  reducedMotion: boolean;
  scrollProgressRef?: React.MutableRefObject<number>;
}

const LANDMARK_CAMERA_TARGETS: Record<LandmarkId, { pos: [number, number, number]; target: [number, number, number] }> = {
  spire: { pos: [4.8, 4.8, 7.6], target: [0, 2.2, 0] },
  lab: { pos: [-7.8, 3.8, 3.8], target: [-4.2, 1.3, -1.4] },
  library: { pos: [8.2, 3.9, 3.8], target: [4.1, 1.2, -1.2] },
  auditorium: { pos: [4.6, 3.5, 9.5], target: [0.2, 1.0, 3.8] },
};

const DEFAULT_TARGET: [number, number, number] = [0, 1.3, 0.3];
const INITIAL_CAMERA = { position: [9.5, 6.2, 12.2] as [number, number, number], fov: 42, near: 0.1, far: 120 };

function CameraFocusController({
  selectedLandmark,
  scrollProgressRef,
  reducedMotion,
}: {
  selectedLandmark: LandmarkId | null;
  scrollProgressRef?: React.MutableRefObject<number>;
  reducedMotion: boolean;
}) {
  const controlsRef = useRef<any>(null);
  const desiredPos = useMemo(() => new THREE.Vector3(), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }) => {
    if (selectedLandmark) {
      const preset = LANDMARK_CAMERA_TARGETS[selectedLandmark];
      desiredPos.set(...preset.pos);
      desiredTarget.set(...preset.target);
      const alpha = reducedMotion ? 1 : 0.06;
      camera.position.lerp(desiredPos, alpha);
      if (controlsRef.current) {
        controlsRef.current.target.lerp(desiredTarget, alpha);
        controlsRef.current.update();
      }
    } else if (!reducedMotion && scrollProgressRef && scrollProgressRef.current > 0) {
      // Depth-aware scroll read via ref (zero React re-renders)
      desiredTarget.set(0, 1.3 - scrollProgressRef.current * 0.4, 0.3);
      if (controlsRef.current) {
        controlsRef.current.target.lerp(desiredTarget, 0.05);
        controlsRef.current.update();
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      enableZoom={true}
      enableDamping
      dampingFactor={0.05}
      autoRotate={!reducedMotion && !selectedLandmark}
      autoRotateSpeed={0.42}
      minDistance={6.5}
      maxDistance={21}
      minPolarAngle={Math.PI * 0.2}
      maxPolarAngle={Math.PI * 0.48}
      target={DEFAULT_TARGET}
    />
  );
}

export const CampusScene = React.memo(function CampusScene({
  selectedLandmark,
  onSelectLandmark,
  reducedMotion,
  scrollProgressRef,
}: CampusSceneProps) {
  const [hovered, setHovered] = useState<LandmarkId | null>(null);

  return (
    <SceneErrorBoundary variant="campus">
      <div className="absolute inset-0">
        <Suspense fallback={<SceneFallback variant="campus" />}>
          <Canvas
            dpr={[1, 1.5]}
            shadows
            camera={INITIAL_CAMERA}
            gl={{
              antialias: true,
              powerPreference: 'high-performance',
              alpha: false,
              preserveDrawingBuffer: true,
            }}
            onPointerMissed={() => onSelectLandmark(null)}
          >
            <color attach="background" args={['#020617']} />
            <fogExp2 attach="fog" args={['#020617', 0.036]} />

            {/* Atmospheric lighting rig */}
            <ambientLight intensity={0.42} color="#94a3b8" />
            <hemisphereLight args={['#38bdf8', '#0f172a', 0.85]} />
            <directionalLight position={[12, 18, 10]} intensity={1.35} color="#bae6fd" castShadow />
            <pointLight position={[-8, 5, -4]} intensity={2.2} distance={24} color="#3b82f6" />
            <pointLight position={[8, 4, -2]} intensity={2.4} distance={24} color="#a855f7" />
            <pointLight position={[0, 7, 5]} intensity={1.8} distance={20} color="#22d3ee" />

            <CampusRig
              selected={selectedLandmark}
              hovered={hovered}
              onSelect={(id) => onSelectLandmark(id)}
              onHover={setHovered}
              reducedMotion={reducedMotion}
            />

            <Sparkles
              count={reducedMotion ? 25 : 65}
              scale={[22, 10, 22]}
              size={1.8}
              speed={reducedMotion ? 0 : 0.35}
              color="#38bdf8"
              opacity={0.65}
            />
            <Sparkles
              count={reducedMotion ? 15 : 35}
              scale={[18, 9, 18]}
              size={2.1}
              speed={reducedMotion ? 0 : 0.25}
              color="#a855f7"
              opacity={0.5}
            />

            <CameraFocusController
              selectedLandmark={selectedLandmark}
              scrollProgressRef={scrollProgressRef}
              reducedMotion={reducedMotion}
            />
          </Canvas>
        </Suspense>
      </div>
    </SceneErrorBoundary>
  );
});
