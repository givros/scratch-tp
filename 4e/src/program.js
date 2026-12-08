const MAX_BLOCKS = 500;
const MAX_NESTING = 64;

export const EVENTS = {
  event_whenflagclicked: 'start',
  junction_when_call: 'call',
};

export const LAMPS = {
  a1: '1',
  a2: '2',
  b1: '3',
  b2: '4',
};

export const PASSAGES = {
  pedestrian: '1',
  pedestrian2: '2',
};

export const COLORS = {
  red: 'rouge',
  amber: 'orange',
  green: 'vert',
};

export const COUNTER_LIMIT = 99;

export class InvalidWorkspace extends TypeError {
  constructor(message = 'Format de programme invalide.') {
    super(message);
    this.name = 'InvalidWorkspace';
  }
}

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isEnabled = block => block.enabled !== false && !block.disabledReasons?.length;
const connectedBlock = connection => connection?.block ?? connection?.shadow;
const inputBlock = (block, name) => connectedBlock(block.inputs?.[name]);

function validateBlocks(blocks) {
  if (blocks.length > MAX_BLOCKS) throw new InvalidWorkspace('Le programme contient trop de blocs.');
  const pending = blocks.map(block => ({block, nesting: 0}));
  const ids = new Set();
  let count = 0;

  function addConnection(connection, nesting) {
    if (!isRecord(connection)) throw new InvalidWorkspace();
    for (const key of ['block', 'shadow']) {
      if (Object.hasOwn(connection, key)) pending.push({block: connection[key], nesting});
    }
  }

  while (pending.length) {
    const {block, nesting} = pending.pop();
    if (++count > MAX_BLOCKS) throw new InvalidWorkspace('Le programme contient trop de blocs.');
    if (nesting > MAX_NESTING) throw new InvalidWorkspace('Le programme contient trop de blocs imbriqués.');
    if (!isRecord(block) || typeof block.type !== 'string' || !block.type || block.type.length > 80) {
      throw new InvalidWorkspace();
    }
    if (Object.hasOwn(block, 'id')) {
      if (typeof block.id !== 'string' || !block.id || block.id.length > 128 || ids.has(block.id)) {
        throw new InvalidWorkspace();
      }
      ids.add(block.id);
    }
    if (Object.hasOwn(block, 'fields') && !isRecord(block.fields)) throw new InvalidWorkspace();
    if (Object.hasOwn(block, 'next')) addConnection(block.next, nesting);
    if (Object.hasOwn(block, 'inputs')) {
      if (!isRecord(block.inputs)) throw new InvalidWorkspace();
      for (const connection of Object.values(block.inputs)) addConnection(connection, nesting + 1);
    }
  }
}

function numericValue(raw, min = 0, max = 600) {
  if (typeof raw !== 'number' && typeof raw !== 'string') return min < 0 ? 0 : min;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 0;
}

function passageTarget(block) {
  const target = block.fields?.PASSAGE ?? 'pedestrian';
  if (typeof target !== 'string' || !Object.hasOwn(PASSAGES, target)) {
    throw new InvalidWorkspace('Le passage piéton est invalide.');
  }
  return target;
}

function signalValues(block, fixedTarget) {
  const target = fixedTarget ?? block.fields?.AXIS ?? 'a1';
  const color = block.fields?.COLOR ?? 'red';
  const pedestrian = Object.hasOwn(PASSAGES, fixedTarget);
  if ((!pedestrian && !Object.hasOwn(LAMPS, target)) || !Object.hasOwn(COLORS, color) ||
      (pedestrian && color === 'amber')) throw new InvalidWorkspace('Le réglage du feu est invalide.');
  return {target, color};
}

