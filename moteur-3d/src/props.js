import { football, goal } from './football.js';
import { makeKart, makeGate } from './kart.js';
import { RUNNER_KINDS, runnerProp } from './runner-props.js';
import * as T from 'three';
import { bake, box, mesh, seeded, shade, surfaces } from './shapes.js';

function fir(color) {
  const tree = new T.Group(),
    random = seeded(476);
  mesh(tree, new T.CylinderGeometry(0.13, 0.21, 1.43, 9), 0x965135, 0, 0.72, 0);
  for (let i = 0; i < 5; ++i) {
    const a = i * Math.PI * 0.4;
    mesh(
      tree,
      new T.CylinderGeometry(0.04, 0.115, 0.41, 6),
      0x914932,
      Math.sin(a) * 0.17,
      0.145,
      Math.cos(a) * 0.17,
    ).quaternion.setFromAxisAngle(new T.Vector3(-Math.cos(a), 0, Math.sin(a)), 0.63);
  }
  const { face, geometry } = surfaces();
  // Each skirt has an irregular skirt hem, a turned-under rim and a shaded heart.
  for (const [layer, [base, r, h]] of [
    [0.58, 1.03, 1.52],
    [1.21, 0.86, 1.37],
    [1.8, 0.64, 1.25],
  ].entries()) {
    const n = 16,
      ring = [];
    const top = [0.04 * layer, base + h, -0.04 * layer];
    const tone = shade(color, (layer - 1) * 0.025, -0.018 * layer);
    for (let i = 0; i < n; ++i) {
      const a = (i * 2 * Math.PI) / n + layer * 1.1;
      const radius = r * (0.96 + 0.08 * random() - (i % 2) * 0.12);
      const x = Math.sin(a) * radius,
        z = Math.cos(a) * radius;
      const y = base + random() * 0.115 + (i % 2) * 0.115;
      ring.push({ tip: [x, y, z], mid: [x * 0.66, y + h * 0.34, z * 0.66], inner: [x * 0.91, y - 0.045, z * 0.91] });
    }
    for (let i = 0; i < n; ++i) {
      const a = ring[i],
        b = ring[(i + 1) % n];
      const light = shade(tone, 0.045 + random() * 0.045, -0.024);
      const dark = shade(tone, -0.068, 0.022);
      face(a.tip, b.tip, a.mid, light, light, tone);
      face(b.tip, b.mid, a.mid, light, tone, tone);
      face(a.mid, b.mid, top, tone, tone, layer === 2 ? shade(tone, 0.1, -0.05) : dark);
      face(a.inner, b.inner, a.tip, dark);
      face(b.inner, b.tip, a.tip, dark);
      face(b.inner, a.inner, [0, base + 0.14, 0], dark);
    }
  }
  mesh(tree, geometry(), new T.MeshStandardMaterial({ vertexColors: true }));
  return bake(tree);
}

function crate(color) {
  const g = new T.Group();
  const edge = shade(color, 0.085),
    groove = shade(color, -0.19);
  box(g, groove, 1.22, 1.22, 1.22, 0, 0.66, 0);
  for (let i = 0; i < 6; i++) {
    const side = new T.Group();
    g.add(side);
    side.position.y = 0.66;
    if (i < 4) side.rotation.y = (i * Math.PI) / 2;
    else side.rotation.x = i === 4 ? -Math.PI / 2 : Math.PI / 2;
    for (let p = 0; p < 4; p++) {
      box(side, shade(color, -0.08 + 0.022 * ((p * 3) % 4)), 0.243, 1, 0.05, (p - 1.5) * 0.25, 0, 0.595, 0.01);
    }
    for (const s of [-1, 1]) {
      box(side, edge, 0.158, 1.315, 0.096, 0.574 * s, 0, 0.61, 0.018);
      box(side, shade(color, 0.052), 0.99, 0.16, 0.096, 0, 0.574 * s, 0.61, 0.015);
      box(side, shade(color, 0.03), 0.124, 1.26, 0.04, 0, 0, 0.644 + s * 0.003, 0.012).rotation.z = (s * Math.PI) / 4;
      for (const t of [-1, 1]) {
        mesh(side, new T.CylinderGeometry(0.028, 0.032, 0.014, 7), 0x624137, s * 0.574, t * 0.555, 0.662).rotation.x =
          Math.PI / 2;
      }
    }
  }
  return bake(g);
}

