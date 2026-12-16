import { KINDS, makeObject, overlapsTile } from './catalog.js';
import { studioBlock as block } from './studio-blocks.js';
import { cellCenter, createMap, fitToGround, tileAt } from './terrain.js';
import { seeded } from './shapes.js';

function stack(x, y, ...blocks) {
  blocks[0].x = x;
  blocks[0].y = y;
  for (let i = 1; i < blocks.length; i++) blocks[i - 1].next = { block: blocks[i] };
  return blocks[0];
}

// The course is data in the player start stack. Reorder the gate blocks or
// move their scene objects and the timing script follows the edited route.
export function kartScript(gates = []) {
  const race = gates.length > 0;
  const speed = block('displayValue', { slot: 'one', label: 'km/h', value: block('kartSpeed') });
  const meters = race
    ? [
        block('displayText', { slot: 'two', label: 'Tour', value: block('lapStatus') }),
        block('displayText', { slot: 'three', label: 'Chrono', value: block('raceClock') }),
      ]
    : [
        block('displayBar', {
          slot: 'two',
          label: 'Turbo',
          value: block('kartState', { output: 'charge' }),
          max: 100,
          tint: '#12d9eb',
        }),
      ];
  const blocks = [
    stack(24, 24, block('playerTick'), block('driveKart'), block('kartCamera'), ...(race ? [block('checkRace')] : [])),
    stack(24, 544, block('playerJump', { key: 'r' }), block('resetKart')),
    stack(360, 24, block('playerTick'), speed, ...meters),
  ];
  if (race) {
    blocks.unshift(
      stack(
        716,
        24,
        block('playerStart'),
        block('startRace', { laps: 2 }),
        ...gates.map((g) => block('addGate', { target: g.id, width: 8 })),
      ),
    );
    blocks.push(
      stack(360, 450, block('raceFinished'), block('soundEffect', { effect: 'success' }), block('win')),
      stack(360, 665, block('gatePassed'), block('soundEffect', { effect: 'pop' })),
    );
  }
  return { blocks: { languageVersion: 0, blocks } };
}

// Signed distance to a rounded loop with a sweeping infield kink on the
// eastern side. The same contour drives surfacing, kerbs and scenery.
function track(x, z) {
  const u = Math.max(0, Math.abs(x) - 14),
    v = Math.max(0, Math.abs(z) - 11);
  const bend = x > 14 && Math.abs(z) < 11 ? 3.5 * Math.cos((Math.PI * z) / 22) ** 2 : 0;
  return Math.hypot(u, v) - 11 + bend;
}

function circuit() {
  const map = createMap(84, 80);
  const river = (z) => 3.1 * Math.sin(z * 0.29) + 0.16 * z - 1;
  for (const [index, tile] of map.tiles.entries()) {
    const { x, z } = cellCenter(map, index);
    const dist = track(x, z),
      shoulder = Math.abs(dist);
    const bend = Math.max(0, Math.abs(x) - 14) > Math.max(0, Math.abs(z) - 11);
    tile.height = 1.5;
    if (shoulder < 4) {
      tile.material = 'asphalt';
      if (x < 0 && z > 1 && z < 3 && Math.abs(x + 25) < 4) tile.material = 'finish';
      else if (Math.abs(x + 10) < 1.5 && Math.abs(z + 22) < 1.6) {
        tile.material = 'boost';
        tile.turn = 1;
      } else if (Math.abs(x - 10) < 1.5 && Math.abs(z - 22) < 1.6) {
        tile.material = 'boost';
        tile.turn = 3;
      }
    } else if (shoulder < 5) {
      tile.material = 'stripe';
      tile.turn = bend ? 1 : 0;
    } else if (shoulder < 6) {
      tile.material = 'concrete';
    } else if (dist < 0) {
      const offset = Math.abs(x - river(z));
      const stream = offset < 2.1 && z > -11 && z < 12;
      const lake = ((x - 1) / 8.8) ** 2 + ((z - 7) / 5.7) ** 2 < 1;
      const cliffs = Math.max(0, Math.min(6.5, (-z - 1.6) * 0.72 - Math.abs(x + 3) * 0.17, (shoulder - 7) * 1.6));
      const bank = Math.max(0, Math.round(cliffs * 2) / 2);
      if (stream || lake) {
        tile.height = lake ? 0.5 : Math.min(6.5, 0.5 + Math.floor(Math.max(0, -z - 2) * 0.79));
        tile.material = 'water';
      } else if (bank > 0) {
        tile.height += bank;
        tile.material = tile.height > 6 ? 'snow' : tile.height > 3 ? 'rock' : 'grass';
      } else if ((offset < 3.3 && z < 12) || ((x - 1) / 9.9) ** 2 + ((z - 7) / 6.7) ** 2 < 1) {
        tile.material = 'sand';
        tile.height = 1;
      }
    } else {
      const ridge = 4 + 2.35 * Math.cos(x * 0.251 + z * 0.13) + 1.85 * Math.sin(z * 0.44 - x * 0.091);
      const h = Math.min((dist - 6.75) * 0.81, ridge + 0.44 * Math.cos(z * 1.1 + x * 0.57));
      tile.height = 1.5 + Math.max(0, Math.min(6.5, 0.5 * Math.round(h * 2)));
      if (tile.height >= 6) tile.material = 'snow';
      else if (tile.height >= 4) tile.material = 'rock';
    }
  }
  return map;
}

