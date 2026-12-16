import * as T from 'three';
import { cellCenter, tileHeights } from './terrain.js';

function sheet(map, paint) {
  const geometry = new T.BufferGeometry(),
    positions = [],
    coords = [],
    triangles = [];
  const add = (x, z, heights, w = 1, d = 1) => {
    const i = positions.length / 3;
    triangles.push(i, i + 1, i + 2, i, i + 2, i + 3);
    for (let j = 0; j < 4; j++) {
      const px = x + (j > 1 ? w : 0),
        pz = z + (j === 1 || j === 2 ? d : 0);
      positions.push(px, heights[j] + 0.007, pz);
      coords.push((px / paint.x + 1) * 0.5, (pz / paint.z + 1) * 0.5);
    }
  };
  if (map)
    map.tiles.forEach((tile, index) => {
      const { x, z } = cellCenter(map, index);
      add(x - 0.5, z - 0.5, tileHeights(tile));
    });
  else add(-paint.x, -paint.z, [0, 0, 0, 0], paint.x * 2, paint.z * 2);
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  const texture = new T.DataTexture(paint.pixels, paint.width, paint.height);
  texture.colorSpace = T.SRGBColorSpace;
  texture.minFilter = texture.magFilter = T.LinearFilter;
  const material = new T.MeshStandardMaterial({
    map: texture,
    alphaTest: 0.46,
    roughness: 0.27,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const result = new T.Mesh(geometry, material);
  result.receiveShadow = true;
  return result;
}

export function paintLayer(scene) {
  let previous, mesh, version, beads;
  const temp = new T.Object3D();
  return function update(game) {
    const paint = game?.paint;
    if (paint !== previous) {
      if (mesh) {
        scene.remove(mesh, beads);
        mesh.geometry.dispose();
        mesh.material.map.dispose();
        mesh.material.dispose();
        beads.dispose();
        beads.geometry.dispose();
        beads.material.dispose();
        mesh = null;
      }
      previous = paint;
      if (!paint) return;
      version = -1;
      mesh = sheet(game.map, paint);
      beads = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), new T.MeshStandardMaterial({ roughness: 0.2 }), 12);
      beads.frustumCulled = false;
      scene.add(mesh, beads);
    }
    if (!paint) return;
    if (version !== paint.version) {
      version = paint.version;
      mesh.material.map.needsUpdate = true;
    }
    const s = paint.splash;
    beads.visible = !!s && game.elapsed - s.time < 0.32;
    if (!beads.visible) return;
    const t = (game.elapsed - s.time) / 0.32;
    beads.material.color.set(s.color);
    for (let i = 0; i < beads.count; i++) {
      const a = i * 2.4 + version * 0.17,
        r = s.radius * (0.2 + t) * (0.6 + (i % 3) * 0.3);
      temp.position.set(s.x + r * Math.sin(a), s.y + 0.04 + t * (1 - t) * (1 + (i % 4) * 0.55), s.z + r * Math.cos(a));
      temp.scale.setScalar(Math.min(s.radius, 1.2) * (1 - t) * (0.04 + (i % 4) * 0.03));
      temp.updateMatrix();
      beads.setMatrixAt(i, temp.matrix);
    }
    beads.instanceMatrix.needsUpdate = true;
  };
}