function jewel(color) {
  const root = new T.Group(),
    pivot = new T.Group();
  root.add(pivot);
  pivot.position.y = 0.88;
  const { face, geometry } = surfaces();
  const p = (i, y, r) => [Math.sin((Math.PI * i) / 3) * r, y, Math.cos((Math.PI * i) / 3) * r];
  const white = shade(color, 0.3),
    light = shade(color, 0.18),
    dark = shade(color, -0.21, -0.022);
  for (let i = 0; i < 6; i++) {
    const a = p(i, 0.19, 0.382),
      b = p(i + 1, 0.19, 0.382),
      c = p(i - 0.5, -0.19, 0.345),
      d = p(i + 0.5, -0.19, 0.345);
    const tint = i % 2 ? shade(color, 0.04, 0.02) : shade(color, 0, -0.026);
    face(a, b, [0, 0.56, 0], light, tint, white);
    face(c, d, a, tint, dark, light);
    face(d, b, a, dark, light, i % 2 ? white : tint);
    face(d, c, [0, -0.56, 0], dark, tint, shade(color, -0.11, 0.05));
  }
  mesh(
    pivot,
    geometry(),
    new T.MeshStandardMaterial({
      vertexColors: true,
      emissive: color,
      emissiveIntensity: 0.21,
      roughness: 0.16,
      metalness: 0.1,
    }),
  );
  const twinkles = [];
  const whiteMat = new T.MeshBasicMaterial({ color: 0xfffaff });
  for (const [x, y, z] of [
    [0.42, 1.3, 0],
    [-0.42, 0.84, 0.09],
  ]) {
    const star = new T.Group();
    root.add(star);
    star.position.set(x, y, z);
    for (const rotation of [0, Math.PI / 2]) {
      const spark = mesh(star, new T.OctahedronGeometry(1), whiteMat);
      spark.scale.set(0.03, rotation ? 0.087 : 0.128, 0.03);
      spark.rotation.z = rotation;
      spark.castShadow = false;
    }
    twinkles.push(star);
  }
  root.userData.animate = (time) => {
    pivot.rotation.y = time * 1.15;
    pivot.position.y = 0.88 + 0.081 * Math.sin(time * 2.9);
    twinkles.forEach((star, i) => star.scale.setScalar(0.6 + 0.51 * Math.sin(time * 4 + i * 3)));
  };
  return root;
}

function platform(color) {
  const g = new T.Group();
  box(g, 0x966049, 2.1, 0.39, 2.1, 0, 0.205, 0, 0.09);
  box(g, shade(color, -0.1), 2.19, 0.14, 2.19, 0, 0.39, 0, 0.05);
  box(g, color, 2.2, 0.15, 2.2, 0, 0.474, 0, 0.055);
  return bake(g);
}

function flag(color) {
  const g = new T.Group(),
    cloth = new T.Shape();
  mesh(g, new T.CylinderGeometry(0.27, 0.34, 0.15, 14), 0x556480, 0, 0.075, 0);
  mesh(g, new T.CylinderGeometry(0.045, 0.065, 2.24, 10), 0xffe6ba, 0, 1.23, 0);
  mesh(g, new T.SphereGeometry(0.11, 12, 8), 0xffb729, 0, 2.34, 0);
  cloth.moveTo(0, 0);
  cloth.lineTo(0.98, 0.03);
  cloth.lineTo(0.73, 0.34);
  cloth.lineTo(0.98, 0.65);
  cloth.lineTo(0, 0.61);
  mesh(
    g,
    new T.ExtrudeGeometry(cloth, { depth: 0.026, bevelSize: 0.02, bevelThickness: 0.015, bevelSegments: 1 }),
    color,
    0.02,
    1.57,
    0,
  );
  return bake(g);
}

