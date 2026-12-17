import { createAir } from './air-renderer.js';
import { paintLayer } from './paint-layer.js';
import { slidePose } from './runner-props.js';
import { findBlock } from './player.js';
import * as T from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { makeProp } from './props.js';
import { makeRobot } from './robot.js';
import { KINDS, specFor } from './catalog.js';
import { fitToGround, mapBounds, supportHeight, surfaceHeight, tileIndex } from './terrain.js';
import { mapMesh } from './map-mesh.js';
import { createChaseCamera, updateForeground } from './chase-camera.js';
import { renderPose } from './render-pose.js';
import { ground, skyTexture, studioBackground, shadowMaterial } from './world.js';
import { disposeTree } from './shapes.js';

const DEG = Math.PI / 180;
const model = (kind, color) => (kind === 'robot' ? makeRobot(color) : makeProp(kind, color));
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const home = () => ({ yaw: 0.43, pitch: 0.6, zoom: 1, center: new T.Vector3(0, 0.27, 0) });
const defaults = { intensity: 1, color: '#fff1df', sky: '#61bafa' };

function studioLight(scene) {
  const sun = new T.DirectionalLight(0xfff1df, 2.38);
  sun.position.set(-6, 13, 6);
  scene.add(sun, new T.HemisphereLight(0xfafaff, 0xab9bd1, 1.84));
  return sun;
}

// Render the library and object list from the actual game meshes.
function portraits(renderer, asset) {
  const result = {},
    scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 32);
  studioLight(scene);
  const size = renderer.getSize(new T.Vector2()),
    ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(112, 112, false);
  try {
    for (const [kind, spec] of Object.entries(KINDS)) {
      if ((kind === 'glb') !== !!asset) continue;
      const obj = asset ? asset.instantiate() : model(kind, spec.color);
      scene.add(obj);
      const bounds = new T.Box3().setFromObject(obj),
        center = bounds.getCenter(new T.Vector3());
      camera.position.set(3.2, kind === 'robot' ? 2.55 : 4.7, 9).add(center);
      camera.lookAt(center);
      camera.zoom =
        (1.79 / bounds.getSize(new T.Vector3()).length()) * (kind === 'crate' || kind === 'cube' ? 1.1 : 1.24);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      result[kind] = renderer.domElement.toDataURL();
      scene.remove(obj);
      if (asset) obj.userData.dispose();
      else disposeTree(obj);
    }
  } finally {
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.x, size.y, false);
  }
  return result;
}

