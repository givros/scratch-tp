import test from 'node:test';
import assert from 'node:assert/strict';
import { jumpScript, validateScript } from '../src/blocks.js';
import { makeObject } from '../src/catalog.js';
import { migrateScripts } from '../src/migrate.js';
import { readProject } from '../src/project.js';
import { createRuntime } from '../src/runtime.js';

const frame = 1 / 60;
const node = (type, values = {}, id = type) => ({ id, type, values, x: 0, y: 0 });
const wire = (from, out, to, input = 'in') => ({ from, out, to, in: input });
const chain = (...list) => list.slice(1).map((next, i) => wire(list[i], 'out', next));
const graph = (nodes, links) => ({ nodes: nodes.map((item) => (typeof item === 'string' ? node(item) : item)), links });

test('old island keeps the jump script and wins on the last crystal', () => {
  const script = jumpScript();
  script.workspaceComments = [{ id: 'note', text: 'Nova', x: 400, y: 20, width: 140, height: 75 }];
  const hero = makeObject('robot', 'Nova', 0, 0, {
    script,
    graph: graph(
      ['tick', 'drive', 'contact', 'collect', 'branch', 'win'],
      [
        ...chain('tick', 'drive'),
        ...chain('contact', 'collect', 'branch'),
        wire('collect', 'empty', 'branch', 'test'),
        wire('branch', 'yes', 'win'),
      ],
    ),
  });
  const objects = [hero, makeObject('crystal', 'A'), makeObject('crystal', 'B', 2, 0)];
  assert.equal(migrateScripts({ objects }), 0);
  assert.deepEqual(hero.graph, { nodes: [], links: [] });
  validateScript(hero.script);
  assert.deepEqual(hero.script.workspaceComments, script.workspaceComments);
  const [jump, drive, contact] = hero.script.blocks.blocks;
  assert.deepEqual(jump, jumpScript().blocks.blocks[0]);
  assert.ok(drive.y > jump.y && contact.y > drive.y);
  assert.equal(drive.next.block.type, 'studio_drive');
  const condition = contact.next.block.next.block;
  assert.equal(condition.type, 'control_if');
  assert.equal(condition.inputs.CONDITION.block.inputs.OPERAND1.block.type, 'studio_count');
  const saved = JSON.stringify(objects);
  assert.equal(migrateScripts({ objects }), 0);
  assert.equal(JSON.stringify(objects), saved);
  const project = readProject(JSON.stringify({ version: 1, title: 'Island', objects }));
  const game = createRuntime(project.objects);
  game.step(frame);
  assert.equal(game.score, 1);
  assert.equal(game.outcome, null);
  game.step(1, new Set(['right arrow']));
  assert.equal(game.score, 2);
  assert.equal(game.outcome, 'win');
});

test('the windmill uses the flag hat, preserves animation settings and spins each frame', () => {
  const mill = makeObject('glb', 'Mill', 0, 0, {
    clips: [{ name: 'Sails', duration: 1 }],
    graph: graph(
      ['start', node('playAnimation', { index: 1 }), 'tick', node('spin', { speed: 60 })],
      [...chain('start', 'playAnimation'), ...chain('tick', 'spin')],
    ),
  });
  assert.equal(migrateScripts({ objects: [mill] }), 0);
  const [flag, tick] = mill.script.blocks.blocks;
  assert.equal(flag.type, 'event_whenflagclicked');
  assert.equal(flag.next.block.type, 'studio_playAnimation');
  assert.equal(tick.next.block.type, 'studio_spin');
  const game = createRuntime([mill]);
  game.step(frame);
  assert.equal(game.objects[0].animation.index, 1);
  assert.equal(game.objects[0].animation.loop, true);
  assert.equal(game.objects[0].yaw, 1);
});

test('pickup overlap follows the player and adds a single point', () => {
  const hero = makeObject('robot', 'Nova', 0, 0, { player: true });
  const coin = makeObject('coin', 'Coin', 0, 0, {
    graph: graph(
      ['tick', 'branch', 'hide', 'addScore', 'player', 'overlap'],
      [
        ...chain('tick', 'branch'),
        wire('branch', 'yes', 'hide'),
        ...chain('hide', 'addScore'),
        wire('player', 'value', 'overlap', 'target'),
        wire('overlap', 'hit', 'branch', 'test'),
      ],
    ),
  });
  const objects = [hero, coin];
  assert.equal(migrateScripts({ objects }), 0);
  const overlap = coin.script.blocks.blocks[0].next.block.inputs.CONDITION.block;
  assert.equal(overlap.inputs.target.block.type, 'studio_player');
  const game = createRuntime(objects);
  game.step(3 * frame);
  assert.equal(game.score, 1);
  assert.equal(game.objects[1].visible, false);
});

