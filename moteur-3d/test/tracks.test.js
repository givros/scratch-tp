import test from 'node:test';
import assert from 'node:assert/strict';
import { raceBuild, runBuild, routeGates } from '../src/lessons/tracks.js';
import { raceLessons } from '../src/lessons/race.js';
import { runControlLessons, runLessons } from '../src/lessons/run.js';
import { containsStack, checkStep } from '../src/lessons/check.js';
import { lessonCount, lessonSteps, startLessons } from '../src/lessons/courses.js';
import { additionalObject, readProject } from '../src/project.js';
import { createMap, resizeMap, tileIndex, stroke } from '../src/terrain.js';
import { designatePlayer } from '../src/player.js';
import { createRuntime } from '../src/runtime.js';
import { raceProject } from '../src/race-project.js';

const asset = {
  id: 'a'.repeat(64),
  name: 'Nova',
  bytes: 64,
  size: { x: 1.1386, y: 2, z: 0.8323 },
  clips: ['Idle', 'Walk', 'Run', 'Jump'].map((name) => ({ name, duration: 1 })),
};
const reload = (project) => readProject(JSON.stringify(project));

// Apply the editor's tools to an initially empty project, checking the same
// cards again after each edit to catch mutually exclusive instructions.
function workshop(id, steps) {
  const project = reload(startLessons(id));
  assert.equal(project.objects.length, 0);
  assert.ok(!project.map && !project.assets?.length);
  assert.equal(lessonSteps(id, project).length, steps.length);
  assert.ok(steps.length >= 12 && lessonCount(project) >= 20);
  let index = 0;
  for (const step of steps) {
    assert.ok(step.editOnly && step.phase && step.hint && step.actions.length >= 2 && step.missing);
    assert.deepEqual(step.stacks, []);
    assert.equal(checkStep(step, project).ok, false, step.title);
  }
  function next() {
    const saved = reload(project);
    for (const step of steps.slice(0, ++index)) {
      const result = checkStep(step, saved);
      assert.ok(result.ok, step.title + ' — ' + result.message);
    }
    if (index < steps.length) assert.equal(checkStep(steps[index], saved).ok, false, steps[index].title);
  }
  function resize(w, d) {
    project.map = resizeMap(createMap(), w, d);
    next();
  }
  function draw(mode, material, size, from, to = from, options = {}) {
    const map = project.map;
    assert.ok(
      stroke(map, tileIndex(map, ...from), tileIndex(map, ...to), {
        mode,
        material,
        size,
        shape: 'square',
        ...options,
      }),
    );
  }
  function place(kind, x, z, props = {}, source = null) {
    const o = additionalObject(project.objects, kind, source, project.map, kind === 'glb' ? asset : null, { x, z });
    Object.assign(o, props);
    project.objects.unshift(o); // deliberately reverse the original order
    project.selected = o.id;
    return o;
  }
  function finish(actor) {
    designatePlayer(project.objects, actor);
    next();
    assert.equal(index, steps.length);
    assert.ok(project.objects.every((o) => !o.script.blocks));
    const saved = reload(project);
    const all = lessonSteps(id, saved);
    assert.equal(all.length, lessonCount(saved));
    assert.ok(all.slice(steps.length).every((card) => card.stacks.length && card.actor === actor.id));
    return saved;
  }
  return { project, next, resize, draw, place, finish };
}

function circuit() {
  const { next, resize, draw, place, finish } = workshop('race', raceBuild());
  resize(49, 49);
  const corners = [
    [-15, 15],
    [-15, -15],
    [15, -15],
    [15, 15],
  ];
  for (let i = 0; i < 4; i++) {
    draw('line', 'asphalt', 9, corners[i], corners[(i + 1) % 4]);
    next();
  }
  draw('line', 'finish', 1, [-19, 4], [-11, 4]);
  next();
  draw('paint', 'boost', 3, [8, 15], [8, 15], { turn: 3 });
  next();
  draw('paint', 'water', 7, [0, 0]);
  draw('line', 'water', 3, [0, -8], [0, 0]);
  next();
  draw('level', null, 3, [0, -8], [0, -8], { height: 2 });
  draw('level', null, 3, [0, -5], [0, -5], { height: 1 });
  next();
  for (const [x, z, yaw] of [
    [-15, -5, -180],
    [0, -15, 90],
    [15, 0, 0],
    [0, 15, 270],
    [-15, 4, 180],
  ]) {
    place('gate', x, z, { yaw });
    next();
  }
  const kart = place('kart', -15, 11);
  next();
  kart.yaw = 180;
  kart.scale = 0.9;
  next();
  return finish(kart);
}

