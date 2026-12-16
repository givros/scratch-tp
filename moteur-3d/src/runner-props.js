import * as T from 'three';
import { bake, box, mesh, shade, surfaces } from './shapes.js';

export const RUNNER_KINDS = {
  hurdle: { label: 'Barrière', color: '#ff5525', box: true, radius: 1.12, halfZ: 0.35, height: 1.04 },
  scanner: { label: 'Drone', color: '#f62988', box: true, radius: 1.16, halfZ: 0.352, height: 0.72 },
  skyRail: { label: 'Glissière', color: '#06e8ff', box: true, radius: 0.27, halfZ: 3, height: 0.88 },
  skyTower: { label: 'Tour', color: '#4783be', box: true, radius: 2, halfZ: 2, height: 12.5 },
  laneMark: { label: 'Balise', color: '#c4f6ff', box: true, radius: 0.067, halfZ: 1.35, height: 0.018 },
};

const steel = 0x22334e,
  inset = 0x111931,
  light = 0xf3fcff;
const pin = (root, color, radius, length, x, y, z) =>
  mesh(root, new T.CylinderGeometry(radius, radius, length, 12), color, x, y, z);
function arrow(g, y, z, direction) {
  for (const sign of [-1, 1]) {
    const strip = box(g, light, 0.36, 0.12, 0.024, sign * 0.117, y, z, 0.01);
    strip.rotation.z = -sign * direction * 0.62;
  }
}

function hurdle(color) {
  const g = new T.Group();
  for (const side of [-1, 1]) {
    const x = side * 0.96;
    box(g, inset, 0.32, 0.13, 0.7, x, 0.065, 0, 0.04);
    box(g, steel, 0.225, 0.88, 0.27, x, 0.5, 0);
    box(g, shade(color, 0.07), 0.21, 0.1, 0.218, x, 0.99, 0);
    box(g, light, 0.07, 0.075, 0.19, x, 0.23, 0.054, 0);
  }
  box(g, steel, 2.16, 0.625, 0.3, 0, 0.625, 0, 0.073);
  for (const face of [-1, 1]) {
    const board = new T.Group();
    g.add(board);
    board.rotation.y = face > 0 ? 0 : Math.PI;
    box(board, color, 2.1, 0.53, 0.055, 0, 0.625, 0.158);
    box(board, inset, 0.68, 0.51, 0.036, 0, 0.625, 0.188, 0.017);
    arrow(board, 0.637, 0.215, 1);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i++)
        box(board, light, 0.14, 0.54, 0.014, side * (0.555 + 0.259 * i), 0.625, 0.19, 0).rotation.z = side * 0.428;
    }
  }
  return bake(g);
}

function scanner(color) {
  const g = new T.Group();
  box(g, steel, 1.9, 0.22, 0.395, 0, 0.38, 0, 0.08);
  box(g, color, 1.58, 0.51, 0.455, 0, 0.38, 0, 0.1);
  box(g, inset, 0.87, 0.68, 0.667, 0, 0.34, 0, 0.142);
  box(g, shade(color, 0.05), 0.44, 0.07, 0.43, 0, 0.685, 0, 0.032);
  arrow(g, 0.352, 0.34, -1);
  for (const side of [-1, 1]) {
    const x = side * 0.86;
    pin(g, steel, 0.3, 0.28, x, 0.4, 0);
    pin(g, light, 0.245, 0.09, x, 0.235, 0);
    pin(g, color, 0.276, 0.085, x, 0.575, 0);
    pin(g, inset, 0.22, 0.017, x, 0.623, 0);
    pin(g, light, 0.076, 0.05, x, 0.65, 0);
    box(g, light, 0.125, 0.2, 0.028, side * 0.57, 0.38, 0.234, 0.01);
  }
  return bake(g);
}

function rail(color) {
  const g = new T.Group();
  box(g, steel, 0.325, 0.25, 6, 0, 0.125, 0, 0.035);
  box(g, light, 0.32, 0.22, 6, 0, 0.69, 0, 0.03);
  box(g, color, 0.36, 0.099, 6, 0, 0.69, 0, 0);
  for (const z of [-1.5, 1.5]) {
    box(g, steel, 0.54, 0.88, 0.33, 0, 0.44, z, 0.055);
    box(g, color, 0.545, 0.155, 0.19, 0, 0.57, z, 0.015);
  }
  return bake(g);
}

