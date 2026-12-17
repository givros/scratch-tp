import test from 'node:test';
import assert from 'node:assert/strict';
import { jumpScript } from '../src/blocks.js';
import { studioBlock } from '../src/studio-blocks.js';
import { BOUNDS, KINDS, makeObject } from '../src/catalog.js';
import { starterProject } from '../src/example.js';
import { createGraphEngine } from '../src/graph-runtime.js';
import {
  additionalObject,
  constrainObject,
  MAX_ASSET_BYTES,
  MAX_ASSETS_BYTES,
  MAX_OBJECTS,
  MAX_PROJECT_BYTES,
  readProject,
} from '../src/project.js';
import { createMap, tileAt } from '../src/terrain.js';
import { createRuntime } from '../src/runtime.js';

const roundTrip = (data) => readProject(JSON.stringify(data));
const project = (...objects) => ({ version: 1, title: 'Île', selected: objects[0]?.id ?? null, objects });

test('a lap counter and race clock can share a hidden text default but not a live block ID', () => {
  const lap = studioBlock('displayText', { slot: 'two', label: 'Tour', value: studioBlock('lapStatus') });
  const clock = studioBlock('displayText', { slot: 'three', label: 'Chrono', value: studioBlock('raceClock') });
  lap.inputs.value.shadow.id = clock.inputs.value.shadow.id = 'flyout-default';
  lap.inputs.value.block.id = 'lap';
  clock.inputs.value.block.id = 'clock';
  lap.next = { block: clock };
  const kart = makeObject('kart', 'Kart');
  kart.script = { blocks: { blocks: [{ ...studioBlock('playerTick'), next: { block: lap } }] } };
  const loaded = roundTrip(project(kart));
  const first = loaded.objects[0].script.blocks.blocks[0].next.block;
  assert.equal(first.inputs.value.block.id, 'lap');
  assert.equal(first.next.block.inputs.value.block.id, 'clock');
  assert.equal(first.inputs.value.shadow.fields.TEXT, lap.inputs.value.shadow.fields.TEXT);
  assert.equal(first.next.block.inputs.value.shadow.id, undefined);
  assert.deepEqual(roundTrip(loaded), loaded);
  clock.inputs.value.block.id = 'lap';
  assert.throws(() => roundTrip(project(kart)), /Programme Scratch/);
});

const scripted = () =>
  makeObject('robot', 'Nova', 1, -1, {
    script: jumpScript(),
    graph: {
      nodes: [
        { id: 'pulse', type: 'tick', x: 0, y: 0 },
        { id: 'walk', type: 'drive', x: 250, y: 0, values: { speed: 5, keys: 'arrows' } },
      ],
      links: [{ from: 'pulse', out: 'out', to: 'walk', in: 'in' }],
    },
  });

test('round trip the actual example and an empty scene with selection fallback', () => {
  const example = starterProject();
  assert.deepEqual(roundTrip(example), example);
  example.selected = 'removed';
  assert.equal(roundTrip(example).selected, example.objects[0].id);
  assert.deepEqual(roundTrip({ ...project(), selected: 'removed' }), project());
});

test('the opening view survives a round trip and unknown views use the original default', () => {
  for (const initialView of ['front', 'top', 'home', 'perspective']) {
    assert.equal(roundTrip({ ...project(), initialView }).initialView, initialView);
  }
  assert.deepEqual(roundTrip({ ...project(), initialView: 'invalid' }), project());
});

test('restore only authoring data, keeping graph and Scratch programs', () => {
  const expected = project(scripted());
  const source = structuredClone(expected);
  source.internal = 1;
  Object.assign(source.objects[0], { moving: true, velocity: { x: 3 }, injected: ['unknown'] });
  assert.deepEqual(roundTrip(source), expected);
});

test('a loaded actor responds to graph and Scratch input on the same tick', () => {
  const scene = roundTrip(project(scripted()));
  const game = createRuntime(scene.objects, createGraphEngine);
  game.step(0.2, new Set(['space', 'right arrow']));
  assert.ok(Math.abs(game.objects[0].x - 2) < 1e-8);
  assert.ok(game.objects[0].y > 0);
  assert.equal(scene.objects[0].x, 1);
  assert.equal(scene.objects[0].y, 0);
});

