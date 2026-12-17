// The interpreter pauses after a command or after evaluating a decision.
// Keep the operands actually read, including short-circuiting and random
// values. Re-evaluating the reporter in the debugger could change the game.
export function createStepper(target) {
  let inputs = new WeakMap();
  return {
    target,
    current: null,
    paused: false,
    read(block, value) {
      inputs.set(block, value);
    },
    hit(actor, block, detail) {
      this.current = { actor, block, inputs, ...detail };
      inputs = new WeakMap();
      this.paused = true;
    },
  };
}

export function displayValue(value) {
  if (value == null) return 'aucun';
  if (typeof value === 'boolean') return value ? 'vrai' : 'faux';
  if (typeof value === 'number') return String(Number(value.toFixed(5))).replace('.', ',');
  if (typeof value === 'object') return value.name ?? [value.x, value.y, value.z].map(displayValue).join(' · ');
  return value === '' ? '« »' : String(value);
}

const operand = (block, name) => block.inputs?.[name]?.block ?? block.inputs?.[name]?.shadow;
const signs = {
  operator_equals: '=',
  operator_gt: '>',
  operator_lt: '<',
  operator_or: 'ou',
  operator_and: 'et',
  studio_equal: '=',
  studio_greater: '>',
  studio_less: '<',
  studio_atMost: '≤',
  studio_atLeast: '≥',
  studio_or: 'ou',
  studio_and: 'et',
  studio_sameObject: '=',
  studio_sameText: '=',
};

function explainTest({ block, inputs }, label) {
  const predicate = operand(block, 'CONDITION');
  if (!predicate) return 'Le losange de la condition est vide.';
  const result = (child) => {
    if (!child) return '0';
    if (!inputs.has(child)) return '(non évalué)';
    const value = inputs.get(child);
    // Keep comparisons between two close numbers intelligible.
    return typeof value === 'number' ? String(value).replace('.', ',') : displayValue(value);
  };
  if (signs[predicate.type]) {
    const native = predicate.type.startsWith('operator_');
    const left = result(operand(predicate, native ? 'OPERAND1' : 'a'));
    const right = result(operand(predicate, native ? 'OPERAND2' : 'b'));
    return [left, signs[predicate.type], right].join(' ');
  }
  if (predicate.type === 'operator_not' || predicate.type === 'studio_not') {
    const key = predicate.type === 'operator_not' ? 'OPERAND' : 'test';
    return 'non (' + result(operand(predicate, key)) + ')';
  }
  if (predicate.type === 'studio_between') {
    const read = (key) => result(operand(predicate, key));
    return read('value') + ' entre ' + read('min') + ' et ' + read('max') + ' ?';
  }
  return label(predicate);
}

// Narrate what just happened rather than promising the next block was run.
export function explainStep(step, label) {
  const { block, truth, iteration, count, delay } = step;
  if (truth != null) {
    let branch;
    if (block.type === 'control_repeat_until') branch = truth ? 'La boucle s’arrête.' : 'La boucle continue.';
    else if (block.type === 'control_wait_until') branch = truth ? 'L’attente est finie.' : 'Cette pile attend.';
    else if (truth) branch = 'Le jeu exécute les blocs de la partie « alors ».';
    else branch = block.type === 'control_if_else' ? 'Le jeu exécute les blocs de la partie « sinon ».' : 'Le jeu ignore les blocs placés dans le « si ».';
    return [truth ? 'Vrai' : 'Faux', explainTest(step, label), branch].filter(Boolean).join(' · ');
  }
  if (iteration === 0) return 'La boucle ne se répète pas. Le programme continue après la boucle.';
  if (iteration) return 'Tour ' + iteration + (Number.isFinite(count) ? ' sur ' + count : '');
  if (delay) return 'Cette pile va attendre ' + displayValue(delay) + ' s.';
  if (block.type === 'event_whenflagclicked') return 'Drapeau vert · Cette pile démarre.';
  return label(block);
}

export function inspectValues(game, actor) {
  const result = new Map();
  const add = (key, name, value) => result.set(key, { name, value: displayValue(value) });
  add('score', 'Score', game.score);
  for (const [key, value] of game.variables) add(key, key.slice(key.indexOf(':') + 1), value);
  for (const [name, value] of actor.stats ?? []) add('stat:' + name, actor.name + ' · ' + name, value);
  for (const [name, items] of game.lists ?? []) add('list:' + name, 'Taille de ' + name, items.length);
  for (const axis of ['x', 'y', 'z']) add(axis, axis.toUpperCase(), Number(actor[axis].toFixed(2)));
  return result;
}
