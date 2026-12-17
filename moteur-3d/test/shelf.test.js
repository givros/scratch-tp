import test from 'node:test';
import assert from 'node:assert/strict';
import { courses, guidedProject, lessonCount } from '../src/lessons/courses.js';
import { achievements, pathway } from '../src/learning-path.js';
import { readProject } from '../src/project.js';
import { describeProject, progressText } from '../src/shelf.js';

test('the learning path assigns one skill and one level to every course', () => {
  assert.deepEqual(pathway.map((s) => s.id).sort(), Object.keys(courses).sort());
  assert.deepEqual([...new Set(pathway.map((s) => s.level))], [1, 2, 3]);
  assert.ok(pathway.every((s) => s.skill.trim().length && s.label));
});

test('same-title games stay separate, renames keep the same record, covers and model references', () => {
  const project = guidedProject('s-player');
  project.assets = [{ id: 'b'.repeat(64), name: 'Nova', bytes: 42 }];
  const a = describeProject(project),
    b = describeProject(project);
  assert.notEqual(a.id, b.id);
  a.preview = 'data:image/webp';
  project.title = 'Une nouvelle piste';
  const edited = describeProject(project, a);
  assert.equal(edited.id, a.id);
  assert.equal(edited.preview, a.preview);
  assert.deepEqual(edited.models, [project.assets[0].id]);
  assert.equal(readProject(edited.raw).title, project.title);
  assert.notEqual(readProject(b.raw).title, project.title);
  assert.equal(achievements([edited, b]).size, 0);
});

test('completion survives replaying a step and leaving the tutorial without double counting duplicates', () => {
  const completed = [];
  for (const { id } of pathway) {
    const project = guidedProject(id);
    const total = lessonCount(project);
    project.tutorial.completed = total - 1;
    project.tutorial.index = total - 1;
    const pending = describeProject(project);
    assert.equal(progressText(pending.progress), 'Étape ' + total + ' sur ' + total);
    assert.equal(pending.earned, undefined);
    Object.assign(project.tutorial, { index: total, completed: total, challenges: 1, challenge: 2 });
    const copy = describeProject(project);
    const reopened = readProject(copy.raw);
    assert.deepEqual(reopened.tutorial, project.tutorial);
    reopened.tutorial.index = 3;
    reopened.tutorial.challenges = 3;
    const best = describeProject(reopened);
    assert.equal(best.earned.challenges, 3);
    delete reopened.tutorial;
    const free = describeProject(reopened, best);
    assert.equal(progressText(free.progress), 'Création libre');
    completed.push(copy, free);
  }
  const done = achievements(completed);
  assert.equal(done.size, pathway.length);
  assert.equal(
    [...done.values()].reduce((sum, item) => sum + item.challenges, 0),
    54,
  );
});

test('importing a malformed challenge number never unlocks another task', () => {
  const project = guidedProject('escape');
  for (const value of [-1, 0.5, '2', 4, 99]) {
    const restored = readProject(
      JSON.stringify({ ...project, tutorial: { ...project.tutorial, challenges: value, challenge: value } }),
    );
    assert.equal(restored.tutorial.challenge, undefined);
    assert.equal(restored.tutorial.challenges, undefined);
  }
});
