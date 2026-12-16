// The renderer samples the last two physics ticks. Keep this history out of
// the objects read by Scratch, including when a project is stopped or replayed.
const previous = new WeakMap();
const radians = Math.PI / 180;

// On foot, a half-unit ledge can lift the collider in a single tick. Spread
// the visible step over at most four ticks and leave jumps and falls alone.
function stepHeight(actor, prev) {
  if (!actor.player || actor.kart || actor.airborne || prev.airborne || actor.y - prev.y > 0.5) return actor.y;
  if (!prev.visible || Math.hypot(actor.x - prev.x, actor.z - prev.z) > 2) return actor.y;
  return Math.min(actor.y, prev.displayY + 0.125);
}

export function rememberPose(actor, camera) {
  let prev = previous.get(actor);
  if (!prev) {
    prev = { displayY: actor.y };
    previous.set(actor, prev);
  } else prev.displayY = stepHeight(actor, prev);
  prev.x = actor.x;
  prev.y = actor.y;
  prev.z = actor.z;
  prev.airborne = actor.airborne;
  prev.yaw = actor.yaw;
  prev.visible = actor.visible;
  prev.wheel = actor.kart?.wheel ?? 0;
  prev.steer = actor.kart?.steer ?? 0;
  prev.slide = actor.runner?.slide ?? 0;
  prev.animation = actor.animation;
  prev.clipTime = actor.animation?.time;
  const tracking = camera.target === actor.id && camera.mode === 'thirdPerson';
  prev.cameraYaw = tracking ? camera.yaw : null;
  prev.cameraDistance = tracking ? camera.distance : null;
}

export function forgetPose(actor) {
  previous.delete(actor);
}

function angle(a, b, fraction) {
  const delta = (b - a) * radians;
  return a + (Math.atan2(Math.sin(delta), Math.cos(delta)) * fraction) / radians;
}

function gait(actor, prev, game) {
  const clip = actor.animation;
  if (!clip?.index) return;
  // A new gait can start partway through a stride. Sample back from the
  // simulation clock so that looping from the last frame to the first is smooth.
  if (clip.loop && clip.playing) {
    const duration = actor.clips[clip.index - 1].duration;
    const time = clip.time - (game.elapsed - game.renderTime) * clip.speed;
    return { index: clip.index, time: ((time % duration) + duration) % duration };
  }
  const start = prev.animation === clip ? prev.clipTime : 0;
  return { index: clip.index, time: start + (clip.time - start) * game.interpolation };
}

export function renderPose(actor, game) {
  const prev = previous.get(actor);
  if (!prev?.visible || !actor.visible) return null;
  const { x, y, z, yaw, kart, runner } = actor;
  const { interpolation: fraction, camera } = game;
  const dx = x - prev.x,
    dy = y - prev.y,
    dz = z - prev.z;
  // Static scenery needs no pose. Recycled rows and teleports must not sweep
  // across the camera. Even a boosted kart travels less than two units per tick.
  if (!actor.player && !kart && !runner && actor.id !== camera.target && !dx && !dy && !dz) return null;
  if (dx * dx + dy * dy + dz * dz > 4 || game.outcome) return null;
  const pose = {
    x: prev.x + dx * fraction,
    y: prev.displayY + (stepHeight(actor, prev) - prev.displayY) * fraction,
    z: prev.z + dz * fraction,
    yaw: angle(prev.yaw, yaw, fraction),
  };
  if (kart) {
    pose.wheel = prev.wheel + (kart.wheel - prev.wheel) * fraction;
    pose.steer = prev.steer + (kart.steer - prev.steer) * fraction;
  }
  if (runner) pose.slide = prev.slide + (runner.slide - prev.slide) * fraction;
  if (actor.locomotion) pose.animation = gait(actor, prev, game);
  if (camera.target === actor.id && camera.mode === 'thirdPerson') {
    if (prev.cameraYaw != null && camera.yaw != null) pose.cameraYaw = angle(prev.cameraYaw, camera.yaw, fraction);
    if (prev.cameraDistance != null) {
      pose.cameraDistance = prev.cameraDistance + (camera.distance - prev.cameraDistance) * fraction;
    }
  }
  return pose;
}
