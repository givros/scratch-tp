import test from 'node:test';
import assert from 'node:assert/strict';
import { toolbox } from '../src/palette.js';
import { studioBlock } from '../src/studio-blocks.js';
import { applyExampleSettings } from '../src/keyboard-connections.js';
import { blockTitle, describeBlock, demoKeys, exampleSetting, makeExample } from '../src/block-examples.js';
import { createRuntime } from '../src/runtime.js';
import { findBlock } from '../src/player.js';
import { validateScript } from '../src/blocks.js';

const asset = {
  id: 'a'.repeat(64),
  name: 'Nova',
  bytes: 64,
  size: { x: 1, y: 2, z: 1 },
  clips: ['Idle', 'Walk', 'Run', 'Jump'].map((name) => ({ name, duration: 0.9 })),
};

for (const group of toolbox().contents) {
  test('dictionary examples run in isolation — ' + group.name, () => {
    const errors = [];
    for (const { kind, ...block } of group.contents) {
      const { type } = block;
      try {
        assert.ok(describeBlock(type)?.length && blockTitle(type)?.length);
        const example = makeExample({ type, category: group.name, block }, asset);
        const { actor, objects, map } = example;
        assert.ok(findBlock(actor.script, type), 'missing block');
        validateScript(actor.script);
        const original = JSON.stringify(objects);
        const game = createRuntime(objects, undefined, map);
        game.pointer = { point: { x: 1, y: 0, z: 1 }, down: true, pressed: true };
        for (let frame = 0; frame < 110; frame++) {
          game.step(1 / 30, demoKeys(example, game.elapsed));
          if (game.outcome) break;
        }
        if (example.output && example.output !== 'color') assert.ok(game.variables.size > 0, 'no result');
        assert.equal(game.graphWarning || '', '');
        assert.equal(JSON.stringify(objects), original);
        if (
          [
            'studio_landed',
            'studio_scoreChanged',
            'studio_contact',
            'studio_whenClone',
            'studio_enterMaterial',
            'studio_clockEnded',
            'studio_gatePassed',
            'studio_raceFinished',
            'studio_animationEnded',
            'studio_clicked',
            'studio_receive',
            'studio_raceHit',
            'studio_enterPaint',
            'studio_lapComplete',
          ].includes(type)
        ) {
          assert.equal(game.score, 1, 'event should fire exactly once');
        }
        if (type === 'operator_multiply') assert.equal(game.variables.get('Number:Résultat'), 12);
        if (type === 'game_collect') assert.equal(game.score, 1);
      } catch (error) {
        errors.push(type + ' ' + error.message.slice(0, 100));
      }
    }
    assert.deepEqual(errors, []);
  });
}

function runWithSetting(key, input, value, frames = 120) {
  const type = 'studio_' + key;
  const group = toolbox().contents.find((group) => group.contents.some((entry) => entry.type === type));
  const block = group.contents.find((entry) => entry.type === type);
  const demo = makeExample({ type, block, category: group.name }, asset);
  const [name, setting] = exampleSetting(demo);
  assert.equal(name, input);
  setting.shadow.fields.NUM = value;
  const game = createRuntime(demo.objects, undefined, demo.map);
  for (let frame = 1; frame <= frames; frame++) game.step(1 / 60, demoKeys(demo, frame / 60));
  return { game, actor: game.objects[0], block, example: demo.block };
}

test('braking slows the robot until it stops and the force changes the stopping distance', () => {
  const slow = runWithSetting('brake', 'force', 2);
  const fast = runWithSetting('brake', 'force', 6);
  assert.equal(slow.actor.velocity.x, 0);
  assert.equal(fast.actor.velocity.x, 0);
  assert.ok(fast.actor.x < slow.actor.x);
});

test('dictionary settings change the visible action in the running and vision examples', () => {
  const walk = runWithSetting('playerMove', 'run', 2, 60);
  const run = runWithSetting('playerMove', 'run', 5, 60);
  assert.ok(run.actor.x > walk.actor.x);
  for (const [angle, result] of [[120, false], [360, true]]) {
    const { game } = runWithSetting('seesPlayer', 'angle', angle);
    assert.equal(game.variables.get('Boolean:Résultat'), result);
  }
});

test('using a dictionary block keeps the branch and value tested in the preview', () => {
  const { game, block, example } = runWithSetting('selectNumber', 'a', 42);
  assert.equal(game.variables.get('Number:Résultat'), 42);
  applyExampleSettings(block, example.inputs, example.fields);
  assert.equal(block.inputs.test.shadow.fields.value, 'true');
  assert.equal(block.inputs.a.shadow.fields.NUM, 42);
});

test('copying an example copies vector coordinates and leaves preview object IDs behind', () => {
  const vector = { x: 2, y: 1, z: 3 };
  const block = studioBlock('place');
  const example = studioBlock('place', { target: 'preview-id', position: vector });
  applyExampleSettings(block, example.inputs);
  assert.equal(block.inputs.target.shadow.fields.value, 'self');
  for (const [axis, value] of Object.entries(vector))
    assert.equal(block.inputs.position.shadow.inputs[axis].shadow.fields.NUM, value);
});
