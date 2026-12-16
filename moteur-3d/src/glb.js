import { AnimationMixer, Box3, Color, Group, LoadingManager, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

class ModelError extends Error {}
const external = 'Le modèle utilise un fichier externe. Exporte un GLB avec les textures et les données intégrées.';
const invalid = 'Fichier GLB incomplet ou illisible. Exporte de nouveau le modèle au format GLB 2.0.';
const tooLarge = 'Ce modèle est trop complexe. Réduis le nombre de sommets ou la taille des données avant de l’importer.';
const embedded = /^data:(?:image\/(?:png|jpeg|webp|avif|ktx2)|application\/(?:octet-stream|gltf-buffer));base64,/i;
const budget = 256 * 1024 * 1024;

function check(ok, message = invalid) {
  if (!ok) throw new ModelError(message);
}

// Check the container before Three creates any loaders, workers or large arrays.
// This also runs when a project file embeds models that have not been opened yet.
export function validateGlb(bytes) {
  try {
    const data =
      bytes instanceof ArrayBuffer ? new DataView(bytes) : new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const word = (offset) => data.getUint32(offset, true);
    check(data.byteLength >= 20 && word(0) === 0x46546c67 && word(4) === 2, 'Choisis un modèle 3D au format GLB 2.0.');
    check(word(8) === data.byteLength && word(16) === 0x4e4f534a);
    let binSize = 0;
    for (let i = 12; i < data.byteLength; ) {
      const length = word(i),
        type = word(i + 4);
      check(length % 4 === 0 && i + 8 + length <= data.byteLength);
      if (type === 0x4e4f534a) check(i === 12);
      if (type === 0x004e4942) {
        check(!binSize);
        binSize = length;
      }
      i += 8 + length;
    }
    const manifest = new Uint8Array(data.buffer, data.byteOffset + 20, word(12));
    const json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(manifest));
    check(json.asset?.version === '2.0');
    const { nodes = [], scenes = [], buffers = [], images = [], accessors = [], bufferViews = [] } = json;
    check([nodes, scenes, buffers, images, accessors, bufferViews].every(Array.isArray));
    check(scenes[json.scene ?? 0]?.nodes?.length && json.meshes?.length, 'Le GLB ne contient aucun modèle 3D.');
    for (const resource of [...buffers, ...images]) {
      if ('uri' in resource) check(typeof resource.uri === 'string' && embedded.test(resource.uri), external);
    }
    if (buffers[0] && !buffers[0].uri) check(buffers[0].byteLength <= binSize);
    for (const image of images) {
      if (!image.uri) check(bufferViews[image.bufferView] && /^image\/(png|jpeg|webp|avif|ktx2)$/.test(image.mimeType));
    }
    let decoded = 0;
    for (const view of bufferViews) {
      const opt = view.extensions?.EXT_meshopt_compression ?? view.extensions?.KHR_meshopt_compression;
      if (opt) {
        check(
          Number.isSafeInteger(opt.count) && opt.count > 0 && Number.isSafeInteger(opt.byteStride) && opt.byteStride > 0,
        );
        check(opt.count * opt.byteStride === view.byteLength, tooLarge);
      }
      const source = opt ?? view;
      const start = source.byteOffset ?? 0;
      check(Number.isSafeInteger(start) && start >= 0);
      check(Number.isSafeInteger(source.byteLength) && source.byteLength > 0);
      check(start + source.byteLength <= buffers[source.buffer]?.byteLength);
      decoded += view.byteLength;
    }
    check(decoded <= budget, tooLarge);
    let values = 0;
    for (const accessor of accessors) {
      check(Number.isSafeInteger(accessor.count) && accessor.count > 0);
      values += accessor.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }[accessor.type];
    }
    check(values * 4 <= budget, tooLarge);
    // A cyclic node dependency would otherwise leave the parser waiting forever.
    const active = new Set(),
      done = new Set();
    function visit(id) {
      check(Number.isInteger(id) && nodes[id] && !active.has(id) && active.size < 256);
      if (done.has(id)) return;
      active.add(id);
      for (const child of nodes[id].children ?? []) visit(child);
      active.delete(id);
      done.add(id);
    }
    for (const scene of scenes) for (const id of scene.nodes ?? []) visit(id);
    nodes.forEach((_, id) => visit(id));
    return json;
  } catch (error) {
    if (error instanceof ModelError) throw error;
    throw new ModelError(invalid);
  }
}

