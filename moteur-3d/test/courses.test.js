import test from 'node:test';
import assert from 'node:assert/strict';
import { courses, lessonSteps, construction, lessonCount, startLessons } from '../src/lessons/courses.js';
import { checkStep, containsStack } from '../src/lessons/check.js';
import { createMap, resizeMap, tileIndex, stroke } from '../src/terrain.js';
import { KINDS } from '../src/catalog.js';
import { designatePlayer } from '../src/player.js';
import { additionalObject, readProject } from '../src/project.js';
import { starterProject, windmillProject } from '../src/example.js';
import { adventureProject } from '../src/adventure.js';
import { raceProject } from '../src/race-project.js';
import { paintProject } from '../src/paint-project.js';
import { runProject } from '../src/run-project.js';
import { createRuntime } from '../src/runtime.js';

const asset = {
  id: 'a'.repeat(64),
  name: 'Nova',
  bytes: 64,
  size: { x: 1.1386, y: 2, z: 0.8323 },
  clips: ['Idle', 'Walk', 'Run', 'Jump'].map((name) => ({ name, duration: 1 })),
};
const templates = {
  island: starterProject,
  mill: windmillProject,
  adventure: adventureProject,
  run: runProject,
  paint: paintProject,
  race: raceProject,
};
const reload = (project) => readProject(JSON.stringify(project));
for (const id of Object.keys(courses)) {
  test(id + ' starts empty and teaches terrain, placement and player setup before Scratch', () => {
    const project = reload(startLessons(id));
    assert.deepEqual(project.objects, []);
    assert.equal(project.map, undefined);
    assert.equal(project.assets, undefined);
    assert.equal(project.selected, null);
    const steps = lessonSteps(id, project);
    assert.ok(lessonCount(project) >= 20);
    if (project.tutorial.guided) assert.equal(steps.length, 3);
    else assert.ok(steps.length >= 12);
    assert.deepEqual([...new Set(steps.map((s) => s.phase))], ['Terrain', 'Objets', 'Personnage']);
    for (const step of steps) {
      assert.ok(
        step.editOnly &&
          step.stacks.length === 0 &&
          step.actions.length >= (project.tutorial.guided ? 1 : 2) &&
          step.why &&
          step.hint &&
          step.test &&
          step.missing,
        step.title,
      );
      assert.ok(!checkStep(step, project).ok, step.title);
    }
    const progress = { ...project.tutorial, completed: 3, index: 3, minimized: true };
    project.tutorial = progress;
    assert.deepEqual(reload(project).tutorial, progress);
  });
}

function buildStudio(id, kind) {
  const source = kind === 'glb' ? adventureProject(asset).objects[0] : kind ? { kind } : undefined;
  const project = startLessons(id, source, kind === 'glb' ? asset : undefined);
  const steps = construction(project);
  const profile = {
    's-drive': [25, 'dirt', 'wood'],
    's-spin': [25, 'path', 'wood'],
    's-animation': [25, 'dirt', 'wood'],
    's-player': [25, 'path', 'wood'],
    's-run': [41, 'asphalt', 'concrete'],
    's-paint': [25, 'concrete', 'path'],
    's-kart': [45, 'asphalt', 'stripe'],
  }[id];
  const [depth, floor, pad] = profile;
  const actions = [
    ['rectangle', floor],
    ['rectangle', pad],
    ['level', 'grass', 5],
    ['ramp', 'grass', 3],
    ['line', 'water', 3],
    ['line', 'finish'],
  ];
  for (const [i, s] of steps.entries()) {
    assert.equal(checkStep(s, project).ok, false, id + ' too early ' + s.title);
    const marks = s.marks;
    if (i === 0) project.map = resizeMap(createMap(), 25, depth);
    else if (i <= 6) {
      const [mode, material, size = 1] = actions[i - 1];
      const [from, to = from] = marks.map((point) => tileIndex(project.map, ...point));
      assert.ok(stroke(project.map, from, to, { mode, material, size, shape: 'square', height: 2 }), s.title);
    } else if (marks) {
      const entry = Object.entries(KINDS).find(([, spec]) => s.actions[0].includes('« ' + spec.label + ' »'));
      const k = entry?.[0] ?? 'glb';
      if (k === 'glb' && !project.assets) project.assets = [{ id: asset.id, bytes: asset.bytes, name: asset.name }];
      const [[x, z]] = marks;
      project.objects.push(additionalObject(project.objects, k, null, project.map, asset, { x, z }));
    } else if (i === 15) project.objects.at(-1).yaw = 180;
    else if (i === 16) project.objects.at(-1).name = 'Player';
    else designatePlayer(project.objects, project.objects.at(-1));
    const saved = reload(project);
    for (const previous of steps.slice(0, i + 1))
      assert.ok(checkStep(previous, saved).ok, id + ' ' + previous.title + ' after ' + s.title);
    if (i < steps.length - 1) assert.equal(lessonSteps(id, saved).length, steps.length);
  }
  assert.ok(project.objects.every((o) => !o.script.blocks));
  const code = lessonSteps(id, project);
  assert.equal(code.length, lessonCount(project), id);
  assert.ok(code.slice(steps.length).every((s) => project.objects.some((o) => o.id === s.actor) && s.stacks.length));
  return project;
}
for (const id of Object.keys(courses).filter((id) => id.startsWith('s-'))) {
  test(id + ' can be built by hand with either the suggested model or a GLB from the library', () => {
    buildStudio(id);
    buildStudio(id, 'glb');
  });
}
test('the slalom waits for the player to reach the finish flag', () => {
  const project = buildStudio('s-drive');
  const finish = lessonSteps('s-drive', project).at(-1);
  const player = project.objects.find((o) => o.player);
  const flag = project.objects.find((o) => o.kind === 'flag');
  assert.equal(finish.observe(project, { ...player, moving: true }), false);
  assert.equal(finish.observe(project, { ...player, moving: true, z: 0 }), false);
  assert.equal(finish.observe(project, { ...player, x: flag.x, z: flag.z + 1 }), true);
});

