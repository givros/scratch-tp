import { KINDS } from './catalog.js';
import { studioBlocks, studioOutputCheck } from './studio-blocks.js';

const axis = {
  type: 'field_dropdown',
  name: 'AXIS',
  options: [
    ['X', 'x'],
    ['Y', 'y'],
    ['Z', 'z'],
  ],
};
const keys = {
  type: 'field_dropdown',
  name: 'KEYS',
  options: [
    ['flèches', 'arrows'],
    ['ZQSD', 'zqsd'],
    ['WASD', 'wasd'],
  ],
};
const result = {
  type: 'field_dropdown',
  name: 'RESULT',
  options: [
    ['victoire', 'win'],
    ['défaite', 'lose'],
  ],
};
const names = {
  crystal: 'cristaux',
  robot: 'robots',
  crate: 'caisses',
  tree: 'sapins',
  platform: 'plateformes',
  ball: 'balles',
  football: 'ballons',
  goal: 'buts',
  cube: 'cubes',
  flag: 'drapeaux',
  coin: 'pièces',
  heart: 'cœurs',
  spring: 'ressorts',
  barrel: 'tonneaux',
  chest: 'coffres',
  rock: 'rochers',
  bush: 'buissons',
  lamp: 'lampadaires',
  glb: 'modèles GLB',
  kart: 'karts',
  gate: 'portiques',
  hurdle: 'barrières',
  scanner: 'drones',
  skyRail: 'glissières',
  skyTower: 'tours',
  laneMark: 'balises',
};
const kind = {
  type: 'field_dropdown',
  name: 'KIND',
  options: Object.keys(names).map((k) => {
    const article = ['ball', 'crate', 'platform', 'coin', 'hurdle', 'skyRail', 'skyTower', 'laneMark'].includes(k)
      ? 'une'
      : 'un';
    return [article + ' ' + KINDS[k].label.toLowerCase(), k];
  }),
};
const kinds = { ...kind, options: Object.entries(names).map(([k, name]) => [name, k]) };

function define(type, palette, message0, args = [], shape = 'shape_statement') {
  const args0 = args.map((arg) =>
    typeof arg === 'string' ? { type: 'input_value', name: arg, check: 'Number' } : arg,
  );
  return { type, message0, args0, extensions: ['colours_' + palette, shape] };
}

export const gameBlocks = [
  {
    ...define('game_drive', 'motion', 'se déplacer avec %1 à %2', [keys, 'SPEED']),
    tooltip: 'Place ce bloc dans « répéter indéfiniment ». La vitesse est en unités par seconde.',
  },
  define('game_jump', 'motion', 'sauter de %1 unités', ['HEIGHT']),
  define('game_move', 'motion', 'avancer de %1 pas', ['STEPS']),
  define('game_turn', 'motion', 'tourner de %1 degrés', ['ANGLE']),
  define('game_face', 'motion', 's’orienter à %1 degrés', ['ANGLE']),
  define('game_change', 'motion', 'ajouter %1 à %2', ['VALUE', axis]),
  define('game_goto', 'motion', 'aller à x %1 y %2 z %3', ['X', 'Y', 'Z']),
  define('game_axis', 'motion', 'position %1', [axis], 'output_number'),
  define('game_setsize', 'looks', 'mettre la taille à %1 %%', ['SIZE']),
  define('game_collect', 'data', 'ramasser les %1 (+1)', [kinds]),
  define('game_scoreadd', 'data', 'ajouter %1 au score', ['VALUE']),
  define('game_scoreset', 'data', 'mettre le score à %1', ['VALUE']),
  define('game_end', 'data', 'fin du jeu %1', [result], 'shape_end'),
  define('game_score', 'data', 'score', [], 'output_number'),
  define('game_touch', 'sensing', 'touche %1 ?', [kind], 'output_boolean'),
  define('game_ground', 'sensing', 'au sol ?', [], 'output_boolean'),
  define('game_left', 'sensing', 'nombre de %1 visibles', [kinds], 'output_number'),
];

export const numbers = (type, defaults) => ({
  type,
  inputs: Object.fromEntries(
    Object.entries(defaults).map(([key, NUM]) => [
      key,
      { shadow: { type: type === 'control_repeat' ? 'math_whole_number' : 'math_number', fields: { NUM } } },
    ]),
  ),
});

export function jumpScript() {
  const jump = numbers('game_jump', { HEIGHT: 1.8 });
  return {
    blocks: {
      languageVersion: 0,
      blocks: [{ type: 'event_whenkeypressed', x: 28, y: 30, fields: { KEY_OPTION: 'space' }, next: { block: jump } }],
    },
  };
}

// Only accept the subset of native blocks that the game runtime can execute.
// Keep input names and dropdown values synchronized with the 3D definitions.
const keyChoice = (value) =>
  typeof value === 'string' && /^(?:[a-z0-9]|space|any|(?:up|down|left|right) arrow)$/.test(value);
