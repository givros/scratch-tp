import { allScenes } from './levels.js';
import { parseGlb } from './glb.js';
import { MAX_ASSET_BYTES, MAX_ASSETS_BYTES, MAX_PROJECT_BYTES, constrainObject, readProject } from './project.js';

// A .studio3d file contains the eight-byte signature, a little-endian uint32
// manifest length, the UTF-8 project JSON, then GLB and audio assets in manifest order.
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const magic = encoder.encode('STUDIO3D');
const headerSize = magic.length + 4;
const invalid = 'Ce fichier est incomplet ou endommagé. Essaie une autre copie du projet.';
const unavailable =
  'Le navigateur ne peut pas conserver les fichiers du projet. Clique sur « Enregistrer » pour télécharger une copie.';
const database = 'studio3d:assets:1';
const table = 'models';
const projects = 'projects';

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

async function assetId(data) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function prepareAudio(file, expected) {
  if (!file.size || file.size > MAX_ASSET_BYTES) throw new RangeError('Choisis un son non vide de 128 Mo maximum.');
  const types = { mp3: 'mpeg', wav: 'wav', m4a: 'mp4', ogg: 'ogg', oga: 'ogg', webm: 'webm', flac: 'flac', aac: 'aac' };
  const suffix = file.name?.split('.').pop().toLowerCase();
  const mime = expected?.mime ?? (Object.hasOwn(types, suffix) ? 'audio/' + types[suffix] : null);
  if (!mime) throw new TypeError('Choisis un son MP3, WAV, M4A, OGG, WebM, FLAC ou AAC.');
  const data = new Uint8Array(await file.arrayBuffer());
  const id = await assetId(data);
  if (expected && id !== expected.id) throw new TypeError('Le son « ' + expected.name + ' » est endommagé.');
  const name =
    expected?.name ??
    (nameFor(file.name)
      .replace(/\.[^.]+$/, '')
      .trim()
      .slice(0, 40) ||
      'Son');
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  return { id, name, mime, type: 'audio', bytes: data.byteLength, data, url, dispose: () => URL.revokeObjectURL(url) };
}

async function prepare(bytes, name, scene, expectedId) {
  if (bytes.byteLength > MAX_ASSET_BYTES) throw new RangeError('Un modèle GLB ne peut pas dépasser 128 Mo.');
  const data =
    bytes instanceof ArrayBuffer
      ? new Uint8Array(bytes)
      : new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const id = await assetId(data);
  if (expectedId && expectedId !== id) throw new TypeError('Le modèle « ' + name + ' » est endommagé.');
  const parsed = await parseGlb(data.buffer, scene?.renderer);
  const asset = { id, name, bytes: data.byteLength, data, ...parsed };
  try {
    if (scene?.portrait) asset.icon = await scene.portrait(asset);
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
      throw new TypeError('Le fichier « ' + name + ' » manque au projet.');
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
    for (const entry of project.assets ?? []) {
      const { id, name, bytes } = entry;
      const file = await load(id, bytes);
      if (!file || file.size !== bytes) throw new TypeError('Le fichier « ' + name + ' » est absent ou incomplet.');
      const asset =
        entry.type === 'audio'
          ? await prepareAudio(file, entry)
          : await prepare(await file.arrayBuffer(), name, scene, id);
      assets.set(id, asset);
    }
    for (const level of allScenes(project))
      for (const object of level.objects) {
        if (object.kind !== 'glb') continue;
        const asset = assets.get(object.assetId);
        object.size = { ...asset.size };
        object.clips = structuredClone(asset.clips);
        constrainObject(object, level.map);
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
    if (project.assets?.length)
      throw new TypeError(
        'Les modèles ou les sons manquent. Ouvre la copie du projet qui porte l’extension .studio3d.',
      );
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

async function withStore(run, collection = table) {
  if (!globalThis.indexedDB) throw new Error(unavailable);
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(table)) db.createObjectStore(table);
      db.createObjectStore(projects, { keyPath: 'id' });
    };
    request.onerror = () => reject(new Error(unavailable));
    request.onsuccess = () => resolve(request.result);
  });
  function transaction(mode, start) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(collection, mode);
      tx.onabort = () => reject(new Error(unavailable));
      const request = start(tx.objectStore(Array.isArray(collection) ? collection[0] : collection), tx);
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

export function savedProjects() {
  return withStore((transaction) => transaction('readonly', (store) => store.getAll()), projects);
}

// Delete only models actually released by this save, and never shared models.
// An unrelated import might still be between cacheAssets() and its first save.
export function updateProjectRecord(id, record) {
  return withStore(
    (transaction) =>
      transaction('readwrite', (store, tx) => {
        const previous = store.get(id);
        previous.onsuccess = () => {
          if (record) store.put(record);
          else store.delete(id);
          const released = new Set(previous.result?.models);
          for (const key of record?.models ?? []) released.delete(key);
          if (!released.size) return;
          const cursor = store.openCursor();
          cursor.onsuccess = () => {
            const row = cursor.result;
            if (!row) {
              for (const key of released) tx.objectStore(table).delete(key);
              return;
            }
            for (const key of row.value.models) released.delete(key);
            if (released.size) row.continue();
          };
        };
      }),
    [projects, table],
  );
}
