import { BOUNDS, constrain, footprintExtents, overlapsTile } from './catalog.js';

export const MATERIALS = {
  grass: { label: 'Herbe', color: '#92d754' },
  sand: { label: 'Sable', color: '#f3ce80' },
  dirt: { label: 'Terre', color: '#b9784a' },
  rock: { label: 'Roche', color: '#89889d' },
  path: { label: 'Pavés', color: '#bdb5ab' },
  wood: { label: 'Bois', color: '#c88752' },
  snow: { label: 'Neige', color: '#e1f4ff' },
  water: { label: 'Eau', color: '#32b8e3' },
  lava: { label: 'Lave', color: '#ff6427' },
  asphalt: { label: 'Asphalte', color: '#414758' },
  concrete: { label: 'Béton', color: '#b7c1cd' },
  stripe: { label: 'Vibreur', color: '#ec4350' },
  finish: { label: 'Damier', color: '#f5f6ef' },
  boost: { label: 'Turbo', color: '#079aba' },
  ice: { label: 'Glace', color: '#8de8fa' },
};

export const MAX_HEIGHT = 8;
export const MAX_SIDE = 96;
export const MIN_SIDE = 6;
export const mapBounds = (map) => (map ? { x: map.width / 2, z: map.depth / 2 } : BOUNDS);
const dimension = (n) => Number.isInteger(n) && n >= MIN_SIDE && n <= MAX_SIDE;
export function validateMap(map) {
  if (
    !dimension(map?.width) ||
    !dimension(map.depth) ||
    !Array.isArray(map.tiles) ||
    map.tiles.length !== map.width * map.depth
  )
    throw new TypeError('Dimensions de carte invalides.');
  const tiles = map.tiles.map((tile) => {
    if (
      !tile ||
      typeof tile.material !== 'string' ||
      !Object.hasOwn(MATERIALS, tile.material) ||
      !Number.isFinite(tile.height) ||
      tile.height < 0 ||
      tile.height > MAX_HEIGHT ||
      (!('corners' in tile) && !Number.isInteger(tile.height * 2))
    )
      throw new TypeError('Case de terrain invalide.');
    const result = { material: tile.material, height: tile.height };
    if ('corners' in tile) {
      const h = tile.corners;
      if (
        !Array.isArray(h) ||
        h.length !== 4 ||
        h.some((y) => !Number.isFinite(y) || y < 0 || y > MAX_HEIGHT) ||
        tile.height !== (h[0] + h[2]) / 2
      )
        throw new TypeError('Pente de terrain invalide.');
      result.corners = [...h];
    }
    if ('turn' in tile) {
      if (!Number.isInteger(tile.turn) || tile.turn < 0 || tile.turn > 3)
        throw new TypeError('Orientation de case invalide.');
      result.turn = tile.turn;
    }
    return result;
  });
  return { width: map.width, depth: map.depth, tiles };
}
export function tileIndex(map, x, z) {
  if (!map) return -1;
  const col = Math.floor(x + map.width / 2),
    row = Math.floor(z + map.depth / 2);
  if (col < 0 || row < 0 || col >= map.width || row >= map.depth) return -1;
  return row * map.width + col;
}
export function tileAt(map, x, z) {
  const i = tileIndex(map, x, z);
  return i < 0 ? null : map.tiles[i];
}
export function cellCenter(map, index) {
  return { x: (index % map.width) - map.width / 2 + 0.5, z: Math.floor(index / map.width) - map.depth / 2 + 0.5 };
}

// Shared by the mesh, brush, ray hits and collision checks. The two triangles
// meet on the NW-SE diagonal, so a non-planar cell has one unambiguous height.
export const tileHeights = (tile) => tile.corners ?? [tile.height, tile.height, tile.height, tile.height];
export const corners = [
  [0, 0],
  [0, 1],
  [1, 1],
  [1, 0],
];
function elevation(tile, x, z) {
  if (!tile.corners) return tile.height;
  const [nw, sw, se, ne] = tile.corners;
  return x < z ? nw * (1 - z) + sw * (z - x) + se * x : nw * (1 - x) + ne * (x - z) + se * z;
}

export function surfaceHeight(map, x, z) {
  const tile = tileAt(map, x, z);
  if (!tile) return 0;
  x += map.width / 2;
  z += map.depth / 2;
  return elevation(tile, x - Math.floor(x), z - Math.floor(z));
}

function connected(a, b, dx, dz) {
  if (Math.abs(dx) > 1 || Math.abs(dz) > 1) return false;
  for (const [x, z] of corners) {
    if (x - dx < 0 || x - dx > 1 || z - dz < 0 || z - dz > 1) continue;
    if (elevation(a, x, z) !== elevation(b, x - dx, z - dz)) return false;
  }
  return true;
}