test('script workshops retain access to a chosen prop without cloning it into the scene', () => {
  const project = buildStudio('s-drive', 'barrel');
  assert.equal(
    lessonSteps('s-drive', project).at(-1).actor,
    project.objects.find((o) => o.kind === 'barrel' && o.z === -4).id,
  );
});

test('project files keep only bounded tutorial progress, never lesson content or callbacks', () => {
  const project = starterProject();
  assert.ok(!reload(project).tutorial);
  project.tutorial = { id: 'island', index: -1, completed: '9', steps: ['invented'], minimized: 1 };
  assert.deepEqual(reload(project).tutorial, { id: 'island', index: 0, completed: 0 });
  assert.deepEqual(lessonSteps('constructor', project), []);
});

// Extend the same event stack in place as the learner would. At each step
// play only what has been built so far, with fresh runtime state.
function assemble(actor, step) {
  actor.script.blocks ??= { languageVersion: 0, blocks: [] };
  const stacks = actor.script.blocks.blocks;
  for (const stack of step.stacks) {
    const index = stacks.findIndex((s) => containsStack(stack, s));
    stacks[index < 0 ? stacks.length : index] = structuredClone(stack);
  }
}

for (const id of ['race', 'run', 'paint', 's-run', 's-paint', 's-kart']) {
  test(id + ' can perform each playtest before learning the following blocks', () => {
    const project = templates[id]?.(asset) ?? buildStudio(id);
    const steps = lessonSteps(id, project).filter((s) => !s.editOnly);
    for (const actor of project.objects) if (steps.some((s) => s.actor === actor.id)) actor.script = {};
    for (const [index, step] of steps.entries()) {
      const actor = project.objects.find((o) => o.id === step.actor);
      assemble(actor, step);
      const data = reload(project);
      for (const earlier of steps.slice(0, index + 1)) {
        const result = checkStep(earlier, data);
        assert.ok(result.ok, earlier.title + ' at ' + step.title + ' ' + result.message);
      }
      const game = createRuntime(data.objects, undefined, data.map);
      const live = game.objects.find((o) => o.id === actor.id);
      let observed = false,
        reverse = false;
      for (let i = 0; i < 1000 && !game.outcome && !observed; i++) {
        const held = new Set();
        if (id === 'race' || id === 's-kart') {
          if (live.race?.crossings && live.z < -9) reverse = true;
          if (live.z > -7) reverse = false;
          if (index === 2 && i >= 10) held.add('r');
          else held.add(reverse ? 'down arrow' : 'up arrow');
          if (id === 's-kart' && index === 4 && i > 2) held.add('shift');
        } else if (id.endsWith('run')) {
          if (index === 1) held.add('left arrow');
          if (step.stacks.some((stack) => JSON.stringify(stack).includes('studio_raceSlide'))) held.add('down arrow');
          else if (step.stacks.some((stack) => JSON.stringify(stack).includes('studio_raceJump'))) held.add('space');
        } else if (index !== steps.length - 1 || id === 's-paint') {
          held.add('z');
          held.add('shift');
          held.add('space');
          held.add('f');
          if ((index === steps.length - 2 && id === 's-paint') || (id === 'paint' && (index === 5 || index === 11))) {
            game.pointer = { point: { x: live.x + 4, z: live.z }, down: true };
          }
        }
        game.step(0.05, held);
        observed = step.observe(game, live, data);
      }
      assert.ok(observed, step.title);
    }
  });
}

test('workshops identify a model with the right animation before opening Scratch', () => {
  const models = [
    ['s-animation', []],
    ['s-player', [{ name: 'Spin', duration: 1 }]],
  ];
  for (const [id, clips] of models) {
    const p = buildStudio(id);
    const model = p.objects.find((o) => o.kind === 'glb');
    model.clips = clips;
    const steps = lessonSteps(id, p);
    assert.ok(steps.every((s) => s.editOnly));
    const missing = steps.find((s) => !checkStep(s, p).ok);
    assert.match(missing.missing, /GLB/);
  }
});

test('a learner can choose a nickname with a number but needs to put the player on the starting line', () => {
  const p = buildStudio('s-drive');
  const player = p.objects.find((o) => o.player);
  player.name = 'Éclair 42';
  assert.equal(lessonSteps('s-drive', p).length, 20);
  player.y = 3;
  const steps = lessonSteps('s-drive', p);
  assert.ok(steps.every((s) => s.editOnly));
  assert.equal(checkStep(steps.at(-1), p).ok, false);
});

test('studio brush checks locate gaps and allow later overlays', () => {
  const project = buildStudio('s-kart');
  const steps = construction(project);
  for (const [index, x, z, material] of [
    [1, -2, 2, 'Asphalte'],
    [2, 1, -9, 'Vibreur'],
    [5, -8, 3, 'Eau'],
    [6, 1, 18, 'Damier'],
  ]) {
    const cell = project.map.tiles[tileIndex(project.map, x, z)];
    const original = cell.material;
    cell.material = 'grass';
    const result = checkStep(steps[index], project);
    assert.ok(
      !result.ok && result.message.includes('X ' + x + ' et Z ' + z) && result.message.includes(material),
      result.message,
    );
    cell.material = original;
    assert.ok(steps.every((s) => checkStep(s, project).ok));
  }
});