test('reject invalid JSON, oversized UTF-8 input, excessive counts, names and identifiers', () => {
  for (const raw of ['{', 'null', '[]', '{}', 0]) assert.throws(() => readProject(raw), TypeError);
  const bytes = 'é'.repeat(MAX_PROJECT_BYTES / 2);
  assert.throws(() => roundTrip({ ...project(), extra: bytes }), /4 Mo/);
  const scene = project(...Array.from({ length: MAX_OBJECTS }, () => makeObject('cube', 'Cube')));
  assert.equal(roundTrip(scene).objects.length, MAX_OBJECTS);
  assert.throws(() => additionalObject(scene.objects, 'cube'), RangeError);
  assert.throws(() => roundTrip(project(...scene.objects, scripted())), RangeError);
  const actor = scripted();
  assert.throws(() => roundTrip(project(actor, actor)), /Identifiant/);
  for (const title of [null, ' ', 'a'.repeat(51)]) assert.throws(() => roundTrip({ ...project(), title }));
  for (const properties of [
    { id: 'self' },
    { id: '' },
    { name: 'b'.repeat(33) },
    { name: '   ' },
    { kind: 'constructor' },
    { yaw: '1' },
    { scale: 0 },
    { scale: 4.1 },
    { x: BOUNDS.x + 1 },
    { y: -1 },
    { z: null },
    { visible: 1 },
    { gravity: 'false' },
    { solid: null },
    { color: 'red' },
    { roll: [] },
  ])
    assert.throws(() => roundTrip(project({ ...actor, ...properties })), TypeError);
});

test('validate every actor, including unselected graphs and Scratch blocks', () => {
  const scene = project(scripted(), scripted());
  const second = scene.objects[1];
  second.graph.links[0].to = 'missing';
  assert.throws(() => roundTrip(scene));
  second.graph = scripted().graph;
  second.script.blocks.blocks[0].type = 'unknown';
  assert.throws(() => roundTrip(scene));
});

test('add and duplicate without altering the input or sharing code references', () => {
  const first = additionalObject([], 'cube');
  assert.equal(first.x, 0);
  assert.equal(first.z, 0);
  const source = scripted();
  source.name = 'a'.repeat(32);
  const scene = project(first, source);
  const original = structuredClone(scene);
  const copy = additionalObject(scene.objects, source.kind, source);
  assert.notEqual(copy.id, source.id);
  assert.notEqual(copy.name, source.name);
  assert.ok(copy.name.length <= 32);
  assert.deepEqual(copy.graph, source.graph);
  assert.deepEqual(copy.script, source.script);
  assert.ok(Math.hypot(copy.x - source.x, copy.z - source.z) > KINDS.robot.radius * 2);
  assert.ok(Math.hypot(copy.x, copy.z) > KINDS.robot.radius + KINDS.cube.radius);
  assert.deepEqual(roundTrip(project(copy)), project(copy));
  copy.graph.nodes[1].values.speed = 3;
  copy.script.blocks.blocks[0].x = 0;
  assert.deepEqual(scene, original);
});

test('the project keeps its ground setting and rejects unknown scenery', () => {
  for (const decor of ['studio', 'island']) assert.equal(roundTrip({ ...project(), decor }).decor, decor);
  assert.throws(() => roundTrip({ ...project(), decor: 'missing' }));
});

const asset = () => ({
  id: 'a'.repeat(64),
  name: 'Avion.glb',
  bytes: 3900,
  size: { x: 2, y: 1.25, z: 0.6 },
  clips: [
    { name: 'Vol', duration: 1.5 },
    { name: 'Repos', duration: 0 },
  ],
});

test('round trip maps, external asset references and imported models with programs', () => {
  const map = createMap(32, 12, 'sand');
  tileAt(map, 11.5, -2.5).height = 3.5;
  const model = asset();
  const actor = additionalObject([], 'glb', null, map, model, { x: 10.5, z: -2.5 });
  assert.equal(actor.y, 3.5);
  assert.equal(actor.assetId, model.id);
  assert.equal(actor.color, '#ffffff');
  assert.equal(actor.name, 'Avion 1');
  assert.deepEqual(actor.clips, model.clips);
  assert.notEqual(actor.clips, model.clips);
  assert.notEqual(actor.size, model.size);
  actor.graph = scripted().graph;
  actor.script = jumpScript();
  const { id, name, bytes } = model;
  const scene = { ...project(actor), map, assets: [{ id, name, bytes }] };
  assert.deepEqual(roundTrip(scene), scene);
  const loaded = roundTrip({ ...scene, assets: [model] });
  assert.deepEqual(loaded, scene);
  loaded.objects[0].y = 0;
  assert.equal(roundTrip(loaded).objects[0].y, 3.5);
  assert.deepEqual(roundTrip({ ...project(), map: null, assets: [] }), { ...project(), map: null, assets: [] });
});