export function supportHeight(map, actor, lowest = false) {
  if (!map) return 0;
  const r = footprintExtents(actor);
  const x = actor.x + map.width / 2,
    z = actor.z + map.depth / 2;
  const x0 = Math.max(0, Math.floor(x - r.x)),
    z0 = Math.max(0, Math.floor(z - r.z));
  const x1 = Math.min(map.width - 1, Math.floor(x + r.x)),
    z1 = Math.min(map.depth - 1, Math.floor(z + r.z));
  const col = Math.floor(x),
    row = Math.floor(z);
  const center = tileAt(map, actor.x, actor.z);
  const level = center && elevation(center, x - col, z - row);
  let floor = lowest ? Infinity : 0;
  for (let j = z0; j <= z1; j++)
    for (let i = x0; i <= x1; i++) {
      const tile = map.tiles[j * map.width + i];
      let h = tile.height;
      // On a continuous incline support the feet at the actor's centre.
      // Disconnected ledges still obstruct the whole footprint.
      if (center?.corners || tile.corners) {
        h =
          center && connected(center, tile, i - col, j - row)
            ? level
            : elevation(tile, Math.max(0, Math.min(1, x - i)), Math.max(0, Math.min(1, z - j)));
      }
      if ((lowest ? h < floor : h > floor) && overlapsTile(actor, i + 0.5 - map.width / 2, j + 0.5 - map.depth / 2))
        floor = h;
    }
  return floor === Infinity ? 0 : floor;
}
export function fitToGround(actor, map, clearance = 0) {
  constrain(actor, mapBounds(map));
  actor.y = Math.min(20, supportHeight(map, actor) + Math.max(0, clearance));
  return actor;
}

export function createMap(width = 12, depth = 9, material = 'grass') {
  if (!dimension(width) || !dimension(depth) || !Object.hasOwn(MATERIALS, material)) throw new TypeError('Carte invalide.');
  return { width, depth, tiles: Array.from({ length: width * depth }, () => ({ height: 0, material })) };
}
export function resizeMap(previous, width, depth, base = 'grass') {
  const map = createMap(width, depth, base);
  const dx = Math.floor((width - previous.width) / 2),
    dz = Math.floor((depth - previous.depth) / 2);
  for (let j = 0; j < depth; j++)
    for (let i = 0; i < width; i++) {
      const x = i - dx,
        z = j - dz;
      if (x >= 0 && z >= 0 && x < previous.width && z < previous.depth) {
        const tile = { ...previous.tiles[z * previous.width + x] };
        if (tile.corners) tile.corners = [...tile.corners];
        map.tiles[j * width + i] = tile;
      }
    }
  return map;
}

export function brushCells(map, index, size = 1, shape = 'square') {
  if (index < 0 || index >= map.tiles.length) return [];
  const cells = [],
    r = Math.floor(size / 2),
    c = index % map.width,
    row = Math.floor(index / map.width);
  for (let j = Math.max(row - r, 0); j <= Math.min(row + r, map.depth - 1); j++) {
    for (let i = Math.max(c - r, 0); i <= Math.min(c + r, map.width - 1); i++) {
      if (shape !== 'circle' || Math.hypot(i - c, j - row) <= r + 0.25) cells.push(j * map.width + i);
    }
  }
  return cells;
}

// A preview and the final stroke always use the same set of cells.
export function strokeCells(map, from, to, tool) {
  if (to < 0 || to >= map.tiles.length) return [];
  if (from < 0) from = to;
  const x = from % map.width,
    z = Math.floor(from / map.width);
  const x1 = to % map.width,
    z1 = Math.floor(to / map.width);
  if (tool.mode === 'rectangle') {
    const cells = [];
    for (let row = Math.min(z, z1); row <= Math.max(z, z1); row++) {
      for (let col = Math.min(x, x1); col <= Math.max(x, x1); col++) cells.push(row * map.width + col);
    }
    return cells;
  }
  const dx = x1 - x,
    dz = z1 - z;
  if (tool.mode === 'ramp' && from !== to) {
    // Include every cell that the centre line passes through, even for
    // shallow diagonals. A rounded line alone leaves triangular floor gaps.
    const r = Math.floor((tool.size ?? 1) / 2);
    const span = dx * dx + dz * dz;
    const edge = (Math.abs(dx) + Math.abs(dz)) / 2 + r * Math.sqrt(span);
    const cells = [];
    for (let row = Math.max(0, Math.min(z, z1) - r); row <= Math.min(map.depth - 1, Math.max(z, z1) + r); row++) {
      for (let col = Math.max(0, Math.min(x, x1) - r); col <= Math.min(map.width - 1, Math.max(x, x1) + r); col++) {
        const dot = (col - x) * dx + (row - z) * dz;
        if (dot >= 0 && dot <= span && Math.abs((col - x) * dz - (row - z) * dx) <= edge) cells.push(row * map.width + col);
      }
    }
    return cells;
  }
  const steps = Math.max(1, Math.abs(dx), Math.abs(dz));
  const result = new Set();
  for (let i = 0; i <= steps; i++) {
    const col = Math.round(x + (dx * i) / steps),
      row = Math.round(z + (dz * i) / steps);
    for (const cell of brushCells(map, row * map.width + col, tool.size, tool.shape)) result.add(cell);
  }
  return [...result];
}

