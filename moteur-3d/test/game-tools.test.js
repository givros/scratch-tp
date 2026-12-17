import test from 'node:test';
import assert from 'node:assert/strict';
import { makeObject, footprintsOverlap } from '../src/catalog.js';
import { createRuntime } from '../src/runtime.js';
import { numbers, validateScript } from '../src/blocks.js';
import { studioBlock as b } from '../src/studio-blocks.js';
import { paintOwner, stamp } from '../src/paint.js';
import { paintProject, paintScript } from '../src/paint-project.js';
import { createMap, supportHeight } from '../src/terrain.js';
import { readProject } from '../src/project.js';
import { findBlock } from '../src/player.js';

const asset = {
  id: 'a'.repeat(64),
  bytes: 623632,
  size: { x: 1.1386, y: 2, z: 0.8323 },
  name: 'Nova',
  clips: ['Idle', 'Walk', 'Run', 'Jump'].map((name) => ({ name, duration: 1 })),
};
const dt = 1 / 60;
function stack(...blocks) {
  return blocks.reduceRight((next, head) => (next ? { ...head, next: { block: next } } : head), null);
}
function experiment(...stacks) {
  const script = { blocks: { languageVersion: 0, blocks: stacks } };
  validateScript(script);
  return createRuntime([makeObject('robot', 'Nova', 0, 0, { script, player: true })]);
}
const green = (...actions) => stack({ type: 'event_whenflagclicked' }, ...actions);
test('a paint stamp changes ownership exactly once per pixel and clips at the edges', () => {
  const game = { map: createMap(96, 96) };
  const edge = { x: 47.9, z: -47.9 };
  stamp(game, 'blue', edge, 2);
  const p = game.paint;
  assert.ok(p.width <= 1024 && p.height <= 1024);
  const size = p.counts[1];
  assert.ok(size > 20);
  stamp(game, 'blue', edge, 2);
  assert.equal(p.version, 1);
  stamp(game, 'pink', edge, 2);
  assert.equal(p.counts[2], size);
  assert.equal(p.counts[1], 0);
  assert.equal(
    p.counts.reduce((sum, n) => sum + n, 0),
    p.owners.length,
  );
  assert.equal(paintOwner(p, edge), 2);
  assert.equal(paintOwner(p, { x: 48, z: -47.9 }), 0);
  assert.equal(paintOwner(p, { x: -47.9, z: 47.9 }), 0);
  assert.equal(p.pixels.filter((v, i) => i % 4 === 3 && v === 255).length, size);
});

test('the editable paint arena ends on coverage for both idle and active players', () => {
  const project = readProject(JSON.stringify(paintProject(asset)));
  const game = createRuntime(project.objects, undefined, project.map);
  const idle = createRuntime(project.objects, undefined, project.map);
  game.pointer = { down: true };
  const hero = game.objects[0];
  for (let i = 0; i <= 45 * 60; i++) {
    const t = i / 60;
    game.pointer.point = { x: hero.x + 5 * Math.sin(t * 5), z: hero.z + 5 * Math.cos(t * 5) };
    const direction = ['z', 'q', 's', 'd'][Math.floor(t / 3) % 4];
    game.step(dt, new Set([direction, 'f', ...(i % 59 === 0 ? ['space'] : [])]), Math.PI);
    idle.step(dt);
  }
  assert.equal(game.outcome, 'win');
  assert.equal(idle.outcome, 'lose');
  assert.ok(game.hud.one.value > game.hud.three.value);
  assert.equal(game.hud.two.value, 0);
  assert.equal(game.camera.mode, 'thirdPerson');
  assert.equal(hero.player, true);
  assert.equal(project.objects[0].z, -7);
  const controls = paintScript(project.objects[0]);
  validateScript(controls);
  assert.ok(findBlock(controls, 'studio_paintPointer'));
  assert.ok(!findBlock(controls, 'studio_startClock'));
});

test('a quick click is visible for one tick and the brush clamps to its reach', () => {
  const game = experiment(
    stack(b('clicked'), b('increment')),
    stack(b('tick'), b('paintPointer', { range: 2, radius: 0.4 })),
  );
  game.pointer = { pressed: true, down: false, point: { x: 5, y: 0, z: 0 } };
  game.step(5 * dt);
  assert.equal(game.variables.get('Number:points'), 1);
  assert.equal(paintOwner(game.paint, { x: 2, z: 0 }), 1);
  assert.equal(paintOwner(game.paint, { x: 5, z: 0 }), 0);
});

