import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeObject } from '../src/catalog.js';
import { starterProject } from '../src/example.js';
import { prepareGlb, readFile, packFile, restoreProject, cacheAssets } from '../src/files.js';
import { MAX_ASSET_BYTES } from '../src/project.js';
import { createGraphEngine } from '../src/graph-runtime.js';
import { createRuntime } from '../src/runtime.js';

// Tiny self-contained GLB with a single animated mesh and no texture decoder.
function animatedModel(clip = 'Leap') {
  const values = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 0, 0, 0, 0, 2, 0]);
  const json = Buffer.from(
    JSON.stringify({
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ name: 'Actor', mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      buffers: [{ byteLength: values.byteLength }],
      bufferViews: [
        { buffer: 0, byteLength: 36 },
        { buffer: 0, byteOffset: 36, byteLength: 8 },
        { buffer: 0, byteOffset: 44, byteLength: 24 },
      ],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 1] },
        { bufferView: 1, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
        { bufferView: 2, componentType: 5126, count: 2, type: 'VEC3' },
      ],
      animations: [
        {
          name: clip,
          channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }],
          samplers: [{ input: 1, output: 2 }],
        },
      ],
    }),
  );
  const size = Math.ceil(json.length / 4) * 4;
  const bytes = Buffer.alloc(28 + size + values.byteLength, 32);
  bytes.write('glTF');
  bytes.writeUInt32LE(2, 4);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(size, 12);
  bytes.write('JSON', 16);
  json.copy(bytes, 20);
  bytes.writeUInt32LE(values.byteLength, 20 + size);
  bytes.writeUInt32LE(0x004e4942, 24 + size);
  Buffer.from(values.buffer).copy(bytes, 28 + size);
  return bytes;
}

const scene = { portrait: (asset) => asset.name };
const entry = ({ id, name, bytes }) => ({ id, name, bytes });
function manifest(...models) {
  return {
    version: 1,
    title: 'Une île',
    selected: null,
    assets: models.map(entry),
    objects: [],
  };
}

test('existing projects without models remain standalone UTF-8 JSON with no cache dependency', async () => {
  const project = starterProject(),
    file = packFile(project);
  assert.equal(file.type, 'application/json');
  assert.deepEqual((await readFile(file)).project, project);
  assert.deepEqual((await restoreProject(await file.text())).project, project);
  await cacheAssets(new Map());
});

test('one binary payload per model, canonical metadata and real clip playback after reopening', async (t) => {
  const data = animatedModel('Saut');
  const asset = await prepareGlb(data, '  Héroïne.GLB ', scene);
  t.after(() => asset.dispose());
  assert.equal(asset.name, 'Héroïne');
  assert.equal(asset.id, createHash('sha256').update(data).digest('hex'));
  assert.equal(asset.icon, asset.name);
  const project = manifest(asset);
  const graph = {
    nodes: [
      { id: 'a', type: 'start', x: 0, y: 0 },
      { id: 'b', type: 'playAnimation', x: 200, y: 0 },
    ],
    links: [{ from: 'a', out: 'out', to: 'b', in: 'in' }],
  };
  for (const x of [-2, 2]) {
    const object = makeObject('glb', 'Hero', x, 0, {
      assetId: asset.id,
      size: { x: 1, y: 1, z: 1 },
      clips: [],
      graph,
    });
    project.objects.push(object);
  }
  const file = packFile(project, new Map([[asset.id, asset]]));
  assert.equal(file.size, 12 + Buffer.byteLength(JSON.stringify(project)) + data.length);
  const result = await readFile(file, scene);
  const loaded = result.assets.get(asset.id);
  t.after(() => loaded.dispose());
  assert.deepEqual(Buffer.from(loaded.data), data);
  for (const o of result.project.objects) {
    assert.deepEqual(o.clips, [{ name: 'Saut', duration: 1 }]);
    assert.deepEqual(o.size, { x: 2, y: 2, z: 2 });
  }
  const instance = loaded.instantiate();
  t.after(() => instance.userData.dispose());
  const game = createRuntime(result.project.objects, createGraphEngine);
  game.step(0.25);
  instance.userData.pose(game.objects[0].animation);
  assert.ok(Math.abs(instance.getObjectByName('Actor').position.y - 0.5) < 1e-8);
  instance.userData.pose(null);
  assert.equal(instance.getObjectByName('Actor').position.y, 0);
});

test('malformed binary headers, missing payloads, extra bytes and oversize inputs are rejected', async (t) => {
  const asset = await prepareGlb(animatedModel(), 'model.glb', scene);
  t.after(() => asset.dispose());
  const project = manifest(asset);
  const file = packFile(project, new Map([[asset.id, asset]]));
  for (const bad of [
    file.slice(0, 8),
    file.slice(0, 12),
    file.slice(0, -1),
    new Blob([file, 'x']),
    new Blob([JSON.stringify(project)]),
    new Blob([Uint8Array.of(0xff)]),
  ]) {
    await assert.rejects(readFile(bad, scene));
  }
  assert.throws(() => packFile(project, new Map()));
  await assert.rejects(prepareGlb({ byteLength: MAX_ASSET_BYTES + 1 }, 'Huge', scene), RangeError);
});

test('a late checksum or thumbnail failure releases every temporary model', async (t) => {
  const first = await prepareGlb(animatedModel('A'), 'A', scene);
  const second = await prepareGlb(animatedModel('B'), 'B', scene);
  t.after(() => {
    first.dispose();
    second.dispose();
  });
  const file = packFile(
    manifest(first, second),
    new Map([
      [first.id, first],
      [second.id, second],
    ]),
  );
  const disposed = [];
  const preview = {
    portrait(asset) {
      const release = asset.dispose;
      asset.dispose = () => {
        disposed.push(asset.name);
        release();
      };
      if (asset.name === 'B') throw new Error('preview failed');
      return asset.name;
    },
  };
  const broken = new Uint8Array(await file.arrayBuffer());
  broken[broken.length - 1] ^= 1;
  await assert.rejects(readFile(new Blob([broken]), preview), /endommagé/);
  assert.deepEqual(disposed, ['A']);
  disposed.length = 0;
  await assert.rejects(readFile(file, preview), /preview failed/);
  assert.deepEqual(disposed, ['B', 'A']);
});
