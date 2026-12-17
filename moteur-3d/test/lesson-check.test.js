import test from 'node:test';
import assert from 'node:assert/strict';
import { starterProject, windmillProject } from '../src/example.js';
import { adventureProject } from '../src/adventure.js';
import { paintProject } from '../src/paint-project.js';
import { runProject } from '../src/run-project.js';
import { raceProject } from '../src/race-project.js';
import { lessonSteps } from '../src/lessons/courses.js';
import { checkStep, containsStack } from '../src/lessons/check.js';
import { studioBlock } from '../src/studio-blocks.js';

const asset = {
  id: 'a'.repeat(64),
  name: 'Pilot',
  bytes: 64,
  size: { x: 1.13, y: 2, z: 0.83 },
  clips: ['Idle', 'Walk', 'Run', 'Jump'].map((name) => ({ name, duration: 1 })),
};
const programs = (blocks) => ({ blocks: { languageVersion: 0, blocks } });
const next = (b) => b.next.block;
const body = (b) => b.inputs.SUBSTACK.block;

function exercise(project, step) {
  const actor = project.objects.find((o) => (step.actor === '@robot' ? o.kind === 'robot' : o.id === step.actor));
  const stacks = structuredClone(step.stacks);
  actor.script = programs(stacks);
  return { stacks, check: () => checkStep(step, project) };
}

test('every course accepts its own Scratch examples without needing a previous step or a live game', () => {
  const projects = {
    island: starterProject(),
    mill: windmillProject(asset),
    adventure: adventureProject(asset),
    run: runProject(asset),
    race: raceProject(),
    paint: paintProject(asset),
    blank: starterProject(),
    's-run': runProject(asset),
    's-paint': paintProject(asset),
    's-kart': raceProject(),
    's-drive': starterProject(),
    's-spin': starterProject(),
    's-player': adventureProject(asset),
    's-animation': adventureProject(asset),
  };
  for (const [id, project] of Object.entries(projects)) {
    const steps = lessonSteps(id, project);
    assert.ok(steps.length, id);
    for (const step of steps.filter((s) => s.stacks.length)) {
      const { stacks, check } = exercise(project, step);
      const result = check();
      assert.ok(result.ok, id + ' ' + step.title + ' ' + result.message);
      stacks.length = 0;
      assert.equal(check().ok, false, id + ' ' + step.title);
      assert.doesNotMatch(check().message, /undefined|studio_|game_|null/);
    }
  }
});

test('completed games still pass earlier steps with shorter stacks and extra actions', () => {
  for (const [id, project] of Object.entries({
    island: starterProject(),
    run: runProject(asset),
    race: raceProject(),
    paint: paintProject(asset),
  })) {
    for (const step of lessonSteps(id, project)) {
      const result = checkStep(step, project);
      assert.ok(result.ok, id + ' ' + step.title + ' ' + result.message);
    }
  }
});

test('map-only checks, missing objects and the first robot use the right project state', () => {
  const project = { objects: [], map: { width: 10, depth: 12 } };
  const [dimensions, , , , drive] = lessonSteps('blank', project);
  assert.deepEqual(checkStep(dimensions, project), { ok: false, message: dimensions.missing });
  project.map.width = 18;
  assert.ok(checkStep(dimensions, project).ok);
  assert.match(checkStep(drive, project).message, /robot/);
  project.objects.push(
    { id: 'a', kind: 'robot', name: 'A' },
    { id: 'b', kind: 'robot', name: 'B', script: programs(drive.stacks) },
  );
  assert.equal(checkStep(drive, project).ok, false);
  project.objects[0].script = programs(drive.stacks);
  assert.ok(checkStep(drive, project).ok);
  assert.equal(checkStep({ ...drive, actor: 'missing' }, project).ok, false);
  const withCheck = { ...drive, check: () => false, missing: 'Ajoute une route.' };
  assert.equal(checkStep(withCheck, project).message, withCheck.missing);
});

test('a shorter matching stack does not take the only match for a longer example', () => {
  const project = starterProject();
  const [, walk, contact] = lessonSteps('island', project);
  const { stacks, check } = exercise(project, { ...walk, stacks: [walk.stacks[0], contact.stacks[0]] });
  stacks.reverse();
  assert.ok(check().ok);
  stacks.pop();
  assert.equal(check().ok, false);
});

