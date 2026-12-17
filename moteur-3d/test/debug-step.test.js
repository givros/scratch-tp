import test from 'node:test';
import assert from 'node:assert/strict';
import { createRuntime } from '../src/runtime.js';
import { createStepper, explainStep, inspectValues } from '../src/debug-step.js';
import { stack, condition } from '../src/lessons/code-steps.js';
import { studioBlock as b } from '../src/studio-blocks.js';
import { numbers } from '../src/blocks.js';

const actor = (id, ...stacks) => ({
  id, kind: 'robot', name: id, x: 0, y: 0, z: 0, yaw: 0, scale: 1, visible: true, gravity: false,
  script: { blocks: { blocks: stacks } },
});
const flag = (...parts) => stack({ type: 'event_whenflagclicked' }, ...parts);
const add = (value) => numbers('game_scoreadd', { VALUE: value });
const frame = 1 / 60;
function debugging(...actors) {
  const game = createRuntime(actors);
  game.stepper = createStepper(game.objects[0]);
  return game;
}
function next(game, expected, held) {
  const trace = game.stepper;
  const previous = trace.current;
  trace.paused = false;
  game.step(frame, held);
  assert.notEqual(trace.current, previous);
  assert.equal(trace.current.block.type, expected);
  assert.equal(trace.paused, true);
  return trace.current;
}

test('debugger freezes the entire frame and exposes the actual compared values before entering else', () => {
  const test = numbers('operator_gt', { OPERAND1: 0, OPERAND2: 5 });
  test.inputs.OPERAND1.block = { type: 'game_score' };
  const branch = condition(test, add(20));
  branch.type = 'control_if_else';
  branch.inputs.SUBSTACK2 = { block: add(3) };
  const game = debugging(actor('Max', flag(add(1), branch)), actor('Zig', flag(add(10))));
  next(game, 'event_whenflagclicked');
  next(game, 'game_scoreadd');
  assert.equal(game.score, 1);
  const check = next(game, 'control_if_else');
  assert.equal(explainStep(check), 'Faux · 1 > 5 · Le jeu exécute les blocs de la partie « sinon ».');
  game.step(1);
  assert.equal(game.score, 1);
  assert.equal(game.elapsed, 0);
  next(game, 'game_scoreadd');
  assert.equal(game.score, 4);
  game.stepper = null;
  game.step(frame);
  assert.equal(game.score, 14);
  assert.equal(game.elapsed, 2 * frame);
});

test('debugger shows variable changes and a true condition with a Studio reporter', () => {
  const game = debugging(actor('Max', flag(
    b('setNumber', { name: 'clés', value: 2 }),
    b('increment', { name: 'clés', delta: 1 }),
    condition(b('atLeast', { a: b('getNumber', { name: 'clés' }), b: 3 }), add(5)),
    { type: 'game_end', fields: { RESULT: 'win' } },
  )));
  const keys = () => inspectValues(game, game.objects[0]).get('Number:clés').value;
  next(game, 'event_whenflagclicked');
  next(game, 'studio_setNumber');
  assert.equal(keys(), '2');
  next(game, 'studio_increment');
  assert.equal(keys(), '3');
  const decision = next(game, 'control_if');
  assert.equal(explainStep(decision), 'Vrai · 3 ≥ 3 · Le jeu exécute les blocs de la partie « alors ».');
  next(game, 'game_scoreadd');
  assert.equal(game.score, 5);
  next(game, 'game_end');
  assert.equal(game.outcome, 'win');
  assert.equal(game.elapsed, frame);
});

test('debugging a click keeps its original position after moving the pointer away from the stage', () => {
  const handler = stack(b('clicked'), condition(b('pointerOnMap'), b('placeOnTerrain', { point: b('pointerPoint') })));
  const game = debugging(actor('Max', handler));
  const pointer = game.pointer = { pressed: true, down: true, point: { x: 4, y: 0, z: -3 } };
  next(game, 'studio_clicked');
  pointer.point = null;
  pointer.down = false;
  assert.equal(next(game, 'control_if').truth, true);
  next(game, 'studio_placeOnTerrain');
  assert.equal(game.objects[0].x, 4);
  assert.equal(game.objects[0].z, -3);
  assert.equal(game.pointer, pointer);
  game.stepper.paused = false;
  game.step(0.1);
  assert.equal(game.stepper.paused, false);
});

