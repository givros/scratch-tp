import { KINDS, makeObject } from './catalog.js';
import { numbers } from './blocks.js';
import { suggestClips } from './player.js';
import { studioBlock as block } from './studio-blocks.js';
import { createMap, cellCenter, fitToGround } from './terrain.js';

function sequence(...pieces) {
  return pieces.reduceRight((next, head) => (next ? { ...head, next: { block: next } } : head), null);
}

function stack(x, y, ...pieces) {
  return { ...sequence(...pieces), x, y };
}

function controls(actor, endless) {
  const actions = [
    block('raceSpeed', {
      mode: endless ? 'track' : 'world',
      speed: endless ? 6.5 : 4,
      limit: endless ? 10.5 : 6,
      rate: 0.14,
    }),
    block('raceLanes', { width: endless ? 3 : 2 }),
    block('raceJump'),
    block('raceSlide'),
  ];
  if (actor.clips?.length) actions.push(block('locomotion', suggestClips(actor.clips)));
  return stack(24, 24, block('playerTick'), ...actions);
}

const camera = () => block('thirdPerson', { distance: 6.25, height: 2.08, pitch: 14 });
const distance = () =>
  block('displayValue', { slot: 'one', label: 'Distance (m)', value: block('floor', { value: block('raceDistance') }) });

export function runnerScript(actor) {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        controls(actor, false),
        stack(24, 635, block('playerStart'), camera(), block('cameraAngle', { yaw: 0, pitch: 14 })),
        stack(24, 925, block('playerTick'), distance()),
      ],
    },
  };
}

function endlessScript(actor) {
  const health = () => block('getNumber', { name: 'vies' });
  const lives = () => block('displayBar', { slot: 'three', label: 'Vies', value: health(), max: 3, tint: '#ff5373' });
  const defeat = {
    type: 'control_if',
    inputs: {
      CONDITION: { block: block('atMost', { a: health(), b: 0 }) },
      SUBSTACK: { block: block('lose') },
    },
  };
  const scroll = (kind) => block('raceScroll', { kind, span: 72 });
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        controls(actor, true),
        stack(24, 635, block('playerStart'), camera(), block('setNumber', { name: 'vies', value: 3 })),
        stack(
          436,
          24,
          block('playerTick'),
          block('raceRows'),
          scroll('skyRail'),
          scroll('skyTower'),
          scroll('laneMark'),
          block('collect', { kind: 'coin', points: 1 }),
        ),
        stack(24, 1380, block('scoreChanged'), {
          type: 'control_if',
          inputs: { CONDITION: { block: block('isPlayer') }, SUBSTACK: { block: block('soundEffect', { effect: 'coin' }) } },
        }),
        stack(436, 710, block('raceHit'), {
          type: 'control_if',
          inputs: {
            CONDITION: { block: block('isPlayer') },
            SUBSTACK: {
              block: sequence(
                block('increment', { name: 'vies', delta: -1 }),
                lives(),
                block('soundEffect', { effect: 'mistake' }),
                defeat,
                block('setColor', { color: '#ff536a' }),
                numbers('control_wait', { DURATION: 0.2 }),
                block('setColor', { color: '#ffffff' }),
              ),
            },
          },
        }),
        stack(
          24,
          915,
          block('playerTick'),
          distance(),
          block('displayValue', { slot: 'two', label: 'Pièces', value: block('score') }),
          lives(),
        ),
      ],
    },
  };
}

export function runProject(asset) {
  const { id, name, bytes, size, clips } = asset;
  const map = createMap(42, 84, 'concrete');
  for (const [index, tile] of map.tiles.entries()) {
    const x = Math.abs(cellCenter(map, index).x);
    if (x < 5) {
      tile.height = 5;
      tile.material = 'asphalt';
    } else if (x < 6) tile.height = 4.5;
    else tile.material = 'water';
  }
  const actor = makeObject('glb', 'Nova', 0, 24, { assetId: id, size, clips, gravity: true, player: true, yaw: 180 });
  actor.script = endlessScript(actor);
  const objects = [fitToGround(actor, map)];
  const counts = {};
  function add(kind, x, z, clearance = 0, options = {}) {
    counts[kind] = (counts[kind] ?? 0) + 1;
    const o = makeObject(kind, KINDS[kind].label + ' ' + counts[kind], x, z, options);
    objects.push(fitToGround(o, map, clearance));
  }

  // The gold trail marks an open route. Jump the orange arrows or slide
  // under the pink ones to keep the current lane instead.
  for (const [i, [low, high, trail]] of [
    [0, null, -1],
    [null, 0, 1],
    [0, 1, -1],
    [-1, 1, 0],
    [-1, 0, 1],
  ].entries()) {
    const z = 11 - 12 * i;
    if (low !== null) add('hurdle', low * 3, z);
    if (high !== null) add('scanner', high * 3, z, 1.34);
    for (const offset of [-1, 1.4, 3.8, 6.2, 8.6]) {
      const crossover = i === 0 ? offset > 6 : (i === 1 || i === 2) && offset > 8;
      add('coin', crossover ? 0 : trail * 3, z + offset, 0, { scale: 0.86 });
    }
  }

  const skyline = ['#4587ca', '#7769b7', '#3671a1', '#46aaae', '#4968ae', '#647cc3'];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const z = 6 * i - 33;
      add('skyRail', 4.72 * side, z);
      add('laneMark', 1.5 * side, z, 0.008);
      if (i % 3 !== 1) {
        const color = skyline[(i + (side > 0 ? 2 : 0)) % skyline.length];
        const scale = [0.6, 0.84, 1, 0.69, 0.8, 0.76][(i + (side > 0 ? 1 : 0)) % 6];
        add('skyTower', side * (8.9 + (i % 3) * 0.82), z, 0, { color, scale, yaw: (i % 4) * 90 });
      }
    }
    for (let i = 0; i < 8; i++) {
      const color = skyline[(i * 5 + (side > 0 ? 3 : 1)) % skyline.length];
      const scale = [1.33, 0.97, 1.6, 1.02, 0.85, 1.45, 0.92, 1.15][(i + (side > 0 ? 3 : 0)) % 8];
      add('skyTower', side * (16.4 + 0.6 * (i % 2)), 9 * i - 31.5, 0, { color, scale, yaw: (i % 4) * 90 });
    }
  }
  return { version: 1, title: 'Nova sur les toits', selected: actor.id, map, assets: [{ id, name, bytes }], objects };
}
