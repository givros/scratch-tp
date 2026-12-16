import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Mesh, Vector3 } from 'three';
import { readFile } from 'node:fs/promises';
import { adventureProject } from '../src/adventure.js';
import { createChaseCamera, updateForeground } from '../src/chase-camera.js';
import { parseGlb } from '../src/glb.js';
import { makeObject, footprintExtents } from '../src/catalog.js';
import { playerSettings, playerScript, findBlock, suggestClips, designatePlayer } from '../src/player.js';
import { createRuntime } from '../src/runtime.js';
import { supportHeight } from '../src/terrain.js';
import { readProject, additionalObject } from '../src/project.js';
import { studioBlock } from '../src/studio-blocks.js';

test('the bundled adventure round trips, grounds its scenery and can be crossed under Scratch control', async (t) => {
  const bytes = await readFile(new URL('../src/assets/pilot.glb', import.meta.url));
  const asset = await parseGlb(bytes);
  t.after(() => asset.dispose());
  const project = readProject(
    JSON.stringify(adventureProject({ ...asset, id: 'a'.repeat(64), bytes: bytes.length, name: 'Nova' })),
  );
  const { objects, map } = project;
  for (const actor of objects) {
    assert.equal(actor.graph.nodes.length, 0);
    if (actor.kind !== 'heart') assert.equal(supportHeight(map, actor, true), actor.y, actor.name);
  }
  const game = createRuntime(objects, undefined, map);
  for (let i = 0; i < 165; i++) game.step(1 / 60, new Set(['z', 'shift']), Math.PI);
  assert.equal(game.score, 4);
  assert.equal(game.objects[0].locomotion.state, 'idle');
  assert.equal(game.objects[0].animation.index, 1);
  assert.ok(game.objects[0].z > 6);
  assert.equal(game.camera.mode, 'thirdPerson');
  assert.deepEqual(game.activeStacks(objects[0].id), [0]);
  assert.equal(objects.filter((o) => o.kind === 'coin' && o.visible).length, 4);
});
test('editing the player preserves nested Scratch reporters and assigns exactly one role', () => {
  const actor = makeObject('glb', 'Pilot', 0, 0, { size: { x: 0.5, y: 2, z: 1 } });
  const settings = playerSettings(actor);
  actor.script = playerScript({}, settings);
  const move = findBlock(actor.script, 'studio_playerMove');
  move.inputs.walk.block = studioBlock('score');
  settings.move.walk = 7;
  settings.move.run = 8;
  settings.move.keys = 'wasd';
  actor.script = playerScript(actor.script, settings);
  assert.equal(actor.script.blocks.blocks.length, 2);
  assert.equal(findBlock(actor.script, 'studio_playerMove').inputs.walk.block.type, 'studio_score');
  assert.deepEqual(playerSettings(actor), settings);
  designatePlayer([actor], actor, -90);
  assert.equal(footprintExtents(actor).x, 0.5);
  const copy = additionalObject([actor], 'glb', actor);
  assert.equal(copy.player, undefined);
  designatePlayer([actor, copy], copy, 180);
  assert.equal(actor.player, undefined);
  assert.ok(copy.player);
  assert.equal(copy.facing, 180);
  assert.deepEqual(
    suggestClips(
      ['Walk_Left', 'COURSE', 'Repos', 'Saut', 'WalkForward', 'Walk'].map((name, i) => ({
        name,
        duration: i === 5 ? 0 : 1,
      })),
    ),
    { idle: 3, walk: 5, run: 2, jump: 4 },
  );
});
test('third person camera orbits, zooms and clears nearby solids without moving the player', () => {
  const player = makeObject('robot', 'Hero', 0, 0, { player: true });
  const game = { objects: [player], camera: { target: player.id, distance: 5.5, height: 1.25, pitch: 15 } };
  const actors = new Map([[player.id, { object: player }]]);
  const surface = { intersect: () => null };
  const chase = createChaseCamera();
  chase.start(game);
  const update = () => chase.update(game, actors, surface, 1.6, 0.1);
  const first = update();
  assert.ok(first.camera.position.z < -5);
  const pivot = new Vector3(0, 1.25, 0);
  chase.orbit(100, 20);
  chase.wheel(-400);
  const rotated = update();
  assert.ok(rotated.camera.position.x > 1);
  assert.ok(rotated.camera.position.distanceTo(pivot) < 4.5);
  chase.reset();
  const box = makeObject('cube', 'Wall', 0, -2);
  const root = new Mesh(new BoxGeometry(2, 2.5, 1));
  root.position.set(0, 1.25, -2);
  root.updateMatrixWorld();
  actors.set(box.id, { object: box, root });
  const lifted = update();
  assert.ok(lifted.pitch > first.pitch);
  assert.ok(lifted.camera.position.y > 2.5);
  box.visible = false;
  assert.equal(update().pitch, first.pitch);
  assert.equal(player.z, 0);
  root.geometry.dispose();
  root.material.dispose();
});

test('a lamp, tree or opponent crossing the view fades without pitching the camera or losing solidity', () => {
  const hero = makeObject('robot', 'Hero', 0, 0, { player: true });
  const game = { objects: [hero], camera: { target: hero.id, distance: 5.5, height: 1.25, pitch: 15 } };
  const target = { object: hero };
  const actors = new Map([[hero.id, target]]);
  const chase = createChaseCamera();
  const draw = () => {
    const { camera } = chase.update(game, actors, { intersect: () => null }, 1.6, 1 / 120);
    updateForeground(actors, camera, target);
    return camera.position.clone();
  };
  const start = draw();
  for (const kind of ['lamp', 'tree', 'robot']) {
    const object = makeObject(kind, kind, 0, -1.5);
    const root = new Mesh(new BoxGeometry(0.5, 3, 0.5));
    actors.set(object.id, { object, root });
    for (const x of [-2, -0.5, 0, 0.5, 2]) {
      object.x = x;
      root.position.set(x, 1.5, object.z);
      root.updateMatrixWorld();
      assert.ok(draw().distanceTo(start) < 1e-8);
      if (x === 0) assert.ok(root.material.opacity < 0.2 && root.material.transparent);
      assert.ok(object.solid && object.visible);
    }
    assert.equal(root.material.opacity, 1);
    assert.equal(root.material.transparent, false);
    actors.delete(object.id);
    root.geometry.dispose();
    root.material.dispose();
  }
});
