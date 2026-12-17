import * as T from 'three';
import { bake, box, mesh, surfaces } from './shapes.js';

const radius = 0.55;

// Cut each icosahedron edge at its thirds. Its twenty triangular faces
// become light hexagons and each original corner becomes a dark pentagon.
export function football(color) {
  const shape = new T.IcosahedronGeometry(1, 0);
  const corners = new Map();
  const { face, geometry } = surfaces();
  function panel(center, ring, tint) {
    const edges = ring.map((point) => point.clone().lerp(center, 0.025).normalize());
    function triangle(a, b, c, depth) {
      if (!depth) {
        face(...[a, b, c].map((p) => p.clone().setLength(radius).toArray()), tint);
        return;
      }
      const ab = a.clone().add(b).normalize();
      const bc = b.clone().add(c).normalize();
      const ca = c.clone().add(a).normalize();
      triangle(a, ab, ca, depth - 1);
      triangle(b, bc, ab, depth - 1);
      triangle(c, ca, bc, depth - 1);
      triangle(ab, bc, ca, depth - 1);
    }
    edges.forEach((point, i) => {
      const next = edges[(i + 1) % edges.length];
      triangle(center, point, next, 2);
    });
  }
  const pos = shape.attributes.position;
  for (let i = 0; i < pos.count; i += 3) {
    const points = [0, 1, 2].map((j) => new T.Vector3().fromBufferAttribute(pos, i + j));
    const ring = [];
    points.forEach((a, k) => {
      const b = points[(k + 1) % 3];
      const key = a.toArray().join(',');
      if (!corners.has(key)) corners.set(key, { center: a, ring: [] });
      const edge = a.clone().lerp(b, 1 / 3).normalize();
      corners.get(key).ring.push(edge);
      ring.push(edge, b.clone().lerp(a, 1 / 3).normalize());
    });
    panel(points.reduce((sum, p) => sum.add(p), new T.Vector3()).normalize(), ring, color);
  }
  shape.dispose();
  for (const { center, ring } of corners.values()) {
    const u = ring[0];
    const v = center.clone().cross(u);
    const angle = (p) => Math.atan2(p.dot(v), p.dot(u) - center.dot(u) * center.dot(p));
    panel(center, ring.sort((a, b) => angle(a) - angle(b)), 0x182439);
  }
  const root = new T.Group();
  const shell = mesh(root, geometry(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), 0, radius);
  mesh(shell, new T.SphereGeometry(radius - 0.004, 32, 24), 0x42506a);
  let previous;
  const axis = new T.Vector3();
  root.userData.animate = (_, __, ___, actor, pose) => {
    if (pose && previous) {
      axis.set(pose.z - previous.z, 0, previous.x - pose.x);
      const distance = axis.length();
      if (distance > 0 && distance < 1.5)
        shell.rotateOnWorldAxis(axis.normalize(), distance / (actor.scale * radius));
    } else shell.quaternion.identity();
    previous = pose;
  };
  return root;
}

export function goal(color) {
  const g = new T.Group();
  // The posts straddle five tiles. The net slopes out towards its back rail.
  const back = (y) => -0.75 + 0.33 * y;
  const net = 0xc3ebff;
  for (let i = -10; i <= 10; i++) {
    const x = i * 0.275;
    box(g, net, 0.023, 2.52, 0.023, x, 1.2, back(1.2), 0).rotation.x = Math.atan(0.33);
    box(g, net, 0.023, 0.023, 0.65, x, 2.4, 0.37, 0);
  }
  for (let i = 0; i <= 9; i++) {
    const y = i * (2.4 / 9);
    const z = back(y);
    box(g, net, 5.5, 0.023, 0.023, 0, y + 0.012, z, 0);
    for (const x of [-2.75, 2.75]) box(g, net, 0.023, 0.023, 0.68 - z, x, y + 0.012, (0.68 + z) / 2, 0);
  }
  for (const x of [-2.75, 2.75]) {
    box(g, color, 0.20, 2.4, 0.2, x, 1.2, 0.68);
    box(g, color, 0.1, 0.1, 1.47, x, 0.05, 0);
    box(g, color, 0.08, 2.48, 0.08, x, 1.2, back(1.2)).rotation.x = Math.atan(0.33);
    box(g, color, 0.1, 0.1, 0.66, x, 2.4, 0.37);
    for (const y of [0.3, 0.72, 1.14]) box(g, 0xf03c4b, 0.207, 0.21, 0.207, x, y, 0.68);
  }
  box(g, color, 5.7, 0.16, 0.2, 0, 2.4, 0.68);
  return bake(g);
}
