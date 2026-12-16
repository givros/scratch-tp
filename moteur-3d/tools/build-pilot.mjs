import { writeFile } from 'node:fs/promises';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { makeRobot } from '../src/robot.js';

// All surfaces are part of the GLB. The painted pieces of each joint share a
// single vertex-coloured mesh, with separate materials for glass and LEDs.
const ivory = 0xfff9ed, orange = 0xff791c, navy = 0x182444, steel = 0x526581, silver = 0xb9cddd;
const shell = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.39 });
const light = new T.MeshBasicMaterial({ color: 0x5ffaff });
const rigid = new Map();
const pilot = new T.Group();
pilot.name = 'Pilot';
function joint(parent, name, x = 0, y = 0, z = 0) {
  const part = new T.Group();
  part.name = name;
  part.position.set(x, y, z);
  parent.add(part);
  rigid.set(part, []);
  return part;
}
function piece(parent, shape, color, x, y, z) {
  const geometry = shape.index ? shape.toNonIndexed() : shape;
  geometry.deleteAttribute('uv');
  geometry.translate(x, y, z);
  const values = new Float32Array(geometry.getAttribute('position').count * 3);
  const paint = new T.Color(color);
  for (let i = 0; i < values.length; i += 3) paint.toArray(values, i);
  geometry.setAttribute('color', new T.BufferAttribute(values, 3));
  rigid.get(parent).push(geometry);
}
function pad(parent, color, x, y, z, w, h, d, radius = 0.045, tilt = 0) {
  piece(parent, new RoundedBoxGeometry(w, h, d, 2, radius).rotateZ(tilt), color, x, y, z);
}
function tube(parent, color, x, y, z, r, h, r2 = r, across = false) {
  piece(parent, new T.CylinderGeometry(r, r2, h, 20).rotateZ(across ? Math.PI/2 : 0), color, x, y, z);
}
function led(parent, x, y, z, w, h, d) {
  const lamp = new T.Mesh(new RoundedBoxGeometry(w, h, d, 1, 0.02), light);
  lamp.position.set(x, y, z);
  parent.add(lamp);
}

const hips = joint(pilot, 'Pelvis');
const body = joint(hips, 'Chest');
pad(hips, navy, 0, 0.025, 0, 0.51, 0.20, 0.367, 0.09);
pad(hips, steel, 0, 0.043, 0.187, 0.197, 0.099, 0.04);
pad(hips, silver, 0, 0.043, 0.208, 0.092, 0.05, 0.017);
pad(body, orange, 0, 0.224, 0, 0.51, 0.34, 0.365, 0.12);
pad(body, ivory, 0, 0.323, 0, 0.588, 0.352, 0.418, 0.117);
pad(body, navy, 0, 0.314, 0.193, 0.236, 0.133, 0.065);
led(body, 0, 0.31, 0.226, 0.135, 0.048, 0.012);
tube(body, navy, 0, 0.54, 0, 0.17, 0.134);
tube(body, orange, 0, 0.477, 0, 0.25, 0.074, 0.27);

// Flight pack with a protected central power cell and two staged thrusters.
pad(body, navy, 0, 0.255, -0.248, 0.488, 0.463, 0.219, 0.073);
pad(body, orange, 0, 0.275, -0.35, 0.308, 0.406, 0.157, 0.054);
pad(body, navy, 0, 0.278, -0.427, 0.205, 0.267, 0.04);
for (let i = -1; i <= 1; i++) led(body, 0, 0.278 + i * 0.066, -0.448, 0.138, 0.034, 0.017);

// Use Nova's original visor, aerial and earpieces, with a matching flight stripe.
const helmet = makeRobot('#ff791c').children[0].children[0];
helmet.name = 'Helmet';
helmet.position.set(0, 0.917, 0);
body.add(helmet);
const eyes = helmet.children[1];
eyes.name = 'Optics';
const stripe = new T.PlaneGeometry(0.135, 1, 6, 48);
const vertices = stripe.attributes.position;
const pow = (n) => Math.sign(n) * Math.pow(Math.abs(n), 0.54);
for (let i = 0; i < vertices.count; i++) {
  const theta = 2.89 * (vertices.getY(i) + 0.5) - 0.66;
  vertices.setXYZ(i, vertices.getX(i), 0.377 * pow(Math.cos(theta)), -0.37 * pow(Math.sin(theta)));
}
stripe.computeVertexNormals();
helmet.add(new T.Mesh(stripe, new T.MeshStandardMaterial({ color: orange, side: T.DoubleSide })));

