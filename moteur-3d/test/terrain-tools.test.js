import test from 'node:test';
import assert from 'node:assert/strict';
import { makeObject } from '../src/catalog.js';
import { readProject } from '../src/project.js';
import { createRuntime } from '../src/runtime.js';
import {
  createMap,
  resizeMap,
  validateMap,
  stroke,
  strokeCells,
  brushCells,
  hills,
  track,
  surfaceHeight,
  supportHeight,
  tileIndex,
  tileAt,
  tileHeights,
  MAX_SIDE,
} from '../src/terrain.js';

const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, x + ' ≈ ' + y);
const save = (map) => readProject(JSON.stringify({ version: 1, title: 'Map', map, objects: [] })).map;

test('line and rectangle previews match the painted area in any direction', () => {
  for (const mode of ['line', 'rectangle']) {
    const map = createMap(13, 9);
    const brush = { mode, material: 'boost', size: 3, shape: 'circle', turn: 1 };
    const cells = strokeCells(map, 114, 0, brush);
    assert.deepEqual(new Set(cells), new Set(strokeCells(map, 0, 114, brush)));
    assert.equal(
      mode === 'rectangle' ? cells.length : brushCells(map, 14, 3, 'circle').length,
      mode === 'rectangle' ? 99 : 5,
    );
    assert.ok(stroke(map, 114, 0, brush));
    assert.deepEqual(save(map), map);
    for (const [index, tile] of map.tiles.entries()) {
      assert.equal(tile.material, cells.includes(index) ? 'boost' : 'grass');
      assert.equal(tile.turn, cells.includes(index) ? 1 : undefined);
    }
    assert.equal(stroke(map, 114, 0, brush), false);
    assert.ok(stroke(map, 114, 0, { mode: 'fill', material: 'boost', turn: 3 }));
    assert.equal(map.tiles[0].turn, 3);
    assert.ok(stroke(map, 114, 0, { ...brush, material: 'ice' }));
    assert.equal(map.tiles[0].turn, undefined);
  }
});

test('a broad ramp reaches both terraces continuously and can be walked in both directions', () => {
  const map = createMap(12, 8);
  for (let i = 0; i < map.tiles.length; i++) if (i % 12 >= 9) map.tiles[i].height = 3;
  const from = tileIndex(map, -2.5, 0.5),
    to = tileIndex(map, 2.5, 0.5);
  assert.ok(stroke(map, from, to, { mode: 'ramp', size: 3, height: 3 }));
  assert.deepEqual(save(map), map);
  const hero = makeObject('robot', 'Nova', -4, 0.5);
  const game = createRuntime([hero], undefined, map);
  const actor = game.objects[0];
  for (const direction of [1, -1]) {
    for (let i = 0; i < 80; i++) {
      game.api.move(actor, direction * 0.1, 0);
      const h = Math.min(3, Math.max(0, (actor.x + 3) / 2));
      close(surfaceHeight(map, actor.x, actor.z), h);
      close(supportHeight(map, actor), h);
      close(actor.y, h);
      assert.ok(game.api.grounded(actor));
    }
    close(actor.x, direction * 4);
  }
  assert.equal(surfaceHeight(map, 6, 2), 0);
  assert.equal(surfaceHeight(null, 0, 0), 0);
  const resized = resizeMap(map, 18, 12);
  tileAt(resized, 0, 0).corners[0] = 8;
  assert.notEqual(tileAt(map, 0, 0).corners[0], 8);
});

test('one-cell diagonal ramps leave no missing floor along the path', () => {
  for (const [dx, dz] of [
    [6, 6],
    [9, 4],
    [4, 9],
    [7, 2],
    [-9, -4],
    [9, -4],
  ]) {
    const map = createMap(24, 24);
    const x = 0.5 - Math.sign(dx) * 4,
      z = 0.5 - Math.sign(dz) * 4;
    stroke(map, tileIndex(map, x, z), tileIndex(map, x + dx, z + dz), { mode: 'ramp', height: 4, size: 1 });
    const game = createRuntime([makeObject('robot', 'Nova', x, z)], undefined, map);
    const actor = game.objects[0];
    for (let i = 0; i < 120; i++) {
      const previous = actor.y;
      game.api.move(actor, dx / 120, dz / 120);
      close(actor.y, surfaceHeight(map, actor.x, actor.z));
      assert.ok(Math.abs(actor.y - previous) < 0.04);
    }
    close(actor.x, x + dx);
    close(actor.z, z + dz);
  }
});

test('slopes respect picked endpoints, disconnected ledges still block, and leveling restores flat tiles', () => {
  const map = createMap(14, 10);
  const from = tileIndex(map, -3.5, 0.5),
    to = tileIndex(map, 3.5, 0.5);
  map.tiles[to].height = 2;
  stroke(map, from, to, { mode: 'ramp', size: 1, height: 6 });
  close(surfaceHeight(map, 0, 0.5), 1);
  const actor = makeObject('robot', 'Nova', 0.1, 0.75);
  tileAt(map, 0, 1).height = 4;
  close(supportHeight(map, actor), 4);
  stroke(map, from, to, { mode: 'level', height: 0.5 });
  assert.equal(map.tiles[from].corners, undefined);
  close(surfaceHeight(map, 0, 0.5), 0.5);
});

test('smoothing samples the original stroke and preserves common edges', () => {
  const map = createMap(10, 10);
  map.tiles[55].height = 4;
  const before = structuredClone(map),
    visited = new Set();
  stroke(map, 44, 45, { mode: 'smooth', size: 3 }, visited, before);
  stroke(map, 45, 56, { mode: 'smooth', size: 3 }, visited, before);
  assert.equal(map.tiles[55].height, 1);
  assert.equal(tileHeights(map.tiles[55])[3], tileHeights(map.tiles[56])[0]);
  assert.equal(tileHeights(map.tiles[55])[2], tileHeights(map.tiles[56])[1]);
  assert.deepEqual(validateMap(map), map);
  const tile = map.tiles[55];
  for (const corners of [
    [0, 0, 0],
    [1, -1, 1, 1],
    [1, 0, 1, 9],
    [0, 0, 0, 0],
    [1, NaN, 1, 0],
  ]) {
    tile.corners = corners;
    assert.throws(() => validateMap(map));
  }
  delete tile.corners;
  tile.turn = 5;
  assert.throws(() => validateMap(map));
});

test('large generation presets can be saved and all hill edges meet across chunk boundaries', () => {
  const map = hills(MAX_SIDE, MAX_SIDE);
  assert.deepEqual(save(map), map);
  for (const [i, tile] of map.tiles.entries()) {
    const h = tileHeights(tile);
    if ((i + 1) % map.width) {
      const right = tileHeights(map.tiles[i + 1]);
      assert.equal(h[2], right[1]);
      assert.equal(h[3], right[0]);
    }
    if (i + map.width < map.tiles.length) {
      const bottom = tileHeights(map.tiles[i + map.width]);
      assert.equal(h[2], bottom[3]);
      assert.equal(h[1], bottom[0]);
    }
  }
  const course = track(MAX_SIDE, 28);
  assert.deepEqual(save(course), course);
  for (const material of ['asphalt', 'finish', 'boost', 'stripe']) {
    assert.ok(course.tiles.some((tile) => tile.material === material));
  }
});
