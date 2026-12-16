import test from 'node:test';
import assert from 'node:assert/strict';
import { validateScript } from '../src/blocks.js';
import { makeObject } from '../src/catalog.js';
import { createGraphEngine } from '../src/graph-runtime.js';
import { BEHAVIORS, NODES } from '../src/nodes.js';
import { createRuntime } from '../src/runtime.js';
import { studioBlock as node, studioGroups } from '../src/studio-blocks.js';

const dt = 1 / 60;
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + ' ≈ ' + y);
const stack = (...blocks) => blocks.reduceRight((next, b) => (next ? { ...b, next: { block: next } } : b));
const script = (...blocks) => {
  const state = { blocks: { languageVersion: 0, blocks } };
  validateScript(state);
  return state;
};
const native = (type, inputs = {}, fields = {}) => ({ type, fields, inputs });
const flag = (...blocks) => stack(native('event_whenflagclicked'), ...blocks);
const number = (n) => ({ shadow: native('math_number', {}, { NUM: String(n) }) });
const text = (s) => ({ shadow: native('text', {}, { TEXT: s }) });
const condition = (test, ...blocks) => native('control_if', { CONDITION: test, SUBSTACK: { block: stack(...blocks) } });

test('all Scratch reporters can write each selected output into the corresponding variable type', () => {
  const suffix = {
    number: 'Number',
    vector: 'Vector',
    text: 'Text',
    color: 'Text',
    boolean: 'Boolean',
    object: 'Object',
  };
  for (const key of Object.values(studioGroups).flat()) {
    if (BEHAVIORS[key].mode !== 'pure') continue;
    for (const [output, { type }] of Object.entries(NODES[key].outputs)) {
      const value = node(key, { output });
      const name = key + '.' + output;
      const setter = node('set' + suffix[type], { name, value });
      const actor = makeObject('robot', 'Nova', 0, 0, { script: script(flag(setter)) });
      const game = createRuntime([actor]);
      game.step(dt);
      assert.ok(game.variables.has(suffix[type] + ':' + name), name);
      const result = game.variables.get(suffix[type] + ':' + name);
      if (type === 'vector') assert.ok([result.x, result.y, result.z].every(Number.isFinite), name);
      else if (type === 'object') assert.ok(result === null || result === game.objects[0], name);
      else assert.equal(typeof result, suffix[type] === 'Text' ? 'string' : type, name);
    }
  }
});

test('native flag, forever and guarded key scripts run the player exactly once per step', () => {
  const avatar = makeObject('glb', 'Pilot', 0, 0, {
    player: true,
    gravity: true,
    clips: ['Idle', 'Walk', 'Run', 'Jump'].map((name) => ({ name, duration: 1 })),
    script: script(
      flag(
        node('thirdPerson'),
        native('control_forever', {
          SUBSTACK: {
            block: stack(
              node('playerMove', { walk: 2.2, run: 5, keys: 'zqsd', sprint: 'shift' }),
              node('locomotion', { idle: 1, walk: 2, run: 3, jump: 4 }),
            ),
          },
        }),
      ),
      stack(
        native('event_whenkeypressed', {}, { KEY_OPTION: 'space' }),
        condition({ block: node('isPlayer') }, native('game_jump', { HEIGHT: number(1.8) })),
      ),
    ),
  });
  const game = createRuntime([avatar]);
  const actor = game.objects[0];
  game.step(0.25, new Set(['d']));
  close(actor.x, 0.55);
  assert.equal(actor.animation.index, 2);
  close(actor.animation.time, 0.25);
  assert.equal(game.camera.target, avatar.id);
  game.step(0.1, new Set(['right arrow', 'shift']));
  close(actor.x, 1.05);
  assert.equal(actor.animation.index, 3);
  game.step(dt, new Set(['space']));
  assert.equal(actor.animation.index, 4);
  assert.ok(actor.airborne);
  game.step(1, new Set(['space']));
  assert.equal(actor.animation.index, 1);
  assert.equal(actor.airborne, false);
  delete avatar.player;
  const inactive = createRuntime([avatar]);
  inactive.step(0.2, new Set(['space', 'd']));
  close(inactive.objects[0].x, 0);
  close(inactive.objects[0].y, 0);
});

