"use client";

import { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import { Color, Group, Mesh, Vector3 } from "three";
import type { NodeId } from "@/lib/skillmap/nodes";
import { NODE_DEFINITIONS } from "@/lib/skillmap/nodes";
import type { SkillMapKeyframe } from "@/lib/skillmap/timeline";

function targetColor(score: number | null): Color {
  const value = score ?? 0;
  return new Color().setHSL(1 / 3, value / 100, (95 - value * 0.45) / 100);
}

function nodePosition(index: number, score: number | null): [number, number, number] {
  const angle = -Math.PI / 2 + index * Math.PI / 3;
  const radius = score === null ? 0 : 80 + score * 1.2;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius, index % 2 === 0 ? 8 : -8];
}

function NeuronNode({ id, label, score, index, onSelect, reducedMotion }: {
  id: NodeId; label: string; score: number | null; index: number; onSelect: (id: NodeId) => void;
  reducedMotion: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const group = useRef<Group>(null);
  const mesh = useRef<Mesh>(null);
  const materialColor = useMemo(() => targetColor(score), [score]);
  const destination = useMemo(() => new Vector3(...nodePosition(index, score)), [index, score]);
  const size = score === null ? 0.6 : 0.6 + score * 0.04;
  useFrame((_, delta) => {
    const progress = reducedMotion ? 1 : 1 - Math.exp(-delta / 0.4);
    group.current?.position.lerp(destination, progress);
    if (mesh.current) {
      mesh.current.scale.lerp(new Vector3(size, size, size), progress);
      const material = mesh.current.material as import("three").MeshStandardMaterial;
      material.color.lerp(materialColor, progress);
      material.emissiveIntensity = hovered ? 0.55 : 0.1;
    }
  });
  const activate = () => onSelect(id);
  return <group ref={group} position={destination}>
    <mesh ref={mesh} scale={size} onClick={activate} onPointerOver={(event) => { event.stopPropagation(); setHovered(true); document.body.style.cursor = "pointer"; }} onPointerOut={() => { setHovered(false); document.body.style.cursor = ""; }}>
      <icosahedronGeometry args={[1, 1]} />
      <meshStandardMaterial color={materialColor} emissive={materialColor} emissiveIntensity={0.1} roughness={0.34} metalness={0.12} />
    </mesh>
    <Html center distanceFactor={150} position={[0, -10, 0]}>
      <button type="button" data-node-id={id} data-score={score ?? "insufficient"} aria-label={`${label}, ${score === null ? "insufficient sample" : `score ${Math.round(score)}`}`} onClick={activate}
        className="whitespace-nowrap rounded-full border border-white/15 bg-[#12251d]/90 px-2 py-1 text-[10px] font-semibold text-white shadow-lg backdrop-blur">{label}{score === null ? " · n/a" : ` · ${Math.round(score)}`}</button>
    </Html>
  </group>;
}

function NeuronScene({ frame, onSelect, reducedMotion }: { frame: SkillMapKeyframe; onSelect: (id: NodeId) => void; reducedMotion: boolean }) {
  const positions = NODE_DEFINITIONS.map((node, index) => nodePosition(index, frame.nodeScores[node.id]));
  return <>
    <ambientLight intensity={1.25} />
    <pointLight position={[80, 120, 180]} intensity={9000} color="#c6ffcf" />
    {NODE_DEFINITIONS.map((node, index) => {
      const score = frame.nodeScores[node.id];
      return <NeuronNode key={node.id} id={node.id} label={node.label} score={score} index={index} onSelect={onSelect} reducedMotion={reducedMotion} />;
    })}
    {NODE_DEFINITIONS.map((node, index) => {
      const next = (index + 1) % NODE_DEFINITIONS.length;
      const leftScore = frame.nodeScores[node.id];
      const rightScore = frame.nodeScores[NODE_DEFINITIONS[next].id];
      const similarity = leftScore === null || rightScore === null ? 0.35 : 1 - Math.abs(leftScore - rightScore) / 100;
      return <Line key={`edge-${node.id}`} points={[positions[index], positions[next]]} color="#91c7a1" transparent opacity={0.12 + similarity * 0.35} lineWidth={1 + similarity * 3} />;
    })}
    <Html position={[0, 190, 0]} center><div className="whitespace-nowrap rounded bg-[#12251d]/80 px-2 py-1 text-[10px] text-white">Rating {frame.rating ?? "unavailable"} · {new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(frame.timestamp)}</div></Html>
    <OrbitControls enableDamping dampingFactor={0.08} minDistance={300} maxDistance={900} />
  </>;
}

export default function SkillMap3D({ frame, onSelect, reducedMotion }: { frame: SkillMapKeyframe; onSelect: (id: NodeId) => void; reducedMotion: boolean }) {
  return <div data-node-count={NODE_DEFINITIONS.length} className="h-[340px] overflow-hidden rounded-2xl border border-line bg-[#0d1914] sm:h-[460px]" aria-label="Interactive three-dimensional skill map">
    <Canvas camera={{ position: [0, 0, 560], fov: 40 }} dpr={[1, 1.5]}>
      <NeuronScene frame={frame} onSelect={onSelect} reducedMotion={reducedMotion} />
    </Canvas>
  </div>;
}
