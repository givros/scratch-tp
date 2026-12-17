import test from 'node:test';
import assert from 'node:assert/strict';
import { hourAt, readAtmosphere, effectDefaults } from '../src/atmosphere.js';
import { studioBlock as b } from '../src/studio-blocks.js';
import { createRuntime } from '../src/runtime.js';
import { additionalObject, readProject } from '../src/project.js';
import { stack } from '../src/lessons/code-steps.js';
import { numbers } from '../src/blocks.js';

const wait = (seconds) => numbers('control_wait', { DURATION: seconds });
const project = { version: 1, title: 'Sky', objects: [] };

function launch(...blocks) {
  const robot = additionalObject([], 'robot');
  robot.script = { blocks: { languageVersion: 0, blocks: [stack({ type: 'event_whenflagclicked' }, ...blocks)] } };
  const saved = readProject(JSON.stringify({ ...project, objects: [robot] }));
  const game = createRuntime(saved.objects);
  game.step(1 / 60, new Set());
  return game;
}

test('world settings and effects round-trip with the level without copying runtime state', () => {
  const atmosphere = readAtmosphere({
    hour: 19.5,
    cycle: 60,
    weather: 'snow',
    fog: 40,
    light: 80,
    tint: '#fff1df',
    effects: { smoke: { color: '#353535', duration: 0.9 } },
  });
  const data = readProject(JSON.stringify({ ...project, atmosphere: { ...atmosphere, start: 40, extra: 4 } }));
  assert.deepEqual(data.atmosphere, atmosphere);
  assert.equal(hourAt(atmosphere, 15), 1.5);
  assert.equal(readAtmosphere(undefined), undefined);
  assert.deepEqual(readAtmosphere({}).effects, effectDefaults);
  assert.ok(!('atmosphere' in readProject(JSON.stringify(project))));
});
test('invalid world and particle values are rejected before reaching the renderer', () => {
  for (const settings of [
    [],
    { weather: '__proto__' },
    { hour: 888 },
    { cycle: 1 },
    { fog: -2 },
    { light: 202 },
    { tint: 'pink' },
    { effects: { trail: { duration: Infinity } } },
    { effects: { particles: { density: 500 } } },
    { effects: { smoke: ['x'] } },
  ]) {
    assert.throws(() => readAtmosphere(settings), TypeError);
  }
});
test('Scratch clock handles negative hours, changing speed and pausing without jumping', () => {
  const game = launch(
    b('clockHour', { hour: -1 }),
    b('cycleDay', { seconds: 12 }),
    wait(1),
    b('cycleDay', { seconds: 0 }),
    b('setNumber', { name: 'hour', value: b('readHour') }),
  );
  assert.equal(game.atmosphere.hour, 23);
  for (let n = 0; n < 180; n++) game.step(1 / 60, new Set());
  assert.equal(game.atmosphere.cycle, 0);
  assert.ok(Math.abs(hourAt(game.atmosphere, game.elapsed) - 1) < 0.05);
  assert.equal([...game.variables.values()][0], game.atmosphere.hour);
});
test('Scratch weather and fog apply only to the current game', () => {
  const game = launch(b('setWeather', { weather: 'rain' }), b('setFog', { density: 240 }));
  assert.equal(game.atmosphere.weather, 'rain');
  assert.equal(game.atmosphere.fog, 100);
  assert.equal(hourAt(game.atmosphere, 10), 12);
});
test('bursts store contact positions, continuous effects persist until stopped', () => {
  const game = launch(
    b('visualEffect', { effect: 'particles' }),
    b('loopEffect', { effect: 'smoke' }),
    wait(0.5),
    b('stopEffect'),
  );
  const actor = game.objects[0];
  assert.deepEqual(game.bursts, [{ effect: 'particles', id: actor.id, x: actor.x, y: actor.y, z: actor.z }]);
  assert.equal(actor.loopEffect, 'smoke');
  for (let n = 0; n < 60; n++) game.step(1 / 60, new Set());
  assert.equal(actor.loopEffect, undefined);
});

test('the 3D renderer keeps drops and trails bounded and clears lights, fog and particles on level changes', async () => {
  const T = await import('three');
  const { createAir } = await import('../src/air-renderer.js');
  const scene = new T.Scene(),
    sun = new T.DirectionalLight(),
    ambient = new T.HemisphereLight();
  scene.add(sun, ambient);
  const camera = new T.OrthographicCamera(-8, 8, 6, -6, 0.05, 400);
  const air = createAir(scene, sun, null);
  const lamp = additionalObject([], 'lamp');
  const robot = additionalObject([], 'robot');
  const runtime = createRuntime([lamp, robot]);
  const actors = new Map(
    runtime.objects.map((object) => [object.id, { object, root: new T.Object3D(), kind: object.kind }]),
  );
  const settings = readAtmosphere({ hour: 0, weather: 'snow', fog: 65 });
  const body = runtime.objects[1];
  body.loopEffect = 'trail';
  const draw = (time) => air.draw({ camera, actors, runtime, settings, time, mapScale: 1, chasing: false });
  draw(0);
  const batch = scene.children.find((entry) => entry.geometry?.isInstancedBufferGeometry);
  const light = scene.children.find((entry) => entry.isPointLight);
  assert.ok(scene.fog && light.intensity > 0 && light.visible);
  const snow = batch.geometry.instanceCount;
  body.x += 1;
  draw(1 / 30);
  assert.ok(batch.geometry.instanceCount > snow);
  for (let n = 2; n < 75; n++) {
    runtime.bursts = Array.from({ length: 96 }, () => ({ id: body.id, x: 0, y: 0, z: 0, effect: 'explosion' }));
    draw(n / 30);
    assert.ok(batch.geometry.instanceCount <= batch.geometry.attributes.centre.count);
    assert.equal(runtime.bursts.length, 0);
  }
  air.reset();
  assert.equal(scene.fog, null);
  assert.equal(batch.visible, false);
  assert.equal(light.visible, false);
  assert.equal(batch.geometry.instanceCount, 0);
});

test('a late explosion still animates in a level with no environment settings', async () => {
  const T = await import('three');
  const { createAir } = await import('../src/air-renderer.js');
  const scene = new T.Scene();
  const sun = new T.DirectionalLight();
  scene.add(sun, new T.HemisphereLight());
  const runtime = createRuntime([]);
  const air = createAir(scene, sun, null);
  const draw = (time) =>
    air.draw({ camera: new T.OrthographicCamera(), runtime, actors: new Map(), time, mapScale: 1 });
  draw(130);
  runtime.bursts = [{ effect: 'explosion', id: 'target', x: 0, y: 1, z: 0 }];
  draw(130.02);
  draw(130.04);
  const batch = scene.children.find((entry) => entry.geometry?.isInstancedBufferGeometry);
  assert.ok(batch.visible && batch.geometry.instanceCount > 0);
});
