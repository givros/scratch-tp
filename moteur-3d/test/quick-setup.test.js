import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { footprintsOverlap } from '../src/catalog.js';
import { parseGlb } from '../src/glb.js';
import { checkStep } from '../src/lessons/check.js';
import { courses, guidedProject, lessonCount, lessonSteps } from '../src/lessons/courses.js';
import { quickSetup, applySetup } from '../src/lessons/quick-setup.js';
import { studioCode } from '../src/lessons/studios.js';
import { routeGates } from '../src/lessons/tracks.js';
import { readProject } from '../src/project.js';
import { createRuntime } from '../src/runtime.js';
import { supportHeight, tileAt } from '../src/terrain.js';

async function loadModel(key) {
  assert.ok(['mill', 'pilot'].includes(key));
  const mill = key === 'mill';
  const file = mill ? 'windmill' : 'pilot';
  const data = await readFile(new URL('../src/assets/' + file + '.glb', import.meta.url));
  // The GLB parser needs an image decoder for the windmill texture in Node.
  if (mill) {
    globalThis.self = globalThis;
    globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
  }
  try {
    const model = await parseGlb(data);
    const { size, clips } = model;
    model.dispose();
    return { id: (mill ? 'a' : 'b').repeat(64), bytes: data.length, name: mill ? 'Moulin' : 'Nova', size, clips };
  } finally {
    if (mill) {
      delete globalThis.createImageBitmap;
      delete globalThis.self;
    }
  }
}

function inspectScene(project) {
  const { objects, map, selected, tutorial } = project;
  const players = objects.filter((o) => o.player);
  assert.equal(players.length, 1);
  assert.equal(players[0].id, selected);
  const game = createRuntime(objects, undefined, map);
  game.step(1 / 60, new Set(['up arrow']), 0);
  for (const [i, actor] of objects.entries()) {
    assert.ok(actor.visible && !actor.graph.nodes.length && !actor.script.blocks, actor.name);
    const clearance = actor.kind === 'scanner' ? 1.4 : 0;
    assert.equal(actor.y, supportHeight(map, actor) + clearance, actor.name);
    assert.ok(!objects.slice(0, i).some((o) => footprintsOverlap(o, actor)), actor.name);
    const live = game.objects.find((o) => o.id === actor.id);
    assert.deepEqual([live.x, live.y, live.z], [actor.x, actor.y, actor.z], actor.name);
    if (actor.kind === 'glb') {
      assert.equal(project.assets.length, 1);
      assert.equal(project.assets[0].id, actor.assetId);
      assert.ok(actor.clips.some((c) => c.name === (actor.player ? 'Walk' : 'Spin')));
    }
  }
  const { id } = tutorial;
  const { build } = courses[id];
  const previous = id.startsWith('s-') ? studioCode(project, build) : build(project);
  const lessons = lessonSteps(id, project);
  assert.ok(lessons.length >= 20 && previous.length > 0);
  assert.equal(lessons.length, lessonCount(project));
  assert.equal(lessons[3].focus.length, 1, 'The first Scratch action introduces one block');
  for (const step of lessons.slice(3)) {
    assert.ok(step.why && step.hint && step.actions.length && step.test, step.title);
    if (step.quiz) {
      assert.ok(step.quiz.options[step.quiz.answer] && step.quiz.explanation, step.title);
      assert.equal(step.editOnly, true);
    }
  }
  assert.ok([...previous, ...lessons.slice(3)].every((s) => objects.some((o) => o.id === s.actor)));
}

for (const id of Object.keys(courses)) {
  test(id + ' starts empty and reaches a playable, unscripted scene in three actions', async () => {
    for (const option of [0, 1]) {
      let project = guidedProject(id);
      assert.deepEqual(project.objects, []);
      assert.ok(!project.map && !project.assets);
      const steps = quickSetup(project);
      assert.deepEqual(
        steps.map((s) => s.phase),
        ['Terrain', 'Objets', 'Personnage'],
      );
      assert.ok(['top', 'front', 'home'].includes(steps[2].view));
      assert.ok(steps[0].choices.length >= 2);
      for (const [i, step] of steps.entries()) {
        assert.equal(lessonSteps(id, project).length, 3);
        assert.ok(step.editOnly && step.title && step.why && step.hint && step.test && step.missing);
        assert.equal(step.actions.length, 1);
        assert.ok(step.actions[0].includes(step.button));
        assert.deepEqual(step.stacks, []);
        assert.equal(checkStep(step, project).ok, false);
        const value = step.choices?.[option].value;
        await applySetup(project, i, loadModel, value);
        project.tutorial.completed = project.tutorial.index = i + 1;
        project = readProject(JSON.stringify(project));
        assert.ok(project.tutorial.guided);
        assert.ok(steps.slice(0, i + 1).every((s) => checkStep(s, project).ok));
        if (i === 0) {
          assert.ok(project.map.tiles.some((tile) => tile.material === value));
          assert.deepEqual(project.objects, []);
        }
        if (i === 1) assert.ok(!project.objects.some((o) => o.player));
        if (i === 2 && value) assert.equal(project.objects.find((o) => o.player).color, value);
      }
      assert.equal(project.initialView ?? 'home', steps[2].view, 'Playing outside the guide keeps the intended view');
      inspectScene(project);
      const before = structuredClone(project);
      for (let i = 0; i < steps.length; i++) await applySetup(project, i, loadModel);
      assert.deepEqual(project, before, 'Revisiting does not duplicate models or reset choices');
    }
  });
}