export const validBlockName = (text) =>
  typeof text === 'string' &&
  text.length > 0 &&
  text.length <= 48 &&
  text === text.trim() &&
  !/[%\x00-\x1f]/.test(text);
const schema = {
  procedures_definition: ['hat'],
  procedures_call: ['stack'],
  argument_reporter_string_number: ['Argument', [], { VALUE: validBlockName }],
  argument_reporter_boolean: ['Boolean', [], { VALUE: validBlockName }],
  event_whenflagclicked: ['hat'],
  event_whenkeypressed: ['hat', [], { KEY_OPTION: keyChoice }],
  control_wait: ['stack', ['DURATION']],
  control_wait_until: ['stack', ['CONDITION']],
  control_repeat: ['stack', ['TIMES', 'SUBSTACK']],
  control_repeat_until: ['stack', ['CONDITION', 'SUBSTACK']],
  control_forever: ['end', ['SUBSTACK']],
  control_if: ['stack', ['CONDITION', 'SUBSTACK']],
  control_if_else: ['stack', ['CONDITION', 'SUBSTACK', 'SUBSTACK2']],
  looks_show: ['stack'],
  looks_hide: ['stack'],
  sensing_keypressed: ['Boolean', ['KEY_OPTION']],
  sensing_keyoptions: ['String', [], { KEY_OPTION: keyChoice }],
  operator_not: ['Boolean', ['OPERAND']],
  text: ['String', [], { TEXT: (value) => typeof value === 'string' && value.length <= 256 }],
};
for (const op of ['equals', 'gt', 'lt', 'and', 'or']) schema['operator_' + op] = ['Boolean', ['OPERAND1', 'OPERAND2']];
for (const op of ['add', 'subtract', 'multiply', 'divide']) schema['operator_' + op] = ['Number', ['NUM1', 'NUM2']];
export const validNumber = (v) =>
  ((typeof v === 'string' && v.length <= 64) || typeof v === 'number') && Number.isFinite(Number(v));
for (const name of ['number', 'positive_number', 'whole_number', 'integer', 'angle']) {
  schema['math_' + name] = ['Number', [], { NUM: validNumber }];
}
const shapes = {
  shape_hat: 'hat',
  shape_statement: 'stack',
  shape_end: 'end',
  output_number: 'Number',
  output_string: 'String',
  output_boolean: 'Boolean',
};
const reporters = ['Number', 'String', 'Boolean', 'StudioObject', 'StudioVector'];
const shadows = [
  'text',
  'sensing_keyoptions',
  'studio_objectMenu',
  'studio_clipMenu',
  'studio_soundMenu',
  'studio_booleanMenu',
  'studio_vector',
];
// These choices are populated from the scene and may point to a deleted object or clip.
const dynamicMenus = {
  studio_objectMenu: (value) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value),
  studio_soundMenu: (value) => typeof value === 'string' && /^(?:0|[a-f0-9]{64})$/.test(value),
  studio_clipMenu: (value) => typeof value === 'string' && /^\d{1,9}$/.test(value),
};
for (const { type, args0, extensions } of [...gameBlocks, ...studioBlocks]) {
  const fields = {},
    inputs = [],
    connections = {};
  for (const { name, options, check } of args0) {
    if (options) fields[name] = dynamicMenus[type] ?? ((value) => options.some(([, id]) => id === value));
    else {
      inputs.push(name);
      connections[name] = Array.isArray(check) ? check : [check];
    }
  }
  schema[type] = [shapes[extensions[1]], inputs, fields, connections];
}

function check(condition) {
  if (!condition) throw new TypeError('Programme Scratch invalide ou incompatible.');
}
function record(value, allowed) {
  check(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).every((key) => allowed.includes(key)),
  );
}
const coordinate = (value) => Number.isFinite(value) && Math.abs(value) <= 1e6;

// Two copies of a palette block can keep the same ID on the hidden default
// behind a reporter. It is a template, not a live block. Let Scratch assign
// a fresh ID when the reporter is removed. Keep all visible IDs intact.
export function normalizeShadowIds(state) {
  const stacks = state?.blocks?.blocks;
  if (!Array.isArray(stacks)) return state;
  const pending = stacks.slice();
  while (pending.length) {
    const block = pending.pop();
    if (block?.next?.block) pending.push(block.next.block);
    for (const input of Object.values(block?.inputs ?? {})) {
      if (!input?.block) continue;
      pending.push(input.block);
      if (typeof input.shadow?.id === 'string') {
        const { id, ...fallback } = input.shadow;
        input.shadow = fallback;
      }
    }
  }
  return state;
}

