import { createMap, stroke, tileAt, tileIndex } from '../terrain.js';

// Use the same materials, slope tools and object placement rules as the map editor.
// Keep each starting scene editable. Nothing in a layout contains a program.
export function terrain(width, depth, base) {
  const map = createMap(width, depth, base);
  function patch(material, x1, z1, x2, z2, height = 0, turn) {
    for (let z = z1; z <= z2; z++) {
      for (let x = x1; x <= x2; x++) {
        const tile = tileAt(map, x, z);
        Object.assign(tile, { material, height });
        if (turn != null) tile.turn = turn;
      }
    }
  }
  function ramp(x, z, endX, endZ, height) {
    stroke(map, tileIndex(map, x, z), tileIndex(map, endX, endZ), { mode: 'ramp', size: 3, height });
  }
  return { map, patch, ramp };
}
