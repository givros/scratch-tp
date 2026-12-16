import test from 'node:test';
import assert from 'node:assert/strict';
import { makeObject } from '../src/catalog.js';
import { starterProject } from '../src/example.js';
import { createGraphEngine, validateGraph } from '../src/graph-runtime.js';
import { NODES, BEHAVIORS } from '../src/nodes.js';
import { createRuntime } from '../src/runtime.js';
import { createMap, tileAt } from '../src/terrain.js';

const frame = 1 / 60;
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + ' ≈ ' + y);
const node = (type, values = {}, id = type) => ({ id, type, x: 0, y: 0, values });
const wire = (from, out, to, input) => ({ from, out, to, in: input });
const chain = (...list) => list.slice(1).map((next, i) => wire(list[i], 'out', next, 'in'));
function setup(nodes, links, others = [], options = {}) {
  const actor = makeObject('robot', 'Nova', 0, 0, { id: 'hero', graph: { nodes, links }, ...options });
  return createRuntime([actor, ...others], createGraphEngine);
}

test('the starter uses Scratch movement and jumps to collect three crystals and finish', () => {
  const source = starterProject(),
    game = createRuntime(source.objects, createGraphEngine);
  const drive = (ticks, ...keys) => game.step(ticks / 60, new Set(keys), 0.43);
  drive(45, 'left arrow', 'up arrow');
  assert.equal(game.score, 1);
  drive(54, 'right arrow', 'space');
  assert.equal(game.score, 2);
  assert.equal(game.outcome, null);
  drive(5);
  drive(26, 'down arrow', 'right arrow', 'space');
  assert.ok(game.objects[0].airborne);
  drive(49, 'down arrow');
  assert.equal(game.outcome, 'win');
  assert.equal(game.score, 3);
  assert.equal(source.objects.filter((o) => o.kind === 'crystal' && o.visible).length, 3);
  assert.equal(game.graphWarning, undefined);
});

test('every node has typed ports and can be evaluated with its defaults', () => {
  const entries = Object.entries(NODES);
  assert.ok(entries.length >= 100);
  const sinks = {
    number: 'setNumber',
    text: 'setText',
    boolean: 'setBoolean',
    object: 'setObject',
    vector: 'setVector',
    color: 'setColor',
  };
  for (const [type, spec] of entries) {
    const { mode } = BEHAVIORS[type];
    const nodes = [node(type)],
      links = [];
    assert.ok(spec.description && spec.title && spec.category, type);
    for (const [k, port] of Object.entries(spec.inputs)) {
      if (port.type !== 'exec') nodes[0].values[k] = port.default;
    }
    if (mode === 'pure') {
      const [out, port] = Object.entries(spec.outputs)[0],
        sink = sinks[port.type];
      nodes.push(node('start'), node(sink));
      links.push(...chain('start', sink), wire(type, out, sink, port.type === 'color' ? 'color' : 'value'));
    } else if (mode !== 'event') {
      nodes.push(node('start'));
      links.push(...chain('start', type));
    }
    const game = setup(nodes, links);
    game.step(frame);
    assert.equal(game.graphWarning, undefined, type);
    assert.ok(Number.isFinite(game.score), type);
    if (mode !== 'event') assert.ok(game.traces.get('hero').has(type), type);
  }
});

test('graph validation rejects malformed inputs, connection types and duplicate single ports', () => {
  const graph = {
    nodes: [node('start'), node('add'), node('addScore'), node('lose')],
    links: [...chain('start', 'addScore'), wire('add', 'value', 'addScore', 'value')],
  };
  assert.equal(validateGraph(graph), graph);
  for (const bad of [
    null,
    { ...graph, metadata: 1 },
    { ...graph, nodes: [node('toString')] },
    { nodes: [node('drive', { keys: 'unknown' })], links: [] },
    { nodes: [node('move', { delta: { x: 0, y: 1 } })], links: [] },
    { nodes: [node('jump', { height: '7' })], links: [] },
    { nodes: [node('setColor', { color: 'red' })], links: [] },
    { nodes: [node('setColor', { value: '#ff0000' })], links: [] },
    { ...graph, links: [wire('add', 'value', 'lose', 'in')] },
    { ...graph, links: [wire('start', 'out', 'add', 'a')] },
    { ...graph, links: [wire('add', 'value', 'add', 'a')] },
    { ...graph, links: [...graph.links, ...chain('start', 'lose')] },
    { ...graph, links: [...graph.links, ...graph.links] },
    { nodes: Array.from({ length: 301 }, (_, i) => node('start', {}, String(i))), links: [] },
  ])
    assert.throws(() => validateGraph(bad), TypeError);
});