function paint(tile, material, turn = 0) {
  if (!['boost', 'wood', 'stripe', 'path'].includes(material)) turn = 0;
  if (tile.material === material && (tile.turn ?? 0) === turn) return false;
  tile.material = material;
  if (turn) tile.turn = turn;
  else delete tile.turn;
  return true;
}

export function flood(map, index, material, turn = 0) {
  const start = map.tiles[index];
  if (!start || !paint({ ...start }, material, turn)) return false;
  const { material: match, height, turn: angle = 0 } = start;
  const pending = [index];
  while (pending.length) {
    const i = pending.pop(),
      tile = map.tiles[i];
    if (!tile || tile.material !== match || (tile.turn ?? 0) !== angle || tile.height !== height) continue;
    paint(tile, material, turn);
    if (i % map.width) pending.push(i - 1);
    if ((i + 1) % map.width) pending.push(i + 1);
    pending.push(i - map.width, i + map.width);
  }
  return true;
}

const clamp = (x, max = 1) => Math.min(max, Math.max(0, x));
function sculpt(tile, heights) {
  const before = tileHeights(tile);
  const h = heights.map((y) => Math.round(clamp(y, MAX_HEIGHT) * 1024) / 1024);
  if (h.every((v, i) => v === before[i])) return false;
  tile.height = (h[0] + h[2]) / 2;
  if (h.every((v) => v === h[0]) && Number.isInteger(tile.height * 2)) delete tile.corners;
  else tile.corners = h;
  return true;
}

function average(map, x, z) {
  let total = 0,
    count = 0;
  for (const [dx, dz] of corners) {
    if (x < dx || x - dx >= map.width || z < dz || z - dz >= map.depth) continue;
    total += map.tiles[(z - dz) * map.width + x - dx].height;
    count++;
  }
  return total / count;
}

export function rampTarget(map, from, to, height = 1) {
  const start = map.tiles[from].height,
    end = map.tiles[to].height;
  return start === end ? height : end;
}

export function stroke(map, from, to, tool, visited = new Set(), before) {
  if (to < 0 || to >= map.tiles.length) return false;
  if (tool.mode === 'fill') {
    if (visited.size) return false;
    visited.add(to);
    return flood(map, to, tool.material, tool.turn);
  }
  if (from < 0) from = to;
  const { mode } = tool;
  let sample;
  if (mode === 'smooth') {
    const source = before ?? structuredClone(map);
    sample = (x, z) => average(source, x, z);
  }
  if (mode === 'ramp') {
    if (from === to) return false;
    const start = map.tiles[from].height,
      end = rampTarget(map, from, to, tool.height);
    const x0 = from % map.width,
      z0 = Math.floor(from / map.width);
    const dx = (to % map.width) - x0,
      dz = Math.floor(to / map.width) - z0;
    const half = (Math.abs(dx) + Math.abs(dz)) / 2;
    const span = dx * dx + dz * dz + 2 * half;
    sample = (x, z) => start + (end - start) * clamp(((x - x0 - 0.5) * dx + (z - z0 - 0.5) * dz + half) / span);
  }
  let changed = false;
  for (const cell of strokeCells(map, from, to, tool)) {
    if (visited.has(cell)) continue;
    visited.add(cell);
    const tile = map.tiles[cell];
    if (sample) {
      const col = cell % map.width,
        row = Math.floor(cell / map.width);
      changed =
        sculpt(
          tile,
          corners.map(([x, z]) => sample(col + x, row + z)),
        ) || changed;
    } else if (['paint', 'line', 'rectangle'].includes(mode)) {
      changed = paint(tile, tool.material, tool.turn) || changed;
    } else if (mode === 'level') {
      changed = sculpt(tile, Array(4).fill(tool.height)) || changed;
    } else if (mode === 'raise' || mode === 'lower') {
      const delta = mode === 'raise' ? 0.5 : -0.5;
      changed =
        sculpt(
          tile,
          tileHeights(tile).map((y) => y + delta),
        ) || changed;
    }
  }
  return changed;
}

