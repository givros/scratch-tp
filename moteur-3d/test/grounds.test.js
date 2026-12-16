import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseGlb } from '../src/glb.js';
import { createMap, resizeMap, tileIndex, stroke, cellCenter } from '../src/terrain.js';
import { readProject, additionalObject } from '../src/project.js';
import { designatePlayer } from '../src/player.js';
import { createRuntime } from '../src/runtime.js';
import { blankBuild, paintBuild } from '../src/lessons/grounds.js';
import { mapCode } from '../src/lessons/workshop.js';
import { paintLessons } from '../src/lessons/paint.js';
import { checkStep, containsStack } from '../src/lessons/check.js';

const fresh = () => ({ version: 1, title: 'Studio', objects: [], decor: 'studio' });
const reload = (p) => readProject(JSON.stringify(p));
const dt = 1 / 60;

function build(cards, operations) {
  const project = fresh();
  assert.equal(operations.length, cards.length);
  for (const [i, card] of cards.entries()) {
    assert.equal(card.actor, null);
    assert.ok(card.editOnly && card.stacks.length === 0 && card.actions.length >= 2);
    assert.deepEqual(checkStep(card, project), { ok: false, message: card.missing }, card.title);
    for (const [x, z] of card.marks ?? []) {
      assert.deepEqual(cellCenter(project.map, tileIndex(project.map, x, z)), { x, z });
    }
    operations[i](project, card.marks);
    const saved = reload(project);
    for (const prior of cards.slice(0, i + 1)) {
      assert.equal(checkStep(prior, saved).ok, true, prior.title + ' after ' + card.title);
    }
    assert.ok(
      saved.objects.every((o) => !o.script.blocks),
      card.title,
    );
  }
  return reload(project);
}

const resize = (width, depth) => (p) => {
  p.map = resizeMap(createMap(), width, depth);
};
const brush =
  (mode, material, size = 1, shape = 'square', height = 2) =>
  (p, marks = [[0, 0]]) => {
    for (let i = 0; i < marks.length; i += 2) {
      const from = tileIndex(p.map, ...marks[i]);
      const to = marks[i + 1] ? tileIndex(p.map, ...marks[i + 1]) : from;
      assert.ok(stroke(p.map, from, to, { mode, material, size, shape, height }));
    }
  };
const place = (kind, asset) => (p, marks) => {
  if (asset) p.assets = [{ id: asset.id, bytes: asset.bytes, name: asset.name }];
  for (const [x, z] of marks) {
    p.objects.push(additionalObject(p.objects, kind, null, p.map, asset, { x, z }));
  }
};
const edit = (kind, props) => (p) => {
  for (const actor of p.objects.filter((o) => o.kind === kind)) Object.assign(actor, props);
};
const select = (kind) => (p) =>
  designatePlayer(
    p.objects,
    p.objects.find((o) => o.kind === kind),
  );

function addCode(project, steps, index) {
  const step = steps[index];
  const actor = project.objects.find((o) => o.id === step.actor);
  actor.script.blocks ??= { languageVersion: 0, blocks: [] };
  const { blocks } = actor.script.blocks;
  for (const stack of step.stacks) {
    const replace = blocks.findIndex((old) => containsStack(stack, old));
    blocks[replace < 0 ? blocks.length : replace] = structuredClone(stack);
  }
  const saved = reload(project);
  for (const prior of steps.slice(0, index + 1)) {
    assert.equal(checkStep(prior, saved).ok, true, prior.title);
  }
  return createRuntime(saved.objects, undefined, saved.map);
}

