import test from 'node:test';
import assert from 'node:assert/strict';
import { playCode, playCount } from '../src/lessons/play-code.js';
import { applySetup } from '../src/lessons/quick-setup.js';
import { checkStep, containsStack } from '../src/lessons/check.js';
import { walkBlocks } from '../src/player.js';
import { validateScript } from '../src/blocks.js';
import { readProject } from '../src/project.js';
import { createRuntime } from '../src/runtime.js';

const asset = {
  id: 'a'.repeat(64),
  name: 'Nova',
  bytes: 64,
  size: { x: 1.1386, y: 2, z: 0.8323 },
  clips: ['Idle', 'Walk', 'Run', 'Jump'].map((name) => ({ name, duration: 1 })),
};

async function setup(id) {
  const project = {
    version: 1,
    title: id,
    objects: [],
    selected: null,
    tutorial: { id, guided: true, fromZero: true, index: 0, completed: 0 },
  };
  for (let i = 0; i < 3; i++) await applySetup(project, i, () => asset);
  return project;
}

// A learner keeps all earlier stacks in the workspace when extending one of them.
function assemble(project, step) {
  const actor = project.objects.find((o) => o.id === step.actor);
  const { blocks } = (actor.script.blocks ??= { languageVersion: 0, blocks: [] });
  for (const stack of step.stacks) {
    const match = blocks.findIndex((previous) => containsStack(stack, previous));
    blocks[match < 0 ? blocks.length : match] = structuredClone(stack);
  }
  validateScript(actor.script);
  return readProject(JSON.stringify(project));
}

function kartControls(id, step, player, frame) {
  const has = (name) => step.focus.includes(name);
  if (has('studio_kartCamera') && frame > 20) return ['up arrow', 'right arrow'];
  if (has('studio_resetKart') && frame > 30) return ['r'];
  if (id === 's-kart') {
    if (has('studio_kartState') || !step.focus.length) {
      if (player.race || frame < 60) return ['up arrow', 'shift'];
      return ['up arrow', 'right arrow', 'space'];
    }
    return ['up arrow'];
  }
  if (!step.focus.length && player.z < -5 && player.yaw > 98) return ['up arrow', 'right arrow'];
  if (has('studio_gatePassed') || has('game_end')) {
    if (player.race?.crossings === 1 && frame < 240) return ['down arrow'];
  }
  return ['up arrow'];
}

function runControls(id, step, player) {
  if (step.focus.includes('studio_raceLanes')) return ['left arrow'];
  if (step.focus.includes('studio_raceJump')) {
    if (id === 'run') return player.runner?.distance >= 10 ? ['space'] : [];
    return player.runner?.distance >= 14 ? ['space'] : ['left arrow'];
  }
  if (step.focus.includes('studio_raceSlide')) {
    if (id === 's-run' || player.runner?.distance > 22) return ['down arrow'];
    return player.runner?.distance >= 10 ? ['space'] : [];
  }
  if (id === 'run') return [];
  return step.focus.includes('studio_raceHit') ? ['left arrow'] : ['right arrow'];
}

function paintControls(step, game, player, frame) {
  if (step.focus.includes('studio_playerMove')) return ['z', 'shift'];
  if (step.focus.includes('studio_locomotion')) return ['z'];
  if (step.focus.includes('game_jump')) return ['space'];
  if (step.focus.includes('studio_paintPointer') || step.focus.includes('studio_playerTick')) {
    game.pointer = { point: { x: player.x, z: player.z - 3 }, down: true };
  }
  if (step.focus.includes('studio_paintForward') || step.focus.includes('game_end')) {
    return frame < 200 ? ['z', 'f'] : [];
  }
  return [];
}

