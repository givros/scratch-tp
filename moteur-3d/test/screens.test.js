import test from 'node:test';
import assert from 'node:assert/strict';
import { readScreens, defaultScreens, pauseScreen } from '../src/screens.js';
import { readProject } from '../src/project.js';
import { createRuntime } from '../src/runtime.js';
import { makeObject } from '../src/catalog.js';
import { validateScript } from '../src/blocks.js';
import { studioBlock as b } from '../src/studio-blocks.js';
import { stack } from '../src/lessons/code-steps.js';

function object(...stacks) {
  const script = { blocks: { languageVersion: 0, blocks: stacks } };
  validateScript(script);
  return makeObject('robot', 'Nova', 0, 0, { script, player: true });
}

const receive = (signal, ...commands) => stack(b('receive', { signal }), ...commands);
const add = (amount, item = 'Clé') => b('inventoryAdd', { amount, item });
const count = b('displayValue', { label: 'Clés', value: b('inventoryCount') });

test('the editor saves custom screens, button signals and widget anchors in a portable project', () => {
  const base = { version: 1, title: 'La forteresse', objects: [object(receive('récolte', add(1)))] };
  assert.equal(readProject(JSON.stringify(base)).screens, undefined);
  const screens = defaultScreens();
  screens.menu.enabled = true;
  screens.menu.buttons.push({ text: 'Récolter', action: 'signal', signal: 'récolte' });
  screens.hud.enabled = true;
  screens.hud.widgets.push({ slot: 1, kind: 'text', text: 'Attention', action: 'signal', signal: 'signal' });
  screens.win.enabled = true;
  screens.win.color = '#000000';
  screens.win.caption = 'Tu as trouvé la sortie !';
  screens.win.buttons[0].action = 'next';
  const restored = readProject(JSON.stringify({ ...base, screens }));
  assert.deepEqual(restored.screens, screens);
  assert.notEqual(screens.menu.buttons, restored.screens.menu.buttons);
});

test('resuming a game skips start signals and only keeps an enabled menu’s exit option', () => {
  const screens = defaultScreens();
  const exit = { action: 'exit', text: 'Sortir', signal: 'départ' };
  screens.menu.enabled = true;
  screens.menu.buttons = [{ text: 'Explorer', action: 'signal', signal: 'cadeau' }, exit];
  const pause = pauseScreen(screens);
  assert.deepEqual(
    pause.buttons.map((button) => button.action),
    ['start', 'exit'],
  );
  assert.equal(pause.buttons[0].text, 'Reprendre');
  assert.equal(pause.buttons[1].text, 'Sortir');
  assert.equal(screens.menu.buttons[0].signal, 'cadeau');
  screens.menu.enabled = false;
  assert.equal(pauseScreen(screens).buttons.length, 1);
});

test('rejects invalid colours, menus with no play action, invalid button actions and overlapping widgets', () => {
  for (const edit of [
    (s) => (s.win.color = 'url()'),
    (s) => (s.menu.buttons[0].action = 'exit'),
    (s) => (s.lose.buttons[0].action = 'next'),
    (s) => (s.hud.widgets[0].slot = 8),
    (s) => s.hud.widgets.push({ ...s.hud.widgets[0], slot: 1 }),
    (s) => s.hud.widgets.push({ ...s.hud.widgets[0], kind: 'text' }),
    (s) => (s.menu.buttons[0].signal = 'x'.repeat(41)),
  ]) {
    const data = defaultScreens();
    edit(data);
    assert.throws(() => readScreens(data), /Écran/);
  }
  assert.equal(readScreens(), undefined);
  assert.deepEqual(readScreens({}), defaultScreens());
});

test('game buttons send one standard Scratch signal and the bag selection can consume an item', () => {
  const source = object(
    receive('récolte', add(2), count),
    receive('Clé', add(-1), count),
    receive('vider', b('inventoryClear'), count),
  );
  const game = createRuntime([source]);
  for (const [signal, remaining] of [
    ['récolte', 2],
    ['Clé', 1],
    ['Clé', 0],
    ['Clé', 0],
    ['récolte', 2],
    ['vider', 0],
  ]) {
    game.broadcast(signal);
    game.step(1 / 4);
    assert.equal(game.hud.one.value, remaining);
    assert.equal(game.inventory.get('Clé') ?? 0, remaining);
    assert.equal(game.inventory.has('Clé'), !!remaining);
  }
  assert.equal(createRuntime([source]).inventory?.size ?? 0, 0);
});

test('showing and hiding the inventory preserves its contents and has no effect on the score', () => {
  const game = createRuntime([
    object(
      receive('départ', add(1.7), add(2, 'Rubis'), add(-1, 'Or'), b('inventoryVisible')),
      receive('masquer', b('inventoryVisible', { mode: 'hide' })),
    ),
  ]);
  game.broadcast('départ');
  game.step(0.1);
  assert.equal(game.inventoryVisible, true);
  game.broadcast('masquer');
  game.step(0.1);
  assert.equal(game.inventoryVisible, false);
  assert.deepEqual(
    [...game.inventory],
    [
      ['Clé', 1],
      ['Rubis', 2],
    ],
  );
  assert.equal(game.score, 0);
});