test('build the first map on bare ground, then reach the damier with all three coins', () => {
  assert.deepEqual(mapCode(fresh()), []);
  const project = build(blankBuild(), [
    resize(23, 13),
    brush('line', 'asphalt', 3),
    brush('level', null, 5),
    brush('ramp', null, 3),
    brush('line', 'finish'),
    brush('line', 'stripe'),
    brush('rectangle', 'water'),
    place('flag'),
    place('crate'),
    place('coin'),
    place('lamp'),
    place('robot'),
    edit('crate', { scale: 0.8 }),
    edit('robot', { yaw: 90 }),
    edit('robot', { name: 'Pilote', scale: 1.1 }),
    select('robot'),
  ]);
  const steps = mapCode(project);
  assert.equal(steps.length, 5);
  for (const [i, step] of steps.entries()) {
    const game = addCode(project, steps, i);
    const actor = game.objects.find((o) => o.player);
    let observed = false;
    for (let n = 0; n < 250 && !game.outcome; n++) {
      const keys = new Set(['right arrow']);
      if (n === 48) keys.add('space');
      game.step(dt, keys);
      observed ||= !step.observe || step.observe(game, actor, project);
    }
    assert.ok(observed, step.title);
    if (i === 0) assert.equal(actor.x, -8);
    if (i === 1) assert.ok(actor.x > -5 && actor.x < -3);
    if (i >= 2) assert.equal(actor.y, 2);
    if (i >= 3) assert.equal(game.score, 3);
    if (i === 4) assert.equal(game.outcome, 'win');
  }
});

test('draw the paint arena, place the real Nova last and play both sides of the timed result', async (t) => {
  assert.deepEqual(paintLessons(fresh()), []);
  const bytes = await readFile(new URL('../src/assets/pilot.glb', import.meta.url));
  const model = await parseGlb(bytes);
  t.after(() => model.dispose());
  const asset = { name: 'Nova', id: 'a'.repeat(64), bytes: bytes.length, size: model.size, clips: model.clips };
  const project = build(paintBuild(), [
    resize(25, 25),
    brush('fill', 'asphalt'),
    brush('rectangle', 'concrete'),
    brush('paint', 'path', 7, 'circle'),
    brush('raise', null, 7, 'circle'),
    brush('line', 'stripe'),
    place('cube'),
    place('barrel'),
    place('flag'),
    place('robot'),
    place('glb', asset),
    edit('cube', { scale: 1.25 }),
    (p) => {
      for (const o of p.objects.filter((o) => o.kind === 'robot')) o.name = o.x < 0 ? 'Pixel' : 'Flash';
    },
    edit('glb', { yaw: 180 }),
    edit('glb', { scale: 0.9 }),
    select('glb'),
  ]);
  const steps = paintLessons(project);
  assert.equal(steps.length, 15);
  assert.equal(steps[0].actor, project.objects.at(-1).id);
  assert.equal(steps[10].copyFrom, steps[7].actor);
  const reverse = paintLessons({ ...project, objects: project.objects.toReversed() });
  assert.deepEqual(
    reverse.map((s) => s.actor),
    steps.map((s) => s.actor),
  );
  for (const [index, step] of steps.entries()) {
    const game = addCode(project, steps, index);
    const live = game.objects.find((o) => o.id === step.actor);
    let observed = false;
    for (let n = 0; n < 2750 && !observed && !game.outcome; n++) {
      const keys = new Set();
      if (index === 2 || index === 3 || index === 6) keys.add('z');
      if (index === 2) keys.add('shift');
      if (index === 4) keys.add('space');
      if (index === 6) keys.add('f');
      if (index === 5 || index === 11) game.pointer = { point: { x: live.x + 4, z: live.z }, down: true };
      game.step(dt, keys);
      observed = step.observe(game, live, project);
    }
    assert.ok(observed, step.title);
    if (index === 14) assert.equal(game.outcome, 'lose');
  }
  const game = createRuntime(project.objects, undefined, project.map);
  const hero = game.objects.find((o) => o.player);
  for (let n = 0; n < 2750 && !game.outcome; n++) {
    const t = n * dt;
    game.pointer = { down: true, point: { x: hero.x + 5 * Math.sin(t * 5), z: hero.z + 5 * Math.cos(t * 5) } };
    const keys = new Set([['z', 'q', 's', 'd'][Math.floor(t / 3) % 4], 'f']);
    if (n % 59 === 0) keys.add('space');
    game.step(dt, keys);
  }
  assert.equal(game.outcome, 'win');
  assert.equal(game.hud.two.value, 0);
});