test('a loose or misplaced block does not count, even if it is in the same workspace', () => {
  const project = starterProject();
  const [, walk] = lessonSteps('island', project);
  const { stacks, check } = exercise(project, walk);
  const loop = next(stacks[0]);
  const drive = body(loop);
  drive.inputs.SPEED.shadow.fields.NUM = '6.5';
  drive.id = 'workspace-id';
  assert.ok(check().ok);
  delete loop.inputs.SUBSTACK;
  stacks.push(drive);
  assert.match(check().message, /Mouvement.*creux.*répéter/);
  stacks[0].next = { block: drive };
  drive.next = { block: loop };
  assert.equal(check().ok, false);
  loop.inputs.SUBSTACK = { block: { type: 'looks_hide', next: { block: { ...drive, next: undefined } } } };
  assert.ok(check().ok);
});

test('keys, type menus and boolean inputs must match, even in a nested loop', () => {
  const project = starterProject();
  const [jump, , contact] = lessonSteps('island', project);
  const candidate = structuredClone(jump.stacks[0]);
  candidate.fields.KEY_OPTION = 'p';
  assert.equal(containsStack(candidate, jump.stacks[0]), false);
  const { stacks, check } = exercise(project, contact);
  const branch = next(body(next(stacks[0])));
  branch.inputs.CONDITION.block.fields.KIND = 'coin';
  assert.match(check().message, /cristal/);
  delete branch.inputs.CONDITION;
  assert.match(check().message, /Capteurs.*condition/);
});

test('active reporters take precedence over shadows and a comparison with zero is significant', () => {
  const project = starterProject();
  const step = lessonSteps('island', project).at(-1);
  const { stacks, check } = exercise(project, step);
  const inner = next(body(next(body(next(stacks[0])))));
  const compare = inner.inputs.CONDITION.block;
  compare.inputs.OPERAND2 = { block: { type: 'text', fields: { TEXT: '0' } } };
  assert.ok(check().ok);
  compare.inputs.OPERAND2.block.fields.TEXT = '1';
  assert.match(check().message, /0.*droite/);
  compare.inputs.OPERAND2.block.fields.TEXT = '0';
  delete compare.inputs.OPERAND1.block;
  assert.match(check().message, /nombre de cristaux/);
});

test('a score block snapped below the condition explains how to nest it', () => {
  const project = adventureProject(asset);
  const { stacks, check } = exercise(project, lessonSteps('adventure', project)[5]);
  const conditional = body(next(stacks[0]));
  conditional.next = body(conditional).next;
  delete body(conditional).next;
  assert.match(check().message, /sous « cacher ».*intérieur.*si .* alors/);
});

test('lane spacing is checked against the actual track', () => {
  const project = runProject(asset);
  const { stacks, check } = exercise(project, lessonSteps('run', project)[1]);
  next(stacks[0]).inputs.width.shadow.fields.NUM = 2;
  assert.match(check().message, /3 après « espacées de »/);
});

test('a real object reporter cannot be replaced by its fallback menu', () => {
  const project = adventureProject(asset);
  const step = lessonSteps('adventure', project)[5];
  const { stacks, check } = exercise(project, step);
  const conditional = body(next(stacks[0]));
  const score = next(body(conditional));
  body(conditional).next.block = studioBlock('addScore', { value: 1 });
  assert.ok(check().ok);
  score.inputs.VALUE.shadow.fields.NUM = 2;
  body(conditional).next.block = score;
  assert.equal(check().ok, false);
  score.inputs.VALUE.shadow.fields.NUM = 1;
  delete conditional.inputs.CONDITION.block.inputs.target.block;
  assert.match(check().message, /joueur/);
});

test('a player animation menu identifies the expected clip and a boolean menu checks looping', () => {
  const project = adventureProject(asset);
  const step = lessonSteps('s-animation', project)[0];
  const { stacks, check } = exercise(project, step);
  const play = next(stacks[0]);
  play.inputs.index.shadow.fields.value = '2';
  assert.match(check().message, /Idle/);
  play.inputs.index.shadow.fields.value = '1';
  play.inputs.loop.shadow.fields.value = 'false';
  assert.match(check().message, /vrai/);
});

test('only the correct multi-output port is accepted, with the first output used by default', () => {
  const project = raceProject();
  const step = lessonSteps('s-kart', project).at(-1);
  const { stacks, check } = exercise(project, step);
  const bar = next(next(stacks[0]));
  bar.inputs.label.shadow.fields.TEXT = 'Énergie';
  delete bar.inputs.value.block.fields;
  assert.ok(check().ok);
  bar.inputs.value.block.fields = { output: 'speed' };
  assert.match(check().message, /Charge/);
});