// A walkable crossing through a winding river, with terraces on both banks.
export function valley(width, depth) {
  const map = createMap(width, depth);
  const mid = Math.floor(depth / 2);
  for (let row = 0; row < depth; row++) {
    const bend = Math.min(width * 0.1, depth * 0.14);
    const river = Math.floor(width * 0.46 + Math.sin(((row - mid) * Math.PI * 2) / depth) * bend);
    const radius = Math.floor(width / 24);
    for (let col = 0; col < width; col++) {
      const tile = map.tiles[row * width + col];
      const bank = Math.max(col - river, river - col - 1) - radius;
      const road = Math.abs(row - mid);
      if (road === 0 || (depth >= 13 && row === mid + 1)) {
        tile.material = bank <= 1 ? 'wood' : 'path';
        tile.height = 0.5;
      } else if (bank <= 0) {
        tile.material = 'water';
      } else {
        const slope = Math.min(bank - 1, road - 1);
        let steps = Math.min(4, Math.floor(slope * 0.7));
        if (Math.min(width, depth) > 20) {
          const x = col / width,
            z = row / depth;
          // Broad ridges and smaller outcrops fade towards the path and the river.
          const ridges =
            3.6 + 1.85 * Math.sin(10 * x + 6 * z) + 1.4 * Math.cos(17 * z - 4 * x) + 0.7 * Math.sin(24 * x + 18 * z);
          steps = Math.max(0, Math.floor(Math.min(slope * 0.73, ridges)));
        }
        tile.height = 0.5 + steps * 0.5;
        tile.material = bank === 1 ? 'sand' : steps >= 7 ? 'snow' : steps >= 5 ? 'rock' : 'grass';
      }
    }
  }
  return map;
}

// Sample shared vertices so neighboring triangles join even at chunk seams.
export function hills(width, depth) {
  const map = createMap(width, depth);
  const amplitude = Math.min(5.5, Math.min(width, depth) * 0.21);
  const path = (v) => 0.12 * Math.sin(v * 7.6 - 1.8) + 0.05 * Math.sin(v * 12);
  const height = (x, z) => {
    const u = x / width - 0.5,
      v = z / depth;
    const distance = Math.abs(u - path(v));
    const foothills = clamp((distance - 0.06) * 2.2);
    const peaks =
      0.58 + 0.24 * Math.sin(11 * v - 4 * u) + 0.17 * Math.cos(16 * u + 4 * v) + 0.06 * Math.sin(25 * v + 18 * u);
    return 0.45 + amplitude * foothills * peaks + 0.24 * Math.cos(v * 6 + 5 * u);
  };
  for (let i = 0; i < map.tiles.length; i++) {
    const col = i % width,
      row = Math.floor(i / width);
    const tile = map.tiles[i];
    sculpt(
      tile,
      corners.map(([x, z]) => height(col + x, row + z)),
    );
    const road = Math.abs(col + 0.5 - width * (0.5 + path((row + 0.5) / depth)));
    if (road <= Math.max(0.85, width * 0.035)) tile.material = 'dirt';
    else if (tile.height > 4) tile.material = 'snow';
    else if (tile.height > 2.7) tile.material = 'rock';
  }
  return map;
}

export function track(width, depth) {
  const map = createMap(width, depth);
  const radius = Math.max(1.5, Math.min(width, depth) * 0.32);
  const half = Math.max(0.9, Math.min(4.5, Math.min(width, depth) * 0.11));
  const ax = width / 2 - radius - half - 1,
    az = depth / 2 - radius - half - 1;
  for (let i = 0; i < map.tiles.length; i++) {
    const { x, z } = cellCenter(map, i);
    const tile = map.tiles[i];
    const dx = Math.max(0, Math.abs(x) - Math.max(ax, 0));
    const dz = Math.max(0, Math.abs(z) - Math.max(az, 0));
    const dist = Math.abs(Math.hypot(dx, dz) - radius);
    if (dist <= half) {
      if (x >= 0 && x < 1 && z > 0) tile.material = 'finish';
      else if (x >= -1 && x < 0 && z < 0 && dist < 0.75) paint(tile, 'boost', 3);
      else tile.material = 'asphalt';
    } else if (dist <= half + 0.9) paint(tile, 'stripe', dx > dz ? 1 : 0);
  }
  return map;
}
