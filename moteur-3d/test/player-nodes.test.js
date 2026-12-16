import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three';
import { makeObject } from '../src/catalog.js';
import { createChaseCamera } from '../src/chase-camera.js';
import { renderPose } from '../src/render-pose.js';
import { starterProject } from '../src/example.js';
import { parseGlb } from '../src/glb.js';
import { createGraphEngine } from '../src/graph-runtime.js';
import { designatePlayer, playerScript, playerSettings } from '../src/player.js';
import { createRuntime } from '../src/runtime.js';
import { createMap, tileAt } from '../src/terrain.js';

const dt = 1 / 60;
const close = (x, y, tolerance = 1e-6) => assert.ok(Math.abs(x - y) < tolerance, x + ' ≈ ' + y);
const keys = (...held) => new Set(held);
const clips = ['Idle', 'Walk', 'Run', 'Jump'].map((name, i) => ({ name, duration: [3.2, 0.6, 0.48, 0.86][i] }));
const blank = createMap(32, 32);

function player(options = {}, settings = {}) {
  const avatar = makeObject('glb', 'Pilot', 0, 0, {
    player: true,
    gravity: true,
    clips,
    size: { x: 1.14, y: 2, z: 0.83 },
    ...options,
  });
  const defaults = playerSettings(avatar);
  for (const [k, p] of Object.entries(settings)) Object.assign(defaults[k], p);
  avatar.script = playerScript(avatar.script, defaults);
  return avatar;
}

function simulate(source = player(), others = []) {
  const game = createRuntime([source, ...others], createGraphEngine, blank);
  return { game, hero: game.objects[0] };
}

function view(game, hero) {
  const chase = createChaseCamera();
  chase.start(game);
  const entry = { object: hero };
  const actors = new Map([[hero.id, entry]]);
  const floor = { intersect: () => null };
  return (seconds, held) => {
    game.step(seconds, held, chase.yaw);
    entry.pose = renderPose(hero, game);
    const { camera } = chase.update(game, actors, floor, 16 / 9, seconds);
    return { ...entry.pose, eye: camera.position.clone() };
  };
}

test('the chase camera, GLB stride and player stay in sync at uneven display rates', () => {
  const { game, hero } = simulate();
  const draw = view(game, hero);
  for (const [held, speed, duration] of [
    [keys('z'), 2.2, 0.6],
    [keys('d', 'shift'), 5, 0.48],
  ]) {
    let prev = draw(2 * dt, held);
    for (let i = 0; i < 10; i++) {
      for (const seconds of [1 / 120, 1 / 144, 0.007, 0.036, 0.008, 0.01]) {
        const now = draw(seconds, held);
        close(Math.hypot(now.x - prev.x, now.z - prev.z), speed * seconds);
        close(now.eye.x - prev.eye.x, now.x - prev.x);
        close(now.eye.z - prev.eye.z, now.z - prev.z);
        close(now.eye.y, prev.eye.y);
        close((now.animation.time - prev.animation.time + duration) % duration, seconds);
        prev = now;
      }
    }
  }
});

test('walking up a ledge smooths the visible rise while physics stays on solid ground', () => {
  const map = createMap(16, 16);
  tileAt(map, 0, 1).height = 0.5;
  const game = createRuntime([player()], undefined, map);
  const hero = game.objects[0];
  const draw = view(game, hero);
  let prev = draw(dt, keys());
  let climbing = 0;
  for (let i = 0; i < 50; i++) {
    const now = draw(dt / 2, keys('z'));
    if (now.y > prev.y) {
      close(hero.y, 0.5);
      assert.ok(!hero.airborne && now.y - prev.y <= 0.063);
      climbing++;
    }
    assert.ok(now.eye.y >= prev.eye.y - 1e-8);
    prev = now;
  }
  assert.ok(climbing > 1);
  close(prev.y, 0.5);
});

test('one jump gives a single smooth rise and fall, including the landing', () => {
  for (const hz of [60, 120, 144]) {
    const { game, hero } = simulate();
    const draw = view(game, hero);
    const start = draw(dt, keys());
    let prev = start;
    let falling = false;
    let peak = 0;
    for (let i = 0; i < hz * 1.6; i++) {
      const current = draw(1 / hz, keys('space', 'z', 'shift'));
      if (current.eye.y < prev.eye.y) falling = true;
      if (falling) assert.ok(current.eye.y <= prev.eye.y + 1e-8);
      if (i > 3 && i < hz * 0.8) {
        assert.ok(current.animation.time > prev.animation.time);
        close(current.eye.z - prev.eye.z, 5 / hz);
      }
      peak = Math.max(peak, current.y);
      prev = current;
    }
    close(peak, 1.8, 0.005);
    close(prev.y, 0);
    close(prev.eye.y, start.eye.y, 0.001);
  }
});