test('ordered gate sequences reject swapped or inserted gates and explain the expected target', () => {
  const project = raceProject();
  const step = lessonSteps('race', project)[9];
  const { stacks, check } = exercise(project, step);
  const first = next(next(stacks[0]));
  const second = next(first);
  const name = project.objects.find((o) => o.id === second.inputs.target.shadow.fields.value).name;
  first.next.block = { ...next(second), next: { block: second } };
  assert.equal(check().ok, false);
  assert.ok(check().message.includes(name));
  first.next.block = { type: 'looks_hide', next: { block: second } };
  assert.ok(check().ok);
  delete second.next;
  assert.equal(check().ok, false);
});

test('different hats are distinct and only ordered missions care about their order', () => {
  const project = runProject(asset);
  const step = lessonSteps('run', project)[11];
  const { stacks, check } = exercise(project, step);
  stacks.reverse();
  assert.ok(check().ok);
  assert.equal(checkStep({ ...step, ordered: true }, project).ok, false);
  assert.equal(checkStep({ ...step, stacks: [step.stacks[0], step.stacks[0]] }, project).ok, false);
  const gauge = next(next(next(stacks[0])));
  gauge.inputs.value.block.inputs.name.shadow.fields.TEXT = 'points';
  assert.match(check().message, /vies/);
});

test('patrol direction matters but its exact speed is adjustable', () => {
  const project = paintProject(asset);
  const step = lessonSteps('paint', project).find((s) => s.copyFrom);
  const { stacks, check } = exercise(project, step);
  const patrol = next(stacks[1]);
  patrol.inputs.speed.shadow.fields.NUM = 4;
  patrol.inputs.turn.shadow.fields.NUM = -20;
  assert.ok(check().ok);
  patrol.inputs.turn.shadow.fields.NUM = 20;
  assert.equal(check().ok, false);
});

test('both key reporters work and the victory and defeat branches are not interchangeable', () => {
  const project = paintProject(asset);
  const steps = lessonSteps('paint', project);
  const f = exercise(project, steps[6]);
  const input = next(f.stacks[0]).inputs.CONDITION;
  input.block = {
    type: 'sensing_keypressed',
    inputs: { KEY_OPTION: { shadow: { type: 'sensing_keyoptions', fields: { KEY_OPTION: 'f' } } } },
  };
  assert.ok(f.check().ok);
  input.block.inputs.KEY_OPTION.shadow.fields.KEY_OPTION = 'space';
  assert.equal(f.check().ok, false);
  const { stacks, check } = exercise(project, steps.at(-1));
  const branch = next(stacks[0]);
  branch.inputs.SUBSTACK.block = studioBlock('win');
  branch.inputs.SUBSTACK2.block = studioBlock('lose');
  assert.ok(check().ok);
  branch.inputs.SUBSTACK2.block = studioBlock('win');
  assert.equal(check().ok, false);
  delete branch.inputs.SUBSTACK2;
  assert.match(check().message, /sinon/);
});

test('score aliases and game outcomes are equivalent in both directions', () => {
  for (const [a, b] of [
    [{ type: 'game_score' }, studioBlock('score')],
    [{ type: 'game_end', fields: { RESULT: 'win' } }, studioBlock('win')],
    [{ type: 'game_end', fields: { RESULT: 'lose' } }, studioBlock('lose')],
  ]) {
    assert.ok(containsStack(a, b));
    assert.ok(containsStack(b, a));
  }
});

test('a new key binding preserves the commands already assigned to other keys', () => {
  const project = starterProject();
  const key = (key) => ({ type: 'event_whenkeypressed', fields: { KEY_OPTION: key } });
  const actor = project.objects[0];
  actor.script = programs([key('p')]);
  const step = { actor: actor.id, stacks: [key('r')] };
  const result = checkStep(step, project);
  assert.match(result.message, /nouvelle pile.*Choisis « R ».*Garde les autres commandes/);
  actor.script.blocks.blocks.push(key('r'));
  assert.ok(checkStep(step, project).ok);
});

test('wrong menu feedback identifies the visible block before naming the expected option', () => {
  const project = starterProject();
  const actor = project.objects[0];
  actor.script = programs([studioBlock('soundEffect', { effect: 'coin' })]);
  const step = { actor: actor.id, stacks: [studioBlock('soundEffect', { effect: 'jump' })] };
  assert.match(checkStep(step, project).message, /jouer le son Pièce.*choisis « Saut »/);
});