const TAU = Math.PI * 2;

// Turn a radius / height profile into a faceted solid, or into one stave.
function turn(group, color, profile, sides = 16, start = 0, sweep = TAU) {
  const shape = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    sides,
    start,
    sweep,
  ).toNonIndexed();
  shape.computeVertexNormals();
  return mesh(group, shape, color);
}

function raised(group, color, shape, depth, bevel) {
  const geo = new T.ExtrudeGeometry(shape, {
    depth,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 5,
  });
  return mesh(group, geo, color);
}

function collectible(group, animate) {
  const root = new T.Group(),
    pivot = bake(group);
  root.add(pivot);
  root.userData.animate = (t) => {
    pivot.position.y = 0.82 + 0.07 * Math.sin(2.8 * t);
    animate(pivot, t);
  };
  root.userData.animate(0);
  return root;
}

function coin(color) {
  const g = new T.Group();
  const bright = shade(color, 0.21, 0.018),
    bronze = shade(color, -0.15, -0.045);
  turn(
    g,
    color,
    [
      [0, -0.07],
      [0.41, -0.07],
      [0.44, -0.05],
      [0.44, 0.05],
      [0.41, 0.07],
      [0, 0.07],
    ],
    24,
  ).rotation.x = Math.PI / 2;
  for (let i = 0; i < 24; ++i) {
    const a = (i * TAU) / 24;
    box(g, bright, 0.047, 0.009, 0.09, 0.44 * Math.sin(a), 0.44 * Math.cos(a), 0, 0).rotation.z = -a;
  }
  const stamp = new T.Shape();
  for (let i = 0; i < 10; ++i) {
    const a = (i * TAU) / 10,
      r = i % 2 ? 0.12 : 0.246;
    stamp[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
  }
  stamp.closePath();
  for (const sign of [-1, 1]) {
    const side = new T.Group();
    g.add(side);
    if (sign < 0) side.rotation.y = Math.PI;
    mesh(side, new T.TorusGeometry(0.35, 0.038, 6, 24), bronze, 0, 0, 0.068);
    mesh(side, new T.TorusGeometry(0.391, 0.036, 6, 24), bright, 0, 0, 0.077);
    raised(side, bronze, stamp, 0.02, 0.028).position.z = 0.082;
    raised(side, shade(color, 0.29, 0.015), stamp, 0.019, 0.012).position.z = 0.122;
  }
  return collectible(g, (pivot, t) => {
    pivot.rotation.y = 1.55 * t;
    pivot.rotation.x = -0.16;
  });
}

function heart(color) {
  const g = new T.Group(),
    shape = new T.Shape();
  shape.moveTo(0, -0.36);
  shape.bezierCurveTo(-0.09, -0.29, -0.42, -0.065, -0.42, 0.15);
  shape.bezierCurveTo(-0.42, 0.4, -0.13, 0.44, 0, 0.24);
  shape.bezierCurveTo(0.13, 0.44, 0.42, 0.4, 0.42, 0.15);
  shape.bezierCurveTo(0.42, -0.065, 0.09, -0.29, 0, -0.36);
  raised(g, color, shape, 0.15, 0.072).position.z = -0.075;
  for (const sign of [-1, 1]) {
    const gleam = mesh(g, new T.SphereGeometry(1, 8, 6), 0xfff8ec, -0.268 * sign, 0.235, sign * 0.146);
    gleam.scale.set(0.042, 0.083, 0.009);
    gleam.rotation.z = -0.83 * sign;
    mesh(g, new T.SphereGeometry(0.025, 8, 5), 0xfff8ec, -0.33 * sign, 0.129, sign * 0.144);
  }
  return collectible(g, (pivot, t) => {
    pivot.rotation.set(-0.24, 0.16 + 0.46 * Math.sin(t * 1.2), 0.08 * Math.cos(2.8 * t));
    pivot.scale.setScalar(0.96 + 0.045 * Math.pow(Math.cos(3.2 * t), 6));
  });
}

function spring(color) {
  const g = new T.Group();
  turn(g, 0x273952, [
    [0, 0],
    [0.75, 0],
    [0.8, 0.045],
    [0.8, 0.11],
    [0.7, 0.14],
    [0, 0.14],
  ]);
  turn(g, shade(color, -0.05), [
    [0.8, 0.06],
    [0.805, 0.065],
    [0.805, 0.096],
    [0.8, 0.1],
  ]);
  turn(g, 0x374b67, [
    [0.3, 0.13],
    [0.3, 0.43],
  ]);
  const coil = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i * TAU) / 16;
    coil.push(new T.Vector3(0.505 * Math.sin(a), 0.1 + i * 0.0075, 0.505 * Math.cos(a)));
  }
  mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(coil), 54, 0.044, 6), 0xffba24);
  turn(g, 0x273952, [
    [0, 0.42],
    [0.71, 0.42],
    [0.8, 0.46],
    [0.8, 0.52],
    [0, 0.52],
  ]);
  turn(g, color, [
    [0.8, 0.51],
    [0.8, 0.54],
    [0.73, 0.58],
    [0, 0.58],
  ]);
  turn(g, shade(color, -0.14), [
    [0.62, 0.576],
    [0.62, 0.581],
    [0, 0.581],
  ]);
  for (let i = 0; i < 8; ++i) {
    const a = (i * TAU) / 8;
    mesh(g, new T.CylinderGeometry(0.041, 0.044, 0.018, 6), 0xffcb36, 0.68 * Math.sin(a), 0.579, 0.68 * Math.cos(a));
  }
  for (const offset of [-0.16, 0.16]) {
    const chevron = new T.Shape();
    chevron.moveTo(0, 0.225);
    for (const [x, y] of [
      [0.37, 0.015],
      [0.37, -0.165],
      [0, 0.045],
      [-0.37, -0.165],
      [-0.37, 0.015],
    ])
      chevron.lineTo(x, y);
    const arrow = raised(g, 0xfffbe7, chevron, 0.008, 0);
    arrow.rotation.x = -Math.PI / 2;
    arrow.position.set(0, 0.581, offset);
  }
  return bake(g);
}

