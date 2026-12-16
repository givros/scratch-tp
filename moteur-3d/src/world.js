import * as T from 'three';
import { bake, mesh, seeded, shade, surfaces } from './shapes.js';
import { BOUNDS } from './catalog.js';
const { x: W, z: D } = BOUNDS;

function texture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function skyTexture(sky) {
  return texture(1536, 1200, (ctx, w, h) => {
    const rng = seeded(3),
      gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, sky);
    gradient.addColorStop(0.6, '#abebff');
    gradient.addColorStop(1, '#93d3fc');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    function cloud(u, v, r, opacity) {
      ctx.save();
      ctx.translate(u * w, v * h);
      ctx.scale(r, r);
      ctx.globalAlpha = opacity;
      const tint = ctx.createLinearGradient(0, -100, 0, 23);
      tint.addColorStop(0.12, '#ffffff');
      tint.addColorStop(1, '#d7f6ff');
      ctx.fillStyle = tint;
      ctx.beginPath();
      for (const [x, y, a, b] of [
        [0, 0, 207, 18],
        [-121, -12, 56, 28],
        [35, -26, 83, 60],
        [-42, -28, 68, 77],
        [124, -11, 52, 30],
      ]) {
        ctx.moveTo(x + a, y);
        ctx.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < 18; i++) cloud(rng(), rng() * 0.92 + 0.05, 0.09 + rng() * 0.57, 0.13 + rng() * 0.36);
    cloud(0.03, 0.24, 1.35, 0.8);
    cloud(0.88, 0.16, 0.71, 0.83);
    cloud(0.77, 0.18, 0.23, 0.69);
    cloud(0.19, 0.89, 1.74, 0.56);
    cloud(-0.01, 0.92, 1.56, 0.84);
    cloud(0.95, 0.83, 1.36, 0.74);
    cloud(1.05, 0.41, 1.17, 0.62);
    cloud(0.28, 0.11, 0.5, 0.5);
  });
}

function grassTexture() {
  const rng = seeded(27);
  return texture(1200, 900, (ctx, w, h) => {
    ctx.fillStyle = '#92d754';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) {
      const x = rng() * w,
        y = rng() * h,
        r = 40 + rng() * 210;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, rng() > 0.57 ? '#ffeb5040' : '#23894144');
      gradient.addColorStop(1, '#8bd85700');
      ctx.fillStyle = gradient;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    for (let row = 0; row < 9; row++)
      for (let col = 0; col < 12; col++) {
        if ((row + col) % 2) continue;
        ctx.fillStyle = '#4778230c';
        ctx.fillRect(col * 100, row * 100, 100, 100);
      }
    for (let i = 0; i < 1050; i++) {
      const x = rng() * w,
        y = rng() * h;
      ctx.fillStyle = rng() > 0.5 ? '#ffef7a36' : '#35823f22';
      ctx.beginPath();
      ctx.ellipse(x, y, 3 + rng() * 10, 2 + rng() * 4, rng() * Math.PI, 0, 2 * Math.PI);
      ctx.fill();
    }
  });
}

