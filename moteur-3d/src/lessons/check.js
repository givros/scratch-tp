import { gameBlocks } from '../blocks.js';
import { studioBlocks } from '../studio-blocks.js';
import { NODES } from '../nodes.js';

const definitions = new Map([...gameBlocks, ...studioBlocks].map((d) => [d.type, d]));
const active = (input) => input?.block ?? input?.shadow;
const next = (block) => block?.next?.block;
const isBody = (slot) => slot === 'SUBSTACK' || slot === 'SUBSTACK2';

function canonical(block) {
  switch (block?.type) {
    case 'studio_win':
    case 'studio_lose':
      return { type: 'game_end', fields: { RESULT: block.type.slice(7) } };
    case 'studio_score':
      return { type: 'game_score' };
    case 'studio_addScore':
    case 'studio_setScore':
      return {
        type: block.type === 'studio_addScore' ? 'game_scoreadd' : 'game_scoreset',
        inputs: { VALUE: block.inputs?.value },
      };
    case 'sensing_keypressed':
      return { type: 'studio_held', fields: { key: active(block.inputs?.KEY_OPTION)?.fields?.KEY_OPTION } };
    default:
      return block;
  }
}

function field(block, name) {
  const value = block.fields?.[name];
  if (name !== 'output' || value != null) return value;
  return definitions.get(block.type)?.args0.find((arg) => arg.name === name)?.options[0][1];
}

const exactNumbers = new Set([
  'game_scoreadd.VALUE',
  'game_scoreset.VALUE',
  'game_setsize.SIZE',
  'studio_thirdPerson.pitch',
  'studio_thirdPerson.height',
  'studio_thirdPerson.distance',
  'studio_setNumber.value',
  'studio_increment.delta',
  'studio_collect.points',
  'studio_displayBar.max',
  'studio_startRace.laps',
  'studio_startClock.seconds',
  'studio_raceLanes.count',
  'studio_raceLanes.width',
  'studio_spin.speed',
  'studio_setAnimationSpeed.speed',
  'studio_atMost.b',
  'studio_timer.seconds',
  'studio_toward.speed',
  'studio_wave.min',
  'studio_wave.max',
  'studio_wave.seconds',
  'studio_vector.z',
  'game_goto.Z',
  'studio_cameraAngle.pitch',
]);
const numeric = (block) => /^math_(number|integer|whole_number|positive_number|angle)$/.test(block?.type);
const literal = (block) =>
  numeric(block) ? block.fields?.NUM : block?.type === 'text' ? block.fields?.TEXT : undefined;

function compatibleLiteral(candidate, expected, parent, slot) {
  const value = literal(candidate);
  if (value == null) return false;
  const target = literal(expected);
  if (!numeric(expected)) {
    if (slot === 'label' || slot === 'tint') return true;
    if (slot === 'color') return String(value).toLowerCase() === target.toLowerCase();
    return String(value) === String(target);
  }
  // Scratch may serialize a comparison operand as a text shadow.
  if (!String(value).trim() || !Number.isFinite(Number(value))) return false;
  if (parent?.type.startsWith('operator_') || exactNumbers.has(parent?.type + '.' + slot)) {
    return Number(value) === Number(target);
  }
  // Speed and timing are adjustable. Direction still matters for the two patrols.
  return Math.sign(Number(value)) === Math.sign(Number(target));
}

function compareBlock(actual, expected, ordered, context) {
  const want = canonical(expected);
  const got = canonical(actual);
  const miss = { ...context, expected: want, matched: 0 };
  if (literal(want) != null) {
    return compatibleLiteral(got, want, context.parent, context.slot) ? { matched: 1 } : miss;
  }
  if (got?.type !== want.type) return miss;
  let matched = 1;
  for (const [name, value] of Object.entries(want.fields ?? {})) {
    if (String(field(got, name)) !== String(value)) return { ...miss, actual: got, field: name, matched };
    matched++;
  }
  for (const [slot, connection] of Object.entries(want.inputs ?? {})) {
    const child = active(connection);
    if (!child) continue;
    const input = active(got.inputs?.[slot]);
    const result = compareChain(input, child, ordered, want, slot);
    matched += result.matched;
    if (result.expected) return { ...result, matched, after: result.after ?? context.previous };
  }
  return { matched };
}

