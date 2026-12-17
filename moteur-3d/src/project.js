import { readAtmosphere } from './atmosphere.js';
import { readScreens } from './screens.js';
import { KINDS, constrain, makeObject, specFor } from './catalog.js';
import { normalizeShadowIds, validateScript } from './blocks.js';
import { validateGraph } from './graph-runtime.js';
import { fitToGround, mapBounds, MAX_SIDE, supportHeight, validateMap } from './terrain.js';

export const MAX_OBJECTS = 256;
export const MAX_PROJECT_BYTES = 4 * 1024 * 1024;
export const MAX_ASSET_BYTES = 128 * 1024 * 1024;
export const MAX_ASSETS_BYTES = 256 * 1024 * 1024;
const NAME_LENGTH = 32;
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const within = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const assetKey = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

function label(text, limit, error) {
  if (typeof text !== 'string' || !text.trim() || text.length > limit || /[\x00-\x1f\x7f]/.test(text)) {
    throw new TypeError(error);
  }
  return text.trim();
}

function readAssets(items) {
  if (!Array.isArray(items)) throw new TypeError('Liste de modèles invalide.');
  const seen = new Set();
  let total = 0;
  return items.map((item) => {
    if (!record(item) || !assetKey(item.id) || seen.has(item.id)) {
      throw new TypeError('Identifiant de modèle invalide ou en double.');
    }
    const { id, bytes } = item;
    seen.add(id);
    const name = label(item.name, 64, 'Nom de modèle invalide.');
    if (!Number.isInteger(bytes) || bytes < 1 || bytes > MAX_ASSET_BYTES) {
      throw new RangeError('Taille de modèle invalide ou supérieure à 128 Mo.');
    }
    total += bytes;
    if (total > MAX_ASSETS_BYTES) throw new RangeError('Les modèles et sons dépassent 256 Mo au total.');
    if (item.type === 'audio') {
      if (
        !['audio/wav', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/webm', 'audio/flac', 'audio/aac'].includes(
          item.mime,
        )
      )
        throw new TypeError('Format de son inconnu.');
      return { id, name, bytes, type: 'audio', mime: item.mime };
    }
    return { id, name, bytes };
  });
}

function modelData(assetId, size, clips = []) {
  if (!assetKey(assetId)) throw new TypeError('Identifiant de modèle invalide.');
  // A planar mesh can have one zero dimension. The loaded GLB supplies
  // authoritative dimensions and clips once its bytes have been checked.
  if (
    !record(size) ||
    ![size.x, size.y, size.z].every((v) => within(v, 0, MAX_SIDE)) ||
    Math.max(size.x, size.y, size.z) === 0
  ) {
    throw new TypeError('Dimensions de modèle invalides.');
  }
  if (!Array.isArray(clips)) throw new TypeError('Liste d’animations invalide.');
  return {
    assetId,
    size: { x: size.x, y: size.y, z: size.z },
    clips: clips.map((clip) => {
      if (!record(clip) || typeof clip.name !== 'string' || !Number.isFinite(clip.duration) || clip.duration < 0) {
        throw new TypeError('Animation de modèle invalide.');
      }
      return { name: clip.name, duration: clip.duration };
    }),
  };
}

export function constrainObject(actor, map = null) {
  constrain(actor, mapBounds(map));
  actor.y = Math.max(actor.y, supportHeight(map, actor));
  return actor;
}

function readObject(data, ids, map, assetIds) {
  if (!record(data) || typeof data.kind !== 'string' || !Object.hasOwn(KINDS, data.kind)) {
    throw new TypeError('Type d’objet inconnu.');
  }
  const {
    id,
    kind,
    color,
    x,
    y,
    z,
    scale,
    visible,
    solid,
    yaw,
    pitch = 0,
    roll = 0,
    gravity = Boolean(KINDS[kind].dynamic),
    graph = { nodes: [], links: [] },
    script = {},
  } = data;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(id) || id === 'self' || ids.has(id)) {
    throw new TypeError('Identifiant d’objet invalide ou en double.');
  }
  ids.add(id);
  const name = label(data.name, NAME_LENGTH, 'Nom d’objet invalide.');
  if (
    typeof color !== 'string' ||
    !/^#[a-f0-9]{6}$/i.test(color) ||
    ![visible, solid, gravity].every((value) => typeof value === 'boolean')
  ) {
    throw new TypeError('Propriétés d’objet invalides.');
  }
  const bounds = mapBounds(map);
  if (
    !within(x, -bounds.x, bounds.x) ||
    !within(z, -bounds.z, bounds.z) ||
    !within(y, 0, 20) ||
    !within(scale, 0.1, 4) ||
    ![yaw, pitch, roll].every((angle) => within(angle, -360, 360))
  ) {
    throw new TypeError('Position, rotation ou taille hors limites.');
  }
  validateScript(normalizeShadowIds(script));
  validateGraph(graph);
  const actor = { id, kind, name, color, x, y, z, yaw, pitch, roll, gravity, scale, visible, solid, script, graph };
  if ('player' in data) {
    if (typeof data.player !== 'boolean' || (data.player && !['glb', 'robot', 'kart'].includes(kind)))
      throw new TypeError('Personnage joueur invalide.');
    if (data.player) actor.player = true;
  }
  if ('facing' in data) {
    if (kind !== 'glb' || ![0, 90, -90, 180].includes(data.facing))
      throw new TypeError('Orientation du modèle invalide.');
    actor.facing = data.facing;
  }
  if (kind === 'glb') {
    if (!assetIds.has(data.assetId)) throw new TypeError('Un modèle GLB manque dans ce projet.');
    Object.assign(actor, modelData(data.assetId, data.size, data.clips));
  }
  return constrainObject(actor, map);
}

