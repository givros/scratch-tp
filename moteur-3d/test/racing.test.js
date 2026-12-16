import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, BoxGeometry, Mesh, Vector3 } from 'three';
import { createChaseCamera } from '../src/chase-camera.js';
import { renderPose } from '../src/render-pose.js';
import { makeObject, specFor } from '../src/catalog.js';
import { createRuntime } from '../src/runtime.js';
import { createMap, supportHeight } from '../src/terrain.js';
import { readProject } from '../src/project.js';
import { studioBlock as block } from '../src/studio-blocks.js';
import { makeKart, makeGate } from '../src/kart.js';
import { disposeTree } from '../src/shapes.js';
import { kartScript, raceProject } from '../src/race-project.js';

const dt = 1 / 60;
const keys = (...names) => new Set(names);
const close = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) < tolerance, a + ' ≈ ' + b);
function drive(surface = 'asphalt', extras = []) {
  const actor = makeObject('kart', 'Comète', 0, -14, { player: true, script: kartScript() });
  const game = createRuntime([actor, ...extras], undefined, createMap(64, 64, surface));
  return { game, kart: game.objects[0] };
}

function follow(game, kart) {
  const chase = createChaseCamera();
  const entry = { object: kart };
  const actors = new Map([[kart.id, entry]]);
  const surface = { intersect: () => null };
  chase.start(game);
  function draw(seconds) {
    entry.pose = renderPose(kart, game);
    const pose = entry.pose ?? kart;
    const { camera, yaw } = chase.update(game, actors, surface, 16 / 9, seconds);
    const pivot = new Vector3(pose.x, pose.y + game.camera.height, pose.z);
    return { pose, yaw, distance: camera.position.distanceTo(pivot), cameraZ: camera.position.z };
  }
  return { actors, draw };
}

test('kart, wheels and camera travel together between simulation ticks and across skipped frames', () => {
  const { game, kart } = drive();
  const throttle = keys('up arrow');
  game.step(1, throttle);
  game.step(0.75, throttle);
  const { draw } = follow(game, kart);
  let prev = draw(dt);
  for (const seconds of [1 / 120, 1 / 120, 1 / 144, 0.008, 0.025, 0.042, 0.01, 1 / 60]) {
    game.step(seconds, throttle);
    const view = draw(seconds);
    const travel = 15 * seconds;
    close(view.pose.z - prev.pose.z, travel);
    close((view.pose.wheel - prev.pose.wheel) * 0.31, travel);
    close(view.cameraZ - prev.cameraZ, travel);
    close(view.distance, prev.distance);
    prev = view;
  }
});

test('the chase view turns continuously across 360 degrees and snaps to the reset pose', () => {
  const { game, kart } = drive();
  kart.yaw = 179;
  game.step(0.75, keys('up arrow'));
  const { draw } = follow(game, kart);
  let prev = draw(dt);
  const angle = (delta) => Math.atan2(Math.sin(delta), Math.cos(delta));
  for (let i = 0; i < 270; i++) {
    game.step(dt / 2, keys('up arrow', 'left arrow'));
    const view = draw(dt / 2);
    const pan = angle(view.yaw - prev.yaw);
    const turn = angle(((view.pose.yaw - prev.pose.yaw) * Math.PI) / 180);
    if (i > 1) assert.ok(pan > 0 && pan < 0.015 && turn > 0 && turn < 0.015);
    prev = view;
  }
  game.step(dt, keys('r'));
  const reset = draw(dt);
  close(reset.pose.x, 0);
  close(reset.pose.z, -14);
  close(reset.pose.yaw, 179);
  close(reset.yaw, (359 * Math.PI) / 180);
});

test('hitting a barrier eases the speed zoom while an obstacle behind the kart shortens the boom immediately', () => {
  const { game, kart } = drive('asphalt', [makeObject('cube', 'Barrier', 0, 6)]);
  const { draw, actors } = follow(game, kart);
  const throttle = keys('up arrow');
  game.step(1, throttle);
  game.step(0.7, throttle);
  let prev = draw(dt);
  close(prev.distance, 6.45);
  for (let i = 0; i < 60; i++) {
    game.step(dt, throttle);
    const view = draw(dt);
    assert.ok(Math.abs(view.distance - prev.distance) < 0.09);
    prev = view;
  }
  close(kart.kart.speed, 0, 0.001);
  close(prev.distance, 5.7, 0.02);
  const object = makeObject('cube', 'Wall', 0, kart.z - 4);
  const root = new Mesh(new BoxGeometry(2, 6, 1));
  root.position.set(0, 3, object.z);
  root.updateMatrixWorld();
  actors.set(object.id, { object, root });
  assert.ok(draw(dt).distance < 3.6);
  disposeTree(root);
});

