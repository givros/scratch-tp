import { parseGlb } from './glb.js';
import { MAX_ASSET_BYTES, MAX_ASSETS_BYTES, MAX_PROJECT_BYTES, constrainObject, readProject } from './project.js';

// A .studio3d file contains the eight-byte signature, a little-endian uint32
// manifest length, the UTF-8 project JSON, then GLBs in manifest order.
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const magic = encoder.encode('STUDIO3D');
const headerSize = magic.length + 4;
const invalid = 'Le fichier de projet est incomplet ou endommagé.';
const unavailable = 'Le stockage local des modèles est indisponible. Enregistre ton projet dans un fichier.';
const database = 'studio3d:assets:1';
const table = 'models';

function nameFor(filename) {
  const clean = String(filename ?? '')
    .split(/[\\/]/)
    .pop()
    .replace(/[\x00-\x1f\x7f]/g, '')
    .trim()
    .replace(/\.glb$/i, '')
    .trim();
  return (
    clean
      .slice(0, 64)
      .replace(/[\ud800-\udbff]$/, '')
      .trimEnd() || 'Modèle'
  );
}

async function prepare(bytes, name, scene, expectedId) {
  if (bytes.byteLength > MAX_ASSET_BYTES) throw new RangeError('Un modèle GLB ne peut pas dépasser 128 Mo.');
  const data =
    bytes instanceof ArrayBuffer
      ? new Uint8Array(bytes)
      : new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const id = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (expectedId && expectedId !== id) throw new TypeError('Le modèle « ' + name + ' » est endommagé.');
  const parsed = await parseGlb(data.buffer, scene?.renderer);
  const asset = { id, name, bytes: data.byteLength, data, ...parsed };
  try {
    asset.icon = await scene.portrait(asset);
    return asset;
  } catch (error) {
    asset.dispose();
    throw error;
  }
}

export async function prepareGlb(bytes, name, scene) {
  return prepare(bytes, nameFor(name), scene);
}

function assetSize(project) {
  return (project.assets ?? []).reduce((total, entry) => total + entry.bytes, 0);
}

export function packFile(project, assets = new Map()) {
  const raw = JSON.stringify(project);
  const manifest = readProject(raw);
  if (!manifest.assets?.length) return new Blob([raw], { type: 'application/json' });
  const json = encoder.encode(raw);
  const header = new Uint8Array(headerSize);
  header.set(magic);
  new DataView(header.buffer).setUint32(magic.length, json.byteLength, true);
  const parts = manifest.assets.map(({ id, bytes, name }) => {
    const asset = assets.get(id);
    if (asset?.id !== id || asset.data?.byteLength !== bytes) {
      throw new TypeError('Le modèle « ' + name + ' » manque au projet.');
    }
    return asset.data;
  });
  return new Blob([header, json, ...parts], { type: 'application/octet-stream' });
}

// Parse and verify one model at a time. Nothing in the active scene is
// replaced until every asset is ready, including its preview.
async function hydrate(project, scene, load) {
  const assets = new Map();
  try {
    for (const { id, name, bytes } of project.assets ?? []) {
      const file = await load(id, bytes);
      if (!file || file.size !== bytes) throw new TypeError('Le modèle « ' + name + ' » est absent ou incomplet.');
      const asset = await prepare(await file.arrayBuffer(), name, scene, id);
      assets.set(id, asset);
    }
    for (const object of project.objects) {
      if (object.kind !== 'glb') continue;
      const asset = assets.get(object.assetId);
      object.size = { ...asset.size };
      object.clips = structuredClone(asset.clips);
      constrainObject(object, project.map);
    }
    return { project, assets };
  } catch (error) {
    for (const asset of assets.values()) asset.dispose();
    throw error;
  }
}

async function readManifest(file) {
  try {
    return decoder.decode(await file.arrayBuffer());
  } catch {
    throw new TypeError(invalid);
  }
}

export async function readFile(file, scene) {
  if (file.size > headerSize + MAX_PROJECT_BYTES + MAX_ASSETS_BYTES) {
    throw new RangeError('Le fichier de projet est trop volumineux.');
  }
  const header = new Uint8Array(await file.slice(0, headerSize).arrayBuffer());
  if (!magic.every((byte, i) => byte === header[i])) {
    if (file.size > MAX_PROJECT_BYTES) throw new RangeError('Le projet JSON dépasse 4 Mo.');
    const project = readProject(await readManifest(file));
    if (project.assets?.length) throw new TypeError('Ouvre le fichier .studio3d contenant les modèles du projet.');
    return { project, assets: new Map() };
  }
  if (header.length !== headerSize) throw new TypeError(invalid);
  const length = new DataView(header.buffer).getUint32(magic.length, true);
  let offset = headerSize + length;
  if (!length || length > MAX_PROJECT_BYTES || offset > file.size) throw new TypeError(invalid);
  const project = readProject(await readManifest(file.slice(headerSize, offset)));
  if (offset + assetSize(project) !== file.size) throw new TypeError(invalid);
  return hydrate(project, scene, (_, bytes) => {
    const chunk = file.slice(offset, offset + bytes);
    offset += bytes;
    return chunk;
  });
}

async function withStore(run) {
  if (!globalThis.indexedDB) throw new Error(unavailable);
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(table);
    request.onerror = () => reject(new Error(unavailable));
    request.onsuccess = () => resolve(request.result);
  });
  function transaction(mode, start) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(table, mode);
      tx.onabort = () => reject(new Error(unavailable));
      const request = start(tx.objectStore(table));
      tx.oncomplete = () => resolve(request?.result);
    });
  }
  try {
    return await run(transaction);
  } finally {
    db.close();
  }
}

export async function cacheAssets(assets) {
  if (!assets.size) return;
  await withStore((transaction) =>
    transaction('readwrite', (store) => {
      for (const [id, asset] of assets) {
        const lookup = store.getKey(id);
        lookup.onsuccess = () => {
          if (lookup.result === undefined) store.add(new Blob([asset.data]), id);
        };
      }
    }),
  );
}

export async function restoreProject(raw, scene) {
  const project = readProject(raw);
  if (!project.assets?.length) return { project, assets: new Map() };
  return withStore((transaction) => hydrate(project, scene, (id) => transaction('readonly', (store) => store.get(id))));
}

export async function pruneAssets(assetIds) {
  const keep = new Set(assetIds);
  await withStore((transaction) =>
    transaction('readwrite', (store) => {
      const cursor = store.openKeyCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        if (!keep.has(row.key)) store.delete(row.key);
        row.continue();
      };
    }),
  );
}