const limbs = [];
for (const sign of [-1, 1]) {
  const side = sign < 0 ? 'Right' : 'Left';
  pad(body, orange, sign * 0.203, 0.358, 0.178, 0.073, 0.21, 0.065, 0.033, -sign * 0.168);
  const x = sign * 0.228;
  tube(body, steel, x, 0.235, -0.326, 0.088, 0.418);
  tube(body, ivory, x, 0.29, -0.326, 0.103, 0.24);
  tube(body, orange, x, 0.435, -0.326, 0.067, 0.064, 0.103);
  tube(body, orange, x, 0.144, -0.326, 0.106, 0.065);
  tube(body, navy, x, 0.026, -0.326, 0.086, 0.095, 0.111);
  led(body, x, 0.069, -0.408, 0.112, 0.038, 0.019);

  const arm = joint(body, side + 'Shoulder', sign * 0.343, 0.396, 0);
  tube(arm, navy, 0, -0.135, 0, 0.086, 0.248);
  pad(arm, orange, 0, -0.036, 0, 0.237, 0.22, 0.276, 0.094);
  tube(arm, ivory, 0, -0.15, 0, 0.103, 0.105, 0.093);
  const lower = joint(arm, side + 'Elbow', 0, -0.25, 0);
  tube(lower, steel, 0, 0, 0, 0.073, 0.187, 0.073, true);
  tube(lower, ivory, 0, -0.093, 0, 0.104, 0.134, 0.12);
  tube(lower, orange, 0, -0.151, 0, 0.121, 0.046);
  pad(lower, navy, 0, -0.249, 0, 0.205, 0.19, 0.214, 0.081);
  pad(lower, steel, -sign * 0.053, -0.24, 0.093, 0.118, 0.131, 0.094);

  const thigh = joint(hips, side + 'Hip', sign * 0.152, 0, 0);
  tube(thigh, steel, 0, -0.158, 0, 0.087, 0.317);
  pad(thigh, ivory, 0, -0.151, 0, 0.215, 0.191, 0.233, 0.067);
  const shin = joint(thigh, side + 'Knee', 0, -0.332, 0);
  tube(shin, navy, 0, 0, 0, 0.09, 0.193, 0.09, true);
  pad(shin, orange, 0, -0.02, 0.07, 0.155, 0.123, 0.101);
  tube(shin, steel, 0, -0.177, 0, 0.084, 0.312);
  tube(shin, ivory, 0, -0.147, 0, 0.119, 0.148, 0.097);
  const boot = joint(shin, side + 'Ankle', 0, -0.332, 0);
  pad(boot, navy, 0, -0.065, 0.044, 0.271, 0.09, 0.392, 0.041);
  pad(boot, orange, 0, 0.021, 0.01, 0.269, 0.166, 0.343, 0.06);
  pad(boot, ivory, 0, 0.013, 0.161, 0.259, 0.132, 0.152, 0.052);
  pad(boot, steel, 0, 0.028, -0.16, 0.179, 0.052, 0.022);
  limbs.push({ sign, arm, lower, thigh, shin, boot });
}
for (const [part, surfaces] of rigid) part.add(new T.Mesh(mergeGeometries(surfaces), shell));
pilot.traverse((part) => {
  if (part.isMesh) part.geometry = mergeVertices(part.geometry);
});

const tau = Math.PI * 2;
const clips = [
  { name: 'Idle', duration: 3.2, samples: 80 },
  { name: 'Walk', duration: 0.6, samples: 60, speed: 2.2, contact: 0.5 },
  { name: 'Run', duration: 0.48, samples: 64, speed: 5, contact: 0.25 },
  { name: 'Jump', duration: 0.86, samples: 32 },
];
const restHeight = 0.719;
let worldScale = 1;