test('native text, nested vectors, object selectors and data outputs work across blocks', () => {
  const cube = makeObject('cube', 'Pavé', 2, 0);
  const target = cube.id;
  const point = { x: 1, y: 2, z: 3 };
  const first = node('nearest', { kind: 'cube', output: 'object' });
  const selected = node('position', { target });
  const gravity = node('gravity');
  delete gravity.inputs.enabled;
  const match = {
    block: native('operator_equals', { OPERAND1: { block: node('name', { target }) }, OPERAND2: text('pavé') }),
  };
  const source = makeObject('robot', 'Nova', -2, 0, {
    script: script(
      flag(
        node('place', { target: first, position: point }),
        node('setColor', { target, color: '#33aaff' }),
        node('solid', { target, enabled: false }),
        gravity,
        node('setScore', { value: node('split', { vector: selected, output: 'z' }) }),
        condition(
          match,
          node('message', { message: node('join', { a: 'Objet ', b: node('name', { target: first }) }) }),
        ),
      ),
    ),
  });
  const game = createRuntime([source, cube], createGraphEngine);
  game.step(dt);
  assert.equal(game.score, 3);
  assert.equal(game.message, 'Objet Pavé');
  assert.equal(game.objects[0].gravity, false);
  assert.equal(game.objects[1].solid, false);
  assert.equal(game.objects[1].color, '#33aaff');
  close(game.objects[1].y, 2);
});

test('contact events count simultaneous arrivals and keep separate state per actor', () => {
  const shared = script(
    stack(node('contact', { kind: 'crystal' }), node('addScore')),
    stack(node('exit', { kind: 'crystal' }), node('addScore', { value: -1 })),
  );
  const game = createRuntime([
    makeObject('robot', 'A', 0, 0, { script: shared }),
    makeObject('robot', 'B', 0, 0, { script: shared }),
    makeObject('crystal', 'C'),
    makeObject('crystal', 'D'),
  ]);
  game.step(0.1);
  assert.equal(game.score, 4);
  game.objects[2].x = 5;
  game.step(0.1);
  assert.equal(game.score, 2);
  game.objects[2].x = 0;
  game.step(0.1);
  assert.equal(game.score, 4);
});

test('completed clip events, looping clips, key release and native waits share a clock', () => {
  const avatar = makeObject('glb', 'Pilot', 0, 0, {
    clips: [
      { name: 'Walk', duration: 0.25 },
      { name: 'Idle', duration: 1 },
    ],
    script: script(
      flag(node('playAnimation', { index: 1, loop: false })),
      stack(node('animationEnded'), node('addScore'), node('playAnimation', { index: 2, loop: true })),
      stack(
        node('released', { key: 'shift' }),
        native('control_wait', { DURATION: number(0.1) }),
        node('addScore', { value: 2 }),
      ),
    ),
  });
  const game = createRuntime([avatar], createGraphEngine);
  game.step(0.25, new Set(['shift']));
  assert.ok(game.objects[0].animation.ended);
  game.step(dt);
  assert.equal(game.score, 1);
  assert.equal(game.objects[0].animation.index, 2);
  game.step(0.1);
  assert.equal(game.score, 3);
  game.step(1);
  assert.equal(game.score, 3);
  close(game.objects[0].animation.time, dt + 0.1);
});

test('an extension hat tracks contacts and triggers a terminal action inside a native condition', () => {
  const robot = makeObject('robot', 'Nova', 0, 0, {
    script: script(
      stack(
        node('contact', { kind: 'crystal' }),
        node('collect', { points: 2, kind: 'crystal' }),
        condition(
          {
            block: native('operator_equals', {
              OPERAND1: { block: node('count', { kind: 'crystal' }) },
              OPERAND2: number(0),
            }),
          },
          node('win'),
        ),
      ),
    ),
  });
  const game = createRuntime([robot, makeObject('crystal', 'A'), makeObject('crystal', 'B', 3, 2)]);
  game.step(0.25);
  assert.equal(game.score, 2);
  assert.equal(game.outcome, null);
  Object.assign(game.objects[2], { x: 0, z: 0 });
  game.step(0.25);
  assert.equal(game.score, 4);
  assert.equal(game.outcome, 'win');
});

test('legacy programs and native stacks exchange next-tick signals without duplicate dispatch', () => {
  const actor = makeObject('robot', 'Nova', 0, 0, {
    script: script(
      flag(node('send', { signal: 'go' })),
      stack(node('receive', { signal: 'done' }), node('addScore', { value: 3 })),
    ),
    graph: {
      nodes: [
        { id: 'a', type: 'receive', x: 0, y: 0, values: { signal: 'go' } },
        { id: 'b', type: 'addScore', x: 0, y: 100 },
        { id: 'c', type: 'send', x: 0, y: 200, values: { signal: 'done' } },
      ],
      links: [
        { from: 'a', out: 'out', to: 'b', in: 'in' },
        { from: 'b', out: 'out', to: 'c', in: 'in' },
      ],
    },
  });
  const game = createRuntime([actor], createGraphEngine);
  game.step(dt);
  assert.equal(game.score, 0);
  game.step(dt);
  assert.equal(game.score, 1);
  game.step(0.25);
  assert.equal(game.score, 4);
});
