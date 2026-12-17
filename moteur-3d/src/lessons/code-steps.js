// Each example is one complete stack, up to the connection being taught.
// Reuse its prefix without modifying the model shown at an earlier step.
export function stack(...parts) {
  return parts.reduceRight((next, part) => (next ? { ...part, next: { block: next } } : part), null);
}

export function condition(test, ...actions) {
  const inputs = {};
  if (test) inputs.CONDITION = { block: test };
  if (actions.length) inputs.SUBSTACK = { block: stack(...actions) };
  return { type: 'control_if', inputs };
}

export function lesson(actor, blocks, focus, content) {
  return {
    actor: actor.id,
    stacks: Array.isArray(blocks) ? blocks : [blocks],
    focus: focus.map((type) => (/^(control|operator|game|event)_/.test(type) ? type : 'studio_' + type)),
    editOnly: !content.observe,
    ...(content.observe ? { waiting: content.test } : {}),
    ...content,
  };
}

export function question(actor, title, why, prompt, options, answer, explanation, hint) {
  return lesson(actor, [], [], {
    title,
    why,
    actions: [prompt],
    quiz: { options, answer, explanation },
    test: 'Choisis la réponse qui correspond au programme.',
    hint,
  });
}
