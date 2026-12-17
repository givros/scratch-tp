import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Script, runInNewContext } from 'node:vm';
import { buildPlayer } from '../tools/standalone-player.mjs';

const decoders = new URL('../node_modules/three/examples/jsm/libs/', import.meta.url);

test('the offline player is a classic script with embedded decoders and no editor dependencies', async () => {
  const { js, css, licenses } = await buildPlayer(fileURLToPath(new URL('../', import.meta.url)));
  new Script(js);
  assert.ok(css.trim() && !/@import|url\((?!\s*['"]?(?:data:|#))/i.test(css));
  assert.ok(!/import\s*\(|import\.meta|@vite\/client|scratch-blocks|blockly/i.test(js));
  for (const name of ['three.js authors', 'meshoptimizer', 'Draco', 'Basis Universal', 'Apache License']) {
    assert.ok(licenses.includes(name), `Missing notice for ${name}`);
  }
  assert.doesNotMatch(licenses, /scratch-blocks|blockly/i);

  for (const path of [
    'draco/gltf/draco_decoder.wasm',
    'draco/gltf/draco_wasm_wrapper.js',
    'basis/basis_transcoder.wasm',
  ]) {
    const data = await readFile(new URL(path, decoders), 'base64');
    assert.equal(js.split(data).length - 1, 1, `Expected a single embedded copy of ${path}`);
  }

  // Blob workers inherit the exported document's ban on compiling JavaScript
  // strings. Exercise the actual embedded bindings under the same restriction.
  const workers = Array.from(js.matchAll(/data:text\/javascript;base64,([A-Za-z0-9+/=]+)/g), ([, data]) =>
    Buffer.from(data, 'base64').toString('utf8'),
  );
  const basis = workers.filter((source) => source.includes('var BASIS ='));
  assert.equal(basis.length, 1);
  const initialize = runInNewContext(
    basis[0] + '\nBASIS;',
    { TextDecoder },
    { contextCodeGeneration: { strings: false, wasm: true } },
  );
  const wasmBinary = await readFile(new URL('basis/basis_transcoder.wasm', decoders));
  const module = await initialize({ wasmBinary });
  module.initializeBasis();
  const texture = new module.KTX2File(new Uint8Array(24));
  assert.equal(texture.getWidth(), 0);
  texture.delete();
});
