"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { Grid, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

/**
 * Visionneuse 3D : la pièce est posée sur le plateau (axe Z du fichier = vertical),
 * rotation / zoom à la souris ou au doigt, bouton de recentrage.
 */
export function ModelViewer({ geometry, resetSignal }: { geometry: THREE.BufferGeometry; resetSignal: number }) {
  const { prepared, radius } = useMemo(() => {
    const g = geometry.clone();
    // Les fichiers d'impression sont en Z vertical ; la scène Three.js est en Y vertical.
    g.rotateX(-Math.PI / 2);
    g.computeBoundingBox();
    const box = g.boundingBox!;
    const center = new THREE.Vector3();
    box.getCenter(center);
    g.translate(-center.x, -box.min.y, -center.z); // centré et posé sur le plateau
    g.computeBoundingSphere();
    return { prepared: g, radius: Math.max(g.boundingSphere?.radius ?? 50, 1) };
  }, [geometry]);

  useEffect(() => () => prepared.dispose(), [prepared]);

  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: 40, near: radius / 100, far: radius * 100, position: [radius * 2.3, radius * 1.7, radius * 2.3] }}
      gl={{ antialias: true, preserveDrawingBuffer: false }}
      aria-label="Aperçu 3D du modèle"
      role="img"
    >
      <color attach="background" args={["#f2f3f5"]} />
      <hemisphereLight args={["#ffffff", "#c9ccd1", 1.1]} />
      <directionalLight position={[radius * 2, radius * 3, radius * 2]} intensity={1.6} />
      <directionalLight position={[-radius * 2, radius, -radius]} intensity={0.5} />
      <mesh geometry={prepared}>
        <meshStandardMaterial color="#ff7426" roughness={0.55} metalness={0.05} />
      </mesh>
      <Grid
        position={[0, -0.01, 0]}
        args={[radius * 6, radius * 6]}
        cellSize={10}
        sectionSize={50}
        cellColor="#d4d7dc"
        sectionColor="#9aa0a8"
        fadeDistance={radius * 8}
        infiniteGrid
      />
      <Controls
        radius={radius}
        target={[0, (prepared.boundingBox?.max.y ?? radius) / 2, 0]}
        resetSignal={resetSignal}
      />
    </Canvas>
  );
}

function Controls({
  radius,
  target,
  resetSignal,
}: {
  radius: number;
  target: [number, number, number];
  resetSignal: number;
}) {
  const ref = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.position.set(radius * 2.3, radius * 1.7, radius * 2.3);
    ref.current?.target.set(...target);
    ref.current?.update();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recentrage explicite uniquement
  }, [resetSignal, radius]);
  return (
    <OrbitControls
      ref={ref}
      makeDefault
      enableDamping
      minDistance={radius * 0.3}
      maxDistance={radius * 10}
      target={target}
    />
  );
}
