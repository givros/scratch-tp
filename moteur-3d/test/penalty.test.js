import test from 'node:test';
import assert from 'node:assert/strict';
import { guidedProject, lessonSteps } from '../src/lessons/courses.js';
import { applySetup } from '../src/lessons/quick-setup.js';
import { checkStep, containsStack } from '../src/lessons/check.js';
import { gameExample } from '../src/lessons/game-examples.js';
import { readProject } from '../src/project.js';
import { createRuntime } from '../src/runtime.js';

function match(project) {
  const snapshot = readProject(JSON.stringify(project));
  const game = createRuntime(snapshot.objects, undefined, snapshot.map);
  const ball = game.objects.find((o) => o.kind === 'football');
  function frames(n, ...keys) {
    for (let i = 0; i < n; i++) game.step(1 / 60, new Set(keys));
  }
  return { game, ball, frames };
}

test('penalty goals can be reached with only the blocks assembled so far', async () => {
  const project = guidedProject('penalty');
  for (let i = 0; i < 3; i++) await applySetup(project, i);
  const steps = lessonSteps('penalty', project).slice(3);
  assert.equal(steps.length, 23);
  for (const [i, step] of steps.entries()) {
    if (step.focus.length) assert.equal(checkStep(step, project).ok, false, step.title);
    const actor = project.objects.find((o) => o.id === step.actor);
    actor.script.blocks ??= { languageVersion: 0, blocks: [] };
    const stacks = actor.script.blocks.blocks;
    for (const next of step.stacks) {
      const index = stacks.findIndex((previous) => containsStack(next, previous));
      stacks[index >= 0 ? index : stacks.length] = structuredClone(next);
    }
    const saved = readProject(JSON.stringify(project));
    for (const earlier of steps.slice(0, i + 1)) assert.ok(checkStep(earlier, saved).ok, earlier.title);
    if (!step.observe) continue;
    const { game, frames } = match(saved);
    const live = game.objects.find((o) => o.id === step.actor);
    let observed = false;
    for (let t = 0; t < 440 && !game.outcome; t++) {
      if (t < 52) frames(1, 'up arrow');
      else if (t % 120 === 75) frames(1, 'space');
      else if (t % 120 === 112) frames(1, 'r');
      else frames(1);
      if (step.observe(game, live)) {
        observed = true;
        break;
      }
    }
    assert.ok(observed, step.title);
  }
});

test('the goalkeeper can block a shot and only a ball on the line scores', async () => {
  const { game, ball, frames } = match(await gameExample('penalty'));
  frames(1, 'space');
  assert.equal(ball.z, 0, 'No remote kicks');
  frames(53, 'up arrow');
  frames(107);
  frames(1, 'space');
  frames(55);
  assert.equal(game.score, 0);
  assert.ok(ball.z < -2 && ball.z > -4);
  assert.equal(ball.velocity.z, 0);
  frames(1, 'r');
  assert.equal(ball.z, 0);
  frames(1810);
  assert.equal(game.outcome, 'lose');
});

test('three timed shots win and repeated frames on the line do not award extra points', async () => {
  const { game, frames } = match(await gameExample('penalty'));
  frames(75, 'up arrow');
  for (let i = 1; i <= 3; i++) {
    frames(1, 'space');
    frames(80);
    assert.equal(game.score, i);
    if (i < 3) {
      assert.equal(game.outcome, null);
      frames(1, 'r');
      frames(38);
    }
  }
  assert.equal(game.outcome, 'win');
  assert.equal(game.hud.two.value, 3);
});
