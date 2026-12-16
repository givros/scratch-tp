import test from 'node:test';
import assert from 'node:assert/strict';
import { validateScript } from '../src/blocks.js';
import { BEHAVIORS, NODES } from '../src/nodes.js';
import { studioBlock, studioBlocks, studioGroups } from '../src/studio-blocks.js';

const validate = (...blocks) => validateScript({ blocks: { languageVersion: 0, blocks } });
const conditional = (block) => ({ type: 'control_if', inputs: { CONDITION: { block } } });

test('the toolbox serializes every event, action, result and terminal block with all its inputs', () => {
  const defs = new Map(studioBlocks.map((def) => [def.type, def]));
  assert.equal(defs.size, studioBlocks.length);
  for (const [key, spec] of Object.entries(NODES)) {
    const { mode } = BEHAVIORS[key];
    if (mode === 'flow' && !['win', 'lose'].includes(key)) continue;
    assert.ok(studioGroups[spec.category].includes(key));
    const block = studioBlock(key);
    const def = defs.get(block.type);
    assert.ok(def, key);
    assert.doesNotMatch(def.tooltip, /graphe|blueprint/i);
    const args = def.args0.map(({ name }) => name).sort();
    assert.deepEqual(args, [...Object.keys(block.inputs ?? {}), ...Object.keys(block.fields ?? {})].sort(), key);
    assert.equal(def.message0.match(/%\d+/g)?.length ?? 0, args.length);
    for (const [name, port] of Object.entries(spec.inputs)) {
      if (port.type === 'exec') continue;
      if (port.type === 'choice') assert.equal(block.fields[name], port.default);
      else assert.ok(block.inputs[name].shadow);
    }
    validate(block);
  }
});

test('player and animation scripts combine native controls, nested object reporters and scene-specific menus', () => {
  const move = studioBlock('playerMove', { keys: 'wasd', walk: 1.75, run: 6 });
  assert.equal(move.fields.keys, 'wasd');
  assert.equal(move.inputs.walk.shadow.fields.NUM, 1.75);
  const clips = studioBlock('locomotion', { idle: 5, run: 2 });
  assert.equal(clips.inputs.idle.shadow.fields.value, '5');
  const facing = studioBlock('overlap', { target: studioBlock('player') });
  assert.equal(facing.inputs.target.shadow.fields.value, 'self');
  const branch = conditional(facing);
  branch.inputs.SUBSTACK = { block: studioBlock('playAnimation', { index: 4, target: 'Hero_1-b', loop: false }) };
  move.next = { block: clips };
  clips.next = { block: branch };
  validate({ type: 'studio_playerTick', next: { block: move } }, conditional(studioBlock('isPlayer')));
});

test('a vector containing a reporter is a real block and keeps its fallback shadow', () => {
  const block = studioBlock('move', { delta: { x: studioBlock('score'), y: 1, z: 2 } });
  const delta = block.inputs.delta;
  assert.equal(delta.block.type, 'studio_vector');
  assert.equal(delta.shadow.type, 'studio_vector');
  assert.equal(delta.block.inputs.z.shadow.fields.NUM, 2);
  validate(block);
  delta.shadow = delta.block;
  delete delta.block;
  assert.throws(() => validate(block), TypeError);
});

test('the selected result determines connection type, with the first output used when unspecified', () => {
  const nearest = studioBlock('nearest');
  delete nearest.fields.output;
  validate(conditional(nearest));
  nearest.fields.output = 'object';
  validate(studioBlock('overlap', { target: nearest }));
  assert.throws(() => validate(conditional(nearest)), TypeError);
  nearest.fields.output = 'distance';
  validate(studioBlock('setScore', { value: nearest }));
  assert.throws(() => validate(studioBlock('overlap', { target: nearest })), TypeError);
  nearest.fields.output = 'unknown';
  assert.throws(() => validate(nearest), TypeError);
  const terrain = studioBlock('terrainAt');
  delete terrain.fields;
  validate(studioBlock('setScore', { value: terrain }));
});

test('validate literal booleans, empty predicates, menus, required parameters and statement boundaries', () => {
  const gravity = studioBlock('gravity', { enabled: false });
  assert.equal(gravity.inputs.enabled.shadow.fields.value, 'false');
  validate(conditional(studioBlock('booleanMenu', { value: true })), gravity);
  delete gravity.inputs.enabled;
  validate(gravity);
  delete gravity.inputs.target;
  for (const bad of [
    gravity,
    studioBlock('isPlayer', { target: 'invalid id' }),
    studioBlock('locomotion', { idle: -1 }),
    studioBlock('gravity', { enabled: 'yes' }),
    studioBlock('playerMove', { keys: 'missing' }),
    studioBlock('message', { message: 'x'.repeat(257) }),
    { ...studioBlock('win'), next: { block: studioBlock('addScore') } },
    { type: 'event_whenflagclicked', next: { block: studioBlock('tick') } },
    conditional(studioBlock('player')),
  ])
    assert.throws(() => validate(bad), TypeError);
});