test('asset manifests require unique lowercase SHA-256 IDs and enforce byte budgets', () => {
  const model = asset();
  const parse = (assets) => roundTrip({ ...project(), assets });
  assert.equal(MAX_ASSET_BYTES, 128 * 1024 * 1024);
  assert.equal(MAX_ASSETS_BYTES, 256 * 1024 * 1024);
  assert.equal(MAX_OBJECTS, 256);
  for (const assets of [null, {}, 5, [null], [model, model]]) assert.throws(() => parse(assets));
  for (const id of ['', model.id.toUpperCase(), 'a'.repeat(63), 'z'.repeat(64), 7]) {
    assert.throws(() => parse([{ ...model, id }]));
  }
  for (const name of ['', '  ', 'a'.repeat(65), 'a\nb']) assert.throws(() => parse([{ ...model, name }]));
  for (const bytes of [0, -1, 0.5, MAX_ASSET_BYTES + 1, '1']) assert.throws(() => parse([{ ...model, bytes }]));
  const full = ['a', 'b'].map((char) => ({ id: char.repeat(64), name: 'a'.repeat(64), bytes: MAX_ASSET_BYTES }));
  assert.deepEqual(parse(full).assets, full);
  assert.throws(() => parse([...full, { ...model, id: 'c'.repeat(64), bytes: 1 }]), /256 Mo/);
});

test('reject missing references, invalid model metadata and broken maps before use', () => {
  const model = asset();
  const actor = additionalObject([], 'glb', null, null, model);
  const scene = { ...project(actor), assets: [model] };
  assert.throws(() => additionalObject([], 'glb'));
  assert.throws(() => roundTrip(project(actor)), /GLB/);
  for (const data of [
    { assetId: 'b'.repeat(64) },
    { assetId: null },
    { size: null },
    { size: { x: 1, y: 1 } },
    { size: { x: 0, y: 0, z: 0 } },
    { size: { ...model.size, z: -1 } },
    { size: { ...model.size, x: '1' } },
    { clips: {} },
    { clips: [{ name: 'Vol', duration: -1 }] },
    { clips: [null] },
  ])
    assert.throws(() => roundTrip({ ...scene, objects: [{ ...actor, ...data }] }));
  const map = createMap(8, 8);
  assert.throws(() => roundTrip({ ...scene, map, objects: [{ ...actor, x: 5 }] }));
  assert.throws(() => roundTrip({ ...scene, map: { ...map, tiles: [] } }));
  map.tiles[0].height = 0.2;
  assert.throws(() => roundTrip({ ...scene, map }));
});

test('manual placement bypasses automatic spacing and duplication preserves terrain clearance', () => {
  const map = createMap(24, 16);
  tileAt(map, 0.5, 0.5).height = 2;
  tileAt(map, 8.5, 0.5).height = 5;
  const source = additionalObject([], 'glb', null, map, asset(), { x: 0, z: 0 });
  assert.equal(source.x, 0);
  assert.equal(source.z, 0);
  assert.equal(source.y, 2);
  source.y += 0.75;
  const point = { x: 8.5, z: 0.5 };
  const duplicate = additionalObject([source], 'glb', source, map, null, point);
  assert.equal(duplicate.x, point.x);
  assert.equal(duplicate.y, 5.75);
  assert.equal(duplicate.assetId, source.assetId);
  assert.notEqual(duplicate.id, source.id);
  assert.notEqual(duplicate.clips, source.clips);
  assert.notEqual(duplicate.size, source.size);
  const exact = additionalObject([source, duplicate], 'robot', null, map, null, point);
  assert.equal(exact.x, point.x);
  assert.equal(exact.y, 5);
  const auto = additionalObject([source, duplicate], 'glb', source, map);
  assert.ok(Math.hypot(source.x - auto.x, source.z - auto.z) > 2);
  assert.equal(auto.y, 0.75);
  const larger = { ...duplicate, size: { x: 4, y: 1, z: 1 }, x: 11, y: 0 };
  constrainObject(larger, map);
  assert.equal(larger.x, 10);
  assert.equal(larger.y, 5);
});