test('race meshes fit their colliders at rest and respond to steering, travel and turbo', () => {
  for (const [kind, build] of [
    ['kart', makeKart],
    ['gate', makeGate],
  ]) {
    const object = build(),
      spec = specFor({ kind });
    const bounds = new Box3().setFromObject(object, true);
    close(bounds.min.y, 0, 0.001);
    close(bounds.max.y, spec.height, 0.01);
    close(bounds.max.x, spec.halfX, 0.01);
    close(bounds.max.z, spec.halfZ, 0.01);
    if (kind === 'kart') {
      object.userData.animate(0.6, 1, false, { kart: { wheel: 1, steer: 0.5, turbo: 0.5 } });
      const steering = object.children.filter((c) => c.rotation.y < -0.05);
      assert.equal(steering.length, 2);
      assert.ok(steering.every((c) => c.rotation.x > 0));
      assert.ok(new Box3().setFromObject(object, true).min.z < -1.6);
      object.userData.animate(2, 0, false);
      close(new Box3().setFromObject(object, true).min.z, -spec.halfZ, 0.025);
    }
    disposeTree(object);
  }
});

test('acceleration, coasting, braking and reverse are independent of frame rate', () => {
  for (const fps of [15, 60, 144]) {
    const { game, kart } = drive();
    for (let i = 0; i < fps; i++) game.step(1 / fps, keys('z', 'up arrow'));
    close(kart.kart.speed, 11);
    close(kart.z, -14 + (11 * 61) / 120);
    const start = kart.z;
    game.step(0.25);
    assert.ok(kart.z > start && kart.kart.speed < 11);
    game.step(0.25, keys('s'));
    assert.ok(kart.kart.braking);
    game.step(0.5, keys('down arrow'));
    assert.ok(kart.kart.speed < 0);
    const stop = kart.z;
    game.step(0.2, keys('s'));
    assert.ok(kart.z < stop);
    game.step(dt, keys('r'));
    close(kart.z, -14);
    close(kart.kart.speed, 0);
    assert.equal(game.camera.target, kart.id);
    assert.equal(game.hud.one.value, 0);
  }
});

test('drift separates heading from velocity, refills turbo and leaves steering on the short camera arc', () => {
  const { game, kart } = drive();
  game.step(0.5, keys('up arrow', 'shift'));
  assert.ok(kart.kart.turbo > 0);
  close(kart.kart.charge, 0);
  game.step(0.5, keys('z', 'd', 'space'));
  assert.ok(kart.kart.drifting);
  assert.ok(kart.yaw < 0 && kart.x < 0);
  assert.ok(Math.abs(kart.kart.heading - (kart.yaw * Math.PI) / 180) > 0.18);
  let yaw = game.camera.yaw;
  for (let i = 0; i < 100; i++) {
    game.step(dt, keys('z', 'd', 'space'));
    const delta = ((game.camera.yaw - yaw) * Math.PI) / 180;
    assert.ok(Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < 0.06);
    yaw = game.camera.yaw;
  }
  close(kart.kart.charge, 1);
  game.step(dt, keys('z', 'shift'));
  assert.ok(kart.kart.turbo > 0 && !kart.kart.drifting);
});

test('grass limits top speed, turbo pads add speed and a solid obstacle stops the wheels', () => {
  for (const [surface, speed] of [
    ['grass', 7.5],
    ['asphalt', 15],
    ['boost', 17.6],
  ]) {
    const { game, kart } = drive(surface);
    game.step(0.76, keys('z'));
    if (surface !== 'boost') game.step(0.9, keys('z'));
    close(kart.kart.speed, speed, surface === 'boost' ? 0.5 : 0.001);
  }
  const { game, kart } = drive('asphalt', [makeObject('cube', 'Bloc', 0, -6)]);
  game.step(1, keys('z'));
  game.step(1, keys('z'));
  close(kart.z, -6 - 0.6 - 1.16, 0.002);
  close(kart.kart.speed, 0, 0.001);
  const phase = kart.kart.wheel;
  game.step(0.5, keys('z'));
  close(kart.kart.wheel, phase, 0.002);
});