function rooftops() {
  const { project, next, resize, draw, place, finish } = workshop('run', runBuild());
  resize(27, 87);
  draw('fill', 'water', 1, [0, 0]);
  next();
  draw('line', 'asphalt', 9, [0, -39], [0, 39]);
  next();
  draw('level', null, 9, [0, -39], [0, 39], { height: 3 });
  next();
  for (const x of [-4, 4]) draw('line', 'stripe', 1, [x, -39], [x, 39]);
  next();
  for (const [kind, x, z, endZ] of [
    ['skyRail', 4, 17, 17],
    ['laneMark', 1.5, 17, 17],
    ['skyTower', 9, 4, -12],
  ]) {
    const original = place(kind, -x, z);
    place(kind, x, endZ, {}, original);
    next();
  }
  const hurdle = place('hurdle', 0, 11);
  next();
  place('scanner', 0, -1, { y: 4.4 });
  next();
  place('hurdle', 0, -13, {}, hurdle);
  next();
  const coin = place('coin', 0, 20);
  place('coin', 0, 17, {}, coin);
  next();
  place('coin', -3, 14, {}, coin);
  place('coin', 3, 2, {}, coin);
  next();
  const { id, name, bytes } = asset;
  project.assets = [{ id, name, bytes }];
  const nova = place('glb', 0, 24, { name: 'Comète' });
  next();
  nova.yaw = 180;
  next();
  return finish(nova);
}

function play(project) {
  const data = reload(project);
  const game = createRuntime(data.objects, undefined, data.map);
  const player = game.objects.find((o) => o.player);
  return { game, player };
}

function program(project, lesson, keys) {
  const actor = project.objects.find((o) => o.player);
  const stacks = [];
  actor.script.blocks = { languageVersion: 0, blocks: stacks };
  const cards = lesson(project);
  for (const [i, card] of cards.entries()) {
    assert.equal(card.actor, actor.id);
    for (const stack of card.stacks) {
      const match = stacks.findIndex((s) => containsStack(stack, s));
      stacks[match < 0 ? stacks.length : match] = structuredClone(stack);
    }
    const saved = reload(project);
    for (const earlier of cards.slice(0, i + 1)) assert.ok(checkStep(earlier, saved).ok, earlier.title);
    const { game, player } = play(project);
    let observed = false;
    for (let frame = 0; frame < 700 && !game.outcome && !observed; frame++) {
      game.step(0.05, new Set(keys(i, frame, player)));
      observed = card.observe(game, player, saved);
    }
    assert.ok(observed, card.title);
  }
}

test('the five checkpoint references follow the road even if gates are renamed or added out of order', () => {
  const project = circuit();
  const gates = routeGates(project);
  assert.deepEqual(
    gates.map((o) => [o.x, o.z]),
    [
      [-15, -5],
      [0, -15],
      [15, 0],
      [0, 15],
      [-15, 4],
    ],
  );
  assert.ok(raceLessons(project)[4].actions.some((s) => s.includes(gates[0].name)));
  gates[1].yaw = -90;
  assert.ok(!raceBuild()[10].check(project));
  const old = raceProject();
  const original = old.objects.filter((o) => o.kind === 'gate');
  old.objects.reverse();
  assert.deepEqual(routeGates(old), original);
});