function barrel(color) {
  const g = new T.Group();
  const wood = [
    [0.45, 0],
    [0.478, 0.07],
    [0.536, 0.4],
    [0.551, 0.65],
    [0.536, 0.9],
    [0.478, 1.23],
    [0.45, 1.3],
  ];
  const dark = shade(color, -0.2);
  turn(g, dark, [[0, 0], ...wood.map(([r, y]) => [r - 0.01, y]), [0, 1.3]], 14);
  for (let i = 0; i < 14; i++) {
    turn(g, shade(color, (((i * 3) % 7) - 3) * 0.019), wood, 1, (i * TAU) / 14 + 0.014, TAU / 14 - 0.028);
  }
  for (const y of [0.15, 0.65, 1.15]) {
    const r = y === 0.65 ? 0.575 : 0.53;
    turn(
      g,
      0x344055,
      [
        [r - 0.05, y - 0.061],
        [r, y - 0.061],
        [r, y + 0.061],
        [r - 0.05, y + 0.061],
      ],
      14,
    );
    turn(
      g,
      0x758199,
      [
        [r + 0.003, y - 0.045],
        [r + 0.003, y + 0.045],
        [r - 0.03, y + 0.062],
      ],
      14,
    );
    for (let i = 0; i < 7; i++) {
      const a = ((2 * i + 0.5) * TAU) / 14;
      mesh(g, new T.IcosahedronGeometry(0.029), 0xffce68, r * 0.975 * Math.sin(a), y, r * 0.975 * Math.cos(a));
    }
  }
  mesh(g, new T.CylinderGeometry(0.403, 0.403, 0.018, 14), shade(color, 0.08), 0, 1.302, 0);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.15;
    box(g, dark, 0.013, 0.004, 2 * Math.sqrt(0.39 ** 2 - x ** 2), x, 1.311, 0, 0);
  }
  mesh(g, new T.CylinderGeometry(0.077, 0.087, 0.022, 10), dark, 0.19, 1.315, 0.1);
  mesh(g, new T.CylinderGeometry(0.054, 0.058, 0.028, 10), 0xe9aa64, 0.19, 1.32, 0.1);
  return bake(g);
}

