import { makeObject, KINDS } from './catalog.js';
import { cellCenter, createMap, fitToGround } from './terrain.js';
import { studioBlock as b } from './studio-blocks.js';
import { numbers } from './blocks.js';
import { playerSettings } from './player.js';

function stack(y, ...list) {
  for (let i = 1; i < list.length; i++) list[i - 1].next = { block: list[i] };
  return { ...list[0], x: 24, y };
}
const program = (...stacks) => ({ blocks: { languageVersion: 0, blocks: stacks } });
const test = (cond, yes, no) => ({
  type: no ? 'control_if_else' : 'control_if',
  inputs: { CONDITION: { block: cond }, SUBSTACK: { block: yes }, ...(no ? { SUBSTACK2: { block: no } } : {}) },
});
const end = (RESULT) => ({ type: 'game_end', fields: { RESULT } });

export function paintScript(actor, match = false) {
  const settings = playerSettings(actor);
  const controls = stack(
    24,
    b('playerStart'),
    b('thirdPerson', { distance: 6, height: 1.2, pitch: 26 }),
    b('setTeam'),
    b('paintHere', { radius: 1.5 }),
    ...(match ? [b('startClock', { seconds: 45 })] : []),
  );
  const script = program(
    controls,
    stack(
      380,
      b('playerTick'),
      b('playerMove', { ...settings.move, walk: 3.7, run: 6 }),
      b('locomotion', settings.clips),
      b('paintPointer', { range: 6, radius: 1 }),
    ),
    stack(790, b('playerJump'), numbers('game_jump', { HEIGHT: 1.8 }), b('soundEffect', { effect: 'jump' })),
    stack(1000, b('playerTick'), test(b('held', { key: 'f' }), b('paintForward', { range: 2.3, radius: 1.4 }))),
  );
  if (match) {
    const blue = () => b('coverage', { team: 'blue' }),
      pink = () => b('coverage', { team: 'pink' });
    const better = numbers('operator_gt', { OPERAND1: 0, OPERAND2: 0 });
    better.inputs.OPERAND1.block = blue();
    better.inputs.OPERAND2.block = pink();
    script.blocks.blocks.push(
      stack(
        1260,
        b('playerTick'),
        b('displayValue', { slot: 'one', label: 'Bleu %', value: blue() }),
        b('displayValue', { slot: 'two', label: 'Secondes', value: b('timeLeft') }),
        b('displayValue', { slot: 'three', label: 'Rose %', value: pink() }),
      ),
      stack(1680, b('clockEnded'), test(better, end('win'), end('lose'))),
    );
  }
  return script;
}

function rival(turn, speed) {
  return program(
    stack(24, { type: 'event_whenflagclicked' }, b('setTeam', { team: 'pink' }), b('paintHere', { radius: 1.5 })),
    stack(250, b('tick'), b('roam', { speed, turn })),
    stack(450, b('timer', { seconds: 0.18 }), b('paintHere', { radius: 0.88 })),
  );
}

export function paintProject(asset) {
  const { id, name, bytes, size, clips } = asset;
  const map = createMap(26, 26, 'concrete');
  map.tiles.forEach((tile, i) => {
    const { x, z } = cellCenter(map, i);
    const d = Math.hypot(x, z),
      edge = Math.max(Math.abs(x), Math.abs(z));
    if (edge > 12) {
      tile.height = 0.5;
      tile.material = 'asphalt';
    } else if (d < 3.2 || (Math.abs(x) > 8 && Math.abs(z) < 6)) tile.material = 'asphalt';
    else if ((d > 3.2 && d < 4.2) || (Math.abs(z) > 9 && Math.abs(x) < 4)) tile.material = 'finish';
    else if (Math.abs(x) > 6 && Math.abs(z) > 6) tile.height = 0.5;
    if (Math.abs(x) > 9 && Math.abs(z) > 9) {
      tile.height = 1;
      tile.material = 'stripe';
    }
  });
  const nova = makeObject('glb', 'Nova', 0, -7, { assetId: id, size, clips, gravity: true, player: true });
  nova.script = paintScript(nova, true);
  const objects = [nova];
  function add(kind, x, z, options = {}) {
    const o = makeObject(kind, KINDS[kind].label + ' ' + objects.length, x, z, options);
    objects.push(o);
    return o;
  }
  add('robot', -3, 5, { name: 'Pixel', color: '#ff1572', yaw: 118, script: rival(19, 3.55) });
  add('robot', 4, 3, { name: 'Flash', color: '#ff287d', yaw: 228, script: rival(-24, 3.25) });
  for (const s of [-1, 1]) {
    const color = s < 0 ? '#087aff' : '#ff1878';
    for (const t of [-1, 1]) {
      add('flag', t * 5.2, 10.15 * s, { color, yaw: t * 32, scale: 1.4 });
      add('skyTower', t * 10.8, 10.8 * s, { color, scale: 0.75 });
      add('lamp', t * 7, 8 * s, { scale: 1.34, color });
      add('cube', t * 4.6, 4.7 * s, { scale: 1.45, color, yaw: 25 * s });
      add('barrel', t * 5.8, 3.4 * s, { color });
      add('skyRail', t * 11.52, s * 3, { color, scale: 0.99, solid: true });
      add('spring', t * 8.15, 4.85 * s, {
        color,
        script: program(
          stack(
            24,
            b('contact', { kind: 'glb' }),
            b('setVelocity', { target: b('player'), velocity: { x: 0, y: 11, z: 0 } }),
          ),
        ),
      });
    }
    add('cube', s * 6, 0, { scale: 1.75, color, yaw: 45 });
    add('skyRail', 0, s * 11.4, { color, yaw: 90, scale: 1.55, solid: true });
  }
  for (const o of objects) fitToGround(o, map);
  return { version: 1, title: 'Défi couleur', selected: nova.id, map, assets: [{ id, name, bytes }], objects };
}
