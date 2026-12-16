import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Rounded, continuous helmet shells. The exponent controls the flatness
// of the sides while preserving a curved silhouette from above.
function shell(width, height, depth, power = 0.62) {
  const shape = new THREE.SphereGeometry(1, 36, 20).rotateX(Math.PI / 2);
  const { position, normal } = shape.attributes;
  const raise = (n, p) => Math.sign(n) * Math.pow(Math.abs(n), p);
  const axis = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const { x, y, z } = axis.fromBufferAttribute(position, i);
    position.setXYZ(i, (width * raise(x, power)) / 2, (height * raise(y, power)) / 2, (depth * raise(z, power)) / 2);
    axis.set(raise(x, 2 - power) / width, raise(y, 2 - power) / height, raise(z, 2 - power) / depth).normalize();
    normal.setXYZ(i, axis.x, axis.y, axis.z);
  }
  return shape;
}

export function makeRobot(color = '#ff862c') {
  const robot = new THREE.Group();
  const white = 0xfff9ef,
    dark = 0x192641,
    joint = 0x43526c,
    trim = 0xc3d2db;
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.39 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x091a31, roughness: 0.23 });
  const light = new THREE.MeshBasicMaterial({ color: 0x68faff, toneMapped: false });
  const parts = new Map();

  function pivot(parent, x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    parts.set(group, []);
    return group;
  }

  // Batch each rigid assembly into one vertex-painted mesh.
  function part(parent, tint, shape, x, y, z) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    geometry.deleteAttribute('uv');
    geometry.translate(x, y, z);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    const rgb = new THREE.Color(tint);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.get(parent).push(geometry);
  }
  function box(parent, tint, x, y, z, width, height, depth, radius = 0.04) {
    part(parent, tint, new RoundedBoxGeometry(width, height, depth, 2, radius), x, y, z);
  }
  function disc(parent, tint, x, y, z, radius, length, angle = 0) {
    part(parent, tint, new THREE.CylinderGeometry(radius, radius, length, 20).rotateZ(angle), x, y, z);
  }

  const body = pivot(robot, 0, 0.58, 0);
  box(body, dark, 0, -0.15, 0, 0.42, 0.22, 0.32, 0.085);
  box(body, white, 0, 0.02, 0, 0.52, 0.39, 0.42, 0.135);
  box(body, color, 0, 0.055, 0.18, 0.34, 0.21, 0.095, 0.065);
  box(body, dark, 0, 0.055, 0.224, 0.16, 0.085, 0.028);
  box(body, 0x64fcff, 0, 0.055, 0.239, 0.086, 0.035, 0.012);
  disc(body, joint, 0, 0.245, 0, 0.165, 0.14);
  box(body, dark, 0, 0.015, -0.265, 0.45, 0.415, 0.215, 0.07);
  box(body, color, 0, 0.025, -0.355, 0.36, 0.36, 0.135, 0.06);
  box(body, white, 0, 0.085, -0.42, 0.19, 0.06, 0.03);

  const head = pivot(body, 0, 0.64, 0);
  part(head, white, shell(0.99, 0.75, 0.735, 0.54), 0, 0, 0);
  part(head, trim, shell(0.936, 0.653, 0.318, 0.59), 0, -0.01, 0.234);
  const visor = new THREE.Mesh(shell(0.898, 0.601, 0.269), glass);
  visor.position.set(0, -0.01, 0.282);
  head.add(visor);
  box(head, trim, 0, -0.081, -0.353, 0.42, 0.21, 0.057, 0.028);
  for (let i = -1; i <= 1; i++) {
    box(head, joint, i * 0.098, -0.081, -0.376, 0.047, 0.121, 0.029);
  }
  const eyes = new THREE.Group();
  eyes.position.set(0, 0.004, 0.411);
  head.add(eyes);
  const eyeShape = new THREE.CapsuleGeometry(0.054, 0.12, 4, 12).scale(1, 1, 0.39);

  const limbs = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeShape, light);
    eye.position.x = side * 0.165;
    eye.rotation.y = side * 0.12;
    eyes.add(eye);
    const ear = (tint, x, radius, depth) => disc(head, tint, side * x, -0.005, -0.012, radius, depth, Math.PI / 2);
    ear(dark, 0.491, 0.204, 0.069);
    ear(color, 0.548, 0.18, 0.093);
    ear(dark, 0.597, 0.116, 0.012);
    ear(white, 0.604, 0.093, 0.015);

    const arm = pivot(body, side * 0.306, 0.08, 0);
    part(arm, dark, new THREE.SphereGeometry(0.089, 12, 8), -side * 0.047, -0.02, 0);
    box(arm, color, 0, -0.024, 0, 0.205, 0.201, 0.24, 0.09);
    disc(arm, joint, 0, -0.161, 0, 0.079, 0.139);
    disc(arm, white, 0, -0.205, 0, 0.112, 0.09);
    box(arm, dark, 0, -0.315, 0.016, 0.203, 0.2, 0.221, 0.08);
    box(arm, joint, -side * 0.062, -0.3, 0.113, 0.095, 0.122, 0.096);

    const leg = pivot(robot, side * 0.153, 0.4, 0);
    disc(leg, joint, 0, -0.5, 0, 0.083, 1.14);
    const boot = pivot(robot, side * 0.153, 0.111, 0);
    box(boot, dark, 0, -0.056, 0.048, 0.269, 0.11, 0.385, 0.048);
    box(boot, color, 0, 0.026, 0.041, 0.268, 0.179, 0.373, 0.065);
    box(boot, white, 0, 0.016, 0.158, 0.253, 0.147, 0.157, 0.058);
    limbs.push({ side, arm, leg, boot });
  }
  disc(head, joint, -0.523, 0.298, -0.047, 0.021, 0.29, 0.026);
  part(head, color, new THREE.SphereGeometry(0.083, 16, 10), -0.527, 0.445, -0.047);

  for (const [parent, geometries] of parts) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), paint);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }

  parts.clear();

  robot.userData.animate = (time, walk = 0, airborne = false) => {
    const phase = time * 15;
    const stride = airborne ? 0 : walk;
    const idle = Math.sin(time * 2.85) * (1 - walk);
    body.position.y = 0.58 + 0.011 * idle + 0.02 * Math.abs(Math.cos(phase)) * stride;
    body.rotation.y = 0.11 * Math.sin(phase) * stride;
    head.rotation.x = -0.23 + 0.027 * idle + 0.04 * stride;
    head.rotation.z = 0.032 * Math.sin(time * 1.8);
    eyes.scale.y = Math.min(1, 0.08 + Math.abs((time % 4.1) - 3.65) * 11);
    for (const { side, arm, leg, boot } of limbs) {
      const swing = side * stride * Math.sin(phase);
      arm.rotation.z = side * (airborne ? 1.04 : 0.27 + 0.025 * idle);
      arm.rotation.x = airborne ? -0.26 : -0.18 + swing * 0.76;
      // Each telescopic leg joins the hip to the boot. The support foot
      // stays planted while the opposite foot lifts and advances.
      const lift = Math.max(0, side * Math.cos(phase)) * stride;
      boot.position.z = airborne ? -side * 0.142 : swing * 0.219;
      boot.position.y = 0.111 + (airborne ? 0.063 : 0.12 * lift);
      boot.rotation.x = airborne ? side * 0.32 : 0.17 * lift;
      const reach = leg.position.y - boot.position.y;
      leg.rotation.x = Math.atan2(-boot.position.z, reach);
      leg.scale.y = Math.hypot(boot.position.z, reach);
    }
  };
  robot.userData.animate(0);
  return robot;
}