test('the sprint and circuit gates face the guided route with collisions disabled', async () => {
  for (const id of ['s-kart', 'race']) {
    const project = guidedProject(id);
    for (let i = 0; i < 3; i++) await applySetup(project, i);
    const gates = routeGates(project);
    assert.ok(gates.every((o) => !o.solid && !o.gravity));
    if (id === 's-kart') {
      assert.deepEqual(
        gates.map((o) => [o.x, o.z, o.yaw]),
        [[0, -15, 180]],
      );
    } else {
      assert.deepEqual(
        gates.map((o) => o.name),
        ['Départ', 'Sommet', 'Lac', 'Retour', 'Arrivée'],
      );
      const finish = gates.at(-1);
      assert.equal(tileAt(project.map, finish.x, finish.z).material, 'finish');
    }
  }
});

test('out-of-order actions and failed model loads leave the project intact and retryable', async () => {
  for (const [id, index] of [
    ['mill', 1],
    ['adventure', 2],
  ]) {
    const project = guidedProject(id);
    const steps = quickSetup(project);
    await assert.rejects(applySetup(project, 1), { message: steps[0].missing });
    for (let i = 0; i < index; i++) await applySetup(project, i);
    const before = structuredClone(project);
    await assert.rejects(
      applySetup(project, index, async () => {
        throw new Error('offline');
      }),
      /offline/,
    );
    assert.deepEqual(project, before);
    await applySetup(project, index, loadModel);
    assert.ok(steps[index].check(project));
  }
});

test('repairing one missing collectible preserves other edits and scripts', async () => {
  const project = guidedProject('adventure');
  for (let i = 0; i < 3; i++) await applySetup(project, i, loadModel);
  const coins = project.objects.filter((o) => o.kind === 'coin');
  const removed = coins[1];
  project.objects = project.objects.filter((o) => o !== removed && o.kind !== 'lamp');
  Object.assign(coins[0], {
    x: 2,
    name: 'Soleil',
    script: { blocks: { languageVersion: 0, blocks: [{ type: 'event_whenflagclicked' }] } },
  });
  const expected = structuredClone(coins[0]);
  const checkObjects = quickSetup(project)[1].check;
  assert.equal(checkObjects(project), false);
  await applySetup(project, 1, loadModel);
  const saved = readProject(JSON.stringify(project));
  assert.ok(checkObjects(saved));
  const repaired = saved.objects.filter((o) => o.kind === 'coin');
  assert.equal(repaired.length, 4);
  assert.deepEqual(
    repaired.find((o) => o.id === expected.id),
    expected,
  );
  assert.ok(repaired.some((o) => o.x === removed.x && o.z === removed.z));
});

async function customWorkshop(id, kind, asset) {
  let project = guidedProject(id, { kind }, asset);
  const load = async (key) => {
    assert.equal(key, 'custom');
    return asset;
  };
  for (let i = 0; i < 3; i++) {
    await applySetup(project, i, load);
    project = readProject(JSON.stringify(project));
    assert.ok(quickSetup(project)[i].check(project));
  }
  assert.equal(project.objects.filter((o) => o.player).length, 1);
  assert.ok(project.objects.every((o) => !o.script.blocks && !o.graph.nodes.length));
  assert.ok(lessonSteps(id, project).length >= 20, id);
  return project;
}

test('all seven workshops use the selected GLB in the right role without changing their standard scene', async () => {
  const asset = { ...(await loadModel('pilot')), id: 'e'.repeat(64), name: 'Voyageur.glb' };
  const names = { 's-player': 'Nova', 's-kart': 'Comète' };
  for (const id of Object.keys(courses).filter((key) => key.startsWith('s-'))) {
    const standard = JSON.stringify(quickSetup(guidedProject(id)));
    const p = await customWorkshop(id, 'glb', asset);
    const model = p.objects.find((o) => o.assetId === asset.id);
    assert.ok(model, id);
    assert.equal(p.assets.length, 1);
    assert.deepEqual(model.clips, asset.clips);
    const player = p.objects.find((o) => o.player);
    assert.equal(player.name, names[id] ?? 'Zig');
    if (['s-spin', 's-animation'].includes(id)) {
      assert.deepEqual([model.name, model.x, model.z], ['Modèle', 0, -4]);
      assert.equal(player.kind, 'robot');
      assert.doesNotMatch(JSON.stringify(quickSetup(p)), /caisse|moulin|ailes/i);
    } else assert.equal(player, model);
    assert.equal(JSON.stringify(quickSetup(guidedProject(id))), standard);
  }
});

test('the selected prop can match an existing prop, including a tree or a lamp on the podium', async () => {
  for (const kind of ['tree', 'lamp', 'flag', 'coin']) {
    const p = await customWorkshop('s-spin', kind);
    const copies = p.objects.filter((o) => o.kind === kind);
    assert.equal(copies.length, 2);
    const model = copies.find((o) => o.name === 'Modèle');
    assert.deepEqual([model.x, model.z], [0, -4]);
    assert.equal(lessonSteps('s-spin', p)[3].actor, model.id);
    model.visible = false;
    assert.equal(quickSetup(p)[1].check(p), false);
    await applySetup(p, 1);
    assert.equal(p.objects.filter((o) => o.kind === kind).length, 2);
    assert.equal(p.selected, model.id);
  }
  const p = await customWorkshop('s-drive', 'barrel');
  assert.equal(p.objects.filter((o) => o.kind === 'barrel').length, 2);
  assert.equal(p.objects.find((o) => o.player).kind, 'robot');
  assert.equal(p.objects.find((o) => o.name === 'Modèle').x, 7);
});
