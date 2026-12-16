import { jumpScript, numbers } from './blocks.js';
import { studioBlock } from './studio-blocks.js';
import { makeObject, overlapsTile } from './catalog.js';
import { fitToGround, tileAt, valley } from './terrain.js';

export function starterProject() {
  const robot = makeObject('robot', 'Nova', -0.35, 1.05, { yaw: 8, scale: 1.24 });
  robot.script = jumpScript();
  const drive = numbers('game_drive', { SPEED: 5 });
  drive.fields = { KEYS: 'arrows' };
  const last = numbers('operator_equals', { OPERAND1: 0, OPERAND2: 0 });
  last.inputs.OPERAND1.block = { type: 'game_left', fields: { KIND: 'crystal' } };
  const win = { type: 'game_end', fields: { RESULT: 'win' } };
  const check = { type: 'control_if', inputs: { CONDITION: { block: last }, SUBSTACK: { block: win } } };
  const collect = { type: 'game_collect', fields: { KIND: 'crystal' }, next: { block: check } };
  const touch = { type: 'game_touch', fields: { KIND: 'crystal' } };
  drive.next = { block: { type: 'control_if', inputs: { CONDITION: { block: touch }, SUBSTACK: { block: collect } } } };
  const loop = { type: 'control_forever', inputs: { SUBSTACK: { block: drive } } };
  robot.script.blocks.blocks.push({ type: 'event_whenflagclicked', x: 28, y: 190, next: { block: loop } });
  const objects = [
    robot,
    makeObject('crystal', 'Cristal 1', -4.25, -0.11, { scale: 1.14 }),
    makeObject('crystal', 'Cristal 2', 0.2, -2.62, { scale: 1.14 }),
    makeObject('crystal', 'Cristal 3', 4.04, 2.33, { scale: 1.14 }),
    makeObject('crate', 'Caisse 1', -2.85, -2.05, { yaw: -8 }),
    makeObject('crate', 'Caisse 2', 1.94, -0.39, { yaw: 12 }),
    makeObject('tree', 'Sapin 1', -4.94, -3.15, { scale: 1.11 }),
    makeObject('tree', 'Sapin 2', 4.64, -2.98, { scale: 1.18, color: '#10a681' }),
    makeObject('tree', 'Sapin 3', 3.07, -3.54, { scale: 0.77, color: '#26bd62' }),
    makeObject('tree', 'Sapin 4', -4.95, 3.04, { scale: 0.82, color: '#19b97d' }),
  ];
  return { version: 1, title: 'L’île aux cristaux', selected: robot.id, objects };
}

// A real embedded GLB uses exactly the same scene object and editable blocks
// as a model dropped on the canvas.
export function windmillProject(asset) {
  const { id, name, bytes, size, clips } = asset;
  const map = valley(16, 12);
  for (let x = 0.5; x < 5; x++)
    for (let z = -4.5; z < 0; z++) {
      const tile = tileAt(map, x, z);
      if (tile.material !== 'water') {
        tile.height = 1;
        tile.material = 'grass';
      }
    }
  const mill = makeObject('glb', 'Moulin', 2.45, -2.48, {
    yaw: 14,
    scale: 2.08,
    assetId: id,
    size,
    clips,
    script: {
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'event_whenflagclicked',
            x: 24,
            y: 24,
            next: { block: studioBlock('playAnimation', { index: 1 }) },
          },
        ],
      },
    },
  });
  const nova = starterProject().objects[0];
  Object.assign(nova, { x: -2.85, z: 0.5, scale: 1.16 });
  const objects = [
    mill,
    nova,
    makeObject('crystal', 'Cristal 1', -5.3, -1.4),
    makeObject('crystal', 'Cristal 2', 2.45, 2.1),
    makeObject('crystal', 'Cristal 3', 5.7, 0.5),
    makeObject('crate', 'Caisse 1', -4.1, 2.15, { yaw: -14 }),
    makeObject('crate', 'Caisse 2', 4.1, 2.6, { yaw: 14 }),
    makeObject('flag', 'Drapeau', 6.25, -1.35),
  ];
  const forest = [
    [-6.85, -4.55, 1.12],
    [-5.4, -4.7, 0.74],
    [-6.9, -2.75, 0.84],
    [-4.5, -3.65, 0.85],
    [5.36, -4.7, 0.86],
    [6.68, -3.78, 1.1],
    [6.85, 3.8, 0.85],
    [5.45, 4.6, 0.64],
    [-6.7, 3.8, 0.83],
    [-5.37, 4.64, 0.63],
  ];
  forest.forEach(([x, z, scale], i) =>
    objects.push(makeObject('tree', 'Sapin ' + (i + 1), x, z, { scale, color: ['#13a477', '#4aba5d', '#2eb47e'][i % 3] })),
  );
  // Cut level pads for the scenery without modifying the water or the road.
  for (const o of objects.filter((o) => o.kind === 'tree' || o.kind === 'crate')) {
    const floor = tileAt(map, o.x, o.z).height;
    for (let x = -7.5; x < 8; x++)
      for (let z = -5.5; z < 6; z++) {
        const tile = tileAt(map, x, z);
        if (tile.material === 'grass' && overlapsTile(o, x, z)) tile.height = floor;
      }
  }
  for (const o of objects) fitToGround(o, map);
  return { version: 1, title: 'La vallée du moulin', selected: mill.id, map, assets: [{ id, name, bytes }], objects };
}
