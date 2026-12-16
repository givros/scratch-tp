import * as T from 'three';
import { MATERIALS, corners as coords, tileHeights, cellCenter } from './terrain.js';
import { seeded } from './shapes.js';

const names = [...Object.keys(MATERIALS), 'cascade'];
const N = 128;
// These same tiles appear on the ground and in the brush palette.
function surface(name, seed) {
  const c = document.createElement('canvas'),
    random = seeded(seed);
  c.width = c.height = N;
  const g = c.getContext('2d');
  function rect(color, x, y, w, h, r = 0) {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  }
  if (name === 'cascade') {
    const water = g.createLinearGradient(0, 0, 0, N);
    water.addColorStop(0, '#a2f5ff');
    water.addColorStop(0.1, '#37c5f8');
    water.addColorStop(0.83, '#1094d5');
    water.addColorStop(1, '#b8f5ff');
    rect(water, 0, 0, N, N);
    for (let i = 0; i < 32; i++) {
      rect(i % 3 ? '#c1f3ff7f' : '#0079d372', random() * N, random() * 80, 2 + random() * 5, 15 + random() * 64, 3);
      rect('#e3fcffbf', random() * N - 9, N - 5 - random() * 12, 14 + random() * 15, 20, 10);
    }
    return c;
  }
  rect(MATERIALS[name].color, 0, 0, N, N);
  if (['asphalt', 'concrete', 'stripe', 'finish', 'boost', 'ice'].includes(name)) {
    const polygon = (color, points) => {
      g.beginPath();
      for (const [x, y] of points) g.lineTo(x, y);
      g.closePath();
      g.fillStyle = color;
      g.fill();
    };
    if (name === 'stripe') {
      for (let x = 0; x < N; x += 64) {
        rect('#fff8e9', x, 0, 32, N);
        rect('#22172d33', x, 0, 2, N);
      }
      rect('#fff6de94', 0, 0, N, 6);
      rect('#481a344f', 0, N - 9, N, 9);
    } else if (name === 'finish') {
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) if ((i + j) % 2) rect('#202538', i * 32, j * 32, 32, 32);
      }
    } else if (name === 'boost') {
      rect('#12314d', 0, 0, N, N);
      const gradient = g.createLinearGradient(0, 8, 0, N);
      gradient.addColorStop(0, '#12c6e7');
      gradient.addColorStop(1, '#0952ad');
      rect(gradient, 5, 3, 118, 122, 8);
      for (const x of [9, 111]) {
        rect('#0b5886', x, 12, 8, 104, 3);
        for (let i = 0; i < 6; i++) rect('#75fcfb', x + 1, 16 + 17 * i, 6, 11, 2);
      }
      for (const y of [10, 59]) {
        polygon('#134578', [
          [25, y + 31],
          [64, y],
          [103, y + 31],
          [103, y + 58],
          [64, y + 31],
          [25, y + 58],
        ]);
        polygon('#ecfffc', [
          [25, y + 28],
          [64, y],
          [103, y + 28],
          [103, y + 51],
          [64, y + 24],
          [25, y + 51],
        ]);
      }
    } else if (name === 'ice') {
      const sheen = g.createLinearGradient(0, N, N, 0);
      for (let i = 0; i <= 4; i++) sheen.addColorStop(i / 4, i % 2 ? '#68cbfa' : '#b4f4ff');
      rect(sheen, 0, 0, N, N);
      for (let x = -N; x <= N; x += N) {
        polygon('#e8ffff6b', [
          [x + 8, N],
          [x + 96, 0],
          [x + 116, 0],
          [x + 28, N],
        ]);
        polygon('#e8ffff6b', [
          [x + 35, N],
          [x + 123, 0],
          [x + 130, 0],
          [x + 42, N],
        ]);
      }
      polygon('#257bde4d', [
        [0, 52],
        [23, 69],
        [42, 59],
        [45, 70],
        [89, 49],
        [44, 75],
        [39, 62],
        [22, 73],
      ]);
      polygon('#ebffffaf', [
        [0, 51],
        [23, 68],
        [42, 58],
        [45, 69],
        [89, 48],
        [45, 72],
        [40, 60],
        [23, 71],
      ]);
    } else if (name === 'concrete') {
      rect('#898fa2', 0, 0, N, N);
      rect('#e0e4ea', 1, 1, N - 2, N - 2, 4);
      rect('#bcc4cb', 3, 4, N - 5, N - 6, 3);
      for (const x of [10, 118])
        for (const y of [10, 118]) {
          rect('#dce5eb', x - 3, y - 2, 6, 6, 3);
          rect('#838e9d', x - 3, y - 3, 6, 6, 3);
        }
    }
    // Fine, low-contrast aggregate keeps a stretch of road visually continuous.
    const road = name === 'asphalt';
    for (let i = 0; i < (road ? 2350 : 490); i++) {
      const length = random() * 2.5;
      rect(i % 2 ? '#ffffff14' : '#02132d24', random() * N, random() * N, length + 0.75, length, 1);
    }
    return c;
  }
  if (name === 'wood' || name === 'path') {
    const wood = name === 'wood';
    rect(wood ? '#8f5438' : '#827f7b', 0, 0, N, N);
    for (let i = 0; i < 4; i++) {
      const w = wood ? 128 : 64;
      for (let x = wood ? 0 : -(i % 2) * 32; x < 128; x += w) {
        rect(wood ? '#efb470' : '#dbd5c7', x + 1, i * 32 + 1, w - 2, 30, wood ? 2 : 5);
        rect(
          wood ? ['#c98449', '#d68f50', '#c57947'][i % 3] : ['#bab7ae', '#c9c4b8', '#b4b1a9'][Math.floor(random() * 3)],
          x + 1,
          i * 32 + 4,
          w - 2,
          27,
          wood ? 2 : 5,
        );
        if (wood)
          for (let k = 0; k < 8; k++) rect('#8443244d', random() * 110, i * 32 + 6 + random() * 21, random() * 30 + 7, 2, 1);
      }
    }
  }
  if (name === 'lava' || name === 'rock') {
    const hot = name === 'lava';
    const points = Array.from({ length: 18 }, () => [random() * N, random() * N]);
    const img = g.createImageData(N, N);
    // Periodic Voronoi cells give the stone natural fractures across tile seams.
    const wrap = (v) => Math.min(Math.abs(v), N - Math.abs(v));
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        let nearest = Infinity,
          other = Infinity,
          index = 0;
        for (let i = 0; i < points.length; i++) {
          const [px, py] = points[i];
          const d = Math.hypot(wrap(x - px), wrap(y - py));
          if (d < nearest) {
            other = nearest;
            nearest = d;
            index = i;
          } else other = Math.min(other, d);
        }
        const crack = other - nearest;
        const tint = (index * 13) % 28;
        const rgb = hot
          ? crack < 1.6
            ? [255, 224, 91]
            : crack < 5
              ? [255, 137, 19]
              : [255 - tint * 2, 69 - tint + Math.max(0, 12 - crack) * 4, 21 + tint]
          : crack < 1.4
            ? [114, 112, 131]
            : [130 + tint, 127 + tint, 148 + tint];
        img.data.set([...rgb, 255], (y * N + x) * 4);
      }
    g.putImageData(img, 0, 0);
  }
  for (let i = 0; i < 135; i++) {
    const x = random() * N,
      y = random() * N,
      r = random();
    if (name === 'water') {
      if (i < 24) rect(i % 2 ? '#a1f3ffad' : '#087fcc60', x, y, 6 + 19 * r, 2 + r * 2, 2);
    } else if (name === 'grass' && i < 12) {
      g.fillStyle = i % 3 ? '#5ea73788' : '#d6ec6f';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - 5, y - 7);
      g.lineTo(x + 1, y - 3);
      g.lineTo(x + 5, y - 10);
      g.lineTo(x + 4, y);
      g.fill();
    } else rect(i % 2 ? '#ffffff35' : '#38173718', x, y, 2 + r * 5, 1 + r * 4, 2);
  }
  return c;
}