test('the player template directs the camera once and leaves copied controllers inert', () => {
  const source = player(),
    passive = player({ x: 5 });
  designatePlayer([source, passive], source, 180);
  const { game, hero } = simulate(source, [passive]);
  game.step(dt);
  assert.equal(game.camera.target, hero.id);
  assert.equal(game.camera.mode, 'thirdPerson');
  close(game.camera.distance, 5.5);
  close(game.camera.height, 1.25);
  close(game.camera.pitch, 15);
  assert.equal(hero.locomotion.state, 'idle');
  assert.equal(hero.animation.index, 1);
  game.camera.pitch = 32;
  game.step(0.2, keys('d', 'space'));
  close(game.camera.pitch, 32);
  close(hero.x, 0.44);
  assert.ok(hero.airborne);
  const other = game.objects[1];
  close(other.x, 5);
  close(other.y, 0);
  assert.equal(other.locomotion, undefined);
  assert.equal(game.traces.get(passive.id)?.size ?? 0, 0);
});

test('camera-relative motion, arrow aliases and diagonal normalization are independent of frame rate', () => {
  for (const fps of [15, 60, 144]) {
    const { game, hero } = simulate();
    for (let i = 0; i < fps; i++) game.step(1 / fps, keys('z', 'up arrow', 'right arrow'), Math.PI / 2);
    close(hero.x, -2.2 / Math.SQRT2);
    close(hero.z, -2.2 / Math.SQRT2);
    close(hero.locomotion.distance, 2.2);
    close(hero.locomotion.speed, 2.2);
    assert.equal(hero.locomotion.state, 'walk');
    close(hero.animation.speed, 1);
    const heading = hero.yaw;
    game.step(dt, keys('down arrow'));
    assert.ok(Math.abs(hero.yaw - heading) > 0 && Math.abs(hero.yaw - heading) < 60);
    game.step(0.5, keys('down arrow'));
    close(Math.sin((hero.yaw * Math.PI) / 180), 0, 0.001);
    close(Math.cos((hero.yaw * Math.PI) / 180), 1, 0.001);
    game.step(dt, keys('z', 'down arrow'));
    assert.equal(hero.locomotion.state, 'idle');
  }
});

test('Shift press and release keep stride phase and playback rate follows actual speed', () => {
  const { game, hero } = simulate(player({}, { move: { walk: 1.1, run: 6, keys: 'wasd' } }));
  game.step(0.3, keys('w'));
  close(hero.locomotion.phase, 0.25);
  close(hero.animation.speed, 0.5);
  game.step(0.1, keys('w', 'shift'));
  close(hero.locomotion.phase, 0.5);
  close(hero.animation.speed, 1.2);
  assert.equal(hero.locomotion.state, 'run');
  assert.equal(hero.animation.index, 3);
  game.step(0.3, keys('w'));
  close(hero.locomotion.phase, 0.75);
  assert.equal(hero.animation.index, 2);
  close(hero.locomotion.distance, 1.26);
  game.step(0.25, keys('shift'));
  assert.equal(hero.locomotion.state, 'idle');
  close(hero.locomotion.speed, 0);
});

test('a held jump is one takeoff, does not loop in air and returns to a moving gait on landing', () => {
  const source = player();
  // Read the jump after the animation command, as in the actual player scripts.
  assert.equal(source.script.blocks.blocks.at(-1).type, 'event_whenkeypressed');
  const { game, hero } = simulate(source);
  const input = keys('space', 'z', 'shift');
  let previous = 0,
    peak = 0;
  for (let i = 0; i < 51; i++) {
    game.step(dt, input);
    assert.ok(hero.airborne);
    assert.equal(hero.locomotion.state, 'jump');
    assert.equal(hero.animation.index, 4);
    assert.equal(hero.animation.loop, false);
    assert.ok(hero.animation.time > previous);
    previous = hero.animation.time;
    peak = Math.max(peak, hero.y);
  }
  close(peak, 1.8, 0.002);
  game.step(dt, input);
  assert.equal(hero.locomotion.state, 'run');
  assert.equal(hero.animation.index, 3);
  assert.equal(hero.airborne, false);
  game.step(0.4, input);
  close(hero.y, 0);
  game.step(dt);
  game.step(dt, keys('space'));
  assert.ok(hero.airborne);
  assert.equal(hero.locomotion.state, 'jump');
});

