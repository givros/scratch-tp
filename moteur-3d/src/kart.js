import * as T from 'three';
import { bake, box, mesh, shade } from './shapes.js';

const dark = 0x182139,
  tire = 0x15192c,
  steel = 0x7592a9,
  silver = 0xd4e7ef;
const white = 0xfff9df,
  yellow = 0xffc124,
  navy = 0x203253;
const PI = Math.PI;

function rod(group, color, from, to, radius, end = radius, segments = 10) {
  const a = new T.Vector3(...from),
    b = new T.Vector3(...to);
  const mid = a.clone().lerp(b, 0.5);
  const part = mesh(group, new T.CylinderGeometry(end, radius, a.distanceTo(b), segments), color, ...mid);
  part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize());
}
function oval(group, color, x, y, z, rx, ry, rz) {
  const m = mesh(group, new T.SphereGeometry(1, 24, 14), color, x, y, z);
  m.scale.set(rx, ry, rz);
  return m;
}

// A single baked wheel rotates about its own axle. Both the barrel of the
// tyre and the inset rim have a rounded lip in cross-section.
function wheel(sign, color) {
  const g = new T.Group();
  function profile(mat, points, count = 28) {
    const rim = points.map(([r, x]) => new T.Vector2(r, sign * x));
    if (sign < 0) rim.reverse();
    mesh(g, new T.LatheGeometry(rim, count), mat).rotation.z = -PI / 2;
  }
  profile(tire, [
    [0, -0.17],
    [0.24, -0.17],
    [0.285, -0.154],
    [0.31, -0.117],
    [0.31, 0.117],
    [0.285, 0.154],
    [0.23, 0.17],
    [0.135, 0.17],
    [0, 0.163],
  ]);
  profile(0x33394d, [
    [0.25, 0.164],
    [0.244, 0.17],
    [0.236, 0.17],
    [0.231, 0.164],
  ]);
  profile(silver, [
    [0.192, 0.168],
    [0.19, 0.18],
    [0.166, 0.18],
    [0.159, 0.168],
  ]);
  profile(navy, [
    [0.157, 0.168],
    [0.155, 0.171],
    [0, 0.171],
  ]);
  profile(yellow, [
    [0.214, 0.168],
    [0.213, 0.171],
    [0.203, 0.171],
    [0.201, 0.168],
  ]);
  for (let i = 0; i < 5; i++) {
    const a = (2 * PI * i) / 5;
    box(g, color, 0.016, 0.119, 0.045, sign * 0.179, 0.105 * Math.cos(a), 0.105 * Math.sin(a), 0.006).rotation.x =
      a + 0.21;
  }
  rod(g, steel, [sign * 0.172, 0, 0], [sign * 0.193, 0, 0], 0.068, 0.068, 12);
  rod(g, silver, [sign * 0.193, 0, 0], [sign * 0.2, 0, 0], 0.046, 0.043, 6);
  for (let i = 0; i < 16; i++) {
    const a = (2 * PI * i) / 16;
    for (const s of [-1, 1]) {
      const mark = box(
        g,
        0x282e40,
        s === 1 ? 0.108 : 0.094,
        0.008,
        0.024,
        s * 0.07,
        0.306 * Math.cos(a),
        0.306 * Math.sin(a),
        0,
      );
      mark.rotation.set(a, 0.31 * s, 0, 'XYZ');
    }
  }
  return bake(g);
}