// The hat and each reporter must match their socket. Only actions can be
// skipped, and never across the boundary of a loop or conditional branch.
function compareChain(candidate, expected, ordered, parent, slot) {
  let matched = 0;
  let previous;
  for (let wanted = expected; wanted; wanted = next(wanted)) {
    const context = { parent, slot, previous };
    let best;
    do {
      const result = compareBlock(candidate, wanted, ordered, context);
      if (!result.expected) {
        best = result;
        break;
      }
      if (!best || result.matched > best.matched) best = result;
      if (!previous && !isBody(slot)) break;
      // A wrong gate in the route changes which crossing counts, even if
      // the expected gate also occurs farther down the chain.
      if (ordered && wanted.type === 'studio_addGate' && candidate?.type === wanted.type) break;
      candidate = next(candidate);
    } while (candidate);
    matched += best.matched;
    if (best.expected) return { ...best, matched };
    previous = wanted;
    candidate = next(candidate);
  }
  return { matched };
}

export function containsStack(candidate, expected) {
  return !!expected?.type && !compareChain(candidate, expected, false).expected;
}

const native = {
  studio_send: ['Événements', 'envoyer le signal'],
  event_whenflagclicked: ['Événements', 'quand le drapeau vert est cliqué'],
  event_whenkeypressed: ['Événements', 'quand la touche … est pressée'],
  control_forever: ['Contrôle', 'répéter indéfiniment'],
  control_if: ['Contrôle', 'si … alors'],
  control_if_else: ['Contrôle', 'si … alors … sinon'],
  control_wait: ['Contrôle', 'attendre … secondes'],
  looks_hide: ['Apparence', 'cacher'],
  operator_equals: ['Opérateurs', '='],
  operator_gt: ['Opérateurs', '>'],
  operator_lt: ['Opérateurs', '<'],
};
const categories = {
  'Mouvement 3D': 'Mouvement',
  Entrées: 'Capteurs',
  Calculs: 'Opérateurs',
  Logique: 'Opérateurs',
  colours_data: 'Jeu',
  colours_motion: 'Mouvement',
  colours_sensing: 'Capteurs',
  colours_looks: 'Apparence',
};
function category({ type }) {
  const key = NODES[type.slice(7)]?.category ?? definitions.get(type)?.extensions?.[0];
  return native[type]?.[0] ?? categories[key] ?? key;
}

function option(block, name) {
  if (name === 'KEY_OPTION') return option({ type: 'studio_held', fields: { key: block.fields?.[name] } }, 'key');
  const arg = definitions.get(block.type)?.args0?.find((a) => a.name === name);
  return arg?.options?.find(([, id]) => id === field(block, name))?.[0] ?? field(block, name) ?? '…';
}

function label(block) {
  const { type } = block;
  if (type === 'event_whenkeypressed') return 'quand la touche ' + option(block, 'KEY_OPTION') + ' est pressée';
  if (type === 'studio_raceScroll') return 'faire défiler les objets ' + option(block, 'kind');
  if (type === 'studio_displayText' || type === 'studio_displayValue') {
    const row = type === 'studio_displayText' ? 'texte' : 'valeur';
    return 'afficher en ' + option(block, 'slot') + ' … / ' + row + ' …';
  }
  if (native[type]) return native[type][1];
  const def = definitions.get(type);
  if (!def) return 'bloc';
  return def.message0
    .split('\n')[0]
    .replace(/%(\d+)/g, (_, i) => {
      const arg = def.args0[i - 1];
      return arg.type === 'field_dropdown' ? option(block, arg.name) : '…';
    })
    .replace('%%', '%');
}