function chest(color) {
  const g = new T.Group(),
    gold = 0xffb534,
    light = 0xffdf79,
    dark = shade(color, -0.15);
  box(g, dark, 1.48, 0.63, 0.89, 0, 0.35, 0);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const plank = shade(color, 0.025 * (i - 1));
      box(g, plank, 1.47, 0.17, 0.038, 0, 0.18 + i * 0.174, sign * 0.445, 0.009);
      box(g, plank, 0.025, 0.17, 0.9, sign * 0.733, 0.18 + i * 0.174, 0, 0.008);
    }
    for (const y of [0.07, 0.602]) {
      box(g, gold, 1.52, 0.078, 0.056, 0, y, sign * 0.46, 0.012);
      box(g, gold, 0.048, 0.078, 0.962, sign * 0.737, y, 0, 0.01);
    }
  }
  // The slats, rounded end caps and straps follow one continuous arch.
  function lidPart(mat, radius, left, right, angle = 0, arc = Math.PI, segments = 10) {
    const lid = turn(
      g,
      mat,
      [
        [0, left],
        [radius, left],
        [radius, right],
        [0, right],
      ],
      segments,
      angle,
      arc,
    );
    lid.rotation.z = Math.PI / 2;
    lid.position.y = 0.657;
  }
  lidPart(dark, 0.433, -0.746, 0.746);
  for (let i = 0; i < 10; i++) {
    lidPart(shade(color, 0.028 * (i % 3)), 0.448, -0.74, 0.74, (i * Math.PI) / 10 + 0.009, Math.PI / 10 - 0.018, 1);
  }
  for (const sign of [-1, 1]) {
    const cap = turn(
      g,
      gold,
      [
        [0.38, -0.753],
        [0.435, -0.753],
        [0.435, -0.742],
      ],
      10,
      0,
      Math.PI,
    );
    cap.rotation.z = Math.PI / 2;
    cap.rotation.y = sign < 0 ? Math.PI : 0;
    cap.position.y = 0.657;
    const x = sign * 0.577;
    lidPart(gold, 0.475, x - 0.058, x + 0.058);
    for (const z of [-0.464, 0.464]) {
      box(g, gold, 0.116, 0.592, 0.055, x, 0.361, z, 0.013);
      box(g, gold, 0.21, 0.112, 0.175, x, 0.056, z * 0.87);
      for (const y of [0.145, 0.555, 0.718]) {
        mesh(g, new T.IcosahedronGeometry(0.026), light, x, y, z * (y > 0.6 ? 1.02 : 1.065));
      }
    }
    mesh(g, new T.TorusGeometry(0.098, 0.024, 5, 10), gold, 0.764 * sign, 0.372, 0).rotation.y = Math.PI / 2;
    box(g, light, 0.08, 0.064, 0.126, 0.756 * sign, 0.463, 0, 0.012);
  }
  box(g, 0xab621d, 0.363, 0.38, 0.059, 0, 0.584, 0.468, 0.029);
  box(g, gold, 0.324, 0.347, 0.051, 0, 0.589, 0.49, 0.025);
  mesh(g, new T.CylinderGeometry(0.064, 0.064, 0.025, 10), 0x321f30, 0, 0.628, 0.517).rotation.x = Math.PI / 2;
  box(g, 0x321f30, 0.068, 0.109, 0.022, 0, 0.549, 0.517, 0);
  return bake(g);
}

