import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function seeded(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

export function shade(color, lightness, hue = 0, saturation = 0) {
  return new T.Color(color).offsetHSL(hue, saturation, lightness);
}

export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geometry, material.isMaterial ? material : new T.MeshStandardMaterial({ color: material }));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function box(parent, mat, w, h, d, x, y, z, radius = 0.025) {
  return mesh(parent, radius ? new RoundedBoxGeometry(w, h, d, 1, radius) : new T.BoxGeometry(w, h, d), mat, x, y, z);
}

// Combine static, opaque parts into a single draw call with vertex colours.
export function bake(group) {
  const parts = [];
  group.updateMatrixWorld(true);
  group.traverse((part) => {
    if (!part.isMesh) return;
    const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    g.applyMatrix4(part.matrixWorld);
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(a)) g.deleteAttribute(a);
    if (!g.hasAttribute('color')) {
      const col = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < col.length; i += 3) part.material.color.toArray(col, i);
      g.setAttribute('color', new T.BufferAttribute(col, 3));
    }
    parts.push(g);
  });
  const result = new T.Group();
  mesh(result, mergeGeometries(parts), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }));
  return result;
}

export function surfaces() {
  const vertices = [],
    colors = [];
  function face(a, b, c, one, two = one, three = one) {
    vertices.push(...a, ...b, ...c);
    for (const color of [one, two, three]) colors.push(...new T.Color(color).toArray());
  }
  function geometry() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }
  return { face, geometry };
}

export function disposeTree(root) {
  const geometries = new Set(),
    materials = new Set();
  root.traverse((part) => {
    if (part.geometry) geometries.add(part.geometry);
    if (part.material) materials.add(part.material);
  });
  for (const g of geometries) g.dispose();
  for (const m of materials) {
    if (m.userData.shared) continue;
    m.map?.dispose();
    m.dispose();
  }
}
