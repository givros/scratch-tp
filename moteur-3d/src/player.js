import { numbers, validateScript } from './blocks.js';
import { studioBlock } from './studio-blocks.js';
import { startsScript } from './graph-runtime.js';
import { specFor } from './catalog.js';

export const roles = { idle: 'Repos', walk: 'Marche', run: 'Course', jump: 'Saut' };
const patterns = {
  idle: /idle|rest|stand|breath|repos|attente|debout/,
  walk: /walk|marche|marcher|stroll/,
  run: /run|sprint|jog|courir|course/,
  jump: /jump|leap|saut|hop/,
};

export function suggestClips(clips = []) {
  const mapping = {};
  for (const [role, match] of Object.entries(patterns)) {
    let best = 0;
    mapping[role] = 0;
    clips.forEach((clip, i) => {
      const name = clip.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      if (!(clip.duration > 0) || !match.test(name)) return;
      let rank = 5;
      if (name === role) rank += 6;
      if (/forward|straight|avant|in[ _-]?place/.test(name)) rank += 2;
      if (/back|left|right|strafe|arriere|gauche|droite|start|end|stop|land|turn|attack/.test(name)) rank -= 3;
      if (rank > best) {
        best = rank;
        mapping[role] = i + 1;
      }
    });
  }
  return mapping;
}

// The player settings panel edits the same serialized Scratch blocks that the
// workspace and interpreter use. Nested reporters always keep their place.
export function* walkBlocks(block) {
  while (block) {
    yield block;
    for (const input of Object.values(block.inputs ?? {})) if (input.block) yield* walkBlocks(input.block);
    block = block.next?.block;
  }
}
// Loose stacks are saved in Scratch but never triggered. Follow calls to
// custom blocks as well, visiting each definition at most once per search.
export function* connectedBlocks(script, start) {
  const roots = script.blocks?.blocks ?? [];
  const pending = start ? [start] : roots.filter(startsScript);
  let definitions;
  for (const root of pending) {
    if (root.enabled === false || root.disabledReasons?.length) continue;
    for (const block of walkBlocks(root)) {
      if (block.enabled === false || block.disabledReasons?.length) continue;
      yield block;
      if (block.type !== 'procedures_call') continue;
      definitions ??= new Map(
        roots.filter((b) => b.type === 'procedures_definition').map((b) => [b.extraState.name, b]),
      );
      const name = block.extraState.name;
      if (definitions.has(name)) {
        pending.push(definitions.get(name));
        definitions.delete(name);
      }
    }
  }
}

export function findBlock(script, type) {
  for (const block of connectedBlocks(script)) if (block.type === type) return block;
}
export function jumpControl(script) {
  for (const stack of script.blocks?.blocks ?? []) {
    if (!['event_whenkeypressed', 'studio_key', 'studio_playerJump'].includes(stack.type)) continue;
    for (const block of connectedBlocks(script, stack))
      if (block.type === 'game_jump' || block.type === 'studio_jump')
        return { key: stack.fields?.KEY_OPTION ?? stack.fields?.key ?? 'space', block };
  }
}
function literals(block) {
  const values = { ...block?.fields };
  for (const [name, input] of Object.entries(block?.inputs ?? {})) {
    const literal = input.shadow?.fields;
    if (literal) values[name] = Number(literal.NUM ?? literal.value);
  }
  return values;
}

export function playerSettings(actor) {
  const { script } = actor;
  const height = Math.max(0.35, specFor(actor).height * actor.scale);
  const number = (n) => Math.round(n * 100) / 100;
  const camera = findBlock(script, 'studio_thirdPerson');
  const jump = literals(jumpControl(script)?.block);
  return {
    facing: actor.facing ?? 0,
    move: { keys: 'zqsd', walk: 2.2, run: 5, sprint: 'shift', ...literals(findBlock(script, 'studio_playerMove')) },
    jump: { height: jump.HEIGHT ?? jump.height ?? 1.8 },
    clips: { ...suggestClips(actor.clips), ...literals(findBlock(script, 'studio_locomotion')) },
    camera: {
      distance: number(Math.min(20, Math.max(2, height * 2.75))),
      height: number(Math.min(8, height * 0.625)),
      pitch: 15,
      ...literals(camera),
    },
  };
}

export function hasController(script) {
  return !!findBlock(script, 'studio_playerMove');
}

function chain(...blocks) {
  const list = blocks.filter(Boolean);
  for (let i = 1; i < list.length; i++) list[i - 1].next = { block: list[i] };
  return list[0];
}
function ifPlayer(block) {
  return { type: 'control_if', inputs: { CONDITION: { block: studioBlock('isPlayer') }, SUBSTACK: { block } } };
}

function appendStack(script, stack, bottom) {
  script.blocks ??= { languageVersion: 0, blocks: [] };
  const blocks = script.blocks.blocks;
  const y = blocks.length ? (bottom ?? Math.max(...blocks.map((b) => b.y ?? 0)) + 520) + 40 : 24;
  blocks.push({ ...stack, x: 24, y });
  return script;
}
export function starterScript(script, key, index = 1, bottom) {
  const action = key === 'drive' ? numbers('game_drive', { SPEED: 4 }) : studioBlock(key, { index });
  if (key === 'drive') action.fields = { KEYS: 'arrows' };
  const body = key === 'playAnimation' ? action : { type: 'control_forever', inputs: { SUBSTACK: { block: action } } };
  const next = appendStack(structuredClone(script), chain({ type: 'event_whenflagclicked' }, body), bottom);
  validateScript(next);
  return next;
}

export function playerScript(before, settings, bottom) {
  const script = structuredClone(before);
  const { move, clips, camera, jump } = settings;
  function configure(old, block) {
    if (!old) return block;
    if (block.fields) Object.assign(old.fields, block.fields);
    for (const [name, input] of Object.entries(block.inputs)) {
      const previous = old.inputs[name];
      if (previous?.shadow) Object.assign(previous.shadow.fields, input.shadow.fields);
      else if (!previous) old.inputs[name] = input;
    }
  }
  const action = (key, values) => configure(findBlock(script, 'studio_' + key), studioBlock(key, values));
  const setup = action('thirdPerson', camera);
  const loop = chain(action('playerMove', move), action('locomotion', clips));
  const previousJump = jumpControl(script)?.block;
  const leap = configure(
    previousJump,
    previousJump?.type === 'studio_jump' ? studioBlock('jump', jump) : numbers('game_jump', { HEIGHT: jump.height }),
  );
  if (setup || loop) {
    const forever = loop && { type: 'control_forever', inputs: { SUBSTACK: { block: loop } } };
    appendStack(script, chain({ type: 'event_whenflagclicked' }, ifPlayer(chain(setup, forever))), bottom);
    bottom = script.blocks.blocks.at(-1).y + 128 + (setup ? 90 : 0) + (loop ? 310 : 0);
  }
  if (leap)
    appendStack(
      script,
      chain({ type: 'event_whenkeypressed', fields: { KEY_OPTION: 'space' } }, ifPlayer(leap)),
      bottom,
    );
  validateScript(script);
  return script;
}

export function designatePlayer(objects, actor, facing = 0) {
  for (const item of objects) delete item.player;
  if (actor) {
    actor.player = true;
    actor.gravity = true;
    actor.visible = true;
    if (facing) actor.facing = facing;
    else delete actor.facing;
  }
}