// Decoder files come exclusively from the installed Three package. Vite resolves
// the worker code and WASM locally, even in a build served from a subdirectory.
async function configure(loader, used, renderer, release) {
  if (used.includes('EXT_meshopt_compression') || used.includes('KHR_meshopt_compression')) {
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  if (used.includes('KHR_draco_mesh_compression')) {
    const [{ DRACOLoader }, js, wasm] = await Promise.all([
      import('three/addons/loaders/DRACOLoader.js'),
      import('three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url'),
      import('three/addons/libs/draco/gltf/draco_decoder.wasm?url'),
    ]);
    const draco = new DRACOLoader().setDecoderPath({ js: js.default, wasm: wasm.default }).setWorkerLimit(2);
    loader.setDRACOLoader(draco);
    release.push(() => draco.dispose());
    // Finish creating the worker URL even if a malformed primitive later fails.
    draco.preload();
    await draco.decoderPending;
  }
  if (used.includes('KHR_texture_basisu')) {
    check(renderer, 'La lecture des textures KTX2 nécessite une vue 3D active.');
    const [{ KTX2Loader }, js, wasm] = await Promise.all([
      import('three/addons/loaders/KTX2Loader.js'),
      import('three/addons/libs/basis/basis_transcoder.js?url'),
      import('three/addons/libs/basis/basis_transcoder.wasm?url'),
    ]);
    const manager = new LoadingManager().setURLModifier((uri) => {
      if (uri === 'basis/basis_transcoder.js') return js.default;
      if (uri === 'basis/basis_transcoder.wasm') return wasm.default;
      check(embedded.test(uri), external);
      return uri;
    });
    const ktx = new KTX2Loader(manager).setTranscoderPath('basis/').setWorkerLimit(2).detectSupport(renderer);
    loader.setKTX2Loader(ktx);
    release.push(() => ktx.dispose());
    await ktx.init();
  }
}

function disposeSources(scenes) {
  const resources = new Set(),
    images = new Set();
  for (const scene of scenes)
    scene.traverse((part) => {
      if (part.geometry) resources.add(part.geometry);
      if (part.skeleton) resources.add(part.skeleton);
      if (part.isInstancedMesh) resources.add(part);
      for (const material of [part.material].flat()) {
        if (!material || resources.has(material)) continue;
        resources.add(material);
        for (const value of Object.values(material)) {
          if (!value?.isTexture) continue;
          resources.add(value);
          images.add(value.image);
        }
      }
    });
  for (const resource of resources) resource.dispose();
  for (const image of images) image?.close?.();
}

function assetFor({ scene, scenes, animations }) {
  scene.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(scene, true);
  const dimensions = bounds.getSize(new Vector3());
  const longest = Math.max(...dimensions);
  check(Number.isFinite(longest) && longest > 0, 'Ce GLB ne contient pas de géométrie visible.');
  const scale = 2 / longest;
  const offset = bounds.getCenter(new Vector3()).setY(bounds.min.y).multiplyScalar(-scale);
  const { x, y, z } = dimensions.multiplyScalar(scale);
  const clips = animations.map((clip, i) => {
    check(Number.isFinite(clip.duration) && clip.duration >= 0, 'Une animation du GLB est illisible.');
    return { name: clip.name || 'Animation ' + (i + 1), duration: clip.duration };
  });

  // One owner for the asset, plus one per live copy (including thumbnails).
  let references = 1,
    disposed = false;
  function release() {
    if (--references === 0) disposeSources(scenes);
  }

  function instantiate() {
    check(!disposed, 'Ce modèle a déjà été supprimé.');
    const root = new Group(),
      pivot = new Group(),
      model = clone(scene);
    pivot.scale.setScalar(scale);
    pivot.position.copy(offset);
    pivot.add(model);
    const facing = new Group();
    facing.add(pivot);
    root.add(facing);
    root.userData.facing = (degrees) => {
      facing.rotation.y = (degrees * Math.PI) / 180;
    };

    const copies = new Map(),
      resources = new Set();
    function copy(material) {
      if (!copies.has(material)) {
        const instance = material.clone();
        copies.set(material, instance);
        resources.add(instance);
      }
      return copies.get(material);
    }
    model.traverse((part) => {
      delete part.userData.actorId;
      if (part.isLight) part.intensity = 0;
      if (!part.material) return;
      part.castShadow = part.receiveShadow = true;
      part.material = Array.isArray(part.material) ? part.material.map(copy) : copy(part.material);
      if (part.skeleton) resources.add(part.skeleton);
      if (part.isInstancedMesh) resources.add(part);
    });
    const tint = new Color();
    root.userData.tint = (color) => {
      tint.set(color);
      for (const [source, instance] of copies) instance.color?.copy(source.color).multiply(tint);
    };

    // The game clock owns time, including pause, reverse, looping and rewind.
    // Sample a paused mixer at that exact time instead of advancing a second clock.
    const mixer = animations.length ? new AnimationMixer(model) : null;
    let action,
      previous,
      previousTime,
      fade,
      released = false;
    // Keep the deterministic simulation time while blending between gait poses.
    // Animation blocks still support immediate seeks and exact rest poses.
    root.userData.pose = (state, delta) => {
      const clip = state && animations[state.index - 1];
      if (clip !== previous) {
        fade?.from.stop();
        fade = null;
        if (delta !== undefined && action && clip) {
          fade = { from: action, t: 0 };
        } else action?.stop();
        previous = clip;
        previousTime = undefined;
        action = clip ? mixer.clipAction(clip).play() : null;
        if (action) {
          action.paused = true;
          action.setEffectiveWeight(1);
        }
      }
      if (!action) return;
      const time = Number.isFinite(state.time) ? Math.min(clip.duration, Math.max(0, state.time)) : 0;
      if (fade) {
        fade.t = Math.min(1, fade.t + (delta ?? 1) / 0.11);
        action.setEffectiveWeight(fade.t);
        fade.from.setEffectiveWeight(1 - fade.t);
        if (fade.t >= 1) {
          fade.from.stop();
          fade = null;
        }
      } else if (time === previousTime) return;
      previousTime = action.time = time;
      mixer.update(0);
    };
    references++;
    root.userData.dispose = () => {
      if (released) return;
      released = true;
      mixer?.stopAllAction();
      mixer?.uncacheRoot(model);
      for (const resource of resources) resource.dispose();
      release();
    };
    return root;
  }
  return {
    size: { x, y, z },
    clips,
    instantiate,
    dispose() {
      if (disposed) return;
      disposed = true;
      release();
    },
  };
}

export async function parseGlb(bytes, renderer) {
  const json = validateGlb(bytes);
  const buffer =
    bytes instanceof ArrayBuffer ? bytes : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const release = [],
    urls = new Set();
  let gltf,
    textureError = false;
  const manager = new LoadingManager().setURLModifier((uri) => {
    if (uri.startsWith('blob:')) urls.add(uri);
    else check(embedded.test(uri), external);
    return uri;
  });
  manager.onError = () => {
    textureError = true;
  };
  const loader = new GLTFLoader(manager);
  loader.register((parser) => ({
    name: 'studio_nodes',
    beforeRoot() {
      // Unnamed animation targets otherwise bind to UUIDs lost when cloning.
      parser.json.nodes.forEach((node, id) => {
        if (!node.name) node.name = 'node_' + id;
      });
    },
  }));
  try {
    await configure(loader, json.extensionsUsed ?? [], renderer, release);
    gltf = await loader.parseAsync(buffer, '');
    // GLTFLoader substitutes null on some decode failures, including KTX2.
    const textures = await Promise.all(Object.values(gltf.parser.textureCache));
    check(!textureError && textures.every(Boolean), 'Une texture est illisible. Vérifie les images intégrées au modèle.');
    return assetFor(gltf);
  } catch (error) {
    if (gltf) disposeSources(gltf.scenes);
    if (error instanceof ModelError) throw error;
    throw new ModelError(invalid, { cause: error });
  } finally {
    for (const dispose of release) dispose();
    for (const url of urls) URL.revokeObjectURL(url);
  }
}