export function validateScript(state) {
  record(state, ['blocks', 'workspaceComments']);
  const ids = new Set();
  function identifier(id) {
    if (id === undefined) return;
    check(typeof id === 'string' && id.length > 0 && id.length <= 128 && !ids.has(id));
    ids.add(id);
  }
  function comment(data, attached = false) {
    record(data, ['id', 'text', 'x', 'y', 'width', 'height', 'collapsed']);
    identifier(data.id);
    if (attached || 'text' in data) check(typeof data.text === 'string' && data.text.length <= 10000);
    check(coordinate(data.x) && coordinate(data.y) && coordinate(data.width) && coordinate(data.height));
    check(data.width > 0 && data.height > 0);
    if (attached || 'collapsed' in data) check(typeof data.collapsed === 'boolean');
  }
  if ('workspaceComments' in state) {
    check(Array.isArray(state.workspaceComments) && state.workspaceComments.length <= 100);
    for (const note of state.workspaceComments) comment(note);
  }
  if (!('blocks' in state)) return;
  record(state.blocks, ['languageVersion', 'blocks']);
  const { languageVersion = 0, blocks } = state.blocks;
  check(languageVersion === 0 && Array.isArray(blocks));
  let count = 0;
  function visit(block, depth, allowed, isShadow = false) {
    check(++count <= 1000 && depth <= 128);
    const definition = block?.type === 'procedures_definition';
    const custom = definition || block?.type === 'procedures_call';
    const allowedKeys = ['id', 'type', 'x', 'y', 'fields', 'inputs', 'icons', 'collapsed', 'next'];
    if (custom) allowedKeys.push('extraState');
    record(block, allowedKeys);
    check(typeof block.type === 'string' && Object.hasOwn(schema, block.type));
    const [baseShape, inputs = [], fields = {}, connections] = schema[block.type];
    if (custom) {
      // Only a typed signature can cross the file boundary, never Scratch's XML.
      const state = block.extraState;
      record(state, ['name', 'args']);
      check(validBlockName(state.name) && Array.isArray(state.args) && state.args.length <= 8);
      const used = new Set(),
        labels = new Set();
      for (const arg of state.args) {
        record(arg, definition ? ['id', 'kind', 'name'] : ['id', 'kind']);
        check(typeof arg.id === 'string' && /^arg[0-9]{1,9}$/.test(arg.id) && !used.has(arg.id));
        check(['n', 's', 'b'].includes(arg.kind));
        used.add(arg.id);
        if (definition) {
          check(validBlockName(arg.name) && !labels.has(arg.name));
          labels.add(arg.name);
        }
      }
    }
    if (isShadow) check(block.type.startsWith('math_') || shadows.includes(block.type));
    identifier(block.id);
    if ('x' in block) check(coordinate(block.x));
    if ('y' in block) check(coordinate(block.y));
    if ('collapsed' in block) check(typeof block.collapsed === 'boolean');
    if ('icons' in block) {
      record(block.icons, ['comment']);
      comment(block.icons.comment, true);
    }
    const names = Object.keys(fields);
    if ('fields' in block) record(block.fields, names);
    for (const key of names) {
      if (key === 'output' && block.fields?.output === undefined) continue;
      check(fields[key](block.fields?.[key]));
    }
    const shape =
      block.type.startsWith('studio_') && reporters.includes(baseShape)
        ? studioOutputCheck(block.type.slice(7), block.fields?.output)
        : baseShape;
    check(shape === 'Argument' ? allowed.includes('Number') || allowed.includes('String') : allowed.includes(shape));
    if ('next' in block) {
      check(shape === 'hat' || shape === 'stack');
      record(block.next, ['block']);
      visit(block.next.block, depth + 1, ['stack', 'end']);
    }
    if (connections) {
      // An empty hexagonal socket is false, as for native Scratch conditions.
      for (const input of inputs) {
        if (!connections[input].includes('Boolean')) check(block.inputs?.[input]);
      }
    }
    if (!('inputs' in block)) return;
    const params = block.type === 'procedures_call' ? block.extraState.args : null;
    record(block.inputs, params ? params.map((arg) => arg.id) : inputs);
    for (const [name, input] of Object.entries(block.inputs)) {
      const stack = name === 'SUBSTACK' || name === 'SUBSTACK2';
      const condition =
        params?.find((arg) => arg.id === name)?.kind === 'b' ||
        name === 'CONDITION' ||
        ['operator_not', 'operator_and', 'operator_or'].includes(block.type);
      record(input, isShadow ? ['shadow'] : stack || condition ? ['block'] : ['block', 'shadow']);
      check('shadow' in input || 'block' in input);
      const types = connections?.[name] ?? (stack ? ['stack', 'end'] : condition ? ['Boolean'] : reporters);
      if ('shadow' in input) {
        visit(input.shadow, depth + 1, types, true);
      }
      if ('block' in input) visit(input.block, depth + 1, types);
    }
  }
  for (const block of blocks) visit(block, 0, ['hat', 'stack', 'end', ...reporters]);
}