function verifyPlay(project, step) {
  const game = createRuntime(project.objects, undefined, project.map);
  const live = game.objects.find((o) => o.id === step.actor);
  const player = game.objects.find((o) => o.player);
  const id = project.tutorial.id;
  const maxFrames = id === 'paint' && step.focus.includes('game_end') ? 2800 : 540;
  for (let frame = 0; frame < maxFrames && !game.outcome; frame++) {
    const keys = id.endsWith('paint')
      ? paintControls(step, game, player, frame)
      : id.endsWith('run')
        ? runControls(id, step, player)
        : kartControls(id, step, player, frame);
    game.step(1 / 60, new Set(keys));
    if (step.observe(game, live, project)) return;
  }
  assert.fail('Could not complete ' + step.title);
}

for (const id of ['s-run', 'run', 's-kart', 'race', 's-paint', 'paint']) {
  test(id + ' supports each programming step cumulatively and its play checks in the engine', async () => {
    const project = await setup(id);
    const steps = playCode(project);
    assert.ok(steps.length >= 17);
    assert.equal(steps.length, playCount(id));
    for (const [i, step] of steps.entries()) {
      const shown = step.stacks.flatMap((s) => [...walkBlocks(s)].map((block) => block.type));
      for (const type of step.focus) assert.ok(shown.includes(type), step.title + ' — ' + type);
      if (step.focus.length) assert.ok(!checkStep(step, project).ok, step.title);
      const saved = assemble(project, step);
      for (const earlier of steps.slice(0, i + 1)) {
        const result = checkStep(earlier, saved);
        assert.ok(result.ok, earlier.title + ' — ' + result.message);
      }
      if (!step.editOnly) verifyPlay(saved, step);
    }
  });
}

async function completeGame(id) {
  const project = await setup(id);
  for (const step of playCode(project)) assemble(project, step);
  const game = createRuntime(project.objects, undefined, project.map);
  const player = game.objects.find((o) => o.player);
  return { game, player };
}

test('the completed circuit can be won through all ten forward crossings', async () => {
  const { game, player } = await completeGame('race');
  let turns = 0;
  for (let frame = 0; frame < 1300 && !game.outcome; frame++) {
    const keys = new Set(['up arrow']);
    const side = turns % 4;
    const position = [-player.z, player.x, player.z, -player.x][side];
    // Begin the last turn earlier because of the speed pad before the Retour gate.
    if (position > (side === 3 ? 2 : 5)) {
      const remaining = ((((player.yaw + 90 * turns) % 360) + 360) % 360) - 90;
      if (remaining > 8) keys.add('right arrow');
      else turns++;
    }
    game.step(1 / 60, keys);
  }
  assert.equal(player.race.crossings, 10);
  assert.equal(game.hud.two.value, '2 / 2');
  assert.equal(game.outcome, 'win');
});

test('timed jumps and a slide protect all three lives on the opening stretch', async () => {
  const { game, player } = await completeGame('run');
  for (let frame = 0; frame < 360 && !game.outcome; frame++) {
    const d = player.runner?.distance ?? 0;
    const keys = new Set();
    if ((d >= 10 && d < 14) || (d >= 34 && d < 38)) keys.add('space');
    if (d >= 22 && d < 26) keys.add('down arrow');
    game.step(1 / 60, keys);
  }
  assert.ok(player.runner.distance > 40);
  assert.equal(game.hud.three.value, 3);
  assert.equal(game.score, 2);
});

test('the colour match can be won with keyboard painting and lost by staying still', async () => {
  const route = ['z', 'q', 's', 'd', 'd', 'z', 'q', 's'];
  for (const playing of [false, true]) {
    const { game } = await completeGame('paint');
    for (let frame = 0; frame < 2800 && !game.outcome; frame++) {
      const direction = route[Math.floor(frame / 150) % route.length];
      game.step(1 / 60, new Set(playing ? ['shift', 'f', direction] : []));
    }
    assert.equal(game.hud.one.value > game.hud.three.value, playing);
    assert.equal(game.outcome, playing ? 'win' : 'lose');
    assert.ok(game.elapsed >= 45);
  }
});