function rock(color) {
  const g = new T.Group(),
    random = seeded(520);
  const { face, geometry } = surfaces();
  function stone(x, z, width, depth, h, phase) {
    const ring = Array.from({ length: 8 }, (_, i) => {
      const a = (i * TAU) / 8 + phase + random() * 0.26,
        r = 0.86 + random() * 0.18;
      const dx = width * Math.sin(a) * r,
        dz = depth * Math.cos(a) * r;
      const cut = 0.47 + random() * 0.24;
      return [
        [x + 0.88 * dx, 0, z + 0.88 * dz],
        [x + dx, h * (0.25 + 0.4 * random()), z + dz],
        [x + dx * cut - width * 0.18, h * (0.78 + 0.21 * random()), z + dz * cut - depth * 0.14],
      ];
    });
    for (let i = 0; i < ring.length; i++) {
      const [a, b, c] = ring[i],
        [d, e, f] = ring[(i + 1) % ring.length];
      const tone = shade(color, random() * 0.082 - 0.045);
      const dark = shade(tone, -0.112),
        bright = shade(tone, 0.047);
      face(a, d, e, dark, dark, tone);
      face(a, e, b, dark, tone, tone);
      face(b, e, c, tone, tone, bright);
      face(e, f, c, tone, bright, bright);
      face(c, f, [x - width * 0.18, h, z - depth * 0.1], bright);
      face(a, [x, 0, z], d, dark);
    }
  }
  stone(-0.15, -0.09, 0.735, 0.745, 1.28, 0.1);
  stone(0.445, 0.235, 0.398, 0.481, 0.79, 1.7);
  stone(-0.06, 0.568, 0.3, 0.294, 0.365, 2.1);
  mesh(g, geometry(), new T.MeshStandardMaterial({ vertexColors: true }));
  return bake(g);
}

function bush(color) {
  const g = new T.Group(),
    random = seeded(718);
  const { face, geometry } = surfaces();
  const leaves = new T.DodecahedronGeometry(1).attributes.position;
  for (let i = 0; i < 7; i++) {
    const angle = (i * TAU) / 6,
      r = i === 6 ? 0 : 0.432;
    const x = r * Math.sin(angle),
      z = r * Math.cos(angle);
    const h = i === 6 ? 1.03 : 0.55 + random() * 0.335;
    const tone = shade(color, i === 6 ? 0.04 : random() * 0.13 - 0.09, random() * 0.05 - 0.025);

    const leaf = (p) => [x + 0.427 * leaves.getX(p), h * (0.5 + 0.53 * leaves.getY(p)), z + 0.422 * leaves.getZ(p)];
    const tint = (p) => shade(tone, 0.112 * leaves.getY(p), -0.04 * leaves.getY(p));
    for (let j = 0; j < leaves.count; j += 3) {
      face(leaf(j), leaf(j + 1), leaf(j + 2), tint(j), tint(j + 1), tint(j + 2));
    }
    if (r && i % 2 === 0) {
      const fruit = new T.Group();
      g.add(fruit);
      fruit.position.set(x, 0, z);
      fruit.rotation.y = angle;
      for (const [px, py] of [
        [-0.09, 0.065],
        [0.076, 0.029],
        [-0.022, -0.071],
      ]) {
        mesh(fruit, new T.IcosahedronGeometry(0.087), 0xfc3e54, px, h * 0.75 + py, 0.314 - py * 0.56);
      }
    }
  }
  mesh(g, geometry(), new T.MeshStandardMaterial({ vertexColors: true }));
  for (let i = 0; i < 10; i++) {
    const angle = (i * TAU) / 10;
    const leaf = mesh(
      g,
      new T.OctahedronGeometry(1),
      shade(color, 0.066 + random() * 0.06, -0.08),
      Math.sin(angle) * 0.295,
      0.79 + random() * 0.048,
      Math.cos(angle) * 0.295,
    );
    leaf.scale.set(0.116, 0.034, 0.212);
    leaf.rotation.set(-0.5, angle, 0, 'YXZ');
    if (i % 3 === 0) {
      const crown = mesh(
        g,
        new T.OctahedronGeometry(1),
        shade(color, 0.081, -0.056),
        Math.sin(angle) * 0.124,
        0.967,
        Math.cos(angle) * 0.124,
      );
      crown.scale.set(0.109, 0.042, 0.182);
      crown.rotation.set(-0.733, angle, 0, 'YXZ');
    }
  }
  return bake(g);
}

