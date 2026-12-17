import test from 'node:test';
import assert from 'node:assert/strict';
import { makeObject as obj, footprintsOverlap } from '../src/catalog.js';
import { createMap, tileAt } from '../src/terrain.js';
import { studioBlock as b } from '../src/studio-blocks.js';
import { stack, condition } from '../src/lessons/code-steps.js';
import { createRuntime } from '../src/runtime.js';

function setup(...blocks) {
  const guard = obj('robot', 'Garde', -3, 0, { yaw: 90 });
  const player = obj('robot', 'Pilote', 3, 0, { player: true });
  const wall = obj('crate', 'Caisse', 0, 0);
  guard.script.blocks = { languageVersion: 0, blocks: [stack(b('tick'), ...blocks)] };
  return { guard, player, wall };
}
function run(game, check = () => {}, steps = 240) {
  for (let f = 0; f < steps; f++) {
    game.step(1 / 60);
    check(game.objects[0], game.objects[1], f);
  }
}
test('vision respects field of view, walls, height, visibility and proximity through a wall', () => {
  const { guard, player, wall } = setup(
    condition(b('seesPlayer'), b('addScore', { value: 10 })),
    condition(b('playerNear'), b('addScore', { value: 1 })),
  );
  const map = createMap(16, 12);
  const game = createRuntime([guard, player, wall], undefined, map);
  const [npc, hero, crate] = game.objects;
  function change() {
    const s = game.score;
    game.step(1 / 60);
    return game.score - s;
  }
  assert.equal(change(), 1);
  crate.visible = false;
  assert.equal(change(), 11);
  npc.yaw = -90;
  assert.equal(change(), 1);
  npc.yaw = 90;
  tileAt(map, 0, 0).height = 3;
  assert.equal(change(), 1);
  tileAt(map, 0, 0).height = 0;
  hero.visible = false;
  assert.equal(change(), 0);
  hero.visible = true;
  hero.x = 5;
  assert.equal(change(), 10);
});
test('pursuit reaches a moving player behind a rotated obstacle without clipping', () => {
  const { guard, player, wall } = setup(b('chasePlayer'));
  wall.yaw = 35;
  const game = createRuntime([guard, player, wall]);
  let detour = false;
  run(game, (npc, hero, i) => {
    if (i === 90) hero.z = 2;
    if (Math.abs(npc.z) > 1) detour = true;
    assert.equal(footprintsOverlap(npc, wall), false);
  });
  assert.ok(detour);
  assert.ok(game.api.touching(game.objects[0], game.objects[1]));
});
test('a path goes around an elevated ridge and reacts to a newly closed passage', () => {
  const { guard, player, wall } = setup();
  guard.script.blocks = { languageVersion: 0, blocks: [stack(b('tick'), b('pathTo', { target: player.id }))] };
  const map = createMap(14, 11);
  for (let z = -2; z <= 2; z++) tileAt(map, 0, z).height = 2;
  wall.visible = false;
  const game = createRuntime([guard, player, wall], undefined, map);
  run(
    game,
    (npc, hero, i) => {
      if (i === 30) {
        const w = game.objects[2];
        w.x = 1;
        w.z = npc.z < 0 ? -3 : 3;
        w.visible = true;
      }
      assert.ok(npc.y < 0.5);
    },
    420,
  );
  assert.ok(game.api.touching(game.objects[0], game.objects[1]));
});
test('guards change direction at both patrol markers and stop when the player is missing', () => {
  const { guard } = setup();
  const a = obj('flag', 'A', -2, 0),
    b2 = obj('flag', 'B', 2, 0);
  guard.script.blocks = { languageVersion: 0, blocks: [stack(b('tick'), b('patrol', { a: a.id, b: b2.id }))] };
  const game = createRuntime([guard, a, b2]);
  let right = false,
    back = false;
  run(game, (npc) => {
    if (npc.x > 1) right = true;
    if (right && npc.x < -1) back = true;
  });
  assert.ok(back);
  const missing = createRuntime([setup(b('chasePlayer')).guard]);
  run(missing);
  assert.equal(missing.objects[0].x, -3);
});