test('moving the player role leaves the previous kart controller, reset and interface idle', () => {
  const actor = makeObject('kart', 'Comète', 0, 0, { script: kartScript() });
  const game = createRuntime([actor, makeObject('robot', 'Nova', 4, 0, { player: true })]);
  game.step(0.5, keys('z', 'r'));
  assert.equal(game.objects[0].kart, undefined);
  assert.equal(game.camera.target, null);
  assert.equal(game.hud?.one, undefined);
});

test('a gate requires the right order, direction, width and height, and reset restores the last valid pose', () => {
  const a = makeObject('gate', 'Porte', 0, 0),
    b = makeObject('gate', 'Arrivée', 0, 8);
  const script = kartScript([a, b]);
  script.blocks.blocks.push({ type: 'studio_gatePassed', next: { block: block('addScore') } });
  const subject = makeObject('kart', 'Comète', 0, -8, { player: true, script });
  const game = createRuntime([subject, a, b], undefined, createMap(40, 40));
  const actor = game.objects[0];
  const place = (x, z, y = 0) => {
    Object.assign(actor, { x, z, y });
    game.step(dt);
  };
  game.step(0.5);
  close(actor.race.elapsed, 0);
  assert.equal(game.objects[1].raceTarget, true);
  assert.equal(game.objects[2].raceTarget, false);
  place(8, 3);
  place(0, 10);
  place(0, -4);
  place(0, 2, 12);
  place(0, -2);
  assert.equal(actor.race.crossings, 0);
  place(0, 2);
  assert.equal(actor.race.crossings, 1);
  assert.equal(game.objects[1].raceTarget, false);
  assert.equal(game.objects[2].raceTarget, true);
  assert.equal(game.score, 1);
  place(1, 7);
  game.step(dt, keys('r'));
  close(actor.z, 0);
  close(actor.x, 0);
  place(0, 9);
  assert.equal(actor.race.completed, 1);
  assert.equal(game.score, 2);
  assert.equal(game.outcome, null);
});

test('the serialized two-lap course can be won by steering with arrow keys at full throttle', () => {
  const p = readProject(JSON.stringify(raceProject()));
  for (const o of p.objects) {
    close(o.y, supportHeight(p.map, o));
    close(o.y, supportHeight(p.map, o, true));
    assert.equal(o.graph.nodes.length, 0);
  }
  const game = createRuntime(p.objects, undefined, p.map),
    kart = game.objects[0];
  // The driver only reads poses and presses real keys. A short lookahead
  // counteracts steering lag at the apex of each turn.
  const route = [];
  function line(x, z, X, Z, n) {
    for (let i = 0; i < n; i++) route.push([x + ((X - x) * i) / n, z + ((Z - z) * i) / n]);
  }
  function arc(cx, cz, start) {
    for (let i = 0; i < 70; i++) {
      const angle = (Math.PI / 2) * (start + i / 70);
      route.push([cx + 11 * Math.cos(angle), cz + 11 * Math.sin(angle)]);
    }
  }
  line(-25, 11, -25, -11, 88);
  arc(-14, -11, 2);
  line(-14, -22, 14, -22, 112);
  arc(14, -11, 3);
  for (let z = -11; z < 11; z += 0.25) route.push([25 - 3.5 * Math.cos((Math.PI * z) / 22) ** 2, z]);
  arc(14, 11, 0);
  line(14, 22, -14, 22, 112);
  arc(-14, 11, 1);
  let index = 0,
    max = 0;
  for (let i = 0; i < 1800 && !game.outcome; i++) {
    let min = Infinity,
      best = index;
    for (let j = index; j < index + 12; j++) {
      const [x, z] = route[j % route.length],
        d = Math.hypot(x - kart.x, z - kart.z);
      if (d < min) {
        min = d;
        best = j;
      }
    }
    index = best;
    assert.ok(min < 1);
    const [tx, tz] = route[(index + 20) % route.length];
    const delta = Math.atan2(tx - kart.x, tz - kart.z) - (kart.yaw * Math.PI) / 180;
    const heading = Math.atan2(Math.sin(delta), Math.cos(delta)) + 0.084 * (kart.kart?.steer ?? 0);
    const input = keys('up arrow');
    if (Math.abs(heading) > 0.023) input.add(heading > 0 ? 'left arrow' : 'right arrow');
    game.step(dt, input);
    max = Math.max(kart.kart.speed, max);
  }
  assert.equal(game.outcome, 'win');
  assert.equal(kart.race.crossings, 10);
  assert.equal(game.hud.two.value, '2 / 2');
  assert.match(game.hud.three.value, /^0:2\d\.\d\d$/);
  assert.ok(kart.race.best > 0 && kart.race.best <= kart.race.lastLap);
  assert.ok(max > 20);
});