export function raceProject() {
  const map = circuit(),
    objects = [],
    names = {};
  function add(kind, x, z, options = {}) {
    names[kind] = (names[kind] ?? 0) + 1;
    const o = makeObject(kind, KINDS[kind].label + ' ' + names[kind], x, z, options);
    objects.push(fitToGround(o, map));
    return o;
  }
  const kart = add('kart', -25, 10, { name: 'Comète', player: true, yaw: 180 });
  const gates = [
    add('gate', -25, -9, { name: 'Virage du pin', yaw: 180, color: '#18c6be' }),
    add('gate', 0, -22, { name: 'Col enneigé', yaw: 90, color: '#4973ed' }),
    add('gate', 21.5, 0, { name: 'Lac bleu', yaw: 0, color: '#9354fa' }),
    add('gate', 0, 22, { name: 'Grande ligne', yaw: -90, color: '#ff8c17' }),
    add('gate', -25, 2, { name: 'Arrivée', yaw: 180, color: '#ef304a' }),
  ];
  kart.script = kartScript(gates);
  const red = '#f6384b',
    colors = ['#ffbb12', '#08d2bc', red, '#1554d9'];
  // Segmented outer guardrails are editable objects. Gaps along the straights
  // leave the service roads and the infield accessible.
  let bend = 0;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const color = colors[bend++];
      for (let i = 0; i < 5; i++) {
        const a = ((i + 0.5) * Math.PI) / 10;
        const x = sx * (14 + 16.47 * Math.cos(a)),
          z = sz * (11 + 16.47 * Math.sin(a));
        const yaw = (-sx * sz * a * 180) / Math.PI;
        add('skyRail', x, z, { yaw, scale: 0.873, color: i % 2 ? '#f7f4df' : color, solid: true });
      }
      for (const angle of [0.26, 0.84, 1.34]) {
        const x = sx * (14 + 5.73 * Math.cos(angle)),
          z = sz * (11 + 5.73 * Math.sin(angle));
        add('flag', x, z, { yaw: (-sx * sz * angle * 180) / Math.PI, color, scale: 0.93 });
      }
    }
  for (const side of [-1, 1]) {
    for (const z of [-8, -2, 4, 10])
      add('skyRail', -25 + side * 5.4, z, { color: z === -2 || z === 10 ? red : '#ffffff', solid: true });
    for (const x of [-10.5, -4.5, 4.5, 10.5])
      add('skyRail', x, 27.47 * side, { yaw: 90, color: side === 1 ? '#ff8e20' : '#09ccca', solid: true });
    for (const z of [-10.9, -4.6, 6.1, 11.86]) {
      add('lamp', -25 + side * 5.85, z, { scale: 1.55, yaw: side * 90, solid: false, color: '#234b88' });
    }
    for (const z of [-7, -2.5, 5.5, 10]) {
      add('laneMark', -25 + side * 2.9, z, { scale: 0.77, color: '#ffefaa' });
    }
    for (let i = 0; i < 4; i++) {
      add('laneMark', (i - 1.5) * 6.8, side * 22, { yaw: 90, scale: 0.72, color: '#f5edcc' });
    }
  }
  const palette = ['#107f64', '#11a778', '#36b95e', '#238565'];
  const random = seeded(50042);
  const scenery = [],
    pads = new Set();
  for (let i = 0; i < 1800 && scenery.length < 91; i++) {
    const x = (random() - 0.5) * 79,
      z = (random() - 0.5) * 75;
    const dist = track(x, z),
      tile = tileAt(map, x, z);
    if (Math.abs(dist) < 7.6 || tile.material === 'water' || tile.material === 'sand') continue;
    if (scenery.some((item) => Math.hypot(item.x - x, item.z - z) < 3.6)) continue;
    const kind = tile.material === 'rock' || random() < 0.16 ? 'rock' : random() < 0.2 ? 'bush' : 'tree';
    const scale = kind === 'tree' ? 1.1 + random() * 1.04 : 0.75 + random() * 1.01;
    const color = kind === 'tree' ? palette[Math.floor(random() * 4)] : KINDS[kind].color;
    // Cut a flat pad under the entire base, including the visible roots.
    const footprint = { kind, x, z, scale: scale * 1.1, yaw: 0 };
    const pad = [];
    for (let i = Math.floor(x) - 2; i < Math.floor(x) + 3; i++) {
      for (let j = Math.floor(z) - 2; j < Math.floor(z) + 3; j++) {
        if (overlapsTile(footprint, i + 0.5, j + 0.5)) pad.push(tileAt(map, i + 0.5, j + 0.5));
      }
    }
    if (
      pad.some(
        (t) =>
          !t || pads.has(t) || !['rock', 'grass', 'snow'].includes(t.material) || Math.abs(t.height - tile.height) > 1.5,
      )
    )
      continue;
    for (const t of pad) {
      t.height = tile.height;
      pads.add(t);
    }
    scenery.push(add(kind, x, z, { color, scale, yaw: Math.floor(360 * random()) }));
  }
  return { version: 1, title: 'Circuit des cascades', selected: kart.id, map, objects };
}