// Vary the width and height independently along the nose. The folded sides
// leave an open slot for the front suspension underneath the bodywork.
function fairing(g, color, sections) {
  const points = [],
    indices = [];
  for (const [z, w, b, t] of sections) {
    for (const [x, y] of [
      [-0.83, b],
      [-1, b + 0.04],
      [-0.96, t - 0.065],
      [-0.69, t],
      [0.69, t],
      [0.96, t - 0.065],
      [1, b + 0.04],
      [0.83, b],
    ]) {
      points.push(x * w, y, z);
    }
  }
  for (let j = 0; j < sections.length - 1; j++) {
    for (let i = 0; i < 8; i++) {
      const a = i + 8 * j,
        b = 8 * j + ((i + 1) % 8);
      indices.push(a, a + 8, b, a + 8, b + 8, b);
    }
  }
  for (let i = 1; i < 7; i++) {
    const k = 8 * (sections.length - 1);
    indices.push(0, i, i + 1, k, k + i + 1, k + i);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geo.setIndex(indices);
  mesh(g, geo.toNonIndexed(), color).geometry.computeVertexNormals();
}

function pilot(g, color) {
  // Seat shell, shoulder harness, bent elbows, gloves and the steering rim.
  box(g, dark, 0.72, 0.69, 0.19, 0, 0.68, -0.425, 0.09).rotation.x = -0.19;
  box(g, steel, 0.47, 0.29, 0.12, 0, 0.81, -0.5, 0.04).rotation.x = -0.19;
  box(g, navy, 0.53, 0.52, 0.45, 0, 0.696, -0.15, 0.135).rotation.x = -0.18;
  rod(g, dark, [0, 0.36, 0.48], [0, 0.755, 0.24], 0.042);
  mesh(g, new T.TorusGeometry(0.191, 0.024, 8, 24), dark, 0, 0.752, 0.244).rotation.x = -0.69;
  for (const s of [-1, 1]) {
    rod(g, dark, [0, 0.75, 0.245], [s * 0.18, 0.76, 0.237], 0.021);
    rod(g, yellow, [s * 0.18, 0.94, -0.11], [s * 0.097, 0.626, 0.08], 0.039);
    rod(g, color, [s * 0.22, 0.843, -0.156], [s * 0.335, 0.648, 0.02], 0.097, 0.084);
    oval(g, color, s * 0.223, 0.84, -0.15, 0.114, 0.104, 0.116);
    oval(g, navy, s * 0.331, 0.65, 0.023, 0.091, 0.092, 0.09);
    rod(g, navy, [s * 0.33, 0.65, 0.019], [s * 0.197, 0.76, 0.226], 0.085, 0.067);
    rod(g, white, [s * 0.244, 0.723, 0.157], [s * 0.211, 0.75, 0.213], 0.075);
    oval(g, dark, s * 0.19, 0.77, 0.232, 0.08, 0.08, 0.077);
    oval(g, white, s * 0.19, 0.799, 0.229, 0.075, 0.061, 0.067);
  }
  // Seam of the helmet, visor gasket, smoked glass, hinges and two enamel
  // stripes. These arcs hug a curved shell even in the close chase view.
  oval(g, dark, 0, 1.199, -0.216, 0.369, 0.309, 0.367);
  oval(g, white, 0, 1.236, -0.215, 0.38, 0.334, 0.38);
  const band = (mat, r, phi, length, lat, span) => {
    const part = mesh(g, new T.SphereGeometry(r, 32, 12, phi, length, lat, span), mat, 0, 1.236, -0.215);
    part.scale.y = 0.88;
  };
  band(color, 0.382, 0, PI * 2, 1.81, 0.59);
  band(navy, 0.384, 0, PI * 2, 2.1, 0.12);
  band(dark, 0.386, 0.034, PI - 0.068, 1.085, 0.835);
  band(0x135174, 0.39, 0.09, PI - 0.18, 1.16, 0.65);
  band(0x22aace, 0.391, 0.17, PI - 0.34, 1.24, 0.19);
  band(0x9ffff7, 0.392, 0.39, 0.62, 1.22, 0.075);
  for (const s of [-1, 1]) {
    const x = s * 0.375;
    rod(g, steel, [x, 1.22, -0.215], [x + s * 0.023, 1.22, -0.215], 0.066, 0.066, 14);
    rod(g, dark, [x + s * 0.023, 1.22, -0.215], [x + s * 0.028, 1.22, -0.215], 0.035, 0.035, 10);
    for (const angle of [PI / 2, PI * 1.5]) {
      band(color, 0.384, angle + s * 0.22 - 0.073, 0.146, 0.035, angle === PI / 2 ? 1.04 : 1.75);
    }
  }
  band(color, 0.384, 1.402, 0.338, 0.028, 1.047);
  band(color, 0.384, 4.544, 0.338, 0.028, 1.77);
  box(g, color, 0.245, 0.034, 0.141, 0, 1.473, -0.458, 0.017).rotation.x = 0.74;
  for (const x of [-0.058, 0, 0.058]) box(g, navy, 0.027, 0.059, 0.03, x, 1.155, -0.588, 0.01);
}

export function makeKart(color = '#f33b42') {
  const chassis = new T.Group(),
    accent = shade(color, -0.145),
    light = shade(color, 0.08);
  box(chassis, dark, 1.062, 0.137, 2.08, 0, 0.198, -0.026, 0.061);
  box(chassis, accent, 1.221, 0.117, 1.31, 0, 0.295, -0.048, 0.053);
  fairing(chassis, color, [
    [-0.36, 0.452, 0.292, 0.583],
    [0.21, 0.438, 0.28, 0.666],
    [0.38, 0.339, 0.275, 0.661],
    [0.8, 0.251, 0.218, 0.44],
    [1.113, 0.22, 0.209, 0.36],
  ]);
  for (const s of [-1, 1]) {
    for (const z of [-0.669, 0.656]) {
      rod(chassis, steel, [0, 0.279, z], [s * 0.65, 0.279, z], 0.05);
      rod(chassis, dark, [0, 0.41, z * 0.51], [s * 0.57, 0.284, z], 0.03);
    }
    const x = 0.561 * s;
    // Side intakes, vent ribs and contrasting paint.
    box(chassis, color, 0.372, 0.315, 0.694, x, 0.409, -0.04, 0.081);
    box(chassis, white, 0.025, 0.089, 0.605, s * 0.746, 0.394, -0.04, 0.01);
    box(chassis, navy, 0.279, 0.161, 0.046, x, 0.418, 0.294, 0.022);
    for (let i = 0; i < 3; i++) {
      box(chassis, steel, 0.209, 0.019, 0.016, x, 0.379 + 0.04 * i, 0.319, 0.005);
      box(chassis, accent, 0.216, 0.026, 0.043, x, 0.563, -0.196 + i * 0.095, 0.009).rotation.z = -s * 0.034;
    }
    box(chassis, white, 0.06, 0.021, 0.474, s * 0.082, 0.548, 0.59, 0.008).rotation.x = 0.483;
    box(chassis, white, 0.06, 0.021, 0.305, s * 0.082, 0.402, 0.95, 0.008).rotation.x = 0.25;
    box(chassis, accent, 0.187, 0.17, 0.073, s * 0.363, 0.327, 1.025, 0.035);
    box(chassis, 0xffed91, 0.136, 0.086, 0.036, s * 0.363, 0.35, 1.07, 0.017);
    box(chassis, color, 0.089, 0.185, 0.248, s * 0.706, 0.24, 1.027, 0.031);
    // Rear radiator, twin tailpipes and braced wing.
    box(chassis, dark, 0.074, 0.496, 0.09, s * 0.395, 0.589, -0.917, 0.02).rotation.x = -0.247;
    box(chassis, color, 0.089, 0.241, 0.374, s * 0.71, 0.854, -0.946, 0.042);
    box(chassis, yellow, 0.093, 0.05, 0.334, s * 0.71, 0.863, -0.946, 0.021);
    rod(chassis, steel, [s * 0.268, 0.346, -0.76], [s * 0.268, 0.39, -1.114], 0.089, 0.112, 14);
    rod(chassis, dark, [s * 0.268, 0.39, -1.114], [s * 0.268, 0.393, -1.126], 0.083, 0.081, 14);
    box(chassis, 0xfb3b37, 0.181, 0.076, 0.036, s * 0.265, 0.562, -0.964, 0.022);
    box(chassis, 0xffb345, 0.153, 0.023, 0.044, s * 0.265, 0.569, -0.966, 0.009);
  }
  box(chassis, navy, 1.471, 0.102, 0.316, 0, 0.158, 0.999, 0.042);
  box(chassis, color, 1.405, 0.122, 0.221, 0, 0.226, 1.025, 0.046);
  box(chassis, white, 1.26, 0.025, 0.027, 0, 0.224, 1.13, 0.011);
  box(chassis, accent, 0.893, 0.353, 0.408, 0, 0.435, -0.737, 0.082);
  for (let i = 0; i < 5; i++) box(chassis, steel, 0.512, 0.028, 0.296, 0, 0.592 + i * 0.029, -0.737, 0.01);
  box(chassis, dark, 1.16, 0.114, 0.172, 0, 0.174, -1.026, 0.04);
  for (let i = -3; i <= 3; i++) box(chassis, navy, 0.028, 0.153, 0.122, 0.157 * i, 0.171, -1.071, 0.009);
  box(chassis, color, 1.424, 0.112, 0.311, 0, 0.871, -0.948, 0.031).rotation.x = 0.145;
  box(chassis, white, 1.321, 0.048, 0.077, 0, 0.926, -1.07, 0.021);
  box(chassis, navy, 0.251, 0.149, 0.061, 0, 0.856, -1.102, 0.021);
  for (const s of [-1, 1]) {
    box(chassis, navy, 0.44, 0.055, 0.022, 0.393 * s, 0.875, -1.107, 0.008);
  }
  box(chassis, white, 0.114, 0.022, 0.013, 0, 0.898, -1.137, 0.005);
  box(chassis, white, 0.03, 0.106, 0.013, 0.015, 0.854, -1.137, 0.005).rotation.z = 0.49;
  pilot(chassis, color);
  const root = bake(chassis);
  root.children[0].material.roughness = 0.53;
  const gauge = new T.MeshBasicMaterial({ color: 0x31fff8 });
  const wheels = [],
    flames = [];
  for (const side of [-1, 1]) {
    const rear = wheel(side, light),
      front = rear.clone();
    rear.position.set(0.625 * side, 0.31, -0.662);
    front.position.set(0.621 * side, 0.276, 0.641);
    front.scale.set(0.85, 0.89, 0.89);
    root.add(front, rear);
    const meter = box(root, gauge, 0.41, 0.037, 0.011, 0.393 * side, 0.875, -1.12, 0.005);
    meter.castShadow = false;
    wheels.push({ front, rear, side, meter });
    const flame = new T.Group();
    root.add(flame);
    flame.position.set(side * 0.268, 0.394, -1.122);
    for (const [r, h, c] of [
      [0.084, 0.52, 0x09dafe],
      [0.04, 0.72, 0xfffaa1],
    ]) {
      const m = mesh(flame, new T.ConeGeometry(r, h, 10), new T.MeshBasicMaterial({ color: c }), 0, 0, -h / 2);
      m.rotation.x = -PI / 2;
      m.castShadow = false;
    }
    flame.scale.z = 0;
    flame.visible = false;
    flames.push(flame);
  }
  root.userData.animate = (time, walk, airborne, actor, pose) => {
    const k = actor?.kart;
    const motion = pose ?? k;
    // The pair of strips in the wing shows the charge even if the player
    // has used all three Scratch display slots for the speed and timers.
    gauge.color.setHex(k?.braking ? 0xff3420 : k?.charge < 1 ? yellow : 0x31fff8);
    for (const { front, rear, side, meter } of wheels) {
      front.rotation.set((motion?.wheel ?? 0) / 0.89, -0.39 * (motion?.steer ?? 0), 0, 'YXZ');
      rear.rotation.x = motion?.wheel ?? 0;
      meter.scale.x = k?.braking ? 1 : (k?.charge ?? 1);
      meter.position.x = side * (0.188 + 0.205 * meter.scale.x);
    }
    for (const [i, flame] of flames.entries()) {
      flame.visible = k?.turbo > 0;
      flame.scale.z = flame.visible ? 1 + 0.22 * Math.sin(52 * time + i) : 0;
    }
  };
  return root;
}

export function makeGate(color = '#0dbbbb') {
  const group = new T.Group(),
    lights = new T.Group(),
    trim = shade(color, -0.17);
  for (const sign of [-1, 1]) {
    const x = sign * 4.238;
    box(group, dark, 0.622, 0.314, 0.96, x, 0.157, 0, 0.061);
    box(group, trim, 0.56, 0.667, 0.827, x, 0.57, 0, 0.037);
    box(group, navy, 0.477, 3.719, 0.511, x, 2.646, 0, 0.066);
    box(group, color, 0.183, 3.336, 0.327, x - 0.194 * sign, 2.547, 0, 0.047);
    for (const y of [0.286, 0.802, 3.903]) {
      box(group, yellow, 0.585, 0.143, 0.845, x, y, 0, 0.052);
    }
    for (const face of [-1, 1]) {
      for (let j = 0; j < 4; j++)
        box(group, white, 0.265, 0.285, 0.065, x, 1.37 + 0.65 * j, face * 0.255, 0.02).rotation.z = 0.39 * sign;
    }
    for (let i = 0; i < 5; i++) {
      box(group, i % 2 ? white : color, 0.504, 0.199, 0.058, x, 4.17 + i * 0.203, 0.262, 0.015);
      box(group, i % 2 ? white : color, 0.504, 0.199, 0.058, x, 4.17 + i * 0.203, -0.262, 0.015);
    }
    box(group, color, 0.566, 0.074, 0.627, x, 5.21, 0, 0.03);
  }
  box(group, dark, 9.014, 0.996, 0.483, 0, 4.621, 0, 0.086);
  box(group, color, 8.74, 0.116, 0.581, 0, 5.145, 0, 0.042);
  box(group, trim, 8.45, 0.089, 0.427, 0, 4.12, 0, 0.031);
  for (const face of [-1, 1]) {
    for (const s of [-1, 1]) {
      for (let col = 0; col < 10; col++) {
        for (let row = 0; row < 3; row++) {
          if ((col + row) % 2) continue;
          box(group, white, 0.237, 0.237, 0.022, s * (1.651 + col * 0.237), 4.386 + row * 0.237, face * 0.243, 0);
        }
      }
      box(group, color, 0.202, 0.762, 0.058, s * 1.303, 4.647, face * 0.271, 0.018).rotation.z = -0.306 * s;
    }
    box(group, navy, 2.27, 0.766, 0.083, 0, 4.627, face * 0.268, 0.041);
    for (let i = -2; i <= 2; i++) {
      const v = i * 0.426;
      rod(group, 0x050c22, [v, 4.63, 0.285 * face], [v, 4.63, 0.341 * face], 0.189, 0.189, 16);
      rod(lights, 0xffffff, [v, 4.63, 0.341 * face], [v, 4.63, 0.365 * face], 0.133, 0.133, 16);
    }
  }
  const root = bake(group),
    lamps = bake(lights);
  const status = lamps.children[0].material;
  root.add(lamps);
  status.color.setHex(0x51f991);
  root.userData.animate = (time, walk, airborne, gate) => {
    const next = gate?.raceTarget;
    status.color.setHex(next === false ? 0xffa130 : 0x51f991);
    status.emissive.setHex(next ? 0x24ff66 : 0);
    status.emissiveIntensity = 0.65 + 0.35 * Math.sin(time * 5);
  };
  return root;
}
