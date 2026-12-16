import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Box3 } from 'three';
import { makeObject, specFor } from '../src/catalog.js';
import { parseGlb } from '../src/glb.js';
import { readProject } from '../src/project.js';
import { runProject, runnerScript } from '../src/run-project.js';
import { makeRobot } from '../src/robot.js';
import { createRuntime } from '../src/runtime.js';
import { renderPose } from '../src/render-pose.js';
import { runnerProp, RUNNER_KINDS, slidePose } from '../src/runner-props.js';
import { disposeTree } from '../src/shapes.js';
import { findBlock } from '../src/player.js';
import { createMap } from '../src/terrain.js';

const asset = {
  id: 'a'.repeat(64),
  name: 'Pilot',
  bytes: 623632,
  size: { x: 1.1386, y: 2, z: 0.8323 },
  clips: ['Idle', 'Walk', 'Run', 'Jump'].map((name, i) => ({ name, duration: [3.2, 0.6, 0.48, 0.86][i] })),
};
const dt = 1 / 60;
const keys = (...names) => new Set(names);
const race = () => {
  const project = readProject(JSON.stringify(runProject(asset)));
  return createRuntime(project.objects, undefined, project.map);
};

test('the lane change, slide and scrolling track advance on the same display frames', () => {
  const game = race();
  const hero = game.objects[0];
  const stripe = game.objects.find((o) => o.kind === 'laneMark' && Math.abs(o.z) < 10);
  const hurdle = game.objects.find((o) => o.kind === 'hurdle');
  game.step(0.1);
  const samples = [];
  for (let i = 0; i < 3; i++) {
    game.step(i === 0 ? dt : dt / 2, keys('right arrow', 'down arrow'));
    const { x, slide } = renderPose(hero, game);
    samples.push([x, slide, renderPose(stripe, game).z, renderPose(hurdle, game).z]);
  }
  for (let i = 0; i < samples[0].length; i++) {
    const [a, b, c] = samples.map((frame) => frame[i]);
    assert.ok(a < b && b < c);
    assert.ok(Math.abs((a + c) / 2 - b) < 1e-8);
  }
  stripe.z -= 60;
  assert.equal(renderPose(stripe, game), null);
});

test('a standard project round-trip preserves the editable runner and a single hit per obstacle', () => {
  const game = race();
  const hero = game.objects[0];
  assert.ok(findBlock(hero.script, 'studio_raceRows'));
  assert.ok(findBlock(hero.script, 'studio_increment'));
  assert.deepEqual(hero.graph.nodes, []);
  game.step(1);
  assert.equal(hero.locomotion.state, 'run');
  assert.equal(hero.animation.index, 3);
  assert.equal(game.score, 2);
  assert.equal(game.hud.three.value, 3);
  game.step(1);
  assert.equal(game.hud.three.value, 2);
  assert.notEqual(hero.color, '#ffffff');
  game.step(0.2);
  assert.equal(hero.color, '#ffffff');
  assert.equal(game.hud.three.value, 2);
  for (let i = 0; i < 4; i++) game.step(1);
  assert.equal(game.outcome, 'lose');
  assert.equal(game.hud.three.value, 0);
  assert.equal(game.hud.one.value, 36);
  const end = hero.runner.distance;
  game.step(1);
  assert.equal(hero.runner.distance, end);
});

test('one jump clears a barrier and a timed slide clears the drone without changing scale', () => {
  const game = race(),
    hero = game.objects[0];
  game.step(1);
  game.step(0.5);
  game.step(0.45, keys('up arrow'));
  assert.ok(hero.airborne);
  assert.ok(hero.y > 6.7);
  assert.equal(hero.animation.index, 4);
  game.step(0.7, keys('up arrow'));
  assert.equal(hero.airborne, false);
  game.step(0.7);
  game.step(0.4, keys('s'));
  assert.equal(hero.runner.slide, 1);
  assert.equal(hero.scale, 1);
  game.step(0.65, keys('s'));
  assert.equal(hero.runner.slide, 0);
  assert.equal(game.hud.three.value, 3);
});

test('left and right presses can follow every gold trail through six loops at increasing speed', () => {
  const game = race(),
    hero = game.objects[0];
  const count = game.objects.length;
  const coins = game.objects.filter((o) => o.kind === 'coin');
  const startZ = hero.z;
  let previous = false;
  for (let i = 0; i < 2400; i++) {
    const next = coins.filter((o) => o.visible && o.z <= hero.z + 0.3).sort((a, b) => b.z - a.z)[0];
    const held = new Set();
    if (next && !previous && hero.runner) {
      const target = next.x / 3 + 2;
      if (target !== hero.runner.lane) held.add(target > hero.runner.lane ? 'right arrow' : 'q');
    }
    previous = held.size > 0;
    game.step(dt, held);
  }
  assert.equal(game.outcome, null);
  assert.equal(game.objects.length, count);
  assert.equal(game.hud.three.value, 3);
  assert.equal(game.score, 150);
  assert.equal(game.hud.two.value, 150);
  assert.equal(hero.z, startZ);
  assert.equal(hero.runner.speed, 10.5);
  assert.equal(game.hud.one.value, 362);
  for (const item of game.objects) assert.ok(Math.abs(item.x) <= 21 && Math.abs(item.z) <= 42);
});

