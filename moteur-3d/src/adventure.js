import { makeObject, KINDS } from './catalog.js';
import { cellCenter, createMap, fitToGround } from './terrain.js';
import { playerScript, playerSettings } from './player.js';

import { studioBlock } from './studio-blocks.js';
import { numbers } from './blocks.js';

// Each coin owns its Scratch script. The player reporter follows role changes.
function pickup() {
  const hit = studioBlock('overlap', { target: studioBlock('player') });
  const collect = { type: 'looks_hide', next: { block: numbers('game_scoreadd', { VALUE: 1 }) } };
  const check = { type: 'control_if', inputs: { CONDITION: { block: hit }, SUBSTACK: { block: collect } } };
  const loop = { type: 'control_forever', inputs: { SUBSTACK: { block: check } } };
  return {
    blocks: { languageVersion: 0, blocks: [{ type: 'event_whenflagclicked', x: 24, y: 24, next: { block: loop } }] },
  };
}

export function adventureProject(asset) {
  const { id, name, bytes, size, clips } = asset;
  const map = createMap(16, 18);
  map.tiles.forEach((tile, i) => {
    const { x, z } = cellCenter(map, i);
    const river = Math.abs(z - Math.round(Math.sin(x * 0.45)));
    const road = Math.abs(x) < 1.9;
    tile.height = 0.5;
    if (road) tile.material = Math.abs(z) < 2 ? 'wood' : 'path';
    else if (river < 1.1) {
      tile.height = 0;
      tile.material = 'water';
    } else if (river < 2.1) tile.material = 'sand';
    else if (Math.abs(x) > 5 && Math.abs(z) > 3) tile.height = 1;
  });
  const actor = makeObject('glb', 'Nova', 0, -5.7, { assetId: id, size, clips, gravity: true, player: true });
  actor.script = playerScript(actor.script, playerSettings(actor));
  const objects = [actor],
    counts = {};
  function add(kind, x, z, scale = 1, yaw = 0, options = {}) {
    counts[kind] = (counts[kind] ?? 0) + 1;
    objects.push(makeObject(kind, KINDS[kind].label + ' ' + counts[kind], x, z, { scale, yaw, ...options }));
  }
  for (const [i, z] of [-2.7, 0.1, 3.15, 5.6].entries()) add('coin', i % 2 ? 0.87 : -0.87, z, 0.92, 0, { script: pickup() });
  add('chest', -0.2, 7.75, 1.22, 180);
  add('flag', 1.8, 7.52, 1.04, 18);
  add('lamp', -2.42, -2.36, 1.06);
  add('lamp', 2.45, 2.52, 1.06);
  add('barrel', -3.72, -4.58, 1.04);
  add('crate', -2.72, -6.32, 1, 16);
  add('crate', 3.31, 5.64, 0.94, -14);
  add('heart', 3.3, 5.65, 0.88);
  add('rock', 5.93, -6.87, 1.08, -23);
  add('rock', -6.49, 4.76, 0.94, 14);
  add('rock', -4.1, 1.65, 0.69, 30);
  const trees = [
    [6.7, -4.1, 1.15],
    [-6.3, -7.21, 1],
    [-6.56, -4.67, 1.17],
    [-4.37, -7.7, 0.68],
    [4.1, -3.12, 0.84],
    [-3.72, 3.72, 0.92],
    [-6.56, 6.94, 1.18],
    [-4.09, 7.53, 1.13],
    [3.95, 7.78, 0.93],
    [6.62, 6.45, 1.17],
    [6.53, 4.14, 0.79],
  ];
  trees.forEach(([x, z, s], i) => add('tree', x, z, s, i * 34, { color: ['#25a45e', '#0f997a', '#54ba52'][i % 3] }));
  for (const [x, z, s] of [
    [2.93, -6.7, 1],
    [-4.22, -3, 0.74],
    [4.01, 3.74, 0.94],
    [-3.1, 6.82, 1.08],
    [-2.81, 2.68, 0.74],
    [6.47, -2, 0.85],
  ])
    add('bush', x, z, s);
  for (const o of objects) fitToGround(o, map, o.kind === 'heart' ? 1.25 : 0);
  return { version: 1, title: 'Le sentier de Nova', selected: actor.id, map, assets: [{ id, name, bytes }], objects };
}