test('a clone inherits attributes, accepts object reporters and can delete itself without changing its source', () => {
  const game = experiment(
    green(
      b('setStat', { name: 'vie', value: 8 }),
      b('cloneAt', { point: { x: 2, y: 0, z: 1 } }),
      b('setColor', { target: b('newestClone'), color: '#00ff00' }),
    ),
    stack(
      b('whenClone'),
      b('addStat', { name: 'vie', value: -1 }),
      b('increment'),
      numbers('control_wait', { DURATION: 0.1 }),
      b('removeClone'),
      b('lose'),
    ),
    stack(b('tick'), b('displayValue', { value: b('cloneCount', { kind: 'robot' }) })),
  );
  game.step(dt);
  const [hero, copy] = game.objects;
  assert.equal(copy.x, 2);
  assert.equal(copy.player, undefined);
  assert.equal(copy.color, '#00ff00');
  assert.equal(game.variables.size, 0);
  game.step(dt);
  assert.equal(hero.stats.get('vie'), 8);
  assert.equal(copy.stats.get('vie'), 7);
  assert.equal(game.hud.one.value, 1);
  game.step(0.13);
  assert.equal(game.objects.length, 1);
  assert.equal(game.hud.one.value, 0);
  assert.equal(game.variables.get('Number:points'), 1);
  assert.equal(game.outcome, null);
});
test('recursive spawning is bounded and clones do not duplicate the player role', () => {
  const game = experiment(green(b('cloneHere')), stack(b('whenClone'), b('cloneHere'), b('cloneHere')));
  game.step(0.5);
  assert.equal(game.objects.length, 101);
  assert.equal(game.objects.filter((o) => o.player).length, 1);
});

test('the HUD and countdown honor changes and fire once per deadline', () => {
  const game = experiment(
    green(
      b('startClock', { seconds: 1 }),
      b('adjustClock', { seconds: 0.5 }),
      b('displayBar', { value: 7, max: 4 }),
      b('displayText', { slot: 'two', value: 'Go' }),
    ),
    stack(b('clockEnded'), b('hideSlot', { slot: 'two' }), b('increment')),
  );
  game.step(1);
  assert.equal(game.hud.one.ratio, 1);
  assert.equal(game.hud.two.value, 'Go');
  game.step(1);
  assert.equal(game.variables.get('Number:points'), 1);
  assert.equal(game.hud.two, undefined);
});

test('one-based lists keep numeric, vector and object values across Scratch stacks', () => {
  const point = { x: 1, y: 0, z: 2 };
  const game = experiment(
    green(
      b('appendNumber', { item: 4 }),
      b('appendVector', { item: point }),
      b('appendObject'),
      b('replaceNumber', { index: 1, item: 5 }),
      b('setScore', { value: b('listRead', { index: 1, output: 'Number' }) }),
      b('place', {
        target: b('listRead', { index: 3, output: 'Object' }),
        position: b('listRead', { index: 2, output: 'Vector' }),
      }),
      b('listDelete', { index: 2 }),
      b('displayValue', { value: b('listLength') }),
      b('listClear'),
    ),
  );
  game.step(dt);
  assert.equal(game.score, 5);
  assert.equal(game.objects[0].z, 2);
  assert.equal(game.hud.one.value, 2);
  assert.equal(game.lists.size, 0);
});

test('sound blocks trigger from the native script and clamp parameters', () => {
  const game = experiment(
    green(
      b('setVolume', { volume: 200 }),
      b('soundEffect', { effect: 'coin' }),
      b('playTone', { frequency: -40, duration: 500 }),
      b('stopSounds'),
    ),
  );
  const calls = [];
  game.audio = {
    volume: (v) => calls.push(v),
    play: (wave, notes) => calls.push([wave, notes]),
    stop: () => calls.push('stop'),
  };
  game.step(dt);
  assert.equal(calls[0], 1);
  assert.equal(calls[1][1].length, 2);
  assert.deepEqual(calls[2], ['sine', [[0, 40, 40, 5]]]);
  assert.equal(calls[3], 'stop');
});

test('the arena starts with separated objects on level supports', () => {
  const { objects, map } = paintProject(asset);
  for (const [index, o] of objects.entries()) {
    assert.equal(o.y, supportHeight(map, o, true), o.name);
    for (const other of objects.slice(0, index)) assert.ok(!footprintsOverlap(o, other), o.name + ' / ' + other.name);
  }
});

test('the last coin reaches a live score counter even if victory stops the next refresh', () => {
  const counter = (slot) => b('displayValue', { slot, value: { type: 'game_score' } });
  const game = experiment(
    green(counter('one')),
    stack(b('playerTick'), counter('two'), counter('three')),
    stack(
      b('tick'),
      numbers('game_scoreadd', { VALUE: 1 }),
      b('displayValue', { slot: 'three', value: 42 }),
    ),
    stack(b('scoreChanged'), { type: 'game_end', fields: { RESULT: 'win' } }),
  );
  game.step(dt);
  assert.equal(game.outcome, 'win');
  assert.equal(game.hud.one.value, 0);
  assert.equal(game.hud.two.value, 1);
  assert.equal(game.hud.three.value, 42);
});
