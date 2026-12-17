import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseGlb } from '../src/glb.js';
import { findBlock } from '../src/player.js';
import { validateScript } from '../src/blocks.js';
import { createRuntime } from '../src/runtime.js';
import { applySetup } from '../src/lessons/quick-setup.js';
import { checkStep } from '../src/lessons/check.js';
import { worldCode, worldCount } from '../src/lessons/world-code.js';

async function scene(t, id, kind) {
  const tutorial = { id, guided: true, kind };
  if (kind === 'glb') tutorial.assetId = 'a'.repeat(64);
  const project = { tutorial, objects: [] };
  async function loadModel(name) {
    const file = name === 'mill' ? 'windmill' : 'pilot';
    const bytes = await readFile(new URL('../src/assets/' + file + '.glb', import.meta.url));
    if (name === 'mill') {
      // Only image decoding requires the browser. Use the actual geometry and animation.
      globalThis.self = globalThis;
      globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
      t.after(() => {
        delete globalThis.createImageBitmap;
        delete globalThis.self;
      });
    }
    const asset = await parseGlb(bytes);
    t.after(() => asset.dispose());
    return { ...asset, id: 'a'.repeat(64), bytes: bytes.length, name };
  }
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(worldCode(project), []);
    await applySetup(project, i, loadModel);
  }
  return project;
}

// A learner adds to one stack at a time. A new keyboard shortcut starts
// another stack on the same actor even when its hat has the same block type.
function assemble(project, step) {
  const actor = project.objects.find((o) => o.id === step.actor);
  assert.ok(actor, step.title);
  if (step.copyFrom) {
    actor.script = structuredClone(project.objects.find((o) => o.id === step.copyFrom).script);
  } else {
    actor.script.blocks ??= { languageVersion: 0, blocks: [] };
    const stacks = actor.script.blocks.blocks;
    for (const hat of step.stacks) {
      const match = stacks.findIndex((b) => b.type === hat.type && b.fields?.KEY_OPTION === hat.fields?.KEY_OPTION);
      stacks[match === -1 ? stacks.length : match] = structuredClone(hat);
    }
  }
  validateScript(actor.script);
}

const left = 'left arrow';
const right = 'right arrow';
const up = 'up arrow';
const down = 'down arrow';
const sprint = 'shift';
const leap = [[1, 'space'], [60]];
const millKeys = [[12], [1, 'p'], [1, 'i'], [1, 'r'], [1, 'l'], [1, 'n'], [1, 'p']];
const playerMovement = [[12, up], [4], [6, up, sprint], [1, up, sprint, 'space'], [84, up, sprint]];

// Exercise each new behavior with only the blocks assembled so far.
// Each row holds the specified keys together for a number of simulation frames.
const routes = {
  island: [...leap, [45, right], [30, down], [30, up], [90, right]],
  mill: [...millKeys, ...leap, [30, up], [30, down], [165, right], [30, down], [30, up], [45, right]],
  adventure: [[300, up, sprint]],
  blank: [...leap, [54, right], [2, right, 'space'], [200, right]],
  's-drive': [...leap, [42, up, right], [68, up], [60, left], [45, up], [60, right], [105, up], [30, left]],
  's-spin': [[150], [48, 'space'], [60], [1, 'g'], [1, 'r'], [30, right], [105, up], [1, 'g']],
  's-animation': [...millKeys, [165, up]],
  's-player': [
    [24, right, sprint],
    [96, up, sprint],
    [24, left, sprint],
    [110, up, sprint],
  ],
};

function exercise(project, step) {
  const { id } = project.tutorial;
  const game = createRuntime(project.objects, undefined, project.map);
  const target = game.objects.find((o) => o.id === step.actor);
  const player = game.objects.find((o) => o.player);
  const movement =
    (id === 'adventure' || id === 's-player') &&
    target === player &&
    !project.objects.some((o) => o.kind === 'coin' && o.script.blocks?.blocks?.length) &&
    !findBlock(player.script, 'game_collect');
  for (const [frames, ...keys] of movement ? playerMovement : routes[id]) {
    const held = new Set(keys);
    for (let frame = 0; frame < frames; frame++) {
      game.step(1 / 60, held, 0);
      if (step.observe(game, target, project)) return;
    }
  }
  assert.fail(
    step.title + ' — ' + step.waiting + ' (x=' + player.x + ', z=' + player.z + ', score=' + game.score + ')',
  );
}

