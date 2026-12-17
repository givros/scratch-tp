import test from 'node:test';
import assert from 'node:assert/strict';
import { makeObject } from '../src/catalog.js';
import { createMap } from '../src/terrain.js';
import { readProject } from '../src/project.js';
import {
  addLevel,
  attachLevel,
  levelAt,
  levelCount,
  selectLevel,
  moveLevel,
  removeLevel,
  renameLevel,
} from '../src/levels.js';
import { studioBlock as b } from '../src/studio-blocks.js';
import { stack } from '../src/lessons/code-steps.js';
import { createRuntime } from '../src/runtime.js';
import { defaultScreens } from '../src/screens.js';
import { prepareAudio, packFile, readFile } from '../src/files.js';
import { readFile as readBytes } from 'node:fs/promises';

const fresh = () => {
  const obj = makeObject('robot', 'Jazz', -1, 0, { player: true });
  return {
    version: 1,
    title: 'Studio',
    selected: obj.id,
    objects: [obj],
    map: createMap(),
    screens: defaultScreens(),
    atmosphere: { hour: 15 },
  };
};
const roundtrip = (data) => readProject(JSON.stringify(data));
test('scenes are independent, keep local settings and survive switching, reorder and deletion', () => {
  const data = fresh();
  renameLevel(data, 0, 'A');
  addLevel(data, true);
  renameLevel(data, 1, 'B');
  data.objects[0].name = 'B';
  data.map.tiles[0].height = 2;
  data.screens.menu.enabled = true;
  data.atmosphere.hour = 8;
  assert.equal(levelAt(data, 0).screens.menu.enabled, false);
  addLevel(data);
  assert.equal(data.screens, undefined);
  assert.equal(data.objects.length, 0);
  moveLevel(data, 1, 0);
  const copy = roundtrip(data);
  assert.equal(levelCount(copy), 3);
  selectLevel(copy, 0);
  assert.equal(copy.map.tiles[0].height, 2);
  assert.equal(copy.objects[0].name, 'B');
  assert.equal(copy.screens.menu.enabled, true);
  assert.equal(copy.atmosphere.hour, 8);
  removeLevel(copy, 0);
  assert.equal(copy.objects[0].name, 'Jazz');
  assert.equal(copy.map.tiles[0].height, 0);
  assert.equal(copy.atmosphere.hour, 15);
  assert.equal(copy.levels[0].name, 'A');
  removeLevel(copy, 1);
  removeLevel(copy, 0);
  assert.equal(levelCount(roundtrip(copy)), 1);
});
test('new levels keep distinct default names after deleting an intermediate scene', () => {
  const data = fresh();
  addLevel(data, true);
  addLevel(data, true);
  removeLevel(data, 1);
  addLevel(data);
  assert.deepEqual(
    data.levels.map((level) => level.name),
    ['Niveau 1', 'Niveau 3', 'Niveau 4'],
  );
  assert.equal(data.level, 2);
  assert.equal(data.objects.length, 0);
  assert.equal(levelAt(data, 1).objects[0].name, 'Jazz');
});
test('inactive scenes validate the same object, program and map constraints as the editor', () => {
  const data = fresh();
  addLevel(data, true);
  assert.throws(() => roundtrip({ ...data, level: -1 }));
  assert.throws(() => roundtrip({ ...data, level: 2 }));
  assert.throws(() => roundtrip({ ...data, levels: [] }));
  data.levels[0].objects[0].scale = 0;
  assert.throws(() => roundtrip(data));
  data.levels[0].objects[0].scale = 1;
  data.levels[0].map.tiles[3].height = -4;
  assert.throws(() => roundtrip(data));
});
test('level blocks trigger the next scene, preserve score and inventory, and end on the last one', () => {
  const data = fresh();
  addLevel(data, true);
  function run(index, prev, ...blocks) {
    const level = levelAt(data, index);
    const game = attachLevel(
      createRuntime(
        level.objects.map((o) => ({
          ...o,
          script: { blocks: { languageVersion: 0, blocks: [stack({ type: 'event_whenflagclicked' }, ...blocks)] } },
        })),
        undefined,
        level.map,
      ),
      data,
      index,
      prev,
    );
    game.step(1 / 60);
    return game;
  }
  const g = run(
    0,
    null,
    b('inventoryAdd', { item: 'Clé' }),
    b('addScore', { value: 7 }),
    b('nextLevel'),
    b('addScore', { value: 20 }),
  );
  assert.equal(g.nextLevel, 2);
  const h = run(1, g, b('nextLevel'));
  assert.equal(h.score, 7);
  assert.equal(h.inventory.get('Clé'), 1);
  assert.notEqual(h.inventory, g.inventory);
  assert.equal(h.outcome, 'win');
  assert.equal(run(1, h, b('goLevel', { number: 1 })).nextLevel, 1);
  assert.match(run(0, g, b('goLevel', { number: 3 })).message, /introuvable/);
});
test('WAV data is preserved byte for byte in a multi-scene bundle and corruption is rejected', async () => {
  const data = fresh();
  const sample = await readBytes(new URL('../src/assets/bells.wav', import.meta.url));
  const wav = await prepareAudio(new File([sample], 'Carillon.wav'));
  const { id, mime, name, bytes, type } = wav;
  data.assets = [{ id, mime, name, bytes, type }];
  const block = b('loopMusic', { sound: id });
  data.objects[0].script = { blocks: { languageVersion: 0, blocks: [stack(b('start'), block)] } };
  addLevel(data);
  const bundle = packFile(data, new Map([[id, wav]]));
  const loaded = await readFile(bundle);
  assert.deepEqual(loaded.assets.get(id).data, new Uint8Array(sample));
  const audio = [];
  const game = createRuntime(levelAt(loaded.project, 0).objects);
  game.audio = { file: (...args) => audio.push(args) };
  game.step(0.05);
  assert.deepEqual(audio, [[id, true]]);
  wav.dispose();
  loaded.assets.get(id).dispose();
  const changed = new Uint8Array(await bundle.arrayBuffer());
  changed[changed.length - 2] ^= 1;
  await assert.rejects(readFile(new Blob([changed])), /endommagé/);
  await assert.rejects(prepareAudio(new File([sample], 'view.html')), /Choisis un son/);
});