function tower(color) {
  const g = new T.Group();
  const trim = shade(color, 0.2),
    glass = shade(color, -0.13);
  box(g, steel, 4, 0.5, 4, 0, 0.25, 0);
  box(g, glass, 3.8, 9.3, 3.8, 0, 4.87, 0, 0.157);
  // One pair of facades has vertical glass bays, the other ribbon windows.
  // Bake each pane as two faces, avoiding hundreds of hidden box interiors.
  for (let i = 0; i < 4; i++) {
    const side = new T.Group();
    g.add(side);
    side.rotation.y = (i * Math.PI) / 2;
    const { face, geometry } = surfaces();
    box(side, color, 0.36, 9.18, 0.27, 1.77, 5, 1.79, 0.038);
    const vertical = i % 2 === 1;
    if (vertical) {
      for (const x of [-0.77, 0, 0.77]) box(side, color, 0.12, 9.24, 0.115, x, 4.9, 1.938, 0);
      box(side, 0x8cfff9, 0.066, 4.7, 0.032, 1.79, 6.85, 1.93, 0);
    }
    for (let row = 0; row < 10; row++) {
      const y = 0.93 + row * 0.86;
      if (!vertical || row % 4 === 3) box(side, color, 3.32, 0.23, 0.095, 0, y + 0.38, 1.917, 0);
      for (let j = 0; j < 4; j++) {
        const mat = (row * 17 + j * 7 + i * 13) % 11;
        const tint = mat < 2 ? 0xabeaff : mat === 4 ? 0xffdf91 : trim;
        const x = (j - 1.5) * 0.77,
          h = vertical ? 0.344 : 0.16;
        const a = [x - 0.31, y - h, 1.916],
          b = [x + 0.31, y - h, 1.916],
          c = [x + 0.31, y + h, 1.916],
          d = [x - 0.31, y + h, 1.916];
        face(a, b, c, tint);
        face(a, c, d, tint);
      }
    }
    mesh(side, geometry(), new T.MeshStandardMaterial({ vertexColors: true }));
  }
  box(g, trim, 4, 0.3, 4, 0, 9.55, 0, 0.065);
  box(g, glass, 3.26, 0.57, 2.52, 0, 9.93, -0.41, 0.061);
  box(g, trim, 3.36, 0.13, 2.61, 0, 10.22, -0.41, 0);
  box(g, color, 1.53, 0.8, 1.8, 0.72, 10.64, -0.42, 0.082);
  pin(g, steel, 0.074, 1.44, 0.67, 11.67, -0.6);
  pin(g, 0xff784d, 0.105, 0.198, 0.67, 12.4, -0.6);
  return bake(g);
}

// All pieces are static. Keep a small set of unrendered sources for repeated
// scenery, cloning buffers so the scene can still dispose each actor freely.
const templates = new Map();
export function runnerProp(kind, color) {
  const key = kind + ':' + color;
  if (!templates.has(key)) {
    const object = build(kind, color);
    if (!object) return;
    if (templates.size >= 16) templates.delete(templates.keys().next().value);
    templates.set(key, object);
  }
  const object = templates.get(key).clone();
  const part = object.children[0];
  part.geometry = part.geometry.clone();
  part.material = part.material.clone();
  return object;
}

function build(kind, color) {
  if (kind === 'hurdle') return hurdle(color);
  if (kind === 'scanner') return scanner(color);
  if (kind === 'skyRail') return rail(color);
  if (kind === 'skyTower') return tower(color);
  if (kind === 'laneMark') {
    const g = new T.Group();
    box(g, color, 0.134, 0.018, 2.7, 0, 0.009, 0, 0);
    return bake(g);
  }
}