test('a long fall holds the final airborne pose instead of replaying the jump', () => {
  const { game, hero } = simulate(player({ y: 16 }));
  game.step(1);
  assert.equal(hero.locomotion.state, 'jump');
  assert.equal(hero.animation.ended, true);
  const end = hero.animation.time;
  game.step(0.2);
  assert.equal(hero.animation.playing, false);
  close(hero.animation.time, end);
  game.step(0.2);
  assert.equal(hero.locomotion.state, 'idle');
});

test('obstructions stop animation even when movement and sprint keys stay down', () => {
  const wall = makeObject('cube', 'Wall', 0, 2);
  const { game, hero } = simulate(player(), [wall]);
  game.step(0.5, keys('down arrow', 'shift'));
  close(hero.z, 2 - 0.6 - 0.83 / 2, 0.001);
  assert.equal(hero.locomotion.state, 'idle');
  close(hero.locomotion.speed, 0);
  close(hero.locomotion.distance, hero.z);
  game.step(0.15, keys('up arrow'));
  assert.equal(hero.locomotion.state, 'walk');
});

test('an incomplete model adapts its one gait to both speeds and scales stride with the model', () => {
  const { game, hero } = simulate(player({ clips: [clips[1]], scale: 2 }));
  game.step(0.2, keys('z', 'shift'));
  assert.equal(hero.locomotion.state, 'run');
  assert.equal(hero.animation.index, 1);
  close(hero.animation.speed, 5 / (2.2 * 2));
  game.step(0.2, keys('z'));
  close(hero.animation.speed, 0.5);
  game.step(dt, keys('space'));
  assert.equal(hero.locomotion.state, 'jump');
  assert.equal(hero.animation.index, 0);
  const empty = simulate(player({ clips: [] }));
  empty.game.step(0.2, keys('q'));
  assert.equal(empty.hero.animation.index, 0);
  assert.equal(empty.hero.locomotion.state, 'walk');
  assert.ok(empty.hero.locomotion.phase > 0);
});

test('a designated player supersedes legacy movement without disabling other Scratch key actions', () => {
  const old = starterProject().objects[0];
  old.x = 6;
  old.z = 0;
  old.script.blocks.blocks[0].next.block.next = { block: { type: 'looks_hide' } };
  const source = player();
  const { game, hero } = simulate(source, [old]);
  game.step(0.2, keys('space', 'right arrow'));
  close(hero.x, 0.44);
  close(game.objects[1].x, 6);
  close(game.objects[1].y, 0);
  assert.equal(game.objects[1].visible, false);
  const nova = starterProject().objects[0];
  const initialX = nova.x;
  nova.player = true;
  nova.script = playerScript(nova.script, { ...playerSettings(nova), jump: { height: 0.5 } });
  const retained = simulate(nova);
  retained.game.step(0.225, keys('right arrow', 'space'));
  close(retained.hero.x - initialX, (13 * 2.2) / 60);
  close(retained.hero.y, 0.5, 0.002);
});

test('the supplied Pilot GLB alternates planted feet at walking and running speeds', async (t) => {
  const asset = await parseGlb(await readFile(new URL('../src/assets/pilot.glb', import.meta.url)));
  const instance = asset.instantiate();
  t.after(() => {
    instance.userData.dispose();
    asset.dispose();
  });
  const legs = ['LeftAnkle', 'RightAnkle'].map((name) => instance.getObjectByName(name));
  for (const sprint of [false, true]) {
    const { game, hero } = simulate(player({ clips: asset.clips, size: asset.size }));
    const input = sprint ? keys('down arrow', 'shift') : keys('down arrow');
    const contacts = [[], []];
    for (let i = 0; i < (sprint ? 28 : 36); i++) {
      game.step(dt, input);
      instance.position.z = hero.z;
      instance.userData.pose(hero.animation);
      instance.updateMatrixWorld();
      const p = legs.map((leg) => leg.getWorldPosition(new Vector3()));
      for (let leg = 0; leg < 2; leg++) {
        if (p[leg].y < 0.11 && p[1 - leg].y > 0.16) contacts[leg].push(p[leg].z);
      }
    }
    for (const stance of contacts) {
      assert.ok(stance.length >= 4);
      assert.ok(Math.max(...stance) - Math.min(...stance) < 0.02);
    }
    assert.ok(contacts[1][0] > contacts[0][0]);
  }
});
