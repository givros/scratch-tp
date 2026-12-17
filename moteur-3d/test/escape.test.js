import test from 'node:test';
import assert from 'node:assert/strict';
import { validateScript } from '../src/blocks.js';
import { guidedProject, lessonCount, lessonSteps } from '../src/lessons/courses.js';
import { gameExample } from '../src/lessons/game-examples.js';
import { applySetup } from '../src/lessons/quick-setup.js';
import { checkStep } from '../src/lessons/check.js';
import { readProject } from '../src/project.js';
import { createRuntime } from '../src/runtime.js';

async function fort() {
  const project = guidedProject('escape');
  for (let i = 0; i < 3; i++) await applySetup(project, i);
  return project;
}

function assemble(project, step) {
  const actor = project.objects.find((o) => o.id === step.actor);
  actor.script.blocks ??= { languageVersion: 0, blocks: [] };
  const stacks = actor.script.blocks.blocks;
  const [model] = step.stacks;
  const index = stacks.findIndex((s) => s.type === model.type);
  stacks[index < 0 ? stacks.length : index] = structuredClone(model);
  validateScript(actor.script);
}

// The player travels four tiles a second. Use only the arrow keys to reach
// the two rooms and the exit, with a pause to check the flag and gate events.
const key = [['left', 6], ['up', 2]];
const plate = [['right', 6], ['up', 2]];
const back = [['down', 2], ['right', 6]];
const toPlate = [...back, ...plate];
const toFlag = [['down', 2], ['left', 6], ['up', 7]];

function play(game, route) {
  for (const [direction, distance] of route) {
    const held = new Set([direction + ' arrow']);
    for (let i = 0; i < distance * 15; i++) game.step(1 / 60, held, 0);
  }
  game.step(1 / 30, new Set(), 0);
}

test('escape lessons validate incremental edits and all six playable checkpoints', async () => {
  const project = await fort();
  const steps = lessonSteps('escape', project);
  assert.equal(steps.length, lessonCount(project));
  const open = [...key, ...toPlate];
  const routes = [[['up', 4]], key, key, plate, open, [...open, ...toFlag]];
  for (const [index, step] of steps.entries()) {
    if (step.stacks.length) {
      assert.equal(checkStep(step, project).ok, false, step.title);
      assemble(project, step);
    }
    for (const earlier of steps.slice(0, index + 1)) {
      const result = checkStep(earlier, project);
      assert.ok(result.ok, step.title + ' / ' + earlier.title + ' / ' + result.message);
    }
    if (!step.observe) continue;
    const game = createRuntime(project.objects, undefined, project.map);
    const subject = game.objects.find((o) => o.id === step.actor);
    assert.ok(!step.observe(game, subject, project), step.title);
    play(game, routes.shift());
    assert.ok(step.observe(game, subject, project), step.title);
  }
  assert.equal(routes.length, 0);
});

test('escape example blocks shortcuts and requires reaching the flag to win', async () => {
  const saved = readProject(JSON.stringify(await gameExample('escape')));
  const game = createRuntime(saved.objects, undefined, saved.map);
  const gate = game.objects.find((o) => o.kind === 'hurdle');
  const zig = game.objects.find((o) => o.player);
  assert.ok(gate.solid);
  play(game, plate);
  assert.equal(game.message, 'Trouve le cristal');
  assert.equal(game.score, 0);
  assert.ok(gate.visible);
  play(game, [['down', 2], ['left', 6], ...key]);
  assert.equal(game.score, 1);
  assert.equal(game.message, 'Va sur la dalle');
  assert.ok(gate.visible);
  play(game, [...back, ['up', 7]]);
  assert.ok(zig.z > gate.z);
  assert.equal(game.outcome, null);
  play(game, [['down', 3], ...plate]);
  assert.equal(game.message, 'Rejoins le damier');
  assert.equal(gate.visible, false);
  assert.equal(game.outcome, null);
  play(game, toFlag);
  assert.equal(game.outcome, 'win');
  assert.equal(saved.objects.find((o) => o.kind === 'hurdle').visible, true);
});
