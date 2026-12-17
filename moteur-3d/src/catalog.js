import { RUNNER_KINDS } from './runner-props.js';
export const BOUNDS = { x: 6, z: 4.5 };
export const KINDS = {
  kart: { label: 'Kart', color: '#f33b42', radius: 0.83, halfZ: 1.16, height: 1.57, box: true, dynamic: true, solid: true },
  gate: { label: 'Portique', color: '#0dbbbb', radius: 4.55, halfZ: 0.48, height: 5.25, box: true },
  ...RUNNER_KINDS,
  robot: { label: 'Robot', color: '#ff832b', radius: 0.43, height: 1.65, dynamic: true, solid: true },
  crystal: { label: 'Cristal', color: '#ae4bff', radius: 0.36, height: 1.36 },
  crate: { label: 'Caisse', color: '#d8873a', radius: 0.66, height: 1.32, box: true, solid: true },
  tree: { label: 'Sapin', color: '#16ac73', radius: 0.43, height: 3.05, solid: true },
  platform: { label: 'Plateforme', color: '#90d950', radius: 1.1, height: 0.55, box: true, solid: true },
  football: { label: 'Ballon', color: '#ffffff', radius: 0.55, height: 1.1, dynamic: true, solid: true },
  goal: { label: 'But', color: '#effaff', radius: 2.85, halfZ: 0.78, height: 2.48, box: true },
  ball: { label: 'Balle', color: '#ff525d', radius: 0.55, height: 1.1, dynamic: true, solid: true },
  cube: { label: 'Cube', color: '#4c86ff', radius: 0.6, height: 1.2, box: true, solid: true },
  flag: { label: 'Drapeau', color: '#ff4e54', radius: 0.35, height: 2.45 },
  coin: { label: 'Pièce', color: '#ffb312', radius: 0.45, height: 1.33 },
  heart: { label: 'Cœur', color: '#ff3057', radius: 0.505, height: 1.34 },
  spring: { label: 'Ressort', color: '#08bacd', radius: 0.805, height: 0.59, solid: true },
  barrel: { label: 'Tonneau', color: '#be652d', radius: 0.58, height: 1.313, solid: true },
  chest: { label: 'Coffre', color: '#a84428', radius: 0.79, halfZ: 0.53, box: true, height: 1.132, solid: true },
  rock: { label: 'Rocher', color: '#8a8ca1', radius: 0.86, height: 1.28, solid: true },
  bush: { label: 'Buisson', color: '#36ad55', radius: 0.85, height: 1.09, solid: true },
  lamp: { label: 'Lampadaire', color: '#236876', radius: 0.32, height: 2.84, solid: true },
  glb: { label: 'Modèle GLB', color: '#ffffff', box: true, radius: 0.8, height: 1.6, solid: true },
};

const DEG = Math.PI / 180;
const specs = Object.fromEntries(
  Object.entries(KINDS).map(([kind, spec]) => [kind, { halfX: spec.radius, halfZ: spec.radius, ...spec }]),
);

export function specFor(object) {
  if (object.kind !== 'glb' || !object.size) return specs[object.kind];
  const { x, y, z } = object.size;
  const side = Math.abs(object.facing) === 90;
  return { ...KINDS.glb, radius: Math.max(x, z) / 2, halfX: (side ? z : x) / 2, halfZ: (side ? x : z) / 2, height: y };
}

export function footprintExtents(object) {
  const { box, halfX, halfZ, radius } = specFor(object);
  const { scale, yaw } = object;
  if (!box) return { x: radius * scale, z: radius * scale };
  const c = Math.abs(Math.cos(yaw * DEG));
  const s = Math.abs(Math.sin(yaw * DEG));
  return { x: (c * halfX + s * halfZ) * scale, z: (s * halfX + c * halfZ) * scale };
}

// Separating axes of two oriented rectangles. The widths and depths here
// are half dimensions, already scaled, in each model's local frame.
function rectanglesOverlap(dx, dz, a, ax, az, b, bx, bz, tolerance) {
  const c = Math.abs(Math.cos(a - b));
  const s = Math.abs(Math.sin(a - b));
  return (
    Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < ax + c * bx + s * bz + tolerance &&
    Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) < az + s * bx + c * bz + tolerance &&
    Math.abs(dx * Math.cos(b) - dz * Math.sin(b)) < bx + c * ax + s * az + tolerance &&
    Math.abs(dx * Math.sin(b) + dz * Math.cos(b)) < bz + s * ax + c * az + tolerance
  );
}

function circleOverlapsBox(dx, dz, radius, angle, halfX, halfZ) {
  const x = Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle));
  const z = Math.abs(dx * Math.sin(angle) + dz * Math.cos(angle));
  return Math.hypot(Math.max(0, x - halfX), Math.max(0, z - halfZ)) < radius;
}

export function overlapsTile(actor, tileCenterX, tileCenterZ) {
  const { box, halfX, halfZ, radius } = specFor(actor);
  const { scale, yaw } = actor;
  const dx = tileCenterX - actor.x,
    dz = tileCenterZ - actor.z;
  // Exact edge contact does not put any weight on the adjacent tile.
  if (!box) return circleOverlapsBox(dx, dz, radius * scale - 1e-9, 0, 0.5, 0.5);
  return rectanglesOverlap(dx, dz, yaw * DEG, halfX * scale, halfZ * scale, 0, 0.5, 0.5, -1e-9);
}

export function footprintsOverlap(a, b, tolerance = 0) {
  const first = specFor(a),
    second = specFor(b);
  const dx = b.x - a.x,
    dz = b.z - a.z;
  if (!first.box) {
    if (second.box) return footprintsOverlap(b, a, tolerance);
    return Math.hypot(dx, dz) < first.radius * a.scale + second.radius * b.scale + tolerance;
  }
  const ax = first.halfX * a.scale,
    az = first.halfZ * a.scale;
  if (!second.box) return circleOverlapsBox(dx, dz, second.radius * b.scale + tolerance, a.yaw * DEG, ax, az);
  return rectanglesOverlap(
    dx,
    dz,
    a.yaw * DEG,
    ax,
    az,
    b.yaw * DEG,
    second.halfX * b.scale,
    second.halfZ * b.scale,
    tolerance,
  );
}

export function makeObject(kind, name, x = 0, z = 0, options = {}) {
  const { color, solid = false } = KINDS[kind];
  return {
    id: crypto.randomUUID(),
    kind,
    name,
    color,
    x,
    y: 0,
    z,
    yaw: 0,
    pitch: 0,
    roll: 0,
    gravity: !!KINDS[kind].dynamic,
    graph: { nodes: [], links: [] },
    scale: 1,
    visible: true,
    solid,
    script: {},
    ...options,
  };
}

export function constrain(object, bounds = BOUNDS) {
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  object.scale = clamp(object.scale, 0.1, 4);
  const extents = footprintExtents(object);
  for (const axis of ['x', 'z']) {
    const limit = Math.max(0, bounds[axis] - extents[axis]);
    object[axis] = clamp(object[axis], -limit, limit);
  }
  object.y = clamp(object.y, 0, 20);
  object.yaw %= 360;
  return object;
}
