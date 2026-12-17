import test from 'node:test';
import assert from 'node:assert/strict';
import { destinations, inputLabel, programRows } from '../src/keyboard-connections.js';

// Only the connection and traversal hooks used by the placement menu.
function item(label, shape = 'action') {
  return {
    type: label,
    nextConnection: shape === 'end' || shape === 'value' ? null : socket(),
    previousConnection: shape === 'value' || shape === 'event' ? null : {},
    outputConnection: shape === 'value' ? { type: label } : null,
    inputList: [{ fieldRow: [{ getText: () => label }] }],
    getRootBlock() {
      return this.root ?? this;
    },
    getNextBlock() {
      return this.nextConnection?.targetBlock();
    },
    getSurroundParent() {
      return this.parent;
    },
    isShadow() {
      return false;
    },
    toString() {
      return label;
    },
  };
}

function socket(child, type) {
  return {
    targetBlock: () => child,
    getConnectionChecker: () => ({ doTypeChecks: (_, output) => output.type === type }),
  };
}

function input(name, child, type) {
  return { name, connection: socket(child, type), fieldRow: [] };
}

const rowsOf = (...roots) => programRows({ getTopBlocks: () => roots });

test('keyboard traversal visits both branches, their condition and the following block only once', () => {
  const branch = item('if');
  branch.inputList.push(
    input('CONDITION', item('test', 'value')),
    input('SUBSTACK', item('yes')),
    input('SUBSTACK2', item('no')),
  );
  branch.nextConnection = socket(item('after'));
  const other = item('other', 'event');
  const rows = rowsOf(branch, other);
  assert.deepEqual(
    rows.map(({ stack, depth, source }) => [stack, depth, source.type]),
    [
      [1, 0, 'if'],
      [1, 1, 'test'],
      [1, 1, 'yes'],
      [1, 1, 'no'],
      [1, 0, 'after'],
      [2, 0, 'other'],
    ],
  );
});

test('keyboard insertion offers both empty branches before the outer continuation', () => {
  const branch = item('control_if_else');
  const body = input('SUBSTACK');
  const other = input('SUBSTACK2');
  branch.inputList.push(input('CONDITION', null, 'Boolean'), body, other);
  const rows = rowsOf(branch);
  const choices = destinations(rows, item('move'));
  assert.match(choices[0].label, /« alors »/);
  assert.match(choices[1].label, /« sinon »/);
  assert.deepEqual(
    choices.map((o) => o.socket),
    [body.connection, other.connection, branch.nextConnection, undefined],
  );
  assert.equal(destinations(rows, item('start', 'event')).length, 1);
});

test('keyboard reporters use compatible free inputs and never overwrite a programmed value', () => {
  const control = item('if');
  const condition = input('CONDITION', null, 'Boolean');
  const number = input('TIMES', { isShadow: () => true, toString: () => '10' }, 'Number');
  control.inputList.push(condition, number, input('target', item('Number', 'value'), 'Number'));
  const rows = rowsOf(control);
  assert.equal(rows.length, 2);
  assert.deepEqual(
    destinations(rows, item('Number', 'value')).map((o) => o.socket),
    [number.connection, undefined],
  );
  assert.equal(destinations(rows, item('Boolean', 'value'))[0].socket, condition.connection);
});

test('keyboard actions prefer the last edited stack without allowing a terminal block to drop its tail', () => {
  const event = item('first', 'event');
  const action = item('move');
  event.nextConnection = socket(action);
  action.root = event;
  const second = item('other', 'event');
  const rows = rowsOf(event, second);
  assert.equal(destinations(rows, item('turn'), null, event)[0].socket, action.nextConnection);
  assert.equal(
    destinations(rows, item('end', 'end')).some((o) => o.socket === event.nextConnection),
    false,
  );
});

test('keyboard repositioning cannot insert a loop into itself or its body', () => {
  const loop = item('loop');
  const nested = item('nested');
  const outside = item('outside');
  loop.inputList.push(input('SUBSTACK', nested));
  nested.parent = loop;
  const options = destinations(rowsOf(loop, outside), loop, loop);
  assert.equal(options[0].keep, true);
  assert.deepEqual(
    options.slice(1).map((o) => o.socket),
    [outside.nextConnection],
  );
});

test('keyboard field names come from game controls and studio input definitions', () => {
  assert.equal(inputLabel({ type: 'game_drive' }, 'KEYS'), 'Commandes');
  assert.equal(inputLabel({ type: 'studio_cameraAngle' }, 'yaw'), 'Direction');
});
