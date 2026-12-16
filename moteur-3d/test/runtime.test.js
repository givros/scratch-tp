import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, BOUNDS, constrain, footprintExtents, overlapsTile, specFor } from '../src/catalog.js';
import { createRuntime } from '../src/runtime.js';
import { createMap, tileAt } from '../src/terrain.js';

const frame = 1 / 60;
const close = (actual, expected, tolerance = 0.00001) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≈ ${expected}`);
const block = (type, inputs = {}, fields = {}) => ({
  type,
  fields,
  inputs: Object.fromEntries(
    Object.entries(inputs).map(([name, value]) => [
      name,
      typeof value === 'number' ? { shadow: { type: 'math_number', fields: { NUM: String(value) } } } : { block: value },
    ]),
  ),
});
const stack = (...blocks) =>
  blocks.reduceRight((next, statement) => (next ? { ...statement, next: { block: next } } : statement));
const flag = (...body) => stack(block('event_whenflagclicked'), ...body);
const key = (name, ...body) => stack(block('event_whenkeypressed', {}, { KEY_OPTION: name }), ...body);
const forever = (...body) => block('control_forever', { SUBSTACK: stack(...body) });
const drive = (speed, mode = 'arrows') => block('game_drive', { SPEED: speed }, { KEYS: mode });
const wait = (seconds) => block('control_wait', { DURATION: seconds });
const add = (count) => block('game_scoreadd', { VALUE: count });
const jump = (height) => block('game_jump', { HEIGHT: height });
const change = (axis, amount) => block('game_change', { VALUE: amount }, { AXIS: axis });
const end = (result) => block('game_end', {}, { RESULT: result });
const object = (kind, properties = {}, ...hats) => ({
  kind,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  scale: 1,
  visible: true,
  solid: false,
  script: { blocks: { blocks: hats } },
  ...properties,
});
const robot = (...hats) => object('robot', {}, ...hats);

test('normalized camera-relative drive is independent of render rate and preserves the source', () => {
  const source = robot(flag(forever(drive(3))));
  for (const fps of [15, 60, 144]) {
    const game = createRuntime([source]);
    const keys = new Set(['up arrow', 'right arrow']);
    for (let i = 0; i < fps; i++) game.step(1 / fps, keys, Math.PI / 2);
    const [player] = game.objects;
    close(player.x, -3 / Math.SQRT2);
    close(player.z, -3 / Math.SQRT2);
    close(player.yaw, 225);
    assert.ok(player.moving);
    assert.equal(game.elapsed, 1);
    game.step(frame);
    assert.ok(!player.moving);
  }
  assert.equal(source.x, 0);
  assert.equal(source.z, 0);
});

test('native key sensing, concurrent hats and key press edges work with a mutable Set', () => {
  const held = block('sensing_keypressed', {
    KEY_OPTION: block('sensing_keyoptions', {}, { KEY_OPTION: 'z' }),
  });
  const game = createRuntime([
    robot(
      key('z', add(3)),
      key('any', add(1)),
      flag(block('control_wait_until', { CONDITION: held }), add(10)),
      flag(forever(drive(2, 'zqsd'))),
    ),
  ]);
  const keys = new Set();
  game.step(frame, keys);
  assert.equal(game.score, 0);
  keys.add('z');
  game.step(0.5, keys);
  assert.equal(game.score, 14);
  close(game.objects[0].z, -1);
  keys.clear();
  game.step(frame, keys);
  keys.add('z');
  game.step(frame, keys);
  assert.equal(game.score, 18);
});

test('waits and repeats run concurrently with an empty forever loop without blocking', () => {
  const game = createRuntime([
    robot(
      flag(block('control_forever')),
      flag(block('control_repeat', { TIMES: 3, SUBSTACK: stack(wait(0.1), add(1)) })),
      flag(wait(0.25), add(10)),
    ),
  ]);
  game.step(0.24);
  assert.equal(game.score, 2);
  game.step(0.05);
  assert.equal(game.score, 12);
  game.step(0.05);
  assert.equal(game.score, 13);
});

test('touching, collecting and counting ignore hidden and elevated objects, win freezes the game', () => {
  const kind = { KIND: 'crystal' };
  const last = block('operator_equals', { OPERAND1: block('game_left', {}, kind), OPERAND2: 0 });
  const source = [
    robot(
      flag(
        forever(
          block('control_if', {
            CONDITION: block('game_touch', {}, kind),
            SUBSTACK: block('game_collect', {}, kind),
          }),
          block('control_if', { CONDITION: last, SUBSTACK: stack(end('win'), add(100)) }),
        ),
      ),
    ),
    object('crystal'),
    object('crystal', { x: 0.1 }),
    object('crystal', { visible: false }),
    object('crystal', { y: 8 }, flag(wait(0.1), change('y', -8))),
  ];
  const game = createRuntime(source);
  game.step(0.1);
  assert.equal(game.score, 2);
  assert.equal(game.outcome, null);
  game.step(0.1);
  assert.equal(game.outcome, 'win');
  assert.equal(game.score, 3);
  assert.equal(source[1].visible, true);
  const elapsed = game.elapsed;
  game.step(1);
  assert.equal(game.elapsed, elapsed);
});

test('a long move stops against a rotated box and the contact sensor still fires', () => {
  const crate = object('crate', { z: 2, solid: true, yaw: 45 });
  const game = createRuntime([
    robot(
      flag(
        block('game_move', { STEPS: 20 }),
        block('control_if', {
          CONDITION: block('game_touch', {}, { KIND: 'crate' }),
          SUBSTACK: end('lose'),
        }),
      ),
    ),
    crate,
  ]);
  game.step(frame);
  close(game.objects[0].z, 2 - KINDS.crate.radius * Math.SQRT2 - KINDS.robot.radius, 0.001);
  assert.equal(game.outcome, 'lose');
});

test('jump clears a solid platform, lands on its top, then falls after walking off', () => {
  const platform = object('platform', { z: 2, solid: true });
  const game = createRuntime([
    robot(
      key('space', jump(2)),
      flag(forever(drive(4))),
      flag(
        block('control_wait_until', { CONDITION: block('operator_not', { OPERAND: block('game_ground') }) }),
        block('control_wait_until', { CONDITION: block('game_ground') }),
        add(1),
      ),
    ),
    platform,
  ]);
  const [player] = game.objects;
  game.step(0.25, new Set(['space', 'down arrow']));
  assert.ok(player.airborne);
  game.step(0.25, new Set(['down arrow']));
  game.step(0.5);
  assert.equal(game.score, 1);
  close(player.y, KINDS.platform.height);
  assert.ok(!player.airborne);
  game.step(1, new Set(['left arrow']));
  game.step(0.5);
  close(player.y, 0);
  assert.ok(!player.airborne);
});

test('arithmetic, repeat until, transforms, visibility and world bounds compose', () => {
  const position = block('game_axis', {}, { AXIS: 'x' });
  const stop = block('operator_gt', { OPERAND1: position, OPERAND2: 1.5 });
  const game = createRuntime([
    robot(
      flag(
        block('control_repeat_until', { CONDITION: stop, SUBSTACK: change('x', 1) }),
        block('game_scoreset', { VALUE: block('operator_multiply', { NUM1: position, NUM2: 3 }) }),
        block('looks_hide'),
        block('game_goto', { X: 0, Y: 0, Z: -100 }),
        block('game_face', { ANGLE: 60 }),
        block('game_turn', { ANGLE: 30 }),
        block('game_setsize', { SIZE: 150 }),
        block('game_move', { STEPS: 100 }),
        wait(0.5),
        block('looks_show'),
      ),
    ),
  ]);
  game.step(0.2);
  const [player] = game.objects;
  assert.equal(game.score, 6);
  assert.equal(player.visible, false);
  assert.equal(player.yaw, 90);
  assert.equal(player.scale, 1.5);
  close(player.x, BOUNDS.x - KINDS.robot.radius * 1.5);
  close(player.z, -BOUNDS.z + KINDS.robot.radius * 1.5);
  game.step(0.5);
  assert.equal(player.visible, true);
});

test('a short key tap between simulation steps fires the key hat once', () => {
  const game = createRuntime([robot(key('space', add(1)))]);
  game.step(frame / 2, new Set(['space']));
  game.step(frame / 2);
  game.step(0.1);
  assert.equal(game.score, 1);
});

test('Scratch and graphs share one world, with independent initial state per run', () => {
  const graph = { nodes: [], links: [] };
  const source = object('robot', { pitch: 25, graph }, flag(add(5)));
  const ticks = [];
  let starts = 0;
  const game = createRuntime([source], (world) => {
    starts++;
    const [actor] = world.objects;
    assert.deepEqual(actor.graph, graph);
    assert.equal(actor.gravity, true);
    assert.equal(actor.pitch, 25);
    assert.equal(actor.roll, 0);
    assert.deepEqual(actor.velocity, { x: 0, y: 0, z: 0 });
    return ({ keys, pressed, cameraYaw, dt, tick }) => {
      ticks.push([tick, dt, cameraYaw, keys.has('up arrow'), pressed.has('up arrow')]);
      world.variables.set('points', world.score);
      world.api.drive(actor, 'arrows', 3);
      world.camera.mode = 'follow';
      world.light.intensity = 0.5;
      world.message = 'Go';
      actor.roll = tick + 10;
    };
  });
  game.step(2 * frame, new Set(['up arrow']), Math.PI / 2);
  assert.deepEqual(ticks, [
    [0, frame, Math.PI / 2, true, true],
    [1, frame, Math.PI / 2, true, false],
  ]);
  assert.equal(starts, 1);
  assert.equal(game.variables.get('points'), 5);
  close(game.objects[0].x, -0.1);
  assert.equal(game.objects[0].roll, 11);
  const next = createRuntime([source]);
  assert.equal(next.variables.size, 0);
  assert.deepEqual(next.camera, { mode: 'free', target: null, yaw: null, pitch: null, zoom: null });
  assert.deepEqual(next.light, { intensity: 1, color: '#fff1df', sky: '#61bafa' });
  assert.equal(next.message, '');
  assert.equal(next.objects[0].roll, 0);
});

test('impulses move an actor in 3D without gravity, then gravity returns it to the floor', () => {
  const game = createRuntime([object('robot', { gravity: false })], (world) => ({ tick }) => {
    const [actor] = world.objects;
    if (tick === 0) Object.assign(actor.velocity, { x: 2, y: 3, z: -1 });
    if (tick === 30) world.api.setGravity(actor, true);
  });
  const [player] = game.objects;
  game.step(0.5);
  close(player.x, 1);
  close(player.y, 1.5);
  close(player.z, -0.5);
  assert.equal(player.velocity.y, 3);
  assert.equal(game.api.grounded(player), false);
  game.step(1);
  assert.equal(player.y, 0);
  assert.equal(player.velocity.y, 0);
  assert.equal(player.gravity, true);
  assert.equal(game.api.grounded(player), true);
  assert.equal(game.api.jump(player, 1), true);
  assert.equal(game.api.jump(player, 1), false);
});

test('graph velocity respects solid faces, boundaries and landing on a platform', () => {
  const game = createRuntime([
    object('cube', { y: 3, gravity: true, velocity: { y: -8 } }),
    object('platform', { solid: true }),
    object('robot', { x: -3, velocity: { x: 8, z: 0.5 } }),
  ]);
  const [cube, platform, player] = game.objects;
  game.step(0.5);
  close(cube.y, KINDS.platform.height);
  assert.equal(cube.velocity.y, 0);
  assert.equal(game.api.touching(player, platform), true);
  assert.equal(player.velocity.x, 0);
  close(player.z, 0.25);
  player.velocity.z = 100;
  game.step(0.2);
  close(player.z, BOUNDS.z - KINDS.robot.radius);
  assert.equal(player.velocity.z, 0);
});

test('clock changes during a tick affect the rest of the same frame and preserve fractional ticks', () => {
  const game = createRuntime([robot()], (world) => ({ tick }) => {
    if (tick === 0) world.timeScale = 0.5;
  });
  game.step(4 * frame);
  close(game.elapsed, 2 * frame);
  game.timeScale = 0;
  game.step(1);
  close(game.elapsed, 2 * frame);
  game.timeScale = 2;
  game.step(frame / 4);
  close(game.elapsed, 3 * frame);
});

const model = (props) => object('glb', { size: { x: 3, y: 0.8, z: 0.4 }, solid: true, ...props });

test('GLB dimensions define independent projected extents, tile support and world limits', () => {
  const shape = model({ x: 100, z: -100, yaw: 90, scale: 2 });
  const spec = specFor(shape);
  close(spec.halfX, 1.5);
  close(spec.halfZ, 0.2);
  close(spec.height, 0.8);
  close(spec.radius, 1.5);
  close(footprintExtents(shape).x, 0.4);
  close(footprintExtents(shape).z, 3);
  constrain(shape, { x: 15, z: 10 });
  close(shape.x, 14.6);
  close(shape.z, -7);
  const diagonal = model({ yaw: 45 });
  assert.equal(overlapsTile(diagonal, 1, -1), true);
  assert.equal(overlapsTile(diagonal, 1, 1), false);
  assert.equal(overlapsTile(robot(), 0.9, 0.9), false);
  assert.equal(overlapsTile(robot(), 0.7, 0.7), true);
});

test('round characters hit narrow imported faces and land at the scaled model height', () => {
  const game = createRuntime([object('robot', { z: -3 }), object('ball', { y: 5 }), model({ scale: 1.5 })]);
  const [player, ball, platform] = game.objects;
  game.api.move(player, 0, 6);
  close(player.z, -0.3 - KINDS.robot.radius, 0.001);
  assert.ok(game.api.touching(player, platform, 'glb'));
  game.step(1);
  close(ball.y, 1.2);
  assert.ok(game.api.grounded(ball));
});

test('rotated, narrow GLB boxes use both local separating axes', () => {
  const game = createRuntime([model({ yaw: 45 }), model({ yaw: 45, x: 0.4, z: 0.4 })]);
  const [a, b] = game.objects;
  assert.equal(game.api.touching(a, b), false);
  assert.equal(game.api.touching(b, a), false);
  b.yaw = -45;
  assert.equal(game.api.touching(a, b), true);
  b.z = 3;
  assert.equal(game.api.touching(a, b), false);
  const moving = createRuntime([model({ z: -3, yaw: 90 }), model({})]);
  moving.api.move(moving.objects[0], 0, 7);
  close(moving.objects[0].z, -1.7, 0.001);
});

test('terrain steps admit half-unit climbs, block cliffs and allow jumps and falls', () => {
  const map = createMap(20, 12);
  for (const [x, height] of [0.5, 1, 1.5, 3, 3].entries()) tileAt(map, x + 0.5, 0.5).height = height;
  const game = createRuntime([object('robot', { x: -1.5, z: 0.5 })], null, map);
  const [player] = game.objects;
  game.api.move(player, 10, 0);
  close(player.x, 3 - KINDS.robot.radius, 0.001);
  close(player.y, 1.5);
  assert.ok(game.api.grounded(player));
  assert.ok(game.api.jump(player, 1.2));
  game.step(0.35);
  game.api.move(player, 1, 0);
  close(player.x, 3 - KINDS.robot.radius, 0.001);
  game.step(0.5);
  assert.ok(game.api.jump(player, 2));
  game.step(0.35);
  game.api.move(player, 1, 0);
  game.step(0.5);
  close(player.x, 4 - KINDS.robot.radius, 0.001);
  close(player.y, 3);
  assert.ok(game.api.grounded(player));
  game.api.move(player, 0, 2);
  game.step(frame);
  assert.ok(player.airborne);
  assert.ok(player.y > 0 && player.y < 3);
  game.step(0.6);
  close(player.y, 0);
  assert.ok(game.api.grounded(player));
});

test('custom map bounds and floor constrain both Scratch and graph transforms', () => {
  const map = createMap(30, 8);
  tileAt(map, 10.5, -2.5).height = 4;
  const actor = object('crystal', {}, flag(block('game_goto', { X: 10.5, Y: 0, Z: -2.5 }), change('y', -3)));
  const game = createRuntime(
    [actor],
    (world) =>
      ({ tick }) => {
        if (tick !== 1) return;
        assert.equal(world.map.width, 30);
        const [item] = world.objects;
        Object.assign(item, { x: -20, y: -4, z: 8 });
        world.api.constrain(item);
      },
    map,
  );
  const [item] = game.objects;
  game.step(frame);
  close(item.x, 10.5);
  close(item.y, 4);
  game.step(frame);
  close(item.x, -15 + KINDS.crystal.radius);
  close(item.z, 4 - KINDS.crystal.radius);
  close(item.y, 0);
});

test('starting poses, rotation and scaling respect terrain under the entire GLB footprint', () => {
  const map = createMap(10, 10);
  tileAt(map, 0.5, 1.5).height = 2;
  tileAt(map, 0.5, 2.5).height = 4;
  const source = model({ x: 0.5, z: 0.5 });
  const game = createRuntime([source], null, map);
  const [actor] = game.objects;
  close(actor.y, 0);
  actor.yaw = 90;
  game.api.constrain(actor);
  close(actor.y, 2);
  actor.scale = 1.5;
  game.api.constrain(actor);
  close(actor.y, 4);
  const resumed = createRuntime([{ ...source, yaw: 90, scale: 1.5 }], null, map);
  close(resumed.objects[0].y, 4);
  assert.ok(resumed.api.grounded(resumed.objects[0]));
});