for (const [id, type, input, unchanged] of [
  ['adventure', 'studio_thirdPerson', 'pitch', 15],
  ['s-spin', 'game_setsize', 'SIZE', 100],
  ['s-animation', 'studio_setAnimationSpeed', 'speed', 1],
]) {
  test(id + ' detects an unchanged default before starting the game', async (t) => {
    const project = await scene(t, id);
    const step = worldCode(project).find((s) => s.focus.includes(type));
    assemble(project, step);
    const { script } = project.objects.find((o) => o.id === step.actor);
    assert.ok(checkStep(step, project).ok);
    const fields = findBlock(script, type).inputs[input].shadow.fields;
    const expected = fields.NUM;
    fields.NUM = unchanged;
    const result = checkStep(step, project);
    assert.equal(result.ok, false);
    assert.ok(result.message.includes(String(expected)), result.message);
  });
}

for (const id of Object.keys(routes)) {
  test(id + ' starts from an empty project and all code steps remain playable in sequence', async (t) => {
    const project = await scene(t, id);
    const steps = worldCode(project);
    assert.equal(steps.length, worldCount(id));
    assert.ok(steps.length >= 17);
    for (const [i, step] of steps.entries()) {
      assert.ok(step.why && step.hint && step.test && step.actions.length > 0 && step.actions.length <= 3, step.title);
      assert.ok(step.stacks.length || step.observe || step.quiz, step.title);
      if (step.stacks.length) assert.equal(checkStep(step, project).ok, false, step.title);
      assemble(project, step);
      for (const previous of steps.slice(0, i + 1)) {
        const { ok, message } = checkStep(previous, project);
        assert.ok(ok, step.title + ' — ' + previous.title + ' — ' + message);
      }
      if (step.observe) exercise(project, step);
      else assert.ok(step.editOnly);
    }
  });
}

for (const [id, kind, clips] of [
  ['s-spin', 'lamp'],
  ['s-spin', 'glb'],
  ['s-animation', 'glb', ['Danse']],
  ['s-drive', 'glb'],
  ['s-player', 'robot'],
  ['s-player', 'glb', []],
  ['s-player', 'glb', ['Danse']],
  ['s-player', 'glb', ['Repos', 'Marche avant', 'Saut']],
]) {
  test([id, kind, clips?.join(', ') || 'no custom clips'].join(' / '), async (t) => {
    const project = await scene(t, id, kind);
    const exhibit = id === 's-spin' || id === 's-animation';
    const target = project.objects.find((o) => (exhibit ? o.x === 0 && o.z === -4 : o.player));
    if (exhibit) target.name = 'Orion';
    if (clips) target.clips = clips.map((name) => ({ name, duration: 1 }));
    const steps = worldCode(project);
    assert.equal(steps.length, worldCount(id));
    assert.equal(steps[0].actor, target.id);
    const copy = steps.flatMap((s) => [s.title, s.why, ...s.actions, s.hint, s.test, s.waiting]).join(' ');
    if (exhibit) assert.doesNotMatch(copy, /caisse|moulin|\bailes?\b/i);
    if (id === 's-drive') assert.doesNotMatch(copy, /robot/i);
    if (id === 's-player') {
      assert.equal(
        steps.some((s) => s.focus.includes('studio_locomotion')),
        !!clips?.length,
      );
      assert.doesNotMatch(copy, /« (Idle|Walk|Run|Jump) »/);
    }
    for (const [i, step] of steps.entries()) {
      assemble(project, step);
      for (const earlier of steps.slice(0, i + 1)) assert.ok(checkStep(earlier, project).ok, earlier.title);
      if (step.observe) exercise(project, step);
    }
  });
}