function readCondition(block) {
  if (!block || !isEnabled(block)) return null;
  switch (block.type) {
    case 'junction_request_pending': return {type: 'requestPending'};
    case 'junction_passage_pending': return {type: 'requestPending', target: passageTarget(block)};
    case 'junction_first_request': return {type: 'firstRequest', target: passageTarget(block)};
    case 'junction_counter_equals':
      return {type: 'counterEquals', value: Math.round(numericValue(block.fields?.SECONDS, 0, COUNTER_LIMIT))};
    case 'junction_signal_is': return {type: 'signalIs', ...signalValues(block)};
    case 'junction_pedestrian_is': return {type: 'signalIs', ...signalValues(block, 'pedestrian')};
    case 'junction_passage_is': return {type: 'signalIs', ...signalValues(block, passageTarget(block))};
    case 'operator_not': return {type: 'not', condition: readCondition(inputBlock(block, 'OPERAND'))};
    case 'operator_and':
    case 'operator_or':
      return {
        type: block.type === 'operator_and' ? 'and' : 'or',
        left: readCondition(inputBlock(block, 'OPERAND1')),
        right: readCondition(inputBlock(block, 'OPERAND2')),
      };
    default: throw new InvalidWorkspace('Un test du programme n’est pas reconnu.');
  }
}

function readStatement(block) {
  const {id, type} = block;
  const readBody = (input = 'SUBSTACK') => readStack(inputBlock(block, input));
  const condition = () => readCondition(inputBlock(block, 'CONDITION'));
  switch (type) {
    case 'junction_set_single': return {type: 'setSignal', id, ...signalValues(block, 'a1')};
    case 'junction_set_signal': return {type: 'setSignal', id, ...signalValues(block)};
    case 'junction_set_pedestrian': return {type: 'setSignal', id, ...signalValues(block, 'pedestrian')};
    case 'junction_set_passage': return {type: 'setSignal', id, ...signalValues(block, passageTarget(block))};
    case 'junction_set_counter':
      return {type: 'setCounter', id, value: Math.round(numericValue(block.fields?.SECONDS ?? 7, 0, COUNTER_LIMIT))};
    case 'junction_change_counter':
      return {type: 'changeCounter', id, value: Math.round(numericValue(block.fields?.DELTA ?? -1, -COUNTER_LIMIT, COUNTER_LIMIT))};
    case 'junction_clear_request': return {type: 'clearRequest', id};
    case 'junction_clear_passage_request': return {type: 'clearRequest', id, target: passageTarget(block)};
    case 'control_wait': return {type: 'wait', id, seconds: numericValue(inputBlock(block, 'DURATION')?.fields?.NUM)};
    case 'control_wait_until': return {type: 'waitUntil', id, condition: condition()};
    case 'control_forever': return {type: 'forever', id, body: readBody()};
    case 'control_repeat':
      return {type: 'repeat', id, count: Math.round(numericValue(inputBlock(block, 'TIMES')?.fields?.NUM)), body: readBody()};
    case 'control_repeat_until': return {type: 'repeatUntil', id, condition: condition(), body: readBody()};
    case 'control_if': return {type: 'if', id, condition: condition(), body: readBody()};
    case 'control_if_else': return {type: 'if', id, condition: condition(), body: readBody(), elseBody: readBody('SUBSTACK2')};
    default: throw new InvalidWorkspace('Un bloc du programme n’est pas reconnu.');
  }
}

function readStack(first) {
  const body = [];
  for (let block = first; block; block = connectedBlock(block.next)) {
    if (isEnabled(block)) body.push(readStatement(block));
  }
  return body;
}

export function readProgram(workspace) {
  if (!isRecord(workspace)) throw new InvalidWorkspace();
  if (!Object.hasOwn(workspace, 'blocks')) return [];
  const blocks = workspace.blocks?.blocks;
  if (!Array.isArray(blocks)) throw new InvalidWorkspace();
  validateBlocks(blocks);

  const coordinate = value => Number.isFinite(value) ? value : 0;
  const readingOrder = block => coordinate(block.y) + Math.sin(Math.PI / 60) * coordinate(block.x);
  return blocks.filter(block => Object.hasOwn(EVENTS, block.type) && isEnabled(block))
    .sort((left, right) => readingOrder(left) - readingOrder(right))
    .map(block => ({event: EVENTS[block.type], id: block.id, body: readStack(connectedBlock(block.next))}));
}