// Add a temporary layer above each animated joint. This leaves the mixer
// targets untouched, even when paused at a single clip sample.
const slides = new WeakMap();
function slideLayers(root) {
  const pilot = root.getObjectByName('Pilot');
  const pose = {
    Pelvis: [0, 0, 0, 0, 0.41, 0.21],
    Chest: [-1.12, 0, -0.075],
    Helmet: [0.61, 0, 0.035],
    LeftHip: [-1.68, 0, 0.13],
    LeftKnee: [1.3, 0, 0],
    LeftAnkle: [0.368, 0, 0],
    RightHip: [-1.33, 0, -0.052],
    RightKnee: [0.325, 0, 0],
    RightAnkle: [0.544, 0, 0],
    LeftShoulder: [1.28, 0, 0.48],
    LeftElbow: [-0.36, 0, 0],
    RightShoulder: [1.88, 0, -0.54],
    RightElbow: [-0.65, 0, 0],
  };
  if (!pilot || Object.keys(pose).some((name) => !pilot.getObjectByName(name))) {
    const child = root.children[0],
      layer = new T.Group();
    root.add(layer);
    layer.add(child);
    return [{ parent: root, child, layer }];
  }
  return Object.entries(pose).map(([name, [x, y, z, px, py, pz]]) => {
    const child = pilot.getObjectByName(name);
    const parent = child.parent;
    const layer = new T.Group();
    layer.matrixAutoUpdate = false;
    parent.add(layer);
    layer.add(child);
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(x, y, z));
    const position = px === undefined ? null : new T.Vector3(px, py, pz);
    return { parent, child, layer, rotation, position };
  });
}
const feet = new T.Box3();
const point = new T.Vector3(),
  angle = new T.Quaternion(),
  inverse = new T.Matrix4();
// The built-in robot is animated in place before every render. Its boots
// stay flat and the telescopic legs extend from the hips to their new pose.
function robotSlide(root, amount) {
  const [body, leftLeg, leftBoot, rightLeg, rightBoot] = root.children;
  const [head, leftArm, rightArm] = body.children;
  body.rotation.x = -1.3 * amount;
  body.position.z = -0.18 * Math.sin(amount * 1.3);
  if (!amount) return;
  const blend = (from, to) => T.MathUtils.lerp(from, to, amount);
  body.position.y = blend(body.position.y, 0.462);
  body.rotation.y = blend(body.rotation.y, 0);
  head.rotation.x = blend(head.rotation.x, 0.79);
  head.rotation.z = blend(head.rotation.z, 0);
  for (const [leg, boot, arm, side] of [
    [leftLeg, leftBoot, leftArm, -1],
    [rightLeg, rightBoot, rightArm, 1],
  ]) {
    arm.rotation.x = blend(arm.rotation.x, 1.3 + side * 0.32);
    arm.rotation.z = blend(arm.rotation.z, side * 0.45);
    boot.position.y = blend(boot.position.y, 0.111);
    boot.position.z = blend(boot.position.z, 0.54 + side * 0.08);
    boot.rotation.x = blend(boot.rotation.x, 0);
    const reach = leg.position.y - boot.position.y;
    leg.rotation.x = Math.atan2(-boot.position.z, reach);
    leg.scale.y = Math.hypot(boot.position.z, reach);
  }
}

export function slidePose(root, actor, amount = actor.runner?.slide ?? 0) {
  if (actor.kind === 'robot') return robotSlide(root, amount);
  let layers = slides.get(root);
  if (!amount) {
    if (!layers) return;
    for (const { parent, child, layer } of layers) {
      parent.add(child);
      parent.remove(layer);
    }
    slides.delete(root);
    return;
  }
  if (!layers) slides.set(root, (layers = slideLayers(root)));
  if (layers.length === 1) {
    // Unknown rigs have no standard pose controls. Lean the model as one
    // rigid unit around its middle, with its back just above the road.
    const { layer } = layers[0];
    const depth = Math.abs(actor.facing) === 90 ? actor.size.x : actor.size.z;
    const a = amount * 1.35;
    layer.rotation.x = -a;
    layer.position.set(0, (Math.sin(a) * depth) / 2, (Math.sin(a) * actor.size.y) / 2);
    return;
  }
  for (const { child, layer, rotation, position } of layers) {
    child.updateMatrix();
    point.copy(child.position);
    if (position) {
      point.lerp(position, amount);
      point.y += Math.sin(Math.PI * amount) * 0.092;
    }
    angle.copy(child.quaternion).slerp(rotation, amount);
    layer.matrix.compose(point, angle, child.scale).multiply(inverse.copy(child.matrix).invert());
    layer.matrixWorldNeedsUpdate = true;
  }
  // Different phases of the running stride yield different ankle height
  // midway through the transition. Keep the lower boot on the deck.
  const pelvis = layers[0].layer;
  if (amount < 1) {
    feet.makeEmpty();
    for (const { child } of layers)
      if (child.name.endsWith('Ankle')) {
        child.updateWorldMatrix(true, false);
        feet.expandByObject(child, true);
      }
    const scale = pelvis.parent.matrixWorld.elements[5];
    if (scale > 1e-6) pelvis.matrix.elements[13] += (root.position.y - feet.min.y) / scale;
    pelvis.matrixWorldNeedsUpdate = true;
  }
}
