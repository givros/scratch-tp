import test from 'node:test';
import assert from 'node:assert/strict';
import { checkStep, containsStack } from '../src/lessons/check.js';
import { guidedProject, lessonCount, lessonSteps } from '../src/lessons/courses.js';
import { applySetup } from '../src/lessons/quick-setup.js';
import { readProject } from '../src/project.js';
import { createRuntime } from '../src/runtime.js';

async function setup() {
  const project = guidedProject('arcade');
  for (let i = 0; i < 3; i++) await applySetup(project, i);
  return project;
}

// Keep the learner's other stacks intact, including those on another object.
function assemble(project, step) {
  const actor = project.objects.find((o) => o.id === step.actor);
  const { blocks } = (actor.script.blocks ??= { languageVersion: 0, blocks: [] });
  for (const stack of step.stacks) {
    const index = blocks.findIndex((previous) => containsStack(stack, previous));
    blocks[index === -1 ? blocks.length : index] = structuredClone(stack);
  }
  return readProject(JSON.stringify(project));
}

function start(project) {
  const game = createRuntime(project.objects, undefined, project.map);
  const player = game.objects.find((o) => o.player);
  const ball = game.objects.find((o) => o.kind === 'ball');
  const frame = () => game.step(1 / 60);
  const click = (point) => {
    game.pointer = { down: true, pressed: true, point };
    frame();
  };
  const hit = () => click({ x: ball.x, y: 0, z: ball.z });
  frame();
  return { game, frame, player, ball, hit, click };
}

async function play() {
  let project = await setup();
  for (const step of lessonSteps('arcade', project).slice(3)) project = assemble(project, step);
  return start(project);
}

test('arcade builds six independent stacks and validates each playtest from its current code', async () => {
  let project = await setup();
  const steps = lessonSteps('arcade', project);
  assert.equal(steps.length, lessonCount(project));
  let trials = 0;
  for (const [index, step] of steps.entries()) {
    if (index < 3 || step.quiz) continue;
    assert.equal(checkStep(step, project).ok, false, step.title);
    project = assemble(project, step);
    for (const previous of steps.slice(0, index + 1)) {
      const result = checkStep(previous, project);
      assert.ok(result.ok, previous.title + ' / ' + result.message);
    }
    if (step.editOnly) continue;
    const { game, click, hit, frame, ball } = start(project);
    const actor = game.objects.find((o) => o.id === step.actor);
    let valid = false;
    for (let tick = 0; tick < 600 && !game.outcome; tick++) {
      if (tick === 0) click({ x: -4, y: 0, z: 0 });
      else if (tick % 80 === 30 && ball.visible) hit();
      else frame();
      if (step.observe(game, actor, project)) {
        valid = true;
        break;
      }
    }
    assert.ok(valid, step.title);
    trials++;
  }
  assert.ok(trials >= 9);
  assert.equal(project.objects.find((o) => o.player).script.blocks.blocks.length, 4);
  assert.equal(project.objects.find((o) => o.kind === 'ball').script.blocks.blocks.length, 2);
});

test('arcade ignores sky and misses, moves while hidden, and awards one point per capture', async () => {
  const { game, click, hit, frame, player, ball } = await play();
  const position = () => [player.x, player.y, player.z];
  const spawn = position();
  click(null);
  assert.deepEqual(position(), spawn);
  click({ x: -4, y: 0, z: 1 });
  assert.deepEqual(position(), [-4, 0, 1]);
  assert.equal(game.score, 0);
  hit();
  frame();
  assert.equal(game.score, 1);
  assert.equal(ball.visible, false);
  const start = { x: ball.x, z: ball.z };
  for (let tick = 0; tick < 59; tick++) {
    if (tick === 10) hit();
    else frame();
    assert.equal(ball.visible, false);
  }
  frame();
  assert.equal(ball.visible, true);
  assert.ok(Math.hypot(ball.x - start.x, ball.z - start.z) > 1);
  assert.equal(game.score, 1);
  const end = position();
  click(null);
  assert.deepEqual(position(), end);
  for (let i = 0; i < 4; i++) {
    hit();
    game.step(1);
    game.step(0.1);
  }
  assert.equal(game.score, 5);
  assert.equal(game.hud.one.value, 5);
  assert.ok(game.hud.two.value > 0);
  assert.equal(game.outcome, 'win');
});

test('arcade stops at zero if fewer than five balls have been caught', async () => {
  const { game, hit } = await play();
  for (let i = 0; i < 4; i++) {
    hit();
    game.step(1);
    game.step(0.1);
  }
  assert.equal(game.score, 4);
  assert.equal(game.outcome, null);
  for (let i = 0; i < 20; i++) game.step(1);
  assert.equal(game.outcome, 'lose');
  assert.equal(game.hud.two.value, 0);
  assert.ok(game.elapsed >= 20 && game.elapsed < 20.05);
  hit();
  assert.equal(game.score, 4);
});