function checkCount(count) {
  if (count > MAX_OBJECTS) throw new RangeError(`La scène est limitée à ${MAX_OBJECTS} objets.`);
}

function readScene(project, assetIds) {
  checkCount(project.objects.length);
  const map = project.map == null ? null : validateMap(project.map);
  const ids = new Set();
  const objects = project.objects.map((data) => readObject(data, ids, map, assetIds));
  if (objects.filter((o) => o.player).length > 1) throw new TypeError('Un seul personnage peut être le joueur.');
  const selected = ids.has(project.selected) ? project.selected : (objects[0]?.id ?? null);
  const result = { selected, objects };
  if ('map' in project) result.map = map;
  if (['top', 'front', 'perspective', 'home'].includes(project.initialView)) result.initialView = project.initialView;
  if ('decor' in project) {
    if (!['studio', 'island'].includes(project.decor)) throw new TypeError('Décor inconnu.');
    result.decor = project.decor;
  }
  if (project.screens != null) result.screens = readScreens(project.screens);
  if (project.atmosphere != null) result.atmosphere = readAtmosphere(project.atmosphere);
  return result;
}

export function readProject(raw) {
  if (typeof raw !== 'string') throw new TypeError('Impossible de lire ce projet. Essaie une autre copie du fichier .studio3d ou .json.');
  if (raw.length > MAX_PROJECT_BYTES || new TextEncoder().encode(raw).length > MAX_PROJECT_BYTES) {
    throw new RangeError('Le projet dépasse 4 Mo.');
  }
  let project;
  try {
    project = JSON.parse(raw.trim());
  } catch {
    throw new TypeError('Impossible de lire ce projet. Essaie une autre copie du fichier .studio3d ou .json.');
  }
  if (!record(project) || project.version !== 1 || !Array.isArray(project.objects)) {
    throw new TypeError('Ce format de projet est incompatible. Choisis un fichier .studio3d ou .json enregistré avec Studio 3D.');
  }
  const title = label(project.title, 50, 'Titre de projet invalide.');
  const assets = 'assets' in project ? readAssets(project.assets) : [];
  const assetIds = new Set(assets.filter((item) => item.type !== 'audio').map((asset) => asset.id));
  const result = { version: 1, title, ...readScene(project, assetIds) };
  if ('assets' in project) result.assets = assets;
  if ('levels' in project) {
    const { level, levels } = project;
    if (!Array.isArray(levels) || !Number.isInteger(level) || level < 0 || level >= levels.length)
      throw new TypeError('Liste de niveaux invalide.');
    result.level = level;
    result.levels = levels.map((entry, i) => {
      if (!record(entry) || (i !== level && !Array.isArray(entry.objects))) throw new TypeError('Niveau incomplet.');
      const name = label(entry.name, 40, 'Nom de niveau invalide.');
      return i === level ? { name } : { name, ...readScene(entry, assetIds) };
    });
  }
  const progress = project.tutorial;
  if (!result.levels && record(progress) && typeof progress.id === 'string' && /^[a-z-]{1,24}$/.test(progress.id)) {
    const count = (value) => (Number.isInteger(value) && value >= 0 && value <= 100 ? value : 0);
    result.tutorial = { id: progress.id, index: count(progress.index), completed: count(progress.completed) };
    if (count(progress.challenges) > 0 && progress.challenges <= 3) result.tutorial.challenges = progress.challenges;
    if (count(progress.challenge) > 0 && progress.challenge <= 3) result.tutorial.challenge = progress.challenge;
    if (progress.minimized === true) result.tutorial.minimized = true;
    if (progress.fromZero === true) {
      result.tutorial.fromZero = true;
      if (progress.guided === true) result.tutorial.guided = true;
      if (progress.id.startsWith('s-') && typeof progress.kind === 'string' && Object.hasOwn(KINDS, progress.kind)) {
        if (progress.kind !== 'glb') result.tutorial.kind = progress.kind;
        else if (assetIds.has(progress.assetId)) {
          result.tutorial.kind = 'glb';
          result.tutorial.assetId = progress.assetId;
        }
      }
    }
  }
  return result;
}