function island() {
  const group = new T.Group(),
    rng = seeded(49);
  const { face, geometry } = surfaces();
  // Clockwise around the upper surface as seen from below.
  const contour = [];
  for (const [x, z, n] of [
    [-W, -D, 16],
    [W, -D, 12],
    [W, D, 16],
    [-W, D, 12],
  ]) {
    for (let i = 0; i < n; i++) {
      const along = 0.32 + (i / (n - 1)) * ((n === 16 ? W : D) * 2 - 0.64);
      const jitter = i === 0 || i === n - 1 ? 0 : (rng() - 0.5) * 0.24;
      const a = n === 16 ? x - Math.sign(x) * (along + jitter) : x;
      const b = n === 12 ? z - Math.sign(z) * (along + jitter) : z;
      const rim = 0.04 + rng() * 0.045;
      const point = (depth, level) => [a * (1 + depth / W), level, b * (1 + depth / D)];
      const size = rng();
      contour.push([
        point(-0.04, 0),
        point(rim, -0.105),
        point(rim, -0.23 - rng() * 0.18),
        point(0.006, -0.4 - rng() * 0.13),
        point(0.012, -0.73 - rng() * 0.19),
        point(-0.02 - rng() * 0.2, -1.34 - rng() * 0.43),
        point(-0.38 - size * 0.41, -1.68 - size * 0.35),
      ]);
    }
  }
  const strata = [0xb3e85c, 0x71b343, 0x578943, 0xc17b43, 0x966049, 0x714939];
  const cap = surfaces();
  for (let i = 0; i < contour.length; i++) {
    const a = contour[i],
      b = contour[(i + 1) % contour.length];
    cap.face([0, 0, 0], b[0], a[0], 0xffffff);
    for (let j = 0; j < strata.length; j++) {
      const c = shade(strata[j], (rng() - 0.45) * (j < 3 ? 0.028 : 0.095));
      face(a[j], b[j], b[j + 1], c);
      face(a[j], b[j + 1], a[j + 1], shade(c, (rng() - 0.5) * 0.046));
    }
    face(a.at(-1), b.at(-1), [0, -2.14, 0], 0x593755);
  }
  const surface = cap.geometry();
  const uv = [],
    pos = surface.attributes.position;
  for (let i = 0; i < pos.count; i++) uv.push(0.5 + pos.getX(i) / (2 * W), 0.5 - pos.getZ(i) / (2 * D));
  surface.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  mesh(group, surface, new T.MeshStandardMaterial({ map: grassTexture() })).castShadow = false;
  mesh(group, geometry(), new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }));
  return group;
}

function planting() {
  const group = new T.Group(),
    rng = seeded(3365);
  const blades = surfaces();
  function tuft(x, z, size) {
    for (let i = 0; i < 5; i++) {
      const d = (i / 5) * Math.PI * 2,
        dx = Math.sin(d) * size,
        dz = Math.cos(d) * size;
      const h = size * (0.46 + 0.76 * rng());
      const c = rng() < 0.45 ? 0x479c36 : 0x75b52d;
      blades.face(
        [x - 0.28 * dz, 0.001, z + 0.28 * dx],
        [x + 0.28 * dz, 0.001, z - 0.28 * dx],
        [x + dx * 0.7, h, z + dz * 0.7],
        c,
        c,
        0xcde850,
      );
    }
  }
  for (let i = 0; i < 210; i++) {
    const x = (rng() - 0.5) * 11.74,
      z = (rng() - 0.5) * 8.74;
    const edge = Math.abs(x) > 4.95 || Math.abs(z) > 3.61;
    if (edge || rng() > 0.48) tuft(x, z, (edge ? 0.22 : 0.12) * (0.45 + 0.8 * rng()));
  }
  for (const [x, z, scale] of [
    [-5.3, 1.1, 0.43],
    [1.87, 3.98, 0.25],
    [5.3, -1.55, 0.51],
    [-1.25, -3.93, 0.36],
    [5.28, 3.7, 0.35],
    [-5.48, -2.49, 0.22],
    [-2.8, 4.0, 0.22],
  ]) {
    for (let i = 0; i < 4; i++) {
      const r = scale * (1 - i * 0.22);
      const rock = mesh(
        group,
        new T.DodecahedronGeometry(r, 0),
        [0x9898ae, 0xadadaf, 0x79778f, 0xffd57a][i],
        x + (x > 4 ? -1 : 1) * i * scale * 0.71,
        0.075 * r,
        z + (rng() - 0.5) * 0.44,
      );
      rock.scale.set(1, 0.79 + rng() * 0.6, 0.8);
      rock.rotation.set(rng(), rng(), rng());
    }
  }
  for (const [x, z] of [
    [-4.9, 1.84],
    [-3.4, 3.81],
    [0.32, 3.03],
    [4.63, 3.27],
    [5.39, 0.12],
    [2.25, -2.64],
    [-1.95, -3.2],
    [-2.7, 0.46],
    [-5.33, -1.62],
  ]) {
    const tint = rng() < 0.5 ? 0xfff9df : 0xffba22;
    for (let i = 0; i < 4; i++) {
      const px = x + rng() * 0.58 - 0.29,
        pz = z + rng() * 0.58 - 0.29,
        h = 0.1 + 0.18 * rng();
      tuft(px, pz, h);
      mesh(group, new T.CylinderGeometry(0.012, 0.019, h, 5), 0x6bb02d, px, h / 2, pz);
      for (let j = 0; j < 5; j++) {
        mesh(
          group,
          new T.IcosahedronGeometry(0.052, 0),
          tint,
          px + 0.06 * Math.sin(j * 1.257),
          h,
          pz + 0.06 * Math.cos(j * 1.257),
        ).scale.y = 0.48;
      }
      mesh(group, new T.IcosahedronGeometry(0.043, 0), 0xff8a00, px, h + 0.02, pz);
    }
  }
  const result = bake(group);
  mesh(result, blades.geometry(), new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })).castShadow = false;
  return result;
}

