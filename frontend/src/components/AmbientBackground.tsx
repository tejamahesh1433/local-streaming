"use client";

import { useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const PARTICLES_COUNT = 2000;

function generatePositions(): Float32Array {
  const pos = new Float32Array(PARTICLES_COUNT * 3);
  for (let i = 0; i < PARTICLES_COUNT * 3; i++) {
    pos[i] = (Math.random() - 0.5) * 15;
  }
  return pos;
}

const Particles = () => {
  const points = useRef<THREE.Points>(null);

  const [positions] = useState(generatePositions);

  const [prefersReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  useFrame((state) => {
    if (points.current && !prefersReducedMotion) {
      points.current.rotation.y = state.clock.getElapsedTime() * 0.05;
      points.current.rotation.x = state.clock.getElapsedTime() * 0.02;
    }
  });

  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.03}
        color="#3B82F6"
        transparent
        opacity={0.6}
        sizeAttenuation
      />
    </points>
  );
};

export default function AmbientBackground() {
  return (
    <div className="fixed inset-0 z-[-1] bg-black">
      <Canvas camera={{ position: [0, 0, 5], fov: 60 }}>
        <Particles />
      </Canvas>
      <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/60 to-black pointer-events-none" />
    </div>
  );
}