function feedback({ expected, actual, field, parent, previous, after, slot }, actor, project) {
  const gateName = (block) => {
    const id = active(block?.inputs?.target)?.fields?.value;
    return project.objects.find((o) => o.id === id)?.name;
  };
  if (expected.type === 'studio_addGate' && previous && gateName(expected)) {
    return (
      'Dans Course, ajoute le portique « ' +
      gateName(expected) +
      ' » après « ' +
      (gateName(previous) ?? label(previous)) +
      ' ».'
    );
  }
  const value = expected.fields?.value;
  if (parent && expected.type === 'studio_objectMenu') {
    const name = value === 'self' ? 'moi-même' : project.objects.find((o) => o.id === value)?.name;
    if (parent.type === 'studio_addGate' && name && after) {
      return (
        'Dans « ajouter le portique », choisis « ' +
        name +
        ' » juste après « ' +
        (gateName(after) ?? label(after)) +
        ' ».'
      );
    }
    return 'Choisis « ' + (name ?? 'moi-même') + ' » dans « ' + label(parent) + ' ».';
  }
  if (parent && expected.type === 'studio_clipMenu') {
    const clip = actor.clips?.[Number(value) - 1]?.name ?? 'aucune';
    const action = { idle: 'repos', walk: 'marche', run: 'course', jump: 'saut' }[slot];
    return (
      'Dans « ' + label(parent) + ' », choisis « ' + clip + ' »' + (action ? ' pour « ' + action + ' »' : '') + '.'
    );
  }
  if (parent && expected.type === 'studio_booleanMenu') {
    return 'Dans « ' + label(parent) + ' », choisis « ' + option(expected, 'value') + ' ».';
  }
  if (parent && literal(expected) != null) {
    if (parent.type === 'studio_thirdPerson') {
      const field = { distance: 'distance', height: 'hauteur', pitch: 'angle' }[slot];
      return 'Dans « caméra derrière le joueur », écris ' + literal(expected) + ' dans la case « ' + field + ' ».';
    }
    if (parent.type === 'studio_raceLanes' && slot === 'width') {
      return (
        'Dans « changer de voie », mets ' +
        literal(expected) +
        ' après « espacées de » pour aligner les voies sur la piste.'
      );
    }
    if (parent.type === 'studio_roam' && slot === 'turn') {
      return (
        'Dans « patrouiller », garde la vitesse positive et mets « ' + literal(expected) + ' » sur la ligne « virage ».'
      );
    }
    const side = ['OPERAND2', 'b'].includes(slot) ? ' à droite' : '';
    return 'Dans « ' + label(parent) + ' », saisis « ' + literal(expected) + ' »' + side + '.';
  }
  const name = label(expected);
  if (!parent && expected.type === 'event_whenkeypressed') {
    const key = option(expected, 'KEY_OPTION');
    const choose = expected.fields.KEY_OPTION === 'space' ? '' : ' Choisis « ' + key + ' » dans son menu.';
    return (
      'Dans Événements, prends « quand la touche espace est pressée ». Commence une nouvelle pile sur la grille de « ' +
      actor.name + ' ».' + choose + (field ? ' Garde les autres commandes.' : '')
    );
  }
  if (field) return 'Dans « ' + label(actual) + ' », choisis « ' + option(expected, field) + ' » dans le menu.';
  const group = category(expected);
  const where = group ? 'Dans ' + group + ', ' : '';
  if (previous) {
    const join = where + 'accroche « ' + name + ' » sous « ' + label(previous) + ' »';
    if (!isBody(slot)) return join + '.';
    const part = slot === 'SUBSTACK2' ? 'dans la partie « sinon »' : 'à l’intérieur de « ' + label(parent) + ' »';
    return join + ', ' + part + '. Le bloc orange doit entourer les deux actions.';
  }
  if (!parent) return where + 'prends « ' + name + ' » et pose-le sur une zone vide de la grille de « ' + actor.name + ' ».';
  const place =
    slot === 'SUBSTACK2'
      ? 'la partie « sinon » de'
      : isBody(slot)
        ? 'le creux de'
        : slot === 'CONDITION'
          ? 'la condition de'
          : slot === 'OPERAND1'
            ? 'la case de gauche de'
            : slot === 'OPERAND2'
              ? 'la case de droite de'
              : 'la case de';
  return where + 'glisse « ' + name + ' » dans ' + place + ' « ' + label(parent) + ' ».';
}

export function checkStep(step, project) {
  const fail = (message) => ({ ok: false, message });
  if (step.check && !step.check(project)) {
    const message = typeof step.missing === 'function' ? step.missing(project) : step.missing;
    return fail(message || 'Vérifie les consignes de cette étape.');
  }
  const actor = project.objects.find((o) => (step.actor === '@robot' ? o.kind === 'robot' : o.id === step.actor));
  if (!actor && (step.actor || step.stacks?.length))
    return fail(
      step.actor === '@robot'
        ? 'Dans Objets, ajoute un robot sur la carte.'
        : 'L’objet de cette étape manque dans la scène.',
    );
  const candidates = actor?.script?.blocks?.blocks ?? [];
  const assigned = new Map();
  let start = 0;
  // Two hats can start alike. If a shorter example claimed the only match
  // for a longer one, try moving the shorter example to a different stack.
  function assign(expected, seen) {
    let best;
    for (let i = start; i < candidates.length; i++) {
      if (seen.has(i)) continue;
      const result = compareChain(candidates[i], expected, step.ordered);
      if (!result.expected) {
        seen.add(i);
        if (assigned.has(i) && assign(assigned.get(i), seen)) continue;
        assigned.set(i, expected);
        if (step.ordered) start = i + 1;
        return null;
      }
      if (!best || result.matched > best.matched) best = result;
    }
    return best ?? { expected };
  }
  for (const expected of step.stacks ?? []) {
    const problem = assign(expected, new Set());
    if (problem) return fail(feedback(problem, actor, project));
  }
  return { ok: true, message: step.stacks?.length ? 'Les blocs sont en place.' : 'La scène est prête.' };
}
