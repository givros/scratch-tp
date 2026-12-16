import test from 'node:test';
import assert from 'node:assert/strict';
import { additionalObject } from '../src/project.js';
import {
  createMap,
  MAX_SIDE,
  resizeMap,
  validateMap,
  valley,
  stroke,
  brushCells,
  cellCenter,
  tileAt,
  tileIndex,
  supportHeight,
} from '../src/terrain.js';

test('map cells round-trip across the origin, at edges, and on even or odd map sizes', () => {
  for (const [w, d] of [
    [6, 6],
    [12, 9],
    [7, 13],
    [64, 64],
  ]) {
    const map = valley(w, d);
    assert.deepEqual(validateMap(map), map);
    for (let i = 0; i < map.tiles.length; i++) {
      const { x, z } = cellCenter(map, i);
      assert.equal(tileIndex(map, x, z), i);
    }
    assert.equal(tileIndex(map, w / 2, 0), -1);
    assert.equal(tileIndex(map, -w / 2, -d / 2), 0);
    assert.equal(tileAt(map, 0, d / 2), null);
    assert.equal(brushCells(map, 0, 3).length, 4);
    assert.equal(brushCells(map, w * d - 1, 5).length, 9);
  }
});
test('a sparse drag fills in samples, raises once per cell, and can flatten the full area', () => {
  const map = createMap(10, 8);
  const mark = new Set();
  const tool = { mode: 'raise', size: 3 };
  assert.ok(stroke(map, 21, 28, tool, mark));
  assert.equal(stroke(map, 28, 21, tool, mark), false);
  assert.equal(map.tiles.filter((t) => t.height === 0.5).length, 30);
  assert.ok(stroke(map, 21, 28, { ...tool, mode: 'level', height: 2.5 }, new Set()));
  assert.equal(map.tiles.filter((t) => t.height === 2.5).length, 30);
  assert.ok(stroke(map, 21, 28, { ...tool, mode: 'lower' }, new Set()));
  assert.equal(map.tiles.filter((t) => t.height === 2).length, 30);
  assert.equal(stroke(map, 0, 9, { mode: 'lower', size: 1 }, new Set()), false);
});
test('bucket fill respects height, material and row boundaries', () => {
  const map = createMap(6, 6);
  for (let i = 2; i < 36; i += 6) map.tiles[i].height = 0.5;
  map.tiles[7].material = 'snow';
  const visited = new Set(),
    tool = { mode: 'fill', material: 'water' };
  assert.ok(stroke(map, -1, 0, tool, visited));
  assert.equal(stroke(map, 0, 5, tool, visited), false);
  assert.equal(map.tiles.filter((t) => t.material === 'water').length, 11);
  assert.equal(map.tiles[7].material, 'snow');
  assert.equal(map.tiles[5].material, 'grass');
});
test('resizing preserves central terrain and does not alias previous cells', () => {
  const map = valley(12, 9);
  const grown = resizeMap(map, 20, 19);
  assert.deepEqual(resizeMap(grown, 12, 9), map);
  tileAt(grown, 0, 0).height = 6;
  assert.notEqual(tileAt(map, 0, 0).height, 6);
  assert.throws(() => resizeMap(grown, MAX_SIDE + 1, 20));
});
test('automatic placement prefers a flat terrace while manual placement can span an edge', () => {
  const map = createMap(12, 10);
  tileAt(map, 0.5, 0.5).height = 1.5;
  const auto = additionalObject([], 'cube', null, map);
  assert.equal(auto.y, 0);
  assert.equal(supportHeight(map, auto, true), auto.y);
  const manual = additionalObject([], 'cube', null, map, null, { x: 0, z: 0 });
  assert.equal(manual.y, 1.5);
  assert.equal(supportHeight(map, manual, true), 0);
});

test('the example keeps scenery grounded, plays the embedded clip and can be won on foot', async () => {
  const { windmillProject } = await import('../src/example.js');
  const { createGraphEngine } = await import('../src/graph-runtime.js');
  const { createRuntime } = await import('../src/runtime.js');
  const p = windmillProject({
    id: 'a'.repeat(64),
    name: 'Moulin',
    bytes: 48000,
    size: { x: 1.75, y: 2, z: 1.49 },
    clips: [{ name: 'Spin', duration: 2 }],
  });
  for (const o of p.objects) {
    assert.equal(supportHeight(p.map, o, true), o.y, o.name);
    assert.equal(supportHeight(p.map, o), o.y, o.name);
  }
  const game = createRuntime(p.objects, createGraphEngine, p.map);
  const drive = (direction, count) => {
    for (let i = 0; i < count; i++) game.step(1 / 60, new Set([direction + ' arrow']), 0);
  };
  drive('left', 30);
  assert.equal(game.objects[0].animation.playing, true);
  drive('up', 24);
  drive('down', 24);
  drive('right', 93);
  drive('down', 19);
  drive('up', 19);
  drive('right', 44);
  assert.equal(game.score, 3);
  assert.equal(game.outcome, 'win');
});
