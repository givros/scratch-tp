import test from 'node:test';
import assert from 'node:assert/strict';
import { makeObject } from '../src/catalog.js';
import { numbers } from '../src/blocks.js';
import { studioBlock } from '../src/studio-blocks.js';
import { stack } from '../src/lessons/code-steps.js';
import { createRuntime } from '../src/runtime.js';
import { gameControls } from '../src/game-controls.js';
import { findBlock, hasController, playerScript, playerSettings } from '../src/player.js';

function player(...blocks) {
  return makeObject('robot', 'Nova', 0, 0, { player: true, script: { blocks: { blocks } } });
}

test('rebuilding controls leaves disconnected blocks intact and restores movement in play and export', () => {
  const loose = stack(studioBlock('playerMove', { walk: 7 }), studioBlock('locomotion'));
  const actor = player(loose);
  const walking = (standalone) => gameControls([actor], { standalone }).commands.some(([, name]) => name === 'Marcher');
  assert.equal(hasController(actor.script), false);
  assert.equal(walking(false), false);
  assert.equal(walking(true), false);
  const settings = playerSettings(actor);
  settings.move.walk = 3;
  actor.script = playerScript(actor.script, settings);
  assert.deepEqual(actor.script.blocks.blocks[0], loose);
  assert.equal(playerSettings(actor).move.walk, 3);
  assert.ok(walking(false) && walking(true));
  const game = createRuntime([actor]);
  game.step(0.1, new Set(['up arrow']));
  assert.ok(Math.abs(game.objects[0].z) > 0.2);
});

test('custom controls follow calls from an event and stop following unused or recursive definitions', () => {
  const extraState = { name: 'Piloter', args: [] };
  const call = () => ({ type: 'procedures_call', extraState });
  const actor = player(stack({ type: 'procedures_definition', extraState }, studioBlock('playerMove'), call()), call());
  assert.equal(hasController(actor.script), false);
  actor.script.blocks.blocks.push(stack(studioBlock('playerTick'), call()));
  assert.equal(hasController(actor.script), true);
  assert.equal(findBlock(actor.script, 'studio_locomotion'), undefined);
});

test('the configured jump keeps the original key, action and height without adding a second shortcut', () => {
  for (const jump of [numbers('game_jump', { HEIGHT: 2.4 }), studioBlock('jump', { height: 2.4 })]) {
    const actor = player(stack(studioBlock('key', { key: 'j' }), jump));
    const settings = playerSettings(actor);
    assert.equal(settings.jump.height, 2.4);
    settings.jump.height = 3;
    actor.script = playerScript(actor.script, settings);
    assert.equal(actor.script.blocks.blocks[0].next.block.type, jump.type);
    assert.equal(playerSettings(actor).jump.height, 3);
    const { commands } = gameControls([actor], { standalone: true });
    assert.deepEqual(
      commands.filter(([, name]) => name === 'Sauter'),
      [['J', 'Sauter']],
    );
    const game = createRuntime([actor]);
    game.step(0.1, new Set(['space']));
    assert.equal(game.objects[0].y, 0);
    game.step(0.1, new Set(['j']));
    assert.ok(game.objects[0].y > 0);
  }
});
