import test from 'node:test';
import assert from 'node:assert/strict';
import { checkStep, containsStack } from '../src/lessons/check.js';
import { guidedProject, lessonCount, lessonSteps } from '../src/lessons/courses.js';
import { gameExample } from '../src/lessons/game-examples.js';
import { applySetup } from '../src/lessons/quick-setup.js';
import { walkBlocks } from '../src/player.js';
import { readProject } from '../src/project.js';
import { createRuntime } from '../src/runtime.js';

async function setup() {
  const project = guidedProject('survival');
  for (let i = 0; i < 3; i++) await applySetup(project, i);
  return project;
}

function assemble(project, step) {
  const actor = project.objects.find((o) => o.id === step.actor);
  for (const stack of step.stacks) {
    const { blocks } = (actor.script.blocks ??= { languageVersion: 0, blocks: [] });
    const index = blocks.findIndex((previous) => containsStack(stack, previous));
    blocks[index === -1 ? blocks.length : index] = structuredClone(stack);
  }
  return readProject(JSON.stringify(project));
}

// A rectangular route around the central spawn point using the arrow keys only.
function steer(frame) {
  if (frame < 60) return 'up arrow';
  const elapsed = (frame - 60) % 540;
  if (elapsed < 150) return 'right arrow';
  if (elapsed < 270) return 'down arrow';
  if (elapsed < 420) return 'left arrow';
  return 'up arrow';
}

function play(project, stopAt = Infinity, step) {
  const game = createRuntime(project.objects, undefined, project.map);
  const subject = game.objects.find((o) => o.id === step?.actor);
  for (let i = 0; i < 960 && !game.outcome; i++) {
    game.step(1 / 60, new Set(i >= stopAt ? [] : [steer(i)]));
    if (step?.observe(game, subject, project)) return game;
  }
  assert.ok(!step, 'Could not complete ' + step?.title);
  return game;
}

test('the arena can be built one stack at a time and every playable step can be passed', async () => {
  let project = await setup();
  const steps = lessonSteps('survival', project);
  assert.equal(steps.length, lessonCount(project));
  assert.equal(steps.length, 22);
  for (let i = 3; i < steps.length; i++) {
    const step = steps[i];
    const blocks = step.stacks.flatMap((s) => [...walkBlocks(s)].map((block) => block.type));
    for (const type of step.focus) assert.ok(blocks.includes(type), step.title + ' — ' + type);
    if (step.focus.length) assert.ok(!checkStep(step, project).ok, step.title);
    project = assemble(project, step);
    for (const previous of steps.slice(0, i + 1)) {
      const result = checkStep(previous, project);
      assert.ok(result.ok, previous.title + ' — ' + result.message);
    }
    if (step.observe) {
      const collision = step.stacks[0].type === 'studio_contact';
      play(project, collision ? 0 : Infinity, step);
    }
  }
});

test('one collision ends the match, but circling the arena survives three waves of pursuing clones', async () => {
  const project = readProject(JSON.stringify(await gameExample('survival')));
  assert.equal(project.initialView, 'top');
  const lost = play(project, 0);
  assert.equal(lost.outcome, 'lose');
  assert.ok(lost.elapsed > 4 && lost.elapsed < 5);
  const caught = play(project, 330);
  const robot = caught.objects.find((o) => o.player);
  assert.equal(caught.outcome, 'lose');
  assert.ok(caught.objects.some((o) => o.birthTick != null && caught.api.touching(robot, o)));
  const won = play(project);
  assert.equal(won.outcome, 'win');
  assert.equal(won.hud.one.value, 0);
  assert.equal(won.hud.two.value, 3);
  assert.ok(won.elapsed >= 15 && won.elapsed < 15.1);
  const copies = won.objects.filter((o) => o.birthTick != null);
  assert.deepEqual(copies.map((o) => o.birthTick), [241, 481, 721]);
  assert.ok(copies.every((o) => o.kind === 'ball' && Math.hypot(o.x, o.z) > 1));
  assert.equal(project.objects.filter((o) => o.kind === 'ball').length, 1);
});

test('leaving the default chase speed or spawn interval gives feedback before the final round', async () => {
  const project = await setup();
  const steps = lessonSteps('survival', project);
  for (const [type, field, value] of [
    ['studio_toward', 'speed', 5],
    ['studio_timer', 'seconds', 1],
  ]) {
    const target = steps.find((s) => s.focus?.includes(type));
    const draft = assemble(structuredClone(project), target);
    const actor = draft.objects.find((o) => o.id === target.actor);
    const block = [...walkBlocks(actor.script.blocks.blocks[0])].find((item) => item.type === type);
    block.inputs[field].shadow.fields.NUM = value;
    assert.equal(checkStep(target, draft).ok, false);
  }
});