test('execution and data cycles are bounded; a delay allows a legitimate timed loop', () => {
  const execution = setup([node('tick'), node('addScore'), node('spin')], chain('tick', 'addScore', 'spin', 'addScore'));
  execution.step(frame);
  assert.ok(execution.graphWarning);
  assert.equal(execution.score, 1);
  const data = setup(
    [node('tick'), node('add'), node('abs'), node('setScore')],
    [
      ...chain('tick', 'setScore'),
      wire('abs', 'value', 'add', 'a'),
      wire('add', 'value', 'abs', 'value'),
      wire('add', 'value', 'setScore', 'value'),
    ],
  );
  data.step(frame);
  assert.ok(data.graphWarning);
  const timer = setup(
    [node('start'), node('delay', { seconds: 0.25 }), node('addScore')],
    chain('start', 'delay', 'addScore', 'delay'),
  );
  timer.step(1);
  assert.equal(timer.score, 3);
  timer.step(frame);
  assert.equal(timer.score, 4);
  assert.equal(timer.graphWarning, undefined);
});

test('branching, sequences, delayed actions and numeric variables evaluate in order', () => {
  const game = setup(
    [
      node('tick'),
      node('once'),
      node('sequence'),
      node('increment', { delta: 5 }),
      node('delay'),
      node('getNumber'),
      node('multiply', { b: 3 }),
      node('setScore'),
    ],
    [
      ...chain('tick', 'once', 'sequence'),
      wire('sequence', 'a', 'increment', 'in'),
      wire('sequence', 'b', 'delay', 'in'),
      ...chain('delay', 'setScore'),
      wire('getNumber', 'value', 'multiply', 'a'),
      wire('multiply', 'value', 'setScore', 'value'),
    ],
  );
  game.step(1);
  assert.equal(game.score, 0);
  game.step(frame);
  assert.equal(game.score, 15);
  assert.ok(game.traces.get('hero').has('multiply'));
});

test('object selection, camera, environment, key edges and cross-object signals', () => {
  const crate = makeObject('crate', 'Caisse', 2, 0, {
    graph: {
      nodes: [node('receive'), node('follow'), node('sky', { color: '#222277' }), node('hide')],
      links: chain('receive', 'follow', 'sky', 'hide'),
    },
  });
  const game = setup(
    [
      node('key'),
      node('send'),
      node('released'),
      node('addScore'),
      node('nearest', { kind: 'crate' }),
      node('setColor', { color: '#334455' }),
    ],
    [...chain('key', 'setColor', 'send'), ...chain('released', 'addScore'), wire('nearest', 'object', 'setColor', 'target')],
    [crate],
  );
  game.step(frame, new Set(['space']));
  assert.equal(game.objects[1].color, '#334455');
  assert.equal(game.objects[1].visible, true);
  game.step(frame, new Set(['space']));
  assert.equal(game.camera.target, crate.id);
  assert.equal(game.objects[1].visible, false);
  assert.equal(game.light.sky, '#222277');
  assert.equal(game.score, 0);
  game.step(1);
  assert.equal(game.score, 1);
});

test('3D rotations and uniform scaling round-trip through local and world coordinate nodes', () => {
  const point = { x: 0.1, y: 0.5, z: 1 };
  const game = setup(
    [node('start'), node('worldPoint', { point }), node('localPoint'), node('setPosition')],
    [
      ...chain('start', 'setPosition'),
      wire('worldPoint', 'value', 'localPoint', 'point'),
      wire('localPoint', 'value', 'setPosition', 'position'),
    ],
    [],
    { x: 1, y: 2, z: 3, pitch: 30, yaw: 80, roll: -25, scale: 2, gravity: false },
  );
  game.step(frame);
  for (const axis of ['x', 'y', 'z']) close(game.objects[0][axis], point[axis]);
});

test('raycast and line of sight consider oriented boxes, vertical extent and non-solid triggers', () => {
  const crate = makeObject('crate', 'Caisse', 0, 2, { yaw: 45 });
  const crystal = makeObject('crystal', 'Cristal', 0, 1);
  const goal = makeObject('robot', 'Cible', 0, 3.5);
  const game = setup(
    [
      node('tick'),
      node('raycast', { origin: { x: 0, y: 0.7, z: 0 } }),
      node('setScore'),
      node('lineOfSight', { target: goal.id }),
      node('branch'),
      node('win'),
    ],
    [
      ...chain('tick', 'setScore', 'branch'),
      wire('raycast', 'distance', 'setScore', 'value'),
      wire('lineOfSight', 'value', 'branch', 'test'),
      wire('branch', 'yes', 'win', 'in'),
    ],
    [crate, crystal, goal],
  );
  game.step(frame);
  close(game.score, 2 - 0.66 * Math.SQRT2);
  assert.equal(game.outcome, null);
  game.objects[1].y = 2;
  game.step(frame);
  close(game.score, 3.5 - 0.43);
  assert.equal(game.outcome, 'win');
});