test('key hats, conditional stacks, waits and reporter output selection survive conversion', () => {
  const actor = makeObject('robot', 'Nova', 0, 0, {
    graph: graph(
      [
        node('key', { key: 'a' }),
        'delay',
        node('branch', { test: false }),
        'lose',
        'addScore',
        node('split', { vector: { x: 1, y: 3, z: 2 } }),
        node('key', { key: 'shift' }, 'sprint'),
        'hide',
      ],
      [
        ...chain('key', 'delay', 'branch'),
        wire('branch', 'yes', 'lose'),
        wire('branch', 'no', 'addScore'),
        wire('split', 'y', 'addScore', 'value'),
        ...chain('sprint', 'hide'),
      ],
    ),
  });
  assert.equal(migrateScripts({ objects: [actor] }), 0);
  const [hat, sprint] = actor.script.blocks.blocks;
  assert.equal(hat.type, 'event_whenkeypressed');
  assert.equal(hat.fields.KEY_OPTION, 'a');
  assert.equal(hat.next.block.type, 'control_wait');
  const branch = hat.next.block.next.block;
  assert.equal(branch.type, 'control_if_else');
  assert.equal(branch.inputs.SUBSTACK2.block.inputs.value.block.fields.output, 'y');
  assert.equal(sprint.type, 'studio_key');
  const game = createRuntime([actor]);
  game.step(1, new Set(['a']));
  assert.equal(game.score, 0);
  game.step(frame, new Set(['shift']));
  assert.equal(game.score, 3);
  assert.equal(game.objects[0].visible, false);
});

test('ordered sequences reuse expressions and retain literal values under linked reporters', () => {
  const hero = makeObject('robot', 'Nova', 0, 0, {
    graph: graph(
      ['start', 'sequence', 'setScore', node('addScore', { value: 17 }), node('add', { a: 2, b: 3 })],
      [
        ...chain('start', 'sequence'),
        wire('sequence', 'a', 'setScore'),
        wire('sequence', 'b', 'addScore'),
        wire('add', 'value', 'setScore', 'value'),
        wire('add', 'value', 'addScore', 'value'),
      ],
    ),
  });
  assert.equal(migrateScripts({ objects: [hero] }), 0);
  const set = hero.script.blocks.blocks[0].next.block;
  assert.equal(set.type, 'studio_setScore');
  assert.equal(set.next.block.type, 'studio_addScore');
  assert.equal(set.next.block.inputs.value.shadow.fields.NUM, 17);
  assert.notEqual(set.inputs.value.block, set.next.block.inputs.value.block);
  const game = createRuntime([hero]);
  game.step(frame);
  assert.equal(game.score, 10);
});

test('unsupported graphs remain untouched per actor, including disconnected cycles and oversized trees', () => {
  const nodes = Array.from({ length: 20 }, (_, i) => node('add', {}, String(i)));
  const links = nodes.slice(1).flatMap(({ id }, i) => ['a', 'b'].map((key) => wire(String(i), 'value', id, key)));
  const legacy = [
    graph(['tick', 'once', 'show'], chain('tick', 'once', 'show')),
    graph(['tick', 'addScore', 'delay', 'spin'], chain('tick', 'addScore', 'delay', 'spin')),
    graph(['tick', 'show', 'start', 'hide', 'spin'], [...chain('tick', 'show'), ...chain('hide', 'spin', 'hide')]),
    graph(['contact', 'hide'], [...chain('contact', 'hide'), wire('contact', 'other', 'hide', 'target')]),
    graph(
      ['collect', 'show', 'branch'],
      [...chain('collect', 'show', 'branch'), wire('collect', 'empty', 'branch', 'test')],
    ),
    graph(
      ['start', 'sequence', 'delay', 'hide'],
      [...chain('start', 'sequence'), wire('sequence', 'a', 'delay'), wire('sequence', 'b', 'hide')],
    ),
    graph(nodes, links),
  ].map((graph) => ({ graph, script: jumpScript() }));
  const original = structuredClone(legacy);
  const normal = { graph: graph(['tick', 'spin'], chain('tick', 'spin')) };
  assert.equal(migrateScripts({ objects: [...legacy, normal, {}] }), legacy.length);
  assert.deepEqual(legacy, original);
  assert.equal(normal.script.blocks.blocks[0].next.block.type, 'studio_spin');
});

test('legacy player controls become editable Scratch hats for the assigned GLB', () => {
  const actor = makeObject('glb', 'Player', 0, 0, {
    player: true,
    gravity: true,
    clips: [],
    graph: graph(
      ['playerStart', 'thirdPerson', 'playerJump', node('jump', { height: 2.4 }), 'playerTick', 'playerMove', 'locomotion'],
      [
        ...chain('playerStart', 'thirdPerson'),
        ...chain('playerJump', 'jump'),
        ...chain('playerTick', 'playerMove', 'locomotion'),
      ],
    ),
  });
  assert.equal(migrateScripts({ objects: [actor] }), 0);
  assert.equal(actor.script.blocks.blocks.length, 3);
  assert.equal(actor.script.blocks.blocks[1].next.block.inputs.HEIGHT.shadow.fields.NUM, 2.4);
  const game = createRuntime([actor]);
  game.step(0.2, new Set(['d', 'space']));
  assert.equal(game.camera.target, actor.id);
  assert.ok(game.objects[0].x > 0.4 && game.objects[0].y > 0);
});
