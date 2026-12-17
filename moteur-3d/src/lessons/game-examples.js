import { guidedProject, lessonSteps } from './courses.js';
import { applySetup } from './quick-setup.js';
import { containsStack } from './check.js';

// Allow room for the nested actions inside each arm of a Scratch control.
function stackHeight(stack) {
  let height = 0;
  for (let block = stack; block; block = block.next?.block) {
    const { SUBSTACK, SUBSTACK2 } = block.inputs ?? {};
    height += SUBSTACK ? 90 + stackHeight(SUBSTACK.block) : 78;
    if (SUBSTACK2) height += 40 + stackHeight(SUBSTACK2.block);
  }
  return height;
}

// In free creation, reuse the final state of each stack taught in the guide.
// Rebuilding the scene first gives every dropdown the right local object ID.
export async function gameExample(id) {
  const project = guidedProject(id);
  for (let i = 0; i < 3; i++) await applySetup(project, i);
  for (const step of lessonSteps(id, project)) {
    if (!step.stacks.length) continue;
    const actor = project.objects.find((o) => o.id === step.actor);
    actor.script.blocks ??= { languageVersion: 0, blocks: [] };
    const stacks = actor.script.blocks.blocks;
    for (const next of step.stacks) {
      const index = stacks.findIndex((previous) => containsStack(next, previous));
      if (index >= 0) stacks[index] = next;
      else if (!stacks.some((previous) => containsStack(previous, next))) stacks.push(next);
    }
  }
  for (const actor of project.objects) {
    let y = 28;
    for (const stack of actor.script.blocks?.blocks ?? []) {
      stack.x = 24;
      stack.y = y;
      y += 48 + stackHeight(stack);
    }
  }
  // Keep the objects to edit beside the selected player in the object list.
  // Stable sorting preserves the execution order of all programmed actors.
  const scripted = (o) => Number(!!o.script.blocks?.blocks?.length);
  project.objects.sort((a, b) => scripted(a) - scripted(b));
  delete project.tutorial;
  return project;
}
