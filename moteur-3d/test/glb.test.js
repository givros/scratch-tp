import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { parseGlb, validateGlb } from '../src/glb.js';

// A translated triangle, animated through an unnamed parent. That parent
// needs a stable binding when the scene is cloned for multiple actors.
function sample(change = () => {}) {
  const values = new Float32Array([-1, 0, -0.5, 1, 0, 0.5, 0, 4, 0, 0, 2, 3, 5, 7, 3, 9, 7]);
  const manifest = {
    asset: { version: '2.0' },
    scenes: [{ nodes: [0] }],
    nodes: [{ children: [1], translation: [3, 5, 7] }, { mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    animations: [
      {
        name: 'Rise',
        channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }],
        samplers: [{ input: 1, output: 2 }],
      },
    ],
    buffers: [{ byteLength: values.byteLength }],
    bufferViews: [
      { buffer: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 8 },
      { buffer: 0, byteOffset: 44, byteLength: 24 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-1, 0, -0.5], max: [1, 4, 0.5] },
      { bufferView: 1, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [2] },
      { bufferView: 2, componentType: 5126, count: 2, type: 'VEC3' },
    ],
  };
  change(manifest);
  const text = JSON.stringify(manifest);
  const json = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4));
  const words = (...numbers) => Buffer.from(Uint32Array.from(numbers).buffer);
  return Buffer.concat([
    words(0x46546c67, 2, 28 + json.length + values.byteLength, json.length, 0x4e4f534a),
    json,
    words(values.byteLength, 0x004e4942),
    Buffer.from(values.buffer),
  ]);
}

test('GLB normalization, independent animation timelines and original pose restoration', async () => {
  const asset = await parseGlb(Uint8Array.from(sample()).buffer);
  assert.deepEqual(asset.size, { x: 1, y: 2, z: 0.5 });
  assert.deepEqual(asset.clips, [{ name: 'Rise', duration: 2 }]);
  const first = asset.instantiate(),
    second = asset.instantiate();
  const bounds = (model) => new Box3().setFromObject(model, true);
  assert.deepEqual(bounds(first).min.toArray(), [-0.5, 0, -0.25]);
  first.userData.pose({ index: 1, time: 2 });
  assert.equal(bounds(first).min.y, 2);
  assert.equal(bounds(second).min.y, 0);
  first.userData.pose({ index: 1, time: 0.5 });
  assert.equal(bounds(first).min.y, 0.5);
  first.userData.pose(null);
  assert.equal(bounds(first).min.y, 0);
  first.userData.dispose();
  second.userData.dispose();
  asset.dispose();
});

test('GLB material tint is isolated and shared geometry outlives every copy', async () => {
  const asset = await parseGlb(sample());
  const a = asset.instantiate(),
    b = asset.instantiate();
  const mesh = a.getObjectByProperty('isMesh', true),
    other = b.getObjectByProperty('isMesh', true);
  assert.equal(mesh.geometry, other.geometry);
  assert.notEqual(mesh.material, other.material);
  a.userData.tint('#ff0000');
  assert.equal(mesh.material.color.getHex(), 0xff0000);
  assert.equal(other.material.color.getHex(), 0xffffff);
  a.userData.tint('#ffffff');
  assert.equal(mesh.material.color.getHex(), 0xffffff);
  let disposals = 0;
  mesh.geometry.addEventListener('dispose', () => disposals++);
  a.userData.dispose();
  asset.dispose();
  assert.throws(() => asset.instantiate());
  assert.equal(disposals, 0);
  b.userData.dispose();
  b.userData.dispose();
  asset.dispose();
  assert.equal(disposals, 1);
});

test('GLB files with bad headers, external resources, cycles and oversized accessors fail before loading', () => {
  assert.throws(() => validateGlb(sample().subarray(0, 55)), /incomplet/);
  assert.throws(
    () =>
      validateGlb(
        sample((g) => {
          g.images = [{ uri: 'https:\/\/example.invalid/model.png' }];
        }),
      ),
    /externe/,
  );
  assert.throws(
    () =>
      validateGlb(
        sample((g) => {
          g.buffers[0].uri = '../other.bin';
        }),
      ),
    /externe/,
  );
  assert.throws(
    () =>
      validateGlb(
        sample((g) => {
          g.nodes[1].children = [0];
        }),
      ),
    /illisible/,
  );
  assert.throws(
    () =>
      validateGlb(
        sample((g) => {
          g.accessors[0].count = 1e9;
        }),
      ),
    /complexe/,
  );
});
