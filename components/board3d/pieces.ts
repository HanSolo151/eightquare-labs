import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type PieceKind = "p" | "n" | "b" | "r" | "q" | "k";

// Profiles are [radius, height] with one board square = 1. Heights keep the
// Staunton order: pawn, rook, knight, bishop, queen, king.
const SEGMENTS = 40;

function turned(profile: [number, number][]): THREE.BufferGeometry {
  const curve = profile.map(([radius, height]) => new THREE.Vector2(radius, height));
  return new THREE.LatheGeometry(curve, SEGMENTS);
}

function foot(radius: number): [number, number][] {
  return [
    [0, 0], [radius, 0], [radius, 0.05], [radius * 0.98, 0.085], [radius * 0.86, 0.11],
    [radius * 0.88, 0.14], [radius * 0.84, 0.175], [radius * 0.66, 0.22],
  ];
}

function ball(radius: number, y: number): THREE.BufferGeometry {
  return new THREE.SphereGeometry(radius, 24, 16).translate(0, y, 0);
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const plain = parts.map((part) => {
    const geometry = part.index ? part.toNonIndexed() : part;
    geometry.deleteAttribute("uv");
    return geometry;
  });
  const merged = mergeGeometries(plain);
  if (!merged) throw new Error("Could not build a chess piece.");
  return merged;
}

function pawn() {
  return merge([
    turned([...foot(0.29), [0.13, 0.3], [0.095, 0.45], [0.1, 0.54], [0.185, 0.565], [0.19, 0.59], [0.1, 0.62], [0, 0.62]]),
    ball(0.158, 0.735),
  ]);
}

function rook() {
  const wall = turned([
    ...foot(0.33), [0.2, 0.3], [0.17, 0.5], [0.175, 0.64], [0.25, 0.69], [0.255, 0.74], [0.255, 0.87],
    [0.18, 0.87], [0.18, 0.8], [0, 0.8],
  ]);
  const merlons = Array.from({ length: 6 }, (_, index) => {
    const arc = new THREE.Shape();
    const start = (index / 6) * Math.PI * 2;
    const sweep = (Math.PI * 2 / 6) * 0.62;
    arc.absarc(0, 0, 0.255, start, start + sweep, false);
    arc.absarc(0, 0, 0.18, start + sweep, start, true);
    return new THREE.ExtrudeGeometry(arc, { depth: 0.1, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2).translate(0, 0.865, 0);
  });
  return merge([wall, ...merlons]);
}

function knight() {
  const head = new THREE.Shape();
  head.moveTo(-0.2, 0);
  head.bezierCurveTo(-0.32, 0.3, -0.26, 0.62, -0.02, 0.76);
  head.lineTo(0.0, 0.88);
  head.lineTo(0.075, 0.77);
  head.bezierCurveTo(0.17, 0.72, 0.24, 0.6, 0.34, 0.49);
  head.bezierCurveTo(0.39, 0.43, 0.36, 0.34, 0.27, 0.35);
  head.bezierCurveTo(0.21, 0.36, 0.16, 0.42, 0.06, 0.4);
  head.bezierCurveTo(0.02, 0.28, 0.2, 0.2, 0.19, 0);
  head.closePath();
  const carved = new THREE.ExtrudeGeometry(head, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.035, bevelSegments: 5, curveSegments: 14 })
    .translate(0, 0.24, -0.065)
    .rotateY(Math.PI / 2);
  return merge([turned([...foot(0.33), [0.24, 0.25], [0.24, 0.27], [0, 0.27]]), carved]);
}

function bishop() {
  return merge([
    turned([
      ...foot(0.32), [0.15, 0.33], [0.105, 0.55], [0.11, 0.7], [0.205, 0.735], [0.21, 0.765], [0.12, 0.8],
      [0.13, 0.83], [0.172, 0.92], [0.165, 1.0], [0.115, 1.1], [0.045, 1.17], [0, 1.18],
    ]),
    ball(0.05, 1.205),
  ]);
}

function queen() {
  const points = Array.from({ length: 9 }, (_, index) => {
    const angle = (index / 9) * Math.PI * 2;
    return new THREE.SphereGeometry(0.042, 12, 8).translate(Math.cos(angle) * 0.205, 1.375, Math.sin(angle) * 0.205);
  });
  return merge([
    turned([
      ...foot(0.36), [0.19, 0.34], [0.12, 0.62], [0.12, 0.9], [0.225, 0.945], [0.23, 0.98], [0.135, 1.01],
      [0.14, 1.08], [0.19, 1.24], [0.235, 1.37], [0.185, 1.37], [0.13, 1.33], [0.09, 1.39], [0, 1.42],
    ]),
    ball(0.062, 1.46),
    ...points,
  ]);
}

function king() {
  return merge([
    turned([
      ...foot(0.37), [0.2, 0.35], [0.13, 0.65], [0.13, 0.98], [0.235, 1.025], [0.24, 1.06], [0.145, 1.09],
      [0.15, 1.16], [0.2, 1.36], [0.215, 1.43], [0.17, 1.47], [0.08, 1.52], [0.05, 1.55], [0, 1.55],
    ]),
    new THREE.BoxGeometry(0.062, 0.25, 0.062).translate(0, 1.65, 0),
    new THREE.BoxGeometry(0.19, 0.062, 0.062).translate(0, 1.675, 0),
  ]);
}

const BUILDERS: Record<PieceKind, () => THREE.BufferGeometry> = { p: pawn, r: rook, n: knight, b: bishop, q: queen, k: king };

export function createPieceGeometries(): Record<PieceKind, THREE.BufferGeometry> {
  return Object.fromEntries(Object.entries(BUILDERS).map(([kind, build]) => [kind, build()])) as Record<PieceKind, THREE.BufferGeometry>;
}