export function ground(scene) {
  const terrain = new T.Group(),
    studio = stageFloor();
  terrain.add(island(), planting());
  scene.add(terrain, studio);
  studio.visible = false;
  const points = [];
  for (let i = 1; i < 12; i++) points.push(i - W, 0.015, -D, i - W, 0.015, D);
  for (let i = 1; i < 9; i++) points.push(-W, 0.015, i - D, W, 0.015, i - D);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  const grid = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xffffff, opacity: 0.57, transparent: true }));
  grid.visible = false;
  scene.add(grid);
  return { grid, terrain, studio };
}

export function shadowMaterial() {
  const map = texture(96, 96, (ctx) => {
    const tint = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    tint.addColorStop(0, '#1a173bc0');
    tint.addColorStop(0.5, '#23203b74');
    tint.addColorStop(1, '#23203b00');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, 96, 96);
  });
  const mat = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.81 });
  // Clip ground contact shadows at the playable edge, even for scaled objects.
  mat.clippingPlanes = [
    new T.Plane(new T.Vector3(1, 0, 0), W - 0.045),
    new T.Plane(new T.Vector3(-1, 0, 0), W - 0.045),
    new T.Plane(new T.Vector3(0, 0, 1), D - 0.045),
    new T.Plane(new T.Vector3(0, 0, -1), D - 0.045),
  ];
  mat.userData.shared = true;
  return mat;
}

export function studioBackground() {
  return texture(720, 640, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, w * 0.72);
    gradient.addColorStop(0, '#556a8b');
    gradient.addColorStop(1, '#243047');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  });
}

function stageFloor() {
  const g = new T.Group();
  const map = texture(1152, 864, (ctx, w, h) => {
    for (let i = 0; i < 12; i++) {
      for (let j = 0; j < 9; j++) {
        ctx.fillStyle = (i + j) % 2 === 0 ? '#bbc7df' : '#b1bdd4';
        ctx.fillRect(i * 96, j * 96, 96, 96);
      }
    }
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#e2e8fa';
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });
  const top = new T.MeshStandardMaterial({ map, roughness: 0.8 });
  const edge = new T.MeshStandardMaterial({ color: 0x5e718d });
  const floor = new T.Mesh(new T.BoxGeometry(2 * W, 0.42, 2 * D), [edge, edge, top, edge, edge, edge]);
  floor.position.y = -0.21;
  floor.receiveShadow = true;
  g.add(floor);
  mesh(g, new T.BoxGeometry(2 * W - 0.12, 0.13, 2 * D - 0.12), 0x293853, 0, -0.485, 0);
  return g;
}
