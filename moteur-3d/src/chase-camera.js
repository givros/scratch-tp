import { PerspectiveCamera, Raycaster, Vector3, MathUtils } from 'three';
import { specFor } from './catalog.js';

const radians = Math.PI / 180;
const behind = (o) => o.yaw * radians + Math.PI;
const foregroundRadius = { lamp: 0.36, tree: 1, robot: 0.57 };

// Narrow posts, branches and passing robots can intersect a sight line for
// just one frame. Fade them across the player's silhouette without moving
// the camera or changing their collisions. These props own their materials.
export function updateForeground(actors, camera, followed) {
  const origin = followed?.pose ?? followed?.object;
  const dx = origin ? camera.position.x - origin.x : 0;
  const dz = origin ? camera.position.z - origin.z : 0;
  const span = Math.hypot(dx, dz);
  const height = origin ? origin.y + specFor(followed.object).height * followed.object.scale * 0.55 : 0;
  for (const entry of actors.values()) {
    const { object, root } = entry;
    if (!foregroundRadius[object.kind]) continue;
    let opacity = 1;
    if (span > 0 && entry !== followed && object.visible) {
      const { x, y, z } = entry.pose ?? object;
      const radius = foregroundRadius[object.kind] * object.scale;
      const t = ((x - origin.x) * dx + (z - origin.z) * dz) / (span * span);
      if (t > 0 && t < 1 + radius / span) {
        const sight = height + (camera.position.y - height) * t;
        const gap = Math.max(0, y - sight, sight - y - specFor(object).height * object.scale);
        const miss = Math.hypot(x - origin.x - dx * t, z - origin.z - dz * t, gap);
        opacity = 0.1 + 0.9 * MathUtils.smoothstep(miss, radius * 0.65, radius + 0.45);
      }
    }
    if (opacity === (entry.opacity ?? 1)) continue;
    entry.opacity = opacity;
    root.traverse(({ material }) => {
      if (!material) return;
      material.opacity = opacity;
      if (material.transparent !== (opacity < 1)) {
        material.transparent = opacity < 1;
        material.needsUpdate = true;
      }
    });
  }
}

// This boom has its own orbit. Turning the character to strafe or walk back
// must not rotate the input coordinate system with the character.
export function createChaseCamera() {
  const camera = new PerspectiveCamera(55, 1, 0.045, 400);
  const pivot = new Vector3(),
    target = new Vector3(),
    boom = new Vector3();
  const ray = new Raycaster();
  let active, player, yaw, pitchOffset, zoom, first, distance;
  function reset() {
    yaw = behind(player);
    pitchOffset = 0;
    zoom = 1;
    first = true;
  }
  function start(runtime) {
    active = runtime;
    player = runtime?.objects.find((o) => o.player);
    if (player) reset();
  }
  function orbit(dx, dy) {
    yaw -= dx * 0.007;
    pitchOffset = MathUtils.clamp(pitchOffset + dy * 0.006, -1, 1.3);
  }
  function wheel(delta) {
    zoom = MathUtils.clamp(zoom * Math.exp(delta * 0.0015), 0.52, 2.4);
  }
  function update(runtime, actors, surface, aspect, dt) {
    const settings = runtime.camera;
    const entry = actors.get(settings.target);
    const o = entry?.object;
    if (!o) return null;
    if (runtime !== active || player !== o) {
      active = runtime;
      player = o;
      reset();
    }
    const height = specFor(o).height * o.scale;
    const requestedPitch = MathUtils.clamp((settings.pitch ?? 15) * radians + pitchOffset, 0.025, 1.38);
    const pose = entry.pose ?? o;
    const heading = entry.pose?.cameraYaw ?? settings.yaw;
    const requestedYaw = heading == null ? yaw : heading * radians;
    const reach = entry.pose?.cameraDistance ?? settings.distance;
    const requestedLength = MathUtils.clamp((reach * zoom) / (settings.zoom ?? 1), 0.6, 60);
    // Ease speed-dependent zoom in both directions. Obstructions still shorten
    // the boom immediately, even when the kart stops abruptly.
    const length = o.kart && !first ? MathUtils.damp(distance, requestedLength, 7, dt) : requestedLength;
    const lastHeight = target.y;
    target.set(pose.x, pose.y + settings.height, pose.z);
    // The rendered pose already follows sub-frame horizontal travel. Only
    // damp height, integrating over the rise/fall during this frame.
    if (first || pivot.distanceTo(target) > Math.max(3, length)) pivot.copy(target);
    else {
      pivot.x = target.x;
      pivot.z = target.z;
      if (dt > 0) {
        const decay = Math.exp(-12 * dt);
        pivot.y = target.y + (pivot.y - lastHeight) * decay - ((target.y - lastHeight) * (1 - decay)) / (12 * dt);
      }
    }
    const blockers = [];
    for (const { object, root, pose: otherPose } of actors.values()) {
      if (object === o || !object.visible || !object.solid || foregroundRadius[object.kind]) continue;
      const r = specFor(object).radius * object.scale;
      const other = otherPose ?? object;
      if (Math.hypot(other.x - pose.x, other.z - pose.z) < length + 2 * r + 1) blockers.push(root);
    }
    function available(pitch) {
      boom.setFromSphericalCoords(1, Math.PI / 2 - pitch, requestedYaw);
      ray.set(pivot, boom);
      ray.far = length + 0.18;
      const ground = surface.intersect(ray)?.point;
      const obstacle = ray.intersectObjects(blockers, true)[0];
      return Math.max(
        0.22,
        Math.min(
          length,
          ground ? pivot.distanceTo(ground) - 0.18 : Infinity,
          obstacle ? obstacle.distance - 0.18 : Infinity,
        ),
      );
    }
    let pitch = requestedPitch;
    let limit = available(pitch);
    // Look down over a low obstacle instead of pushing the camera into the player.
    const clearance = Math.min(length, Math.max(1.5, height * 1.35));
    while (limit < clearance && pitch < 1.38) {
      pitch = Math.min(1.38, pitch + 0.16);
      limit = available(pitch);
    }
    distance = first || o.kart ? limit : Math.min(limit, MathUtils.damp(distance, limit, 7, dt));
    first = false;
    camera.aspect = aspect;
    camera.position.copy(pivot).addScaledVector(boom, distance);
    camera.lookAt(pivot);
    camera.updateProjectionMatrix();
    return { camera, yaw: requestedYaw, pitch };
  }
  return {
    start,
    update,
    orbit,
    reset,
    wheel,
    get yaw() {
      return yaw;
    },
  };
}
