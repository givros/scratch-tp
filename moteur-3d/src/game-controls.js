import { connectedBlocks, findBlock, jumpControl, walkBlocks } from './player.js';
import { icon } from './icons.js';

const keyNames = {
  Shift: 'shift',
  ArrowLeft: 'left arrow',
  ArrowRight: 'right arrow',
  ArrowUp: 'up arrow',
  ArrowDown: 'down arrow',
  ' ': 'space',
};
export const mapped = (e) => keyNames[e.key] ?? (e.key.length === 1 ? e.key.toLowerCase() : '');
const labels = {
  any: 'N’importe quelle touche',
  shift: 'Maj',
  space: 'Espace',
  'up arrow': '↑',
  'down arrow': '↓',
  'left arrow': '←',
  'right arrow': '→',
};
const layouts = { arrows: '← ↑ ↓ →', zqsd: 'Z Q S D', wasd: 'W A S D' };
const label = (key = 'space') => labels[key] ?? key.toUpperCase();
const keyOf = (stack) => label(stack.fields?.KEY_OPTION ?? stack.fields?.key);
const keyEvent = (stack) =>
  ['event_whenkeypressed', 'studio_key', 'studio_playerJump'].includes(stack.type) &&
  !!stack.next?.block &&
  stack.enabled !== false &&
  !stack.disabledReasons?.length;

function keyFor(actor, action) {
  const stack = actor.script.blocks?.blocks?.find(
    (top) => keyEvent(top) && [...connectedBlocks(actor.script, top)].some((block) => block.type === action),
  );
  return stack && keyOf(stack);
}

function paintKey(actor) {
  // A paint action can be triggered by an event or by a key checked on every frame.
  const event = keyFor(actor, 'studio_paintForward');
  if (event) return event;
  for (const block of connectedBlocks(actor.script)) {
    const condition = block.inputs?.CONDITION?.block;
    if (condition?.type !== 'studio_held' || !['control_if', 'control_if_else'].includes(block.type)) continue;
    for (const action of walkBlocks(block.inputs.SUBSTACK?.block)) {
      if (action.type === 'studio_paintForward') return keyOf(condition);
    }
  }
}

// Read the same blocks for the studio footer and the exported start and pause screens.
export function gameControls(objects, { playing = true, standalone = false } = {}) {
  const player = objects.find((o) => o.player);
  const control = (type) => player && findBlock(player.script, 'studio_' + type);
  const move = control('playerMove');
  const kart = control('driveKart');
  const runner = control('raceLanes');
  const paint = control('paintPointer');
  const commands = [];
  function add(key, caption) {
    if (key) commands.push([key, caption]);
  }
  function orbit() {
    if (standalone) add('Clic droit + glisser', 'Tourner la caméra');
    else if (paint) commands.push([null, 'Clic droit · Vue']);
    else add('mouse', 'Caméra');
  }
  if (kart) {
    add('↑ ↓ ← →', 'Piloter');
    add(label(kart.fields?.drift), 'Déraper');
    add(label(kart.fields?.boost ?? 'shift'), 'Turbo');
    add(keyFor(player, 'studio_resetKart'), standalone ? 'Replacer le kart' : 'Replacer');
  } else if (runner) {
    add('← →', standalone ? 'Changer de voie' : 'Voie');
    if (control('raceJump')) add('↑', 'Sauter');
    if (control('raceSlide')) add('↓', 'Glisser');
  } else if (move || paint) {
    const jump = jumpControl(player.script);
    if (move) add(layouts[move.fields?.keys ?? 'zqsd'], paint ? 'Bouger' : 'Marcher');
    if (paint) {
      const key = paintKey(player);
      add(key ? 'Clic / ' + key : 'Clic', 'Peindre');
      orbit();
    } else add(label(move.fields?.sprint ?? 'shift'), 'Courir');
    if (jump) add(label(jump.key), 'Sauter');
    if (!paint) orbit();
  } else {
    const driver = objects
      .map((o) => findBlock(o.script, 'game_drive') ?? findBlock(o.script, 'studio_drive'))
      .find(Boolean);
    const jump = objects.map((o) => jumpControl(o.script)).find(Boolean);
    if (driver) add(layouts[driver.fields?.KEYS ?? driver.fields?.keys ?? 'arrows'], 'Déplacer');
    if (jump) add(label(jump.key), 'Sauter');
    const click = control('clicked');
    if (click)
      add(
        'Clic gauche',
        control('placeOnTerrain') ? (standalone ? 'Se téléporter à cet endroit' : 'Se téléporter') : 'Viser',
      );
    const ball = objects.find((o) => o.kind === 'football');
    if (ball && control('setVelocity')) {
      add(keyFor(player, 'studio_setVelocity'), 'Tirer');
      add(keyFor(ball, 'studio_stop'), 'Replacer');
    }
    if (!playing || !click) orbit();
    if (!playing && commands.length < 4) commands.push([null, 'Molette · Zoom']);
  }
  if (standalone) {
    const other = new Set();
    for (const object of objects) {
      for (const top of object.script.blocks?.blocks ?? []) {
        if (!keyEvent(top)) continue;
        const key = keyOf(top);
        if (commands.some(([known]) => known === key || known === 'Clic / ' + key)) continue;
        if (['studio_nextLevel', 'studio_goLevel'].includes(top.next.block.type)) add(key, 'Changer de niveau');
        else other.add(key);
      }
    }
    if (other.size) add([...other].join(' · '), other.size === 1 ? 'Action' : 'Actions');
  }
  return { commands, movement: !!(move || kart || runner) };
}

export function showControls(root, objects, options) {
  const { commands, movement } = gameControls(objects, options);
  root.classList.toggle('player-input', movement);
  const list = document.createDocumentFragment();
  for (const [key, caption] of commands) {
    // Keep a key and its caption together when the title screen wraps.
    const pair = options?.standalone ? document.createElement('span') : list;
    if (pair !== list) list.append(pair);
    else if (list.childNodes.length) {
      const divider = document.createElement('span');
      divider.className = 'divider';
      list.append(divider);
    }
    if (key === 'mouse') {
      const mouse = document.createElement('template');
      mouse.innerHTML = icon('mouse', 15);
      pair.append(mouse.content);
    } else if (key) {
      const kbd = document.createElement('kbd');
      kbd.textContent = key;
      pair.append(kbd);
    }
    pair.append(' ' + caption);
  }
  root.replaceChildren(list);
}
