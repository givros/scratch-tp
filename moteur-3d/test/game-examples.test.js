import test from 'node:test';
import assert from 'node:assert/strict';
import { gameCourses } from '../src/lessons/game-courses.js';
import { gameExample } from '../src/lessons/game-examples.js';
import { checkStep } from '../src/lessons/check.js';
import { readProject } from '../src/project.js';

for (const [id, course] of Object.entries(gameCourses)) {
  test(id + ' opens in free creation with every taught script intact after saving', async () => {
    const project = readProject(JSON.stringify(await gameExample(id)));
    assert.equal(project.tutorial, undefined);
    assert.equal(project.initialView, 'top');
    assert.equal(project.selected, project.objects.find((o) => o.player).id);
    const steps = course.build(project);
    assert.equal(steps.length, course.codeCount);
    for (const step of steps) {
      const result = checkStep(step, project);
      assert.ok(result.ok, step.title + ' / ' + result.message);
    }
  });
}