test('numeric and color calculations feed real velocity, gravity, lighting and appearance actions', () => {
  const game = setup(
    [
      node('start'),
      node('gravity', { enabled: false }),
      node('vector', { x: 1, y: 2, z: -1 }),
      node('setVelocity'),
      node('mixColor', { a: '#000000', b: '#ffffff' }),
      node('setColor'),
      node('sun'),
    ],
    [
      ...chain('start', 'gravity', 'setVelocity', 'setColor', 'sun'),
      wire('vector', 'value', 'setVelocity', 'velocity'),
      wire('mixColor', 'value', 'setColor', 'color'),
      wire('mixColor', 'value', 'sun', 'color'),
    ],
  );
  game.step(1);
  close(game.objects[0].x, 1);
  close(game.objects[0].y, 2);
  close(game.objects[0].z, -1);
  assert.equal(game.objects[0].color, '#808080');
  assert.equal(game.light.color, '#808080');
});

test('two simultaneous contacts dispatch independent target pins and can trigger again after separation', () => {
  const others = [makeObject('crystal', 'A', -0.5), makeObject('crystal', 'B', 0.5)];
  const game = setup(
    [node('contact'), node('addScore'), node('setColor', { color: '#887766' })],
    [...chain('contact', 'addScore', 'setColor'), wire('contact', 'other', 'setColor', 'target')],
    others,
  );
  game.step(1);
  assert.equal(game.score, 2);
  assert.equal(game.objects[1].color, '#887766');
  assert.equal(game.objects[2].color, '#887766');
  game.objects[1].x = -2;
  game.step(frame);
  game.objects[1].x = -0.5;
  game.step(frame);
  assert.equal(game.score, 3);
});

const clips = [
  { name: 'Walk', duration: 1 },
  { name: 'Wave', duration: 0.5 },
];
const model = (options = {}) =>
  makeObject('glb', 'Model', 0, 0, { id: 'model', clips, size: { x: 2, y: 1, z: 0.5 }, ...options });

test('GLB animation nodes target an imported actor and preserve phase across pause, seek and resume', () => {
  const target = 'model';
  const game = setup(
    [
      node('start'),
      node('setAnimationSpeed', { target, speed: 2 }),
      node('playAnimation', { target }),
      node('key', { key: 'p' }, 'pause'),
      node('pauseAnimation', { target }),
      node('key', { key: 's' }, 'seek'),
      node('seekAnimation', { target, time: 0.75 }),
      node('key', { key: 'r' }, 'resume'),
      node('resumeAnimation', { target }),
      node('key', { key: 'x' }, 'stop'),
      node('stopAnimation', { target }),
      node('animationEnded', { target }),
      node('lose'),
    ],
    [
      ...chain('start', 'setAnimationSpeed', 'playAnimation'),
      ...chain('pause', 'pauseAnimation'),
      ...chain('seek', 'seekAnimation'),
      ...chain('resume', 'resumeAnimation'),
      ...chain('stop', 'stopAnimation'),
      ...chain('animationEnded', 'lose'),
    ],
    [model()],
  );
  const targetActor = game.objects[1];
  game.step(0.25);
  assert.equal(targetActor.animation.index, 1);
  close(targetActor.animation.time, 0.5);
  game.step(0.5, new Set(['p']));
  assert.equal(targetActor.animation.playing, false);
  close(targetActor.animation.time, 0.5);
  game.step(frame, new Set(['s']));
  close(targetActor.animation.time, 0.75);
  game.step(0.25, new Set(['r']));
  assert.equal(targetActor.animation.playing, true);
  close(targetActor.animation.time, 0.25);
  assert.equal(game.outcome, null);
  game.step(frame, new Set(['x']));
  assert.equal(targetActor.animation.index, 0);
  assert.equal(targetActor.animation.playing, false);
  close(targetActor.animation.time, 0);
});

test('one-shot GLB clips expose metadata and dispatch one completion event with the one-based index', () => {
  const actor = model({
    graph: {
      nodes: [
        node('start'),
        node('playAnimation', { index: 2, loop: false }),
        node('animationInfo', { index: 2 }),
        node('message'),
        node('setScore'),
        node('animationState'),
        node('branch'),
        node('addScore'),
        node('animationEnded'),
        node('key'),
        node('playAnimation', { index: 3 }, 'invalid'),
      ],
      links: [
        ...chain('start', 'playAnimation', 'message', 'setScore'),
        wire('animationInfo', 'name', 'message', 'message'),
        wire('animationInfo', 'duration', 'setScore', 'value'),
        ...chain('animationEnded', 'branch'),
        wire('animationState', 'ended', 'branch', 'test'),
        wire('branch', 'yes', 'addScore', 'in'),
        wire('animationEnded', 'index', 'addScore', 'value'),
        ...chain('key', 'invalid'),
      ],
    },
  });
  const game = createRuntime([actor], createGraphEngine);
  game.step(0.25);
  assert.equal(game.message, 'Wave');
  assert.equal(game.score, 0.5);
  assert.equal(game.objects[0].animation.playing, true);
  game.step(1, new Set(['space']));
  assert.equal(game.score, 2.5);
  assert.equal(game.objects[0].animation.playing, false);
  assert.equal(game.objects[0].animation.ended, true);
  close(game.objects[0].animation.time, 0.5);
  assert.equal(actor.animation, undefined);
});