function nextName(objects, kind, source, assetName) {
  const names = new Set(objects.map((object) => object.name));
  const base = (source?.name ?? assetName ?? KINDS[kind].label).replace(/\s+\d+$/, '');
  for (let i = source ? 2 : 1; ; i++) {
    const suffix = ' ' + i;
    const prefix = base
      .slice(0, NAME_LENGTH - suffix.length)
      .replace(/[\ud800-\udbff]$/, '')
      .trimEnd();
    const name = prefix + suffix;
    if (!names.has(name)) return name;
  }
}

// Place whole models, including foliage and the flag cloth, clear of nearby
// objects. Their gameplay colliders are deliberately narrower.
function footprint(object) {
  const kind = specFor(object);
  const radius =
    object.kind === 'tree' || object.kind === 'flag'
      ? 1.05
      : kind.box
        ? Math.hypot(kind.halfX, kind.halfZ)
        : kind.radius;
  return radius * object.scale;
}

function placeNearby(object, neighbors, map) {
  const bounds = mapBounds(map);
  const radius = footprint(object);
  const occupied = neighbors.map((other) => ({ x: other.x, z: other.z, spacing: footprint(other) + radius + 0.15 }));
  const originX = object.x,
    originZ = object.z;
  let bestCost = Infinity;
  let bestX = originX,
    bestZ = originZ;
  function consider(dx, dz) {
    object.x = originX + dx;
    object.z = originZ + dz;
    if (Math.abs(object.x) > bounds.x || Math.abs(object.z) > bounds.z) return;
    constrain(object, bounds);
    let cost = Math.hypot(object.x - originX, object.z - originZ);
    if (cost >= bestCost) return;
    for (const other of occupied) {
      const ox = object.x - other.x,
        oz = object.z - other.z;
      if (Math.abs(ox) >= other.spacing || Math.abs(oz) >= other.spacing) continue;
      cost += 100 * Math.max(0, other.spacing - Math.hypot(ox, oz));
      if (cost >= bestCost) return;
    }
    // Prefer a stable base on one terrace. Direct drops keep the artist's choice.
    if (map && supportHeight(map, object) !== supportHeight(map, object, true)) cost += 6;
    if (cost >= bestCost) return;
    bestCost = cost;
    bestX = object.x;
    bestZ = object.z;
  }
  // Search outward so adding to a large, mostly empty map stays inexpensive.
  consider(0, 0);
  const limit = Math.max(bounds.x + Math.abs(originX), bounds.z + Math.abs(originZ));
  for (let r = 0.25; r <= limit && r < bestCost; r += 0.25) {
    for (let t = -r; t < r; t += 0.25) {
      consider(r, t);
      consider(-t, r);
      consider(-r, -t);
      consider(t, -r);
    }
  }
  object.x = bestX;
  object.z = bestZ;
}

export function additionalObject(objects, kind, source = null, map = null, asset = null, point = null) {
  checkCount(objects.length + 1);
  if (typeof kind !== 'string' || !Object.hasOwn(KINDS, kind) || (source && source.kind !== kind)) {
    throw new TypeError('Type d’objet inconnu.');
  }
  const neighbors = source && !objects.some((item) => item.id === source.id) ? [...objects, source] : objects;
  let assetName, options;
  if (kind === 'glb' && !source) {
    if (!asset) throw new TypeError('Choisis un modèle GLB.');
    assetName =
      label(asset.name, 64, 'Nom de modèle invalide.')
        .replace(/\.glb$/i, '')
        .trim() || KINDS.glb.label;
    options = modelData(asset.id, asset.size, asset.clips);
  }
  const name = nextName(neighbors, kind, source, assetName);
  const object = source
    ? { ...structuredClone(source), id: crypto.randomUUID(), name }
    : makeObject(kind, name, 0, 0, options);
  delete object.player;
  const clearance = source ? source.y - supportHeight(map, source) : 0;
  if (point !== null) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.z)) throw new TypeError('Position invalide.');
    object.x = point.x;
    object.z = point.z;
  } else {
    placeNearby(object, neighbors, map);
  }
  return fitToGround(object, map, clearance);
}