test('debugger queues key taps made while stopped and does not trigger a key hat twice', () => {
  const key = { type: 'event_whenkeypressed', fields: { KEY_OPTION: 'space' } };
  const game = debugging(actor('Max', flag(add(1)), stack(key, add(3))));
  next(game, 'event_whenflagclicked');
  game.step(0.1, new Set(['space']));
  game.step(0.1);
  next(game, 'game_scoreadd');
  next(game, 'event_whenkeypressed');
  next(game, 'game_scoreadd');
  game.stepper.paused = false;
  game.step(0.5);
  assert.equal(game.score, 4);
  assert.equal(game.stepper.paused, false);
});

test('debugger retains loop counters, wait duration and scheduled wake tick', () => {
  const repeat = numbers('control_repeat', { TIMES: 2 });
  repeat.inputs.SUBSTACK = { block: add(1) };
  const game = debugging(actor('Max', flag(repeat, numbers('control_wait', { DURATION: 0.5 }), add(10))));
  next(game, 'event_whenflagclicked');
  for (const i of [1, 2]) {
    assert.equal(next(game, 'control_repeat').iteration, i);
    next(game, 'game_scoreadd');
    assert.equal(game.score, i);
  }
  assert.equal(next(game, 'control_wait').delay, 0.5);
  game.stepper.paused = false;
  game.step(29 * frame);
  assert.equal(game.stepper.paused, false);
  assert.equal(game.score, 2);
  next(game, 'game_scoreadd');
  assert.equal(game.score, 12);
});

test('stepping does not spend the block budget on event or test checkpoints', () => {
  const many = flag(...Array.from({ length: 160 }, () => add(1)));
  const normal = createRuntime([actor('Max', many), actor('Zig', flag(add(1000)))]);
  normal.step(frame);
  const game = debugging(actor('Max', many), actor('Zig', flag(add(1000))));
  next(game, 'event_whenflagclicked');
  for (let n = 0; n < 128; n++) next(game, 'game_scoreadd');
  assert.equal(game.elapsed, 0);
  next(game, 'game_scoreadd');
  assert.equal(game.elapsed, frame);
  assert.equal(game.score, normal.score + 1);
});

test('debugger follows clone handlers from the selected script and keeps clone state separate', () => {
  const game = debugging(actor('Max',
    flag(b('cloneHere')),
    stack(b('whenClone'), b('setStat', { name: 'vies', value: 3 }), b('removeClone')),
  ));
  next(game, 'event_whenflagclicked');
  next(game, 'studio_cloneHere');
  const clone = next(game, 'studio_whenClone').actor;
  assert.equal(clone.birthTick, 1);
  next(game, 'studio_setStat');
  assert.equal(clone.stats.get('vies'), 3);
  assert.equal(game.objects[0].stats, undefined);
  next(game, 'studio_removeClone');
  game.stepper = null;
  game.step(frame);
  assert.equal(game.objects.length, 1);
});

test('debugger can detach in the middle of a conditional without repeating its test', () => {
  const game = debugging(actor('Max', flag(condition({ type: 'game_ground' }, add(1)), add(2))));
  next(game, 'event_whenflagclicked');
  const step = next(game, 'control_if');
  assert.equal(step.truth, true);
  game.stepper = null;
  game.step(1);
  assert.equal(game.score, 3);
});

test('wait-until and repeat-until stop on every decision including their exit checks', () => {
  const wait = {
    type: 'control_wait_until',
    inputs: { CONDITION: { block: b('held', { key: 'space' }) } },
  };
  const loop = condition(b('atLeast', { a: { type: 'game_score' }, b: 1 }), add(1));
  loop.type = 'control_repeat_until';
  const game = debugging(actor('Max', flag(wait, loop, add(10))));
  next(game, 'event_whenflagclicked');
  assert.equal(next(game, 'control_wait_until').truth, false);
  assert.equal(next(game, 'control_wait_until', new Set(['space'])).truth, true);
  assert.equal(next(game, 'control_repeat_until').truth, false);
  next(game, 'game_scoreadd');
  assert.equal(game.score, 1);
  assert.equal(next(game, 'control_repeat_until').truth, true);
  next(game, 'game_scoreadd');
  assert.equal(game.score, 11);
});
