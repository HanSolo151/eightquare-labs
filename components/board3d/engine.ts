import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createPieceGeometries, type PieceKind } from "./pieces";

export type Side = "white" | "black";

export interface BoardState {
  fen: string;
  orientation: Side;
  lastMove?: readonly [string, string];
  /** Square that gets the clock flag. */
  flag?: string | null;
  /** Lay the losing king down. */
  toppled?: Side | null;
  /** Piece glide duration in ms — slower reads as a long think. */
  moveMs?: number;
}

interface Piece { mesh: THREE.Mesh; code: string; square: string; tween: Tween | null }
interface Tween { from: THREE.Vector3; to: THREE.Vector3; hop: number; start: number; duration: number }
interface Leaving { mesh: THREE.Mesh; start: number }

const MOVE_MS = 460;
const LEAVE_MS = 260;
const FALL_MS = 900;
const FLAG_MS = 1500;
const BOARD_HALF = 4.42;

const easeInOut = (t: number) => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
const UP = new THREE.Vector3(0, 1, 0);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** Falls, then settles with two small bounces. */
function fall(t: number) {
  if (t < 0.55) return (t / 0.55) ** 2;
  const rest = (t - 0.55) / 0.45;
  return 1 - Math.abs(Math.sin(rest * Math.PI * 2)) * 0.09 * (1 - rest) ** 1.5;
}

function squareCenter(square: string): THREE.Vector3 {
  return new THREE.Vector3(square.charCodeAt(0) - 97 - 3.5, 0, 3.5 - (Number(square[1]) - 1));
}

function readFen(fen: string): Map<string, string> {
  const pieces = new Map<string, string>();
  (fen.split(" ")[0] ?? "").split("/").forEach((row, index) => {
    let file = 0;
    for (const character of row) {
      if (/\d/.test(character)) file += Number(character);
      else pieces.set(`${String.fromCharCode(97 + file++)}${8 - index}`, character);
    }
  });
  return pieces;
}