function lamp(color) {
  const g = new T.Group(),
    gold = 0xffb635,
    shadow = shade(color, -0.054);
  turn(
    g,
    shadow,
    [
      [0, 0],
      [0.31, 0],
      [0.31, 0.09],
      [0.268, 0.15],
      [0.235, 0.16],
      [0.224, 0.32],
      [0.129, 0.49],
    ],
    8,
  );
  turn(
    g,
    color,
    [
      [0.136, 0.43],
      [0.099, 0.54],
      [0.076, 1.68],
      [0.166, 1.78],
      [0.166, 1.89],
      [0.33, 1.98],
    ],
    10,
  );
  for (const [r, y] of [
    [0.227, 0.325],
    [0.13, 0.504],
    [0.103, 1.663],
    [0.178, 1.811],
  ]) {
    turn(
      g,
      gold,
      [
        [r - 0.036, y - 0.027],
        [r, y - 0.018],
        [r, y + 0.018],
        [r - 0.036, y + 0.029],
      ],
      10,
    );
  }
  turn(
    g,
    shadow,
    [
      [0.12, 1.92],
      [0.332, 1.961],
      [0.332, 2.007],
      [0, 2.007],
    ],
    6,
  );
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6;
    const bar = box(g, shadow, 0.049, 0.515, 0.06, 0.347 * Math.sin(a), 2.235, 0.347 * Math.cos(a), 0.007);
    bar.rotation.set(0.171, a, 0, 'YXZ');
  }
  turn(
    g,
    gold,
    [
      [0.335, 2.089],
      [0.335, 2.115],
    ],
    6,
  );
  turn(
    g,
    shadow,
    [
      [0, 2.464],
      [0.471, 2.464],
      [0.471, 2.525],
      [0, 2.525],
    ],
    6,
  );
  turn(
    g,
    color,
    [
      [0.471, 2.52],
      [0.216, 2.641],
      [0.075, 2.766],
    ],
    6,
  );
  mesh(g, new T.IcosahedronGeometry(0.081), gold, 0, 2.772, 0);
  const root = bake(g);
  turn(
    root,
    new T.MeshStandardMaterial({ color: 0xff9b09, emissive: 0xffcf61, emissiveIntensity: 0.91 }),
    [
      [0.29, 1.991],
      [0.368, 2.47],
    ],
    6,
  );
  return root;
}

export function makeProp(kind, color) {
  if (kind === 'kart') return makeKart(color);
  if (kind === 'gate') return makeGate(color);
  if (RUNNER_KINDS[kind]) return runnerProp(kind, color);
  if (kind === 'chest') return chest(color);
  if (kind === 'rock') return rock(color);
  if (kind === 'bush') return bush(color);
  if (kind === 'lamp') return lamp(color);
  if (kind === 'football') return football(color);
  if (kind === 'goal') return goal(color);
  if (kind === 'coin') return coin(color);
  if (kind === 'heart') return heart(color);
  if (kind === 'spring') return spring(color);
  if (kind === 'barrel') return barrel(color);
  if (kind === 'tree') return fir(color);
  if (kind === 'crystal') return jewel(color);
  if (kind === 'crate') return crate(color);
  if (kind === 'platform') return platform(color);
  if (kind === 'flag') return flag(color);
  const g = new T.Group();
  if (kind === 'ball') {
    mesh(g, new T.SphereGeometry(0.55, 32, 20), new T.MeshStandardMaterial({ color, roughness: 0.29 }), 0, 0.55, 0);
  } else box(g, color, 1.2, 1.2, 1.2, 0, 0.6, 0, 0.095);
  return g;
}