const dirs = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];
function geometry(map, cornerX, cornerZ, w, d) {
  const positions = [],
    colors = [],
    uvs = [],
    indices = [],
    ids = [],
    lines = [];
  function quad(corners, name, brightness, turn = 0, base = 1) {
    const v = positions.length / 3,
      slot = names.indexOf(name);
    for (let j = 0; j < 4; j++) {
      positions.push(...corners[j]);
      const shade = brightness * (j === 1 || j === 2 ? base : 1);
      if (name === 'grass') {
        const [x, , z] = corners[j];
        const meadow = Math.sin(x * 0.39 + z * 0.18) + Math.cos(z * 0.62 - x * 0.21) + 0.6 * Math.sin(x * 1.12 + z * 0.52);
        colors.push(shade + 0.08 * meadow, shade + 0.027 * meadow, shade - 0.05 * meadow);
      } else colors.push(shade, shade, shade);
      const [u, v] = coords[(j + turn) % 4];
      uvs.push(((slot % 4) + 0.125 + 0.75 * u) / 4, 1 - (Math.floor(slot / 4) + 0.125 + 0.75 * v) / 4);
    }
    indices.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  for (let row = cornerZ; row < cornerZ + d; row++)
    for (let col = cornerX; col < cornerX + w; col++) {
      const index = row * map.width + col;
      const tile = map.tiles[index],
        m = tile.material;
      const x = col - map.width / 2,
        z = row - map.depth / 2;
      const levels = tileHeights(tile);
      const top = coords.map(([dx, dz], k) => [x + dx, levels[k], z + dz]);
      const seed = seeded(Math.imul(819181, index + 1));
      const continuous = [
        'wood',
        'path',
        'lava',
        'rock',
        'stripe',
        'finish',
        'boost',
        'ice',
        'concrete',
        'asphalt',
      ].includes(m);
      const brightness = continuous || m === 'water' ? 0.9 : 0.86 + seed() * 0.04;
      const turn = continuous ? (tile.turn ?? 0) : m === 'water' ? Math.floor(seed() * 2) * 2 : Math.floor(seed() * 4);
      quad(top, m, brightness, turn);
      ids.push(index);
      for (let j = 0; j < 4; j++) {
        const [dx, dz] = dirs[j];
        const outside = col + dx < 0 || col + dx >= map.width || row + dz < 0 || row + dz >= map.depth;
        const adjacent = outside ? null : map.tiles[index + dx + dz * map.width];
        const neighbor = adjacent && tileHeights(adjacent);
        let a = top[j],
          b = top[(j + 1) % 4];
        let lowA = neighbor?.[(j + 3) % 4] ?? -0.88,
          lowB = neighbor?.[(j + 2) % 4] ?? -0.88;
        const da = a[1] - lowA,
          db = b[1] - lowB;
        if (j < 2 || da !== 0 || db !== 0) lines.push(a[0], a[1] + 0.012, a[2], b[0], b[1] + 0.012, b[2]);
        if (da <= 0 && db <= 0) continue;
        // A pair of opposing slopes can cross halfway along a shared side.
        // Each cell contributes only its exposed portion of that wall.
        if (da < 0 || db < 0) {
          const t = da / (da - db);
          const joint = a.map((n, k) => n + (b[k] - n) * t);
          if (da < 0) {
            a = joint;
            lowA = a[1];
          } else {
            b = joint;
            lowB = b[1];
          }
        }
        const band = (hiA, hiB, loA, loB, material, tint, fade) => {
          quad(
            [
              [a[0], hiA, a[2]],
              [a[0], loA, a[2]],
              [b[0], loB, b[2]],
              [b[0], hiB, b[2]],
            ],
            material,
            tint,
            0,
            fade,
          );
          ids.push(index);
        };
        if (m === 'water' && adjacent?.material === 'water') {
          band(a[1], b[1], lowA, lowB, 'cascade', 1, 1);
          continue;
        }
        const cutA = a[1] - Math.min(0.17, (a[1] - lowA) * 0.45);
        const cutB = b[1] - Math.min(0.17, (b[1] - lowB) * 0.45);
        const road = ['asphalt', 'concrete', 'stripe', 'finish', 'boost'].includes(m);
        const base = road ? 'concrete' : ['rock', 'snow', 'path', 'lava', 'ice'].includes(m) ? 'rock' : 'dirt';
        band(a[1], b[1], cutA, cutB, road ? 'asphalt' : m, brightness, 0.82);
        band(cutA, cutB, lowA, lowB, base, brightness * 0.8, 0.58);
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const grid = new T.BufferGeometry();
  grid.setAttribute('position', new T.Float32BufferAttribute(lines, 3));
  return { geo, grid, ids };
}

export function mapMesh(scene) {
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = N * 4;
  const swatches = {};
  names.forEach((name, i) => {
    const tile = surface(name, 34572 + i);
    const g = atlas.getContext('2d'),
      x = (i % 4) * N,
      y = Math.floor(i / 4) * N;
    // Wrap texture edges into gutters to keep mipmaps from leaking the next material.
    g.save();
    g.beginPath();
    g.rect(x, y, N, N);
    g.clip();
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        g.drawImage(tile, x + N * (0.125 + 0.75 * a), y + N * (0.125 + 0.75 * b), 0.75 * N, 0.75 * N);
    g.restore();
    if (name !== 'cascade') swatches[name] = tile.toDataURL();
  });
  const texture = new T.CanvasTexture(atlas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new T.MeshStandardMaterial({ map: texture, vertexColors: true, roughness: 0.92 });
  const wire = new T.LineBasicMaterial({ color: 0x20324a, transparent: true, opacity: 0.27, depthWrite: false });
  const grid = new T.Group(),
    surfaceGroup = new T.Group(),
    highlight = new T.Group();
  scene.add(grid, surfaceGroup, highlight);
  const white = new T.LineBasicMaterial({ color: 0xffffff });
  const fill = new T.MeshBasicMaterial({ color: 0xfaf3ff, opacity: 0.42, transparent: true, depthWrite: false });
  const tint = new T.Mesh(new T.BufferGeometry(), fill);
  const border = new T.LineSegments(new T.BufferGeometry(), white);
  tint.renderOrder = 5;
  border.renderOrder = 6;
  highlight.add(tint, border);
  highlight.visible = false;
  let capacity = 0;
  let lastSelection = '';
  const sections = [];
  const span = 12;
  let previous;
  function refresh(map) {
    lastSelection = '';
    if (previous !== map) {
      for (const { mesh, lines } of sections) {
        mesh.geometry.dispose();
        lines.geometry.dispose();
      }
      sections.length = 0;
      surfaceGroup.clear();
      grid.clear();
      previous = map;
      if (!map) return;
      for (let x = 0; x < map.width; x += span)
        for (let z = 0; z < map.depth; z += span) {
          const mesh = new T.Mesh(undefined, material),
            lines = new T.LineSegments(undefined, wire);
          mesh.castShadow = mesh.receiveShadow = true;
          surfaceGroup.add(mesh);
          grid.add(lines);
          sections.push({ x, z, mesh, lines });
        }
    }
    // Include a one-cell margin, as a neighbour may expose a new cliff face.
    for (const section of sections) {
      const { x, z, mesh, lines } = section;
      const w = Math.min(span, map.width - x),
        d = Math.min(span, map.depth - z);
      let key = '';
      for (let j = Math.max(0, z - 1); j < Math.min(map.depth, z + d + 1); j++)
        for (let i = Math.max(0, x - 1); i < Math.min(map.width, x + w + 1); i++) {
          const t = map.tiles[j * map.width + i];
          key += String.fromCharCode(names.indexOf(t.material) + 16 * (t.turn ?? 0));
          key += t.corners ? ',' + t.corners.join(',') + ';' : String.fromCharCode(80 + t.height * 2);
        }
      if (key === section.key) continue;
      section.key = key;
      const data = geometry(map, x, z, w, d);
      mesh.geometry.dispose();
      lines.geometry.dispose();
      mesh.geometry = data.geo;
      mesh.userData.ids = data.ids;
      lines.geometry = data.grid;
    }
  }
  return {
    grid,
    swatches,
    refresh,
    intersect(raycaster) {
      const hit = raycaster.intersectObjects(surfaceGroup.children, false)[0];
      if (!hit) return null;
      const index = hit.object.userData.ids[Math.floor(hit.faceIndex / 2)];
      return { point: hit.point, index };
    },
    mark(map, cells) {
      highlight.visible = !!cells.length;
      if (!cells.length) return;
      const key = cells.join(',');
      if (key === lastSelection) return;
      lastSelection = key;
      // A full-map rectangle is still two draw calls. Reuse buffers for hover
      // updates, including on sloped terrain, and trace the perimeter only.
      if (capacity < cells.length) {
        capacity = 2 ** Math.ceil(Math.log2(cells.length));
        for (const [object, vertices] of [
          [tint, 6],
          [border, 8],
        ]) {
          object.geometry.dispose();
          const geometry = (object.geometry = new T.BufferGeometry());
          const attr = new T.BufferAttribute(new Float32Array(capacity * vertices * 3), 3);
          geometry.setAttribute('position', attr.setUsage(T.DynamicDrawUsage));
          object.frustumCulled = false;
        }
      }
      const marked = new Set(cells);
      const faces = tint.geometry.attributes.position,
        edges = border.geometry.attributes.position;
      let v = 0,
        e = 0;
      for (const index of cells) {
        const { x, z } = cellCenter(map, index);
        const h = tileHeights(map.tiles[index]);
        for (const j of [0, 1, 2, 0, 2, 3]) faces.setXYZ(v++, x - 0.5 + coords[j][0], h[j] + 0.024, z - 0.5 + coords[j][1]);
        for (let j = 0; j < 4; j++) {
          const [dx, dz] = dirs[j];
          const col = (index % map.width) + dx;
          if (col >= 0 && col < map.width && marked.has(index + dx + dz * map.width)) continue;
          for (const k of [j, (j + 1) % 4]) edges.setXYZ(e++, x - 0.5 + coords[k][0], h[k] + 0.032, z - 0.5 + coords[k][1]);
        }
      }
      tint.geometry.setDrawRange(0, v);
      border.geometry.setDrawRange(0, e);
      faces.needsUpdate = edges.needsUpdate = true;
    },
  };
}