test('the handmade circuit supports all 12 Scratch playtests and two complete laps with the arrow keys', () => {
  const project = circuit();
  let reverse = false;
  program(project, raceLessons, (i, frame, kart) => {
    if (!frame) reverse = false;
    if (kart.race?.crossings && kart.z < -5) reverse = true;
    if (kart.z > -3) reverse = false;
    if (i === 2 && frame >= 10) return ['r'];
    return [reverse ? 'down arrow' : 'up arrow'];
  });
  const { game, player } = play(project);
  // Follow a square with rounded corners, looking five metres ahead.
  const path = [];
  for (let quadrant = 0; quadrant < 4; quadrant++) {
    const rotate = (x, z) =>
      [
        [x, z],
        [-z, x],
        [-x, -z],
        [z, -x],
      ][quadrant];
    for (let i = 0; i < 48; i++) path.push(rotate(-15, 6 - i * 0.25));
    for (let i = 0; i < 57; i++) {
      const angle = (Math.PI * i) / 114;
      path.push(rotate(-6 - 9 * Math.cos(angle), -6 - 9 * Math.sin(angle)));
    }
  }
  let index = 0;
  for (let i = 0; i < 1700 && !game.outcome; i++) {
    let best = Infinity;
    for (let j = index, stop = index + 12; j < stop; j++) {
      const [x, z] = path[j % path.length];
      const d = Math.hypot(x - player.x, z - player.z);
      if (d < best) {
        best = d;
        index = j;
      }
    }
    const [x, z] = path[(index + 20) % path.length];
    const delta = Math.atan2(x - player.x, z - player.z) - (player.yaw * Math.PI) / 180;
    const heading = Math.atan2(Math.sin(delta), Math.cos(delta)) + 0.084 * (player.kart?.steer ?? 0);
    const held = new Set(['up arrow']);
    if (Math.abs(heading) > 0.023) held.add(heading > 0 ? 'left arrow' : 'right arrow');
    game.step(1 / 60, held);
  }
  assert.equal(player.race.crossings, 10);
  assert.equal(game.outcome, 'win');
  assert.equal(game.hud.two.value, '2 / 2');
});

test('the raised runway supports all 16 playtests, three hits, coin pickup, jumping and sliding', () => {
  const project = rooftops();
  assert.match(runLessons(project)[0].actions[0], /Comète/);
  const drone = project.objects.find((o) => o.kind === 'scanner');
  drone.gravity = true;
  assert.ok(!runBuild()[9].check(project));
  drone.gravity = false;
  program(project, runLessons, (i) => ({ 1: ['left arrow'], 4: ['space'], 5: ['down arrow'] })[i] ?? []);
  const idle = play(project);
  for (let i = 0; i < 180 && !idle.game.outcome; i++) idle.game.step(0.05, new Set());
  assert.equal(idle.game.outcome, 'lose');
  assert.equal(idle.game.score, 2);
  assert.equal(idle.game.hud.three.value, 0);
  const { game, player } = play(project);
  for (let i = 0; i < 450 && !(player.runner?.distance > 40) && !game.outcome; i++) {
    const d = player.runner?.distance ?? 0;
    const input = [10, 34].some((start) => d >= start && d < start + 1)
      ? ['space']
      : d >= 22.5 && d < 23.5
        ? ['down arrow']
        : [];
    game.step(1 / 60, new Set(input));
  }
  assert.ok(player.runner.distance > 40);
  assert.equal(game.hud.three.value, 3);
  assert.equal(game.outcome, null);
});

test('the short running workshop lines up with the hurdle and coin using one press per lane', () => {
  const project = startLessons('s-run', { kind: 'robot' });
  project.map = createMap(25, 41, 'asphalt');
  const actor = additionalObject([], 'robot', null, project.map, null, { x: 0, z: 16 });
  project.objects.push(actor);
  project.selected = actor.id;
  designatePlayer(project.objects, actor);
  const lanes = runControlLessons(project, actor)[1];
  actor.script.blocks = { languageVersion: 0, blocks: lanes.stacks };
  const { game, player } = play(project);
  for (const [key, x] of [
    ['left arrow', -3],
    ['right arrow', 0],
    ['right arrow', 3],
  ]) {
    game.step(0.05, new Set([key]));
    for (let i = 0; i < 6; i++) game.step(0.05, new Set());
    assert.equal(player.x, x);
  }
});