/** Draws one chess position in 3D. Renders only while something is moving. */
export class BoardEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 60);
  private readonly controls: OrbitControls;
  private readonly geometries = createPieceGeometries();
  private readonly ivory = new THREE.MeshPhysicalMaterial({ color: "#ead9b5", roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 });
  private readonly ebony = new THREE.MeshPhysicalMaterial({ color: "#241d19", roughness: 0.36, clearcoat: 0.45, clearcoatRoughness: 0.3 });
  private readonly boardCanvas = document.createElement("canvas");
  private readonly boardTexture: THREE.CanvasTexture;
  private readonly environment: THREE.Texture;
  private readonly flag = new THREE.Group();
  private readonly cloth: THREE.Mesh;
  private readonly clothRest: Float32Array;
  private readonly lamp = new THREE.DirectionalLight("#fff1dc", 2.35);
  private readonly themeObserver: MutationObserver;
  private readonly resizeObserver: ResizeObserver;
  private readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  private pieces: Piece[] = [];
  private leaving: Leaving[] = [];
  private state: BoardState | null = null;
  private moveMs = MOVE_MS;
  private flagStart = 0;
  private fallStart = 0;
  private falling: Piece | null = null;
  private fallDirection = new THREE.Vector3(1, 0, 0);
  private frame = 0;
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.86;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = 0.42;

    // A low lamp to one side: long, soft shadows across the squares.
    const lamp = this.lamp;
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.radius = 5;
    lamp.shadow.normalBias = 0.025;
    Object.assign(lamp.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 });
    this.scene.add(lamp, new THREE.HemisphereLight("#e6efec", "#4c5a50", 0.25));

    this.boardCanvas.width = this.boardCanvas.height = 2048;
    this.boardTexture = new THREE.CanvasTexture(this.boardCanvas);
    this.boardTexture.colorSpace = THREE.SRGBColorSpace;
    this.boardTexture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const top = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_HALF * 2, BOARD_HALF * 2), new THREE.MeshStandardMaterial({ map: this.boardTexture, color: "#d6d6d6", roughness: 0.78 }));
    top.rotation.x = -Math.PI / 2;
    top.receiveShadow = true;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(BOARD_HALF * 2, 0.24, BOARD_HALF * 2), new THREE.MeshStandardMaterial({ color: "#1b4a39", roughness: 0.6 }));
    slab.position.y = -0.125;
    slab.castShadow = true;
    const table = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.22 }));
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.25;
    table.receiveShadow = true;
    this.scene.add(top, slab, table);

    const red = new THREE.MeshStandardMaterial({ color: "#c8301d", roughness: 0.55, side: THREE.DoubleSide });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.3, 12).translate(0, 1.15, 0), red);
    const clothShape = new THREE.PlaneGeometry(0.85, 0.5, 14, 6);
    const positions = clothShape.getAttribute("position");
    for (let index = 0; index < positions.count; index++) {
      const along = (positions.getX(index) + 0.425) / 0.85;
      positions.setXYZ(index, along * 0.85, 2.03 + positions.getY(index) * (1 - along), 0);
    }
    this.cloth = new THREE.Mesh(clothShape, red);
    this.clothRest = Float32Array.from(positions.array);
    pole.castShadow = this.cloth.castShadow = true;
    this.flag.add(pole, this.cloth);
    this.flag.visible = false;
    this.scene.add(this.flag);

    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {
      enableZoom: false, enablePan: false, enableDamping: true, dampingFactor: 0.09, rotateSpeed: 0.55,
      minPolarAngle: 0.12, maxPolarAngle: 1.28,
    });
    this.controls.target.set(0, 0, 0);
    // Sideways drags turn the board; vertical ones still scroll the page.
    canvas.style.touchAction = "pan-y";
    this.controls.addEventListener("change", this.wake);

    this.themeObserver = new MutationObserver(() => { this.drawBoard(); this.wake(); });
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.resize();
  }

  setState(next: BoardState) {
    const previous = this.state;
    this.state = next;
    const now = performance.now();
    const instant = !previous || this.reducedMotion.matches;
    this.moveMs = next.moveMs ?? MOVE_MS;

    if (this.falling) {
      this.falling.mesh.quaternion.setFromAxisAngle(UP, this.falling.code === "K" ? Math.PI : 0);
      this.falling.mesh.position.copy(squareCenter(this.falling.square));
      this.falling = null;
    }
    this.syncPieces(readFen(next.fen), instant, now);

    if (previous?.orientation !== next.orientation) this.placeCamera(next.orientation);
    if (!previous || previous.orientation !== next.orientation || previous.lastMove?.join() !== next.lastMove?.join()) this.drawBoard();

    if (next.flag) {
      const moved = previous?.flag !== next.flag;
      const spot = squareCenter(next.flag);
      this.flag.position.set(spot.x + 0.34, 0, spot.z + (next.orientation === "white" ? -0.34 : 0.34));
      this.flag.rotation.y = next.orientation === "white" ? 0 : Math.PI;
      this.flag.visible = true;
      if (moved) this.flagStart = instant ? now - FLAG_MS : now + MOVE_MS;
    } else this.flag.visible = false;

    if (next.toppled) {
      const code = next.toppled === "white" ? "K" : "k";
      this.falling = this.pieces.find((piece) => piece.code === code) ?? null;
      if (this.falling) this.fallDirection = this.clearestDirection(this.falling.square);
      this.fallStart = instant ? now - FALL_MS : now + MOVE_MS + 200;
    }
    this.wake();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.themeObserver.disconnect();
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
    });
    Object.values(this.geometries).forEach((geometry) => geometry.dispose());
    this.ivory.dispose();
    this.ebony.dispose();
    this.boardTexture.dispose();
    this.environment.dispose();
    this.renderer.dispose();
  }

  private syncPieces(target: Map<string, string>, instant: boolean, now: number) {
    const staying: Piece[] = [];
    const loose: Piece[] = [];
    for (const piece of this.pieces) (target.get(piece.square) === piece.code ? staying : loose).push(piece);
    const occupied = new Set(staying.map((piece) => piece.square));
    const missing = [...target].filter(([square]) => !occupied.has(square));
    // A jump across many moves reads as noise if every piece slides at once.
    const still = instant || missing.length > 8;

    for (const [square, code] of missing) {
      const goal = squareCenter(square);
      const candidates = loose.filter((piece) => piece.code === code)
        .sort((a, b) => a.mesh.position.distanceToSquared(goal) - b.mesh.position.distanceToSquared(goal));
      const piece = candidates[0];
      if (piece) {
        loose.splice(loose.indexOf(piece), 1);
        piece.square = square;
        if (still) { piece.mesh.position.copy(goal); piece.tween = null; }
        else piece.tween = {
          from: piece.mesh.position.clone(), to: goal, start: now, duration: this.moveMs,
          hop: code.toLowerCase() === "n" ? 1.25 : 0.22,
        };
        staying.push(piece);
      } else staying.push(this.createPiece(code, square, goal));
    }
    for (const piece of loose) {
      if (still) this.scene.remove(piece.mesh);
      else this.leaving.push({ mesh: piece.mesh, start: now + this.moveMs * 0.55 });
    }
    this.pieces = staying;
  }

  private createPiece(code: string, square: string, position: THREE.Vector3): Piece {
    const white = code === code.toUpperCase();
    const mesh = new THREE.Mesh(this.geometries[code.toLowerCase() as PieceKind], white ? this.ivory : this.ebony);
    mesh.position.copy(position);
    // Knights stand slightly turned, as players set them.
    mesh.rotation.y = (white ? Math.PI : 0) + (code.toLowerCase() === "n" ? 0.75 : 0);
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    return { mesh, code, square, tween: null };
  }

  /** The way a king can fall without lying across another piece. */
  private clearestDirection(square: string): THREE.Vector3 {
    const origin = squareCenter(square);
    const toCamera = this.state?.orientation === "black" ? -1 : 1;
    const options = [[1, 0], [-1, 0], [0, toCamera], [0, -toCamera]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const crowding = (direction: THREE.Vector3) => this.pieces.reduce((sum, piece) => {
      const offset = squareCenter(piece.square).sub(origin);
      const along = offset.dot(direction);
      const aside = Math.abs(offset.x * direction.z - offset.z * direction.x);
      return sum + (along > 0.5 && along < 2.2 && aside < 0.7 ? 3 - along : 0);
    }, 0);
    return options.reduce((best, option) => crowding(option) < crowding(best) ? option : best);
  }

  private placeCamera(orientation: Side) {
    const direction = orientation === "white" ? 1 : -1;
    this.lamp.position.set(direction * -6.5, 9, direction * 3.5);
    this.controls.target.set(0, 0, 0);
    this.camera.position.set(direction * 0.13, 1.12, direction).setLength(20);
    this.controls.update();
    this.frameBoard();
  }

  /** Sets distance and centring so the whole board, pieces included, just fits. */
  private frameBoard() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    this.camera.clearViewOffset();
    const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [-0.25, 1.1].map((y) => new THREE.Vector3(x * BOARD_HALF, y, z * BOARD_HALF))));
    let centreX = 0;
    let centreY = 0;
    for (let pass = 0; pass < 4; pass++) {
      this.camera.updateMatrixWorld();
      const seen = corners.map((corner) => corner.clone().project(this.camera));
      const xs = seen.map((point) => point.x);
      const ys = seen.map((point) => point.y);
      const spanX = (Math.max(...xs) - Math.min(...xs)) / 2;
      const spanY = (Math.max(...ys) - Math.min(...ys)) / 2;
      centreX = (Math.max(...xs) + Math.min(...xs)) / 2;
      centreY = (Math.max(...ys) + Math.min(...ys)) / 2;
      this.camera.position.multiplyScalar(Math.max(spanX, spanY) / 0.97);
    }
    this.camera.setViewOffset(width, height, centreX * width / 2, -centreY * height / 2, width, height);
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.state) this.placeCamera(this.state.orientation);
    this.wake();
  }

  private drawBoard() {
    const context = this.boardCanvas.getContext("2d");
    if (!context) return;
    const style = getComputedStyle(document.documentElement);
    const light = style.getPropertyValue("--board-light").trim() || "#edeedd";
    const dark = style.getPropertyValue("--board-dark").trim() || "#6c967d";
    const size = this.boardCanvas.width;
    const cell = size / (BOARD_HALF * 2);
    const margin = (BOARD_HALF - 4) * cell;
    const flipped = this.state?.orientation === "black";
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = "#1b4a39";
    context.fillRect(0, 0, size, size);
    for (let rank = 0; rank < 8; rank++) for (let file = 0; file < 8; file++) {
      context.fillStyle = (rank + file) % 2 === 0 ? light : dark;
      context.fillRect(margin + file * cell, margin + rank * cell, cell + 0.5, cell + 0.5);
    }
    for (const square of this.state?.lastMove ?? []) {
      context.fillStyle = "rgba(226, 178, 40, 0.62)";
      context.fillRect(margin + (square.charCodeAt(0) - 97) * cell, margin + (8 - Number(square[1])) * cell, cell, cell);
    }
    if (flipped) { context.translate(size, size); context.rotate(Math.PI); }
    context.fillStyle = "#e9eee6";
    context.font = `600 ${margin * 0.52}px ${getComputedStyle(document.body).fontFamily}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    for (let index = 0; index < 8; index++) {
      const centre = margin + (index + 0.5) * cell;
      context.fillText(String.fromCharCode(97 + (flipped ? 7 - index : index)), centre, size - margin * 0.48);
      context.fillText(String(flipped ? index + 1 : 8 - index), margin * 0.5, centre);
    }
    this.boardTexture.needsUpdate = true;
  }

  private readonly wake = () => {
    if (!this.frame && !this.disposed) this.frame = requestAnimationFrame(this.tick);
  };

  private readonly tick = () => {
    this.frame = 0;
    const now = performance.now();
    let active = this.controls.update();

    for (const piece of this.pieces) {
      if (!piece.tween) continue;
      const { from, to, hop, start, duration } = piece.tween;
      const t = clamp01((now - start) / duration);
      piece.mesh.position.lerpVectors(from, to, easeInOut(t));
      piece.mesh.position.y = Math.sin(t * Math.PI) * hop;
      if (t >= 1) { piece.mesh.position.copy(to); piece.tween = null; } else active = true;
    }

    this.leaving = this.leaving.filter(({ mesh, start }) => {
      const t = clamp01((now - start) / LEAVE_MS);
      mesh.scale.setScalar(1 - t * 0.999);
      if (t < 1) return true;
      this.scene.remove(mesh);
      return false;
    });
    if (this.leaving.length) active = true;

    if (this.falling) {
      const t = clamp01((now - this.fallStart) / FALL_MS);
      const angle = fall(t) * 1.4;
      const base = squareCenter(this.falling.square);
      const upright = new THREE.Quaternion().setFromAxisAngle(UP, this.falling.code === "K" ? Math.PI : 0);
      const axis = new THREE.Vector3().crossVectors(UP, this.fallDirection).normalize();
      this.falling.mesh.quaternion.setFromAxisAngle(axis, angle).multiply(upright);
      // Tip over the rim of the foot, so the king never sinks into the board.
      const slide = 0.37 * (1 - Math.cos(angle)) - 0.45 * t;
      this.falling.mesh.position.copy(base).addScaledVector(this.fallDirection, slide);
      this.falling.mesh.position.y = Math.sin(angle) * 0.37;
      if (t < 1) active = true;
    }

    if (this.flag.visible) {
      const t = clamp01((now - this.flagStart) / FLAG_MS);
      const drop = clamp01(t / 0.24);
      this.flag.position.y = (1 - drop ** 2) * 3;
      this.flag.scale.setScalar(now < this.flagStart ? 0.0001 : 1);
      this.waveCloth(now, 1 - t * 0.55);
      if (t < 1) active = true;
    }

    this.renderer.render(this.scene, this.camera);
    if (active) this.wake();
  };

  private waveCloth(now: number, strength: number) {
    const positions = this.cloth.geometry.getAttribute("position");
    for (let index = 0; index < positions.count; index++) {
      const x = this.clothRest[index * 3]!;
      positions.setZ(index, Math.sin(x * 7 - now * 0.008) * 0.12 * x * strength);
    }
    positions.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
  }
}