test('standalone controller changes one lane per press and stops at the edge, with no input after reassignment', () => {
  const source = makeObject('robot', 'Nova', 0, 3, { player: true });
  source.script = runnerScript(source);
  const lanes = findBlock(source.script, 'studio_raceLanes');
  lanes.inputs.count.shadow.fields.NUM = 5;
  lanes.inputs.width.shadow.fields.NUM = 1.5;
  const map = createMap(12, 12);
  const active = createRuntime([source], undefined, map);
  const hero = active.objects[0];
  active.step(0.5, keys('q'));
  assert.equal(hero.x, -1.5);
  active.step(0.5, keys('q'));
  assert.equal(hero.x, -1.5);
  active.step(dt);
  active.step(0.5, keys('left arrow'));
  assert.equal(hero.x, -3);
  active.step(1);
  const stop = hero.z;
  active.step(1);
  assert.equal(stop, hero.z);
  assert.equal(hero.runner.speed, 0);
  assert.equal(hero.runner.stride, 0);
  assert.ok(Math.abs(hero.runner.distance - (3 - stop)) < 1e-8);
  assert.equal(active.camera.yaw, 0);
  delete source.player;
  const inactive = createRuntime([source], undefined, map);
  inactive.step(1, keys('left arrow', 'space'));
  assert.equal(inactive.objects[0].runner, undefined);
  assert.equal(inactive.objects[0].z, 3);
  assert.equal(inactive.camera.mode, 'free');
  assert.ok(!inactive.hud?.one);
});

test('lane scenery has matching render and collision bounds, and clones have independent buffers', () => {
  for (const [kind, { color }] of Object.entries(RUNNER_KINDS)) {
    const first = runnerProp(kind, color),
      copy = runnerProp(kind, color);
    assert.notEqual(first.children[0].geometry, copy.children[0].geometry);
    const box = new Box3().setFromObject(first, true);
    const spec = specFor({ kind });
    for (const [a, b] of [
      [box.min.y, 0],
      [box.max.y, spec.height],
      [box.max.x, spec.halfX],
      [box.max.z, spec.halfZ],
    ]) {
      assert.ok(Math.abs(a - b) < 0.005, kind);
    }
    disposeTree(first);
    disposeTree(copy);
  }
});

test('Nova keeps a planted boot through the slide, clears the drone and returns to the unchanged clip', async (t) => {
  const model = await parseGlb(await readFile(new URL('../src/assets/pilot.glb', import.meta.url)));
  const root = model.instantiate();
  t.after(() => {
    root.userData.dispose();
    model.dispose();
  });
  for (let frame = 0; frame < 12; frame++) {
    root.userData.pose({ index: 3, time: frame * 0.04 });
    const before = new Box3().setFromObject(root, true);
    for (const step of [1, 2, 3, 4, 5, 6, 6, 5, 4, 3, 2, 1]) {
      slidePose(root, { runner: { slide: step / 6 } });
      root.updateMatrixWorld();
      const bounds = new Box3().setFromObject(root, true);
      assert.ok(Math.abs(bounds.min.y) < 0.002);
      if (step === 6) assert.ok(bounds.max.y < 1.34);
    }
    slidePose(root, {});
    root.updateMatrixWorld();
    const after = new Box3().setFromObject(root, true);
    assert.ok(after.equals(before));
  }
});

test('the built-in robot extends its leg joints for a slide and returns to a normal stride', () => {
  const robot = makeRobot();
  function sample(time, slide) {
    robot.userData.animate(time, 1);
    slidePose(robot, { kind: 'robot', runner: { slide } });
    robot.updateMatrixWorld();
    return new Box3().setFromObject(robot, true);
  }
  const start = sample(0, 0);
  for (let i = 0; i < 16; i++) {
    const step = Math.min(1, i / 6, (16 - i) / 6);
    const bounds = sample(i / 60, step);
    assert.ok(Math.abs(bounds.min.y) < 0.001);
    if (step === 1) assert.ok(bounds.max.y < 1.34);
  }
  assert.ok(start.equals(sample(0, 0)));
  disposeTree(robot);
});