test('raycasting uses imported model width, depth and height at the current scale and yaw', () => {
  const game = setup(
    [node('tick'), node('raycast', { origin: { x: 0.8, y: 0.5, z: 0 }, range: 8 }), node('setScore'), node('setVector')],
    [
      ...chain('tick', 'setScore', 'setVector'),
      wire('raycast', 'distance', 'setScore', 'value'),
      wire('raycast', 'normal', 'setVector', 'value'),
    ],
    [model({ z: 2.5 })],
  );
  game.step(frame);
  close(game.score, 2.25);
  close(game.variables.get('Vector:points').z, -1);
  game.objects[1].yaw = 90;
  game.step(frame);
  close(game.score, 8);
  game.objects[1].x = 0.8;
  game.objects[1].scale = 1.5;
  game.step(frame);
  close(game.score, 1);
  game.objects[1].y = 0.8;
  game.step(frame);
  close(game.score, 8);
});

test('GLB blueprints query material, height and map dimensions and react once per landing', () => {
  const map = createMap(24, 16);
  const point = { x: 8.5, y: 8, z: 5.5 };
  Object.assign(tileAt(map, point.x, point.z), { height: 2, material: 'lava' });
  const actor = model({
    scale: 0.4,
    graph: {
      nodes: [
        node('start'),
        node('mapSize'),
        node('setScore'),
        node('terrainAt', { point }),
        node('placeOnTerrain'),
        node('enterMaterial'),
        node('onMaterial'),
        node('branch'),
        node('message'),
        node('addScore'),
        node('terrainUnder'),
        node('key'),
        node('ground'),
      ],
      links: [
        ...chain('start', 'setScore', 'placeOnTerrain'),
        wire('mapSize', 'width', 'setScore', 'value'),
        wire('terrainAt', 'point', 'placeOnTerrain', 'point'),
        ...chain('enterMaterial', 'branch'),
        wire('onMaterial', 'value', 'branch', 'test'),
        wire('branch', 'yes', 'message', 'in'),
        wire('terrainUnder', 'material', 'message', 'message'),
        ...chain('message', 'addScore'),
        wire('terrainAt', 'height', 'addScore', 'value'),
        ...chain('key', 'ground'),
      ],
    },
  });
  const game = createRuntime([actor], createGraphEngine, map);
  game.step(0.5);
  const item = game.objects[0];
  close(item.x, 8.5);
  close(item.y, 2);
  close(item.z, 5.5);
  assert.equal(game.message, 'Lave');
  assert.equal(game.score, 26);
  item.y = 5;
  item.velocity.y = 1;
  game.step(0.1);
  assert.equal(game.score, 26);
  game.step(0.1, new Set(['space']));
  close(item.y, 2);
  close(item.velocity.y, 0);
  assert.equal(game.score, 28);
});

test('moving and turning an imported object respects custom map extents and its entire footprint', () => {
  const map = createMap(32, 24);
  tileAt(map, 13.5, 6.5).height = 2.5;
  const actor = model({
    graph: {
      nodes: [
        node('start'),
        node('setPosition', { position: { x: 12.5, y: 0, z: 6.5 } }),
        node('key'),
        node('setRotation', { angles: { x: 0, y: 90, z: 0 } }),
        node('move', { delta: { x: 0, y: -3, z: 0 } }),
        node('key', { key: 'p' }, 'placeKey'),
        node('place', { position: { x: 50, y: 0, z: -50 } }),
        node('setScale', { scale: 2 }),
      ],
      links: [
        ...chain('start', 'setPosition'),
        ...chain('key', 'setRotation', 'move'),
        ...chain('placeKey', 'place', 'setScale'),
      ],
    },
  });
  const game = createRuntime([actor], createGraphEngine, map);
  const item = game.objects[0];
  game.step(frame);
  close(item.x, 12.5);
  close(item.y, 2.5);
  game.step(frame, new Set(['space']));
  close(item.y, 0);
  game.step(frame, new Set(['p']));
  close(item.x, 15.5);
  close(item.z, -10);
});
