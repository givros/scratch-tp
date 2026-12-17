import test from 'node:test';
import assert from 'node:assert/strict';
import { makeObject } from '../src/catalog.js';
import { readProject } from '../src/project.js';
import { createRuntime } from '../src/runtime.js';
import { createStepper } from '../src/debug-step.js';
import { stack, condition } from '../src/lessons/code-steps.js';
import { studioBlock as b } from '../src/studio-blocks.js';
import { numbers, validateScript } from '../src/blocks.js';

const tick = 1 / 60;
const points = { name: 'Points', args: [{ name: 'bonus', kind: 'n', id: 'arg1' }] };
const linked = (block) => ({ block });
const define = (extraState, ...body) => stack({ type: 'procedures_definition', extraState }, ...body);
const call = (info, inputs = {}) => ({
  type: 'procedures_call',
  extraState: { name: info.name, args: info.args.map(({ kind, id }) => ({ kind, id })) },
  inputs,
});
const count = (n) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
const score = (value) => ({ type: 'game_scoreadd', inputs: { VALUE: value } });
const parameter = (name = 'bonus', bool = false) => ({
  type: bool ? 'argument_reporter_boolean' : 'argument_reporter_string_number',
  fields: { VALUE: name },
});
const flag = (...body) => stack({ type: 'event_whenflagclicked' }, ...body);
function actor(...scripts) {
  const script = JSON.parse(JSON.stringify({ blocks: { blocks: scripts } }));
  validateScript(script);
  return { id: crypto.randomUUID(), kind: 'robot', x: 0, y: 0, z: 0, yaw: 0, scale: 1, visible: true, script };
}
test('custom blocks bind all argument types in Scratch and Studio expressions, and return to their caller', () => {
  const info = {
    name: 'Récompense',
    args: [...points.args, { name: 'message', id: 'arg2', kind: 's' }, { name: 'gagné', id: 'arg3', kind: 'b' }],
  };
  const game = createRuntime([
    actor(
      define(
        info,
        condition(
          parameter('gagné', true),
          score(linked(parameter())),
          b('setText', { name: 'panneau', value: parameter('message') }),
        ),
      ),
      flag(
        call(info, {
          arg1: count(7),
          arg2: { shadow: { type: 'text', fields: { TEXT: 'Bravo' } } },
          arg3: linked({ type: 'game_ground' }),
        }),
        call(info, { arg1: count(12) }),
        score(count(1)),
      ),
    ),
  ]);
  game.step(tick);
  assert.equal(game.score, 8);
  assert.deepEqual([...game.variables.values()], ['Bravo']);
});

test('two calls during a wait keep independent parameters, including nested calls and same names on different objects', () => {
  const nested = { ...points, name: 'Suivant' };
  const game = createRuntime([
    actor(
      flag(call(points, { arg1: count(4) })),
      flag(call(points, { arg1: count(8) })),
      define(nested, score(linked(parameter()))),
      define(
        points,
        numbers('control_wait', { DURATION: 0.1 }),
        call(nested, { arg1: linked(parameter()) }),
        score(linked(parameter())),
      ),
    ),
    actor(flag(call(points)), define(points, score(count(15)))),
  ]);
  game.step(tick);
  assert.equal(game.score, 15);
  game.step(0.1);
  assert.equal(game.score, 39);
});
test('recursive custom blocks can finish and runaway calls do not freeze the session', () => {
  const remaining = numbers('operator_subtract', { NUM1: 1, NUM2: 1 });
  remaining.inputs.NUM1.block = parameter();
  const overZero = numbers('operator_gt', { OPERAND1: 1, OPERAND2: 0 });
  overZero.inputs.OPERAND1.block = parameter();
  const game = createRuntime([
    actor(
      flag(call(points, { arg1: count(5) })),
      define(points, condition(overZero, call(points, { arg1: linked(remaining) }), score(linked(parameter())))),
    ),
  ]);
  game.step(tick);
  assert.equal(game.score, 15);
  const loop = createRuntime([actor(flag(call(points)), define(points, call(points)))]);
  loop.step(tick);
  assert.match(loop.graphWarning, /imbriqués/);
  assert.equal(loop.elapsed, tick);
});
test('debugger enters a definition, observes the argument and returns to the calling stack', () => {
  const game = createRuntime([
    actor(flag(call(points, { arg1: count(6) }), score(count(1))), define(points, score(linked(parameter())))),
  ]);
  const step = (game.stepper = createStepper(game.objects[0]));
  for (const type of [
    'event_whenflagclicked',
    'procedures_call',
    'procedures_definition',
    'game_scoreadd',
    'game_scoreadd',
  ]) {
    step.paused = false;
    game.step(tick);
    assert.equal(step.current.block.type, type);
    const value = step.current.block.inputs?.VALUE?.block;
    if (value) assert.equal(step.current.inputs.get(value), 6);
  }
  assert.equal(game.score, 7);
});
test('procedure data accepts no embedded markup, unsafe parameter keys, duplicate inputs or wrong shapes', () => {
  for (const bad of [
    '<mutation/>',
    { name: 'x %n', args: [] },
    { name: 'x', args: [{ kind: 'b', id: '__proto__', name: 'test' }] },
    { ...points, args: [...points.args, ...points.args] },
    { ...points, extraState: 'code' },
  ])
    assert.throws(() => actor(define(bad)), /invalide/);
  assert.throws(() => actor(flag(call(points, { SUBSTACK: count(1) }))), /invalide/);
  assert.throws(() => actor(flag(call(points, { arg1: linked(define(points)) }))), /invalide/);
});

test('nested parameter reporters survive a project round-trip and repeated custom calls', () => {
  const expression = numbers('operator_add', { NUM1: 1, NUM2: 1 });
  expression.inputs.NUM1.block = parameter();
  const loop = numbers('control_repeat', { TIMES: 2 });
  loop.inputs.SUBSTACK = linked(call(points, { arg1: count(3) }));
  const { script } = actor(flag(loop), define(points, score(linked(expression))));
  const object = makeObject('robot', 'Nova', 0, 0, { script });
  const project = readProject(JSON.stringify({ version: 1, title: 'Combo', objects: [object] }));
  const game = createRuntime(project.objects);
  game.step(2 * tick);
  assert.equal(game.score, 8);
  assert.deepEqual(project.objects[0].script, script);
});

test('missing custom definitions are reported without blocking later actions', () => {
  const game = createRuntime([actor(flag(call(points), score(count(1))))]);
  game.step(tick);
  assert.match(game.graphWarning, /Points/);
  assert.equal(game.score, 1);
});

test('clones execute inherited custom definitions on their own instance', () => {
  const change = numbers('game_change', { VALUE: 1 });
  change.fields = { AXIS: 'x' };
  change.inputs.VALUE.block = parameter();
  const game = createRuntime([
    actor(flag(b('cloneHere')), stack(b('whenClone'), call(points, { arg1: count(2) })), define(points, change)),
  ]);
  game.step(2 * tick);
  assert.deepEqual(
    game.objects.map((object) => object.x),
    [0, 2],
  );
});