export function createScene(
  canvas,
  { onSelect, onEdit, onCamera, canEdit = () => true, preview = false, playerOnly = false },
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const icons = preview || playerOnly ? {} : portraits(renderer);
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const sun = studioLight(scene);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(preview ? 512 : 1536);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, bottom: -9, top: 9 });
  sun.shadow.normalBias = 0.022;
  sun.shadow.bias = -0.0002;
  sun.shadow.radius = 2.4;
  const { grid, terrain, studio } = ground(scene);
  const surface = mapMesh(scene);
  const drawPaint = paintLayer(scene);
  let map = null,
    painter = null,
    assets = new Map(),
    decor = 'island',
    mapScale = 1,
    mapHeight = 0;
  function setMap(next, handler = null) {
    const showGrid = map ? surface.grid.visible : grid.visible;
    map = next;
    painter = handler;
    terrain.visible = !map && decor !== 'studio';
    studio.visible = !map && decor === 'studio';
    grid.visible = !map && showGrid;
    surface.grid.visible = !!map && showGrid;
    surface.refresh(map);
    surface.mark(null, []);
    const { x, z } = mapBounds(map);
    mapHeight = map?.tiles.reduce((v, t) => Math.max(v, t.height), 0) ?? 0;
    mapScale = map ? Math.max((x * 1.82 + z * 0.84) / 14.7, (x * 0.49 + z * 1.08 + mapHeight * 0.83) / 10.5, 0.57) : 1;
    const span = Math.max(10, Math.hypot(x, z) + mapHeight * 0.6 + 2);
    sun.position.set(-6, 13, 6).multiplyScalar(span / 10);
    Object.assign(sun.shadow.camera, { left: -span, right: span, bottom: -span * 0.9, top: span * 0.9, far: span * 5 });
    sun.shadow.camera.updateProjectionMatrix();
    shadow.clippingPlanes.forEach((plane, i) => (plane.constant = (i < 2 ? x : z) - 0.045));
    sky = null;
    if (handler) gizmo.detach();
  }
  const islandSky = skyTexture(defaults.sky);
  const studioSky = studioBackground();
  const air = createAir(scene, sun, islandSky);
  let atmosphere;
  const shadow = shadowMaterial();
  const marker = new T.Group();
  scene.add(marker);
  for (const [inner, outer, tint] of [
    [0.82, 1, 0x7142ff],
    [0.87, 0.95, 0xffffff],
  ]) {
    const ring = new T.Mesh(
      new T.RingGeometry(inner, outer, 64),
      new T.MeshBasicMaterial({ color: tint, side: T.DoubleSide, depthWrite: false, transparent: true }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.024;
    ring.renderOrder = inner;
    marker.add(ring);
  }
  const ortho = new T.OrthographicCamera(-8, 8, 6, -6, 0.05, 400);
  const perspective = new T.PerspectiveCamera(42, 1, 0.05, 400);
  let view = home(),
    camera = ortho,
    sky,
    drag,
    playing = false,
    selected,
    tool = 'pick';
  let width = 0,
    height = 0,
    lastYaw,
    lastPitch;
  const chase = createChaseCamera();
  let chasing = false;
  const actors = new Map(),
    raycaster = new T.Raycaster();
  const gizmo = new TransformControls(camera, canvas);
  scene.add(gizmo.getHelper());
  gizmo.size = 0.9;
  gizmo.addEventListener('objectChange', () => {
    const root = gizmo.object;
    if (!root || playing) return;
    const o = actors.get(selected).object;
    const { x, y, z } = root.position,
      { x: rx, y: ry, z: rz } = root.rotation;
    const clearance = y - supportHeight(map, o);
    Object.assign(o, { x, y, z, pitch: rx / DEG, yaw: ry / DEG, roll: rz / DEG });
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'roll']) o[key] = Math.round(o[key] * 100) / 100;
    fitToGround(o, map, clearance);
    root.position.set(o.x, o.y, o.z);
    onEdit(o, false);
  });
  gizmo.addEventListener('mouseUp', () => onEdit(actors.get(selected).object, true));

  function point(e) {
    const rect = canvas.getBoundingClientRect();
    raycaster.setFromCamera(
      new T.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2),
      camera,
    );
  }
  function floorHit(y) {
    return raycaster.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -y), new T.Vector3());
  }
  function pick() {
    const roots = [];
    for (const entry of actors.values()) if (entry.root.visible) roots.push(entry.root);
    let obj = raycaster.intersectObjects(roots, true)[0]?.object;
    while (obj && obj.parent !== scene) obj = obj.parent;
    return actors.get(obj?.userData.actorId)?.object;
  }
  let pointer, playCamera;
  const cursor = new T.Vector2();
  function samplePointer() {
    if (!pointer?.inside || !playCamera) return;
    raycaster.setFromCamera(cursor, playCamera);
    const hit = map ? surface.intersect(raycaster)?.point : floorHit(0);
    const bounds = mapBounds(map);
    pointer.point =
      hit && Math.abs(hit.x) <= bounds.x && Math.abs(hit.z) <= bounds.z ? { x: hit.x, y: hit.y, z: hit.z } : null;
  }
  function updatePointer(e) {
    const rect = canvas.getBoundingClientRect();
    cursor.set((2 * (e.clientX - rect.left)) / rect.width - 1, 1 - (2 * (e.clientY - rect.top)) / rect.height);
    pointer.inside = Math.abs(cursor.x) <= 1 && Math.abs(cursor.y) <= 1;
    if (!pointer.inside) pointer.point = null;
    samplePointer();
  }
  function releasePointer() {
    if (pointer) pointer.down = false;
  }
  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (pointer && e.button === 0) {
      updatePointer(e);
      pointer.down = pointer.pressed = true;
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (gizmo.dragging || (gizmo.object && gizmo.axis && e.button === 0)) return;
    point(e);
    const pan = !chasing && (e.button === 1 || e.shiftKey);
    if (painter && !pan && e.button === 0) {
      const index = surface.intersect(raycaster)?.index ?? -1;
      const plane = map.tiles[index]?.height;
      drag = { paint: true, plane };
      canvas.setPointerCapture(e.pointerId);
      painter.begin(index, painter.needsObject ? pick() : null);
      return;
    }
    const actor = !playing && !pan && e.button === 0 && canEdit() ? pick() : null;
    if (actor) onSelect(actor.id);
    drag = {
      id: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      actor: tool === 'pick' ? actor : null,
      hit: actor && floorHit(actor.y),
      x0: actor?.x,
      y0: actor?.y,
      clearance: actor ? actor.y - supportHeight(map, actor) : 0,
      z0: actor?.z,
      pan,
      center: view.center.clone(),
      yaw: view.yaw,
      pitch: view.pitch,
    };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointer) {
      updatePointer(e);
      if (!drag) {
        canvas.style.cursor = 'crosshair';
        return;
      }
    }
    if (gizmo.dragging) return;
    point(e);
    if (painter && (!drag || drag.paint)) {
      canvas.style.cursor = 'crosshair';
      const p = drag?.plane != null && painter.lockPlane ? floorHit(drag.plane) : null;
      const index = p ? tileIndex(map, p.x, p.z) : (surface.intersect(raycaster)?.index ?? -1);
      if (drag) painter.move(index);
      else painter.hover(index);
      return;
    }
    if (drag?.paint) return;
    if (!drag) {
      canvas.style.cursor = (!playing && canEdit() && pick()) || gizmo.axis ? 'pointer' : 'grab';
      return;
    }
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    drag.moved = true;
    canvas.style.cursor = 'grabbing';
    const o = drag.actor;
    if (chasing) {
      chase.orbit(e.clientX - drag.lastX, e.clientY - drag.lastY);
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      return;
    }
    if (o && drag.hit && !playing) {
      const p = floorHit(drag.y0);
      if (!p) return;
      const snap = e.ctrlKey || e.metaKey || (map ? surface.grid : grid).visible ? 2 : 100;
      o.x = Math.round((drag.x0 + p.x - drag.hit.x) * snap) / snap;
      o.z = Math.round((drag.z0 + p.z - drag.hit.z) * snap) / snap;
      onEdit(fitToGround(o, map, drag.clearance), false);
    } else if (drag.pan) {
      const units = 1 / ((height * view.zoom) / Math.max(12.25, (16.2 * height) / width));
      view.center
        .copy(drag.center)
        .addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), -dx * units)
        .addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), dy * units);
    } else {
      view.yaw = drag.yaw - dx * 0.008;
      view.pitch = clamp(drag.pitch + dy * 0.007, 0.115, 1.5707);
    }
  });
  canvas.addEventListener('pointerleave', () => {
    if (pointer) {
      pointer.inside = false;
      pointer.point = null;
      releasePointer();
    }
    if (!drag) painter?.hover(-1);
  });
  canvas.addEventListener('lostpointercapture', () => {
    releasePointer();
    if (drag?.paint) painter?.end();
    if (drag?.actor && drag.moved && !playing) onEdit(drag.actor, true);
    drag = null;
    canvas.style.cursor = 'grab';
  });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (chasing) return chase.wheel(e.deltaY);
      view.zoom = clamp(view.zoom * Math.exp(-e.deltaY * 0.0017), Math.min(0.38, 0.48 / mapScale), 7);
    },
    { passive: false },
  );

  function updateCamera(runtime, dt) {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    if (w !== width || h !== height) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
      const half = Math.max(16.2, (12.25 * w) / h) / 2;
      Object.assign(ortho, { left: -half, right: half, bottom: (-half * h) / w, top: (half * h) / w });
      perspective.aspect = w / h;
    }
    const cam = runtime?.camera;
    const third = cam?.mode === 'thirdPerson' && chase.update(runtime, actors, surface, w / h, dt);
    chasing = !!third;
    if (third) {
      lastYaw = third.yaw;
      lastPitch = third.pitch;
      return third.camera;
    }
    const followed = cam?.mode === 'follow' && actors.get(cam.target);
    const follow = followed?.pose ?? followed?.object;
    const target = follow ? new T.Vector3(follow.x, follow.y + 0.72, follow.z) : view.center;
    const yaw = cam?.yaw == null ? view.yaw : cam.yaw * DEG;
    const pitch = cam?.pitch == null ? view.pitch : clamp(cam.pitch * DEG, 0.08, 1.5707);
    const zoom = cam?.zoom ?? (follow ? Math.max(view.zoom, 1) * 1.72 : view.zoom);
    const distance =
      camera === ortho
        ? 36 * Math.max(1, mapScale)
        : (ortho.top / Math.tan((perspective.fov * DEG) / 2)) * 1.12 * Math.max(1, 1 / zoom);
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw).add(target);
    camera.lookAt(target);
    camera.zoom = camera === perspective ? Math.max(1, zoom) : zoom;
    camera.updateProjectionMatrix();
    if (yaw !== lastYaw || pitch !== lastPitch) onCamera(yaw, pitch);
    lastYaw = yaw;
    lastPitch = pitch;
    return camera;
  }

  // A cliff or a neighbouring model can otherwise fill the entire view
  // immediately after import. Keep the current angle whenever it's clear.
  function frameActor(o) {
    const spec = specFor(o);
    const objectHeight = spec.height * o.scale;
    view.center.set(o.x, o.y + objectHeight * 0.5, o.z);
    view.zoom = clamp(5 / (Math.max(spec.height, 2 * spec.radius) * o.scale), 0.5, 3);
    const obstacles = [];
    for (const entry of actors.values()) if (entry.object.id !== o.id && entry.root.visible) obstacles.push(entry.root);
    const probe = new T.Raycaster(),
      distance = Math.max(36, 36 * mapScale);
    probe.far = distance - 0.02;
    function clear(yaw, pitch) {
      const offset = new T.Vector3().setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw);
      const side = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(spec.radius * o.scale);
      for (const [f, lateral] of [
        [0.15, 0],
        [0.6, 0],
        [0.23, -0.93],
        [0.23, 0.93],
        [0.75, -0.78],
        [0.75, 0.78],
      ]) {
        const target = new T.Vector3(o.x, o.y + objectHeight * f, o.z).addScaledVector(side, lateral);
        probe.set(target.add(offset), offset.clone().normalize().negate());
        if ((map && surface.intersect(probe)) || probe.intersectObjects(obstacles, true).length) return false;
      }
      return true;
    }
    for (const pitch of [view.pitch, 1.08, 1.42]) {
      for (const step of [0, 1, -1, 2, -2, 3, -3, 4]) {
        const yaw = view.yaw + (step * Math.PI) / 4;
        if (clear(yaw, pitch)) {
          view.yaw = yaw;
          view.pitch = pitch;
          return;
        }
      }
    }
  }
  function build(o) {
    const root = o.kind === 'glb' ? assets.get(o.assetId).instantiate() : model(o.kind, o.color);
    root.userData.tint?.(o.color);
    root.userData.actorId = o.id;
    root.rotation.order = 'YXZ';
    const shade = new T.Mesh(new T.PlaneGeometry(1, 1), shadow);
    shade.rotation.x = -Math.PI / 2;
    scene.add(root, shade);
    const entry = { root, shade, color: o.color, kind: o.kind, object: o, walk: 0 };
    actors.set(o.id, entry);
    return entry;
  }
  function remove(entry) {
    scene.remove(entry.root, entry.shade);
    if (entry.kind === 'glb') entry.root.userData.dispose();
    else disposeTree(entry.root);
    entry.shade.geometry.dispose();
    actors.delete(entry.object.id);
  }
  function render(objects, id, runtime, time, dt) {
    selected = id;
    playing = !!runtime;
    const light = runtime?.light ?? defaults;
    if (sky !== light.sky) {
      sky = light.sky;
      scene.background = sky === defaults.sky ? (studio.visible ? studioSky : islandSky) : new T.Color(sky);
    }
    sun.color.set(light.color);
    sun.intensity = 2.38 * light.intensity;
    const active = new Set(objects.map((o) => o.id));
    for (const [key, entry] of actors) if (!active.has(key)) remove(entry);
    marker.visible = false;
    let attachment;
    objects.forEach((o, i) => {
      let entry = actors.get(o.id);
      if (entry && (entry.kind !== o.kind || (o.kind !== 'glb' && entry.color !== o.color))) {
        remove(entry);
        entry = null;
      }
      entry ??= build(o);
      const { root, shade } = entry;
      entry.object = o;
      entry.pose = runtime ? renderPose(o, runtime) : null;
      root.visible = shade.visible = o.visible;
      if (!o.visible) return;
      const pose = entry.pose ?? o;
      root.position.set(pose.x, pose.y, pose.z);
      root.rotation.set(o.pitch * DEG, pose.yaw * DEG, o.roll * DEG, 'YXZ');
      root.scale.setScalar(o.scale);
      entry.walk = T.MathUtils.damp(entry.walk, o.moving ? 1 : 0, 32, dt);
      root.userData.animate?.(time + i * 1.02, entry.walk, !!o.airborne, o, entry.pose);
      if (o.kind === 'robot') slidePose(root, o, pose.slide);
      if (o.kind === 'glb') {
        if (o.color !== entry.color) {
          root.userData.tint(o.color);
          entry.color = o.color;
        }
        const elapsed = runtime && runtime === entry.game ? Math.max(0, time - entry.time) : 0;
        root.userData.facing(o.facing ?? 0);
        root.userData.pose(pose.animation ?? o.animation, o.locomotion ? elapsed : undefined);
        slidePose(root, o, pose.slide);
        entry.time = time;
        entry.game = runtime;
      }
      const spec = specFor(o);
      const radius = spec.radius * o.scale;
      shade.position.set(pose.x, 0.008, pose.z);
      shade.scale.setScalar((o.kind === 'tree' ? 3.1 : o.kind === 'robot' ? 2.1 : 1.94) * radius * 2);
      shade.visible = pose.y < 0.3;
      if (o.id === selected && !playing && !painter) {
        marker.visible = tool === 'pick';
        marker.position.copy(root.position);
        marker.scale.setScalar(Math.max(0.47, radius * (o.kind === 'glb' ? 1.23 : spec.box ? 1.55 : 1.8)));
        if (tool !== 'pick' && canEdit()) attachment = root;
      }
    });
    if (gizmo.object !== attachment) {
      gizmo.detach();
      if (attachment) gizmo.attach(attachment);
    }
    if (runtime?.camera.mode === 'thirdPerson') scene.updateMatrixWorld();
    drawPaint(runtime);
    playCamera = updateCamera(runtime, dt) ?? camera;
    updateForeground(actors, playCamera, chasing && runtime ? actors.get(runtime.camera.target) : null);
    air.draw({
      camera: playCamera,
      actors,
      runtime,
      settings: runtime?.atmosphere ?? atmosphere,
      time,
      mapScale,
      chasing,
    });
    renderer.render(scene, playCamera);
    samplePointer();
  }
  return {
    render,
    icons,
    renderer,
    get grid() {
      return map ? surface.grid : grid;
    },
    swatches: surface.swatches,
    mark(cells) {
      surface.mark(map, cells);
    },
    portrait(asset) {
      return portraits(renderer, asset).glb;
    },
    get assets() {
      return assets;
    },
    setAtmosphere(settings) {
      atmosphere = settings;
      air.reset();
    },
    setAssets(next) {
      gizmo.detach();
      for (const entry of actors.values()) remove(entry);
      assets = next;
    },
    setMap,
    projectCell(x, z) {
      if (!map || !painter || !playCamera || tileIndex(map, x, z) < 0) return null;
      const pos = new T.Vector3(x, surfaceHeight(map, x, z), z).project(playCamera);
      if (Math.abs(pos.z) > 1) return null;
      return [((pos.x + 1) * width) / 2, ((1 - pos.y) * height) / 2];
    },
    groundPoint(e) {
      point(e);
      return map ? surface.intersect(raycaster)?.point : floorHit(0);
    },
    setDecor(value) {
      decor = value;
      setMap(map, painter);
    },
    endPlay() {
      air.reset();
      drawPaint(null);
      pointer = null;
      canvas.style.cursor = 'grab';
      chasing = false;
      drag = null;
      chase.start(null);
    },
    startPlay(runtime) {
      const useMouse = runtime.objects.some((o) =>
        ['paintPointer', 'clicked', 'mouseHeld', 'pointerOnMap', 'pointerPoint'].some((k) =>
          findBlock(o.script, 'studio_' + k),
        ),
      );
      pointer = useMouse ? (runtime.pointer = { inside: false, down: false, pressed: false, point: null }) : null;
      canvas.style.cursor = pointer ? 'crosshair' : 'grab';
      drag = null;
      chase.start(runtime);
      chasing = false;
    },
    playYaw(runtime) {
      if (
        runtime.elapsed === 0 &&
        runtime.objects.some(
          (o) =>
            o.player &&
            (findBlock(o.script, 'studio_thirdPerson') || o.graph.nodes.some((n) => n.type === 'thirdPerson')),
        )
      )
        return chase.yaw;
      return lastYaw ?? view.yaw;
    },
    get yaw() {
      return lastYaw ?? view.yaw;
    },
    setTool(mode) {
      tool = mode;
      if (mode !== 'pick') gizmo.setMode(mode);
    },
    setView(mode) {
      if (chasing && playing && mode === 'home') {
        chase.reset();
        return;
      }
      view = home();
      view.zoom = 1 / mapScale;
      if (map && mode === 'top') view.zoom = Math.min(14.8 / map.width, 11 / map.depth);
      if (map && mode === 'front') view.zoom = Math.min(14.8 / map.width, 10 / (mapHeight + map.depth * 0.2 + 1));
      if (map && mode === 'perspective') view.zoom *= 0.84;
      view.center.y += mapHeight * 0.4;
      if (mode === 'top') {
        view.pitch = 1.5707;
        view.yaw = 0;
      }
      if (mode === 'front') {
        view.pitch = 0.19;
        view.yaw = 0;
      }
      camera = mode === 'perspective' ? perspective : ortho;
      gizmo.camera = camera;
    },
    focus: frameActor,
  };
}