function pose({ name, duration, speed, contact }, phase) {
  const run = name === 'Run';
  const air = name === 'Jump' ? Math.sin(Math.PI * phase) : 0;
  const idle = name === 'Idle' ? Math.sin(phase * tau) : 0;
  const swing = speed ? Math.cos(tau * (phase + (0.5 - contact) / 2)) : 0;
  hips.position.y = speed
    ? run ? 0.634 - 0.048 * Math.cos(2 * tau * (phase - contact / 2)) : 0.672 - 0.034 * Math.cos(2 * tau * phase)
    : restHeight + 0.009 * idle;
  body.rotation.set((run ? 0.19 : speed ? 0.072 : 0) - 0.078 * air, swing * 0.104, 0.015 * idle);
  helmet.rotation.set(-0.175 - 0.37 * body.rotation.x + 0.022 * idle, 0.065 * idle, 0.037 * idle);
  eyes.scale.y = name === 'Idle' ? Math.min(1, 0.09 + Math.abs(phase - 0.75) * 29) : 1;
  for (const { sign, arm, lower, thigh, shin, boot } of limbs) {
    // During support the foot travels backward exactly as far as the game
    // moves forward. Hermite interpolation joins both ends of the airborne arc.
    let z = 0.165 * air * sign, lift = (0.13 + sign * 0.037) * air, roll = -sign * air * 0.32;
    if (speed) {
      const t = (phase + (sign < 0 ? 0.5 : 0)) % 1;
      const travel = duration * speed / worldScale;
      z = travel * (contact / 2 - t);
      if (t > contact) {
        const u = (t - contact) / (1 - contact);
        const s = Math.sin(Math.PI * u);
        const tangent = u * (1 - u) * (1 - 2 * u) * Math.exp(-3 * u * (1 - u));
        z = travel * (contact * (u * u * (3 - 2 * u) - 0.5) - (1 - contact) * tangent);
        lift = s * (run ? 0.237 : 0.151);
        roll = s * (0.26 + 0.47 * Math.cos(Math.PI * u)) * (run ? 1.36 : 0.85);
      }
    }
    // Analytic two-link solution in the sagittal plane, flexing the knee forward.
    const down = hips.position.y - (0.11 + lift);
    const bend = Math.acos(Math.min(1, Math.hypot(down, z) / 0.664));
    thigh.rotation.x = -Math.atan2(z, down) - bend;
    shin.rotation.x = 2 * bend;
    boot.rotation.x = roll - thigh.rotation.x - shin.rotation.x;
    const reach = sign * swing;
    arm.rotation.z = sign * (0.218 + 0.035 * idle + 0.927 * air);
    arm.rotation.x = (run ? 0.305 : 0.039) + (run ? 0.863 : 0.63) * reach - 0.254 * air;
    lower.rotation.x = run ? -1.087 - reach * 0.136 : -0.355 - reach * 0.168 - air * 0.365;
  }
}

pose(clips[0], 0);
worldScale = 2 / new T.Box3().setFromObject(pilot, true).getSize(new T.Vector3()).y;
const animated = [hips, body, helmet, eyes, ...limbs.flatMap(({ arm, lower, thigh, shin, boot }) => [arm, lower, thigh, shin, boot])];
function record(clip) {
  const tracks = [], times = [], samples = animated.map(() => []);
  for (let i = 0; i <= clip.samples; i++) {
    const fraction = i / clip.samples;
    times.push(fraction * clip.duration);
    pose(clip, fraction);
    animated.forEach((part, j) => samples[j].push(...(part === eyes ? part.scale : part === hips ? part.position : part.quaternion).toArray()));
  }
  animated.forEach((part, i) => {
    const property = part === eyes ? 'scale' : part === hips ? 'position' : 'quaternion';
    const Track = property === 'quaternion' ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
    tracks.push(new Track(part.name + '.' + property, times, samples[i]).optimize());
  });
  return new T.AnimationClip(clip.name, clip.duration, tracks);
}
const animations = clips.map(record);
pose(clips[0], 0);

// GLTFExporter reads two binary Blobs through the browser FileReader interface.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const binary = await new GLTFExporter().parseAsync(pilot, { binary: true, animations });
await writeFile(new URL('../src/assets/pilot.glb', import.meta.url), new Uint8Array(binary));
