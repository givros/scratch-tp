const FLOOR = -100;
const START = { x: -145, y: FLOOR };
const OBSTACLE_START = { x: 225, y: -102 };
const EXIT = -230;
const LIMIT = 5500;
const EXIT_SCRIPT = Symbol('exit this script');
const STOP_GAME = Symbol('stop all');
const UNREADABLE = Symbol('unreadable block');

const pass = message => ({ passed: true, message });
const retry = message => ({ passed: false, message });
const close = (a, b) => Math.abs(a - b) < 0.00001;
const field = (block, name) => block.fields?.[name]?.value;
const input = (target, block, name) => {
  const socket = block.inputs?.[name];
  return socket ? target.blocks.getBlock(socket.block ?? socket.shadow) : undefined;
};

function actors(vm) {
  const sprites = vm.runtime?.targets?.filter(target => !target.isStage && target.isOriginal) ?? [];
  const find = name => sprites.find(target => target.getName() === name) ?? sprites.find(target => (
    target.sprite?.costumes?.some(costume => costume.name === name)
  ));
  return { cube: find('Carré'), obstacle: find('Obstacle'), stage: vm.runtime.targets.find(target => target.isStage) };
}

function eventStacks(target, event) {
  return target.blocks.getScripts().map(id => target.blocks.getBlock(id)).filter(block => (
    event === 'flag' ? block?.opcode === 'event_whenflagclicked' :
      block?.opcode === 'event_whenkeypressed' && [event, 'any'].includes(field(block, 'KEY_OPTION'))
  ));
}

const variableId = block => block.fields?.VARIABLE?.id ?? field(block, 'VARIABLE');

function globalVariable(stage, names) {
  return Object.values(stage?.variables ?? {}).find(variable => (
    variable.type === '' && typeof variable.name === 'string' && names.includes(variable.name.trim().toLowerCase())
  ));
}

function variableEquals(trace, id, value) {
  const actual = trace.variables.get(id);
  return (typeof actual === 'number' || (typeof actual === 'string' && actual.trim() !== '')) && Number(actual) === value;
}

function scalar(raw) {
  if (typeof raw === 'boolean') return raw ? 1 : 0;
  const n = Number(String(raw ?? '').trim().replace('−', '-'));
  return Number.isFinite(n) ? n : 0;
}

function compare(a, b) {
  const n = item => typeof item === 'string' && !item.trim() ? NaN : Number(item);
  if (Number.isFinite(n(a)) && Number.isFinite(n(b))) return n(a) - n(b);
  const left = String(a).toLowerCase();
  const right = String(b).toLowerCase();
  return left === right ? 0 : left < right ? -1 : 1;
}

// Test the project's live block graph with bounded inputs and a local trace.
// No script is launched on the student's VM or reflected into their editor.
function traceProject(target, event, initial, facts = {}) {
  const state = { ...initial, direction: target.direction ?? 90 };
  const variables = new Map(Object.entries(facts.variables ?? {}));
  const moves = [];
  const waits = [];
  const speeches = [];
  const repetitions = [];
  const tests = [];
  let step = 0;
  let stepsUsed = 0;
  let stopped = false;
  let readable = true;

  function budget(depth) {
    if (++stepsUsed > LIMIT || depth >= 18) throw UNREADABLE;
  }

  function evaluate(block, depth = 0) {
    if (!block) return 0;
    budget(depth);
    const read = name => evaluate(input(target, block, name), depth + 1);
    switch (block.opcode) {
      case 'math_number': case 'math_positive_number': case 'math_whole_number':
      case 'math_integer': case 'math_angle': return scalar(field(block, 'NUM'));
      case 'text': return field(block, 'TEXT') ?? '';
      case 'data_variable': return variables.get(variableId(block)) ?? 0;
      case 'motion_xposition': return state.x;
      case 'motion_yposition': return state.y;
      case 'operator_add': return scalar(read('NUM1')) + scalar(read('NUM2'));
      case 'operator_subtract': return scalar(read('NUM1')) - scalar(read('NUM2'));
      case 'operator_multiply': return scalar(read('NUM1')) * scalar(read('NUM2'));
      case 'operator_divide': return scalar(read('NUM1')) / scalar(read('NUM2'));
      case 'operator_equals': return compare(read('OPERAND1'), read('OPERAND2')) === 0;
      case 'operator_lt': return compare(read('OPERAND1'), read('OPERAND2')) < 0;
      case 'operator_gt': return compare(read('OPERAND1'), read('OPERAND2')) > 0;
      case 'operator_not': return !read('OPERAND');
      case 'operator_and': return Boolean(read('OPERAND1') && read('OPERAND2'));
      case 'operator_or': return Boolean(read('OPERAND1') || read('OPERAND2'));
      case 'sensing_keypressed': {
        const key = input(target, block, 'KEY_OPTION');
        const chosen = key && field(key, 'KEY_OPTION');
        return event !== 'flag' && (chosen === 'any' || chosen === event);
      }
      case 'sensing_touchingobject': {
        const chosen = input(target, block, 'TOUCHINGOBJECTMENU');
        const name = chosen && field(chosen, 'TOUCHINGOBJECTMENU');
        if (name === '_edge_') return Math.abs(state.x) >= 224 || Math.abs(state.y) >= 164;
        return Boolean(name && name === facts.touchingName && facts.contact);
      }
      default: throw UNREADABLE;
    }
  }

  function move(x, y) {
    const from = { x: state.x, y: state.y };
    state.x = Math.min(243, Math.max(-243, x));
    state.y = Math.min(182, Math.max(-182, y));
    if (!Number.isFinite(state.x) || !Number.isFinite(state.y)) throw UNREADABLE;
    moves.push({ ...state, dx: state.x - from.x, dy: state.y - from.y, step });
  }

  function branch(block, depth, alternate = false) {
    const first = input(target, block, alternate ? 'SUBSTACK2' : 'SUBSTACK');
    run(first?.id, depth + 1);
  }

  function condition(block) {
    const reporter = input(target, block, 'CONDITION');
    const result = Boolean(evaluate(reporter));
    tests.push({ result, x: state.x, y: state.y, step });
    return result;
  }

  function run(id, depth = 0) {
    for (let current = id; current;) {
      budget(depth);
      const block = target.blocks.getBlock(current);
      if (!block) throw UNREADABLE;
      current = block.next;
      step += 1;
      const read = name => evaluate(input(target, block, name));
      const num = name => scalar(read(name));
      switch (block.opcode) {
        case 'motion_gotoxy': case 'motion_glidesecstoxy': move(num('X'), num('Y')); break;
        case 'motion_changexby': move(state.x + num('DX'), state.y); break;
        case 'motion_changeyby': move(state.x, state.y + num('DY')); break;
        case 'motion_setx': move(num('X'), state.y); break;
        case 'motion_sety': move(state.x, num('Y')); break;
        case 'motion_pointindirection': state.direction = num('DIRECTION'); break;
        case 'motion_movesteps': {
          const radians = state.direction * Math.PI / 180;
          move(state.x + num('STEPS') * Math.sin(radians), state.y + num('STEPS') * Math.cos(radians));
          break;
        }
        case 'control_wait': waits.push({ ...state, seconds: Math.max(0, num('DURATION')), step }); break;
        case 'data_setvariableto': variables.set(variableId(block), read('VALUE')); break;
        case 'data_changevariableby': {
          const id = variableId(block);
          variables.set(id, scalar(variables.get(id)) + num('VALUE'));
          break;
        }
        case 'control_repeat': {
          const start = moves.length;
          const count = Math.max(0, Math.round(num('TIMES')));
          for (let i = 0; i < count; i += 1) {
            budget(depth);
            branch(block, depth);
          }
          repetitions.push({ start, end: moves.length, count });
          break;
        }
        case 'control_if': case 'control_if_else':
          if (condition(block)) branch(block, depth);
          else if (block.opcode === 'control_if_else') branch(block, depth, true);
          break;
        case 'control_repeat_until':
          while (!condition(block)) {
            budget(depth);
            branch(block, depth);
          }
          break;
        case 'control_forever':
          // A whole turn suffices to inspect the supplied obstacle and collision loops.
          if (facts.loopVariables && depth === 0) {
            // Model a key press after the flag has initialized the project.
            for (const [id, value] of facts.loopVariables) variables.set(id, value);
          }
          branch(block, depth);
          throw EXIT_SCRIPT;
        case 'control_stop': {
          const mode = field(block, 'STOP_OPTION');
          if (mode === 'all') throw STOP_GAME;
          if (mode === 'this script') throw EXIT_SCRIPT;
          break;
        }
        case 'looks_say': case 'looks_sayforsecs': {
          const text = block.inputs?.MESSAGE ? String(read('MESSAGE')) : '';
          speeches.push({ text, seconds: block.opcode === 'looks_say' ? 0 : num('SECS') });
          break;
        }
        case 'looks_think': case 'looks_show': case 'looks_hide':
        case 'sound_play': case 'sound_playuntildone': break;
        default: throw UNREADABLE;
      }
    }
  }

  const hats = eventStacks(target, event);
  for (const hat of hats) {
    try { run(hat.next); }
    catch (signal) {
      if (signal === EXIT_SCRIPT) continue;
      if (signal !== STOP_GAME && signal !== UNREADABLE) throw signal;
      stopped = signal === STOP_GAME;
      readable = signal !== UNREADABLE;
      break;
    }
  }
  return { state, moves, waits, repetitions, tests, variables, speeches, stopped, readable, hats };
}

function launch({ cube }) {
  const flag = traceProject(cube, 'flag', START);
  const space = traceProject(cube, 'space', START);
  if (!flag.readable || !space.readable) return retry('Pour ce défi, relie le bloc qui monte le carré à un seul événement.');
  if (flag.moves.some(move => !close(move.y, FLOOR))) return retry('Le drapeau fait monter le carré. C’est la touche Espace qui doit le déclencher.');
  if (!space.hats.length || !space.moves.some(move => move.dy > 0)) return retry('Emboîte le bloc qui monte le carré sous « quand la touche espace est pressée ».');
  if (!close(space.state.y, -60)) return retry('Le carré doit monter de 40 pas à partir du sol. Vérifie la valeur du déplacement.');
  return pass('Espace fait monter le carré de 40 pas. Le drapeau ne déclenche pas la montée.');
}

function order({ cube }) {
  const result = traceProject(cube, 'flag', { x: -122, y: -54 });
  if (!result.hats.length) return retry('Le script doit démarrer au clic sur le drapeau vert.');
  if (!result.readable) return retry('Relie les trois blocs fournis au drapeau, dans l’ordre où ils doivent se lancer.');
  const placement = result.moves.find(move => close(move.y, FLOOR) && close(move.x, START.x));
  const rise = result.moves.find(move => placement && move.step > placement.step && close(move.y, -60) && close(move.x, START.x));
  if (!placement || !rise || !close(result.state.y, -60) || !close(result.state.x, START.x)) {
    return retry('Place d’abord le carré au départ, puis fais-le monter de 40 pas. Un retour au départ après la montée efface son déplacement.');
  }
  if (!result.waits.some(wait => wait.step > rise.step && close(wait.y, -60) && close(wait.seconds, 0.5))) {
    return retry('Le carré monte bien. Place l’attente de 0,5 seconde après la montée.');
  }
  return pass('Le carré se place au départ, monte de 40 pas puis marque la pause en haut.');
}

function jump({ cube }) {
  const result = traceProject(cube, 'flag', START);
  if (!result.hats.length) return retry('Garde les boucles de montée et de descente sous le drapeau vert.');
  if (!result.readable) return retry('Règle les deux boucles « répéter … fois » du programme de départ.');
  const repeatsBy = direction => result.repetitions.filter(({ start, end, count }) => {
    const moves = result.moves.slice(start, end).filter(move => !close(move.dy, 0));
    return count > 0 && moves.length === count && moves.every(move => close(move.dy, direction * 8));
  });
  const climbs = repeatsBy(1);
  const landings = repeatsBy(-1);
  if (!climbs.length || !landings.some(landing => climbs.some(climb => landing.start >= climb.end))) {
    return retry('Utilise une boucle qui ajoute 8 à y pour la montée, puis une boucle qui enlève 8 à y pour la descente.');
  }
  if (!result.moves.some(move => move.y >= -36)) return retry('Le saut est trop bas. Augmente le nombre de tours de la boucle de montée pour atteindre y = −36.');
  if (!close(result.state.y, FLOOR)) return retry('Le carré atteint le repère. Règle la descente pour le ramener au sol, à y = −100.');
  return pass('Le carré atteint le repère puis revient au sol grâce aux deux boucles.');
}

function oneJump({ cube }) {
  const ground = traceProject(cube, 'space', START);
  const air = [-99, -52].map(y => ({ y, trace: traceProject(cube, 'space', { ...START, y }) }));
  if (!ground.hats.length) return retry('Garde le test du saut sous « quand la touche espace est pressée ».');
  if (!ground.readable || air.some(({ trace }) => !trace.readable) || !ground.tests.length) return retry('Place le test dans un bloc « si » qui autorise ou bloque le saut.');
  if (!ground.moves.some(move => move.y > FLOOR)) return retry('Ton test bloque le carré au sol. À cet endroit, y vaut −100.');
  if (air.some(({ y, trace }) => trace.moves.some(move => !close(move.y, y)))) return retry('Le carré peut sauter en plein vol. Il doit rester à la même hauteur quand il est déjà en l’air.');
  if (!close(ground.state.y, FLOOR)) return retry('Le saut démarre au sol. Il faut aussi terminer en revenant à y = −100.');
  return pass('Au sol, Espace lance le saut. En l’air, le test empêche de sauter une deuxième fois.');
}

function scroll({ obstacle }) {
  const result = traceProject(obstacle, 'flag', OBSTACLE_START);
  if (!result.hats.length) return retry('Le défilement de l’obstacle doit démarrer au clic sur le drapeau vert.');
  const firstMotion = result.moves.find(move => !close(move.dx, 0));
  if (firstMotion?.dx > 0) return retry('L’obstacle part vers la droite. Choisis une valeur négative pour faire diminuer x.');
  const offscreen = result.moves.findIndex(move => move.x < EXIT);
  if (offscreen < 0) return retry('Fais reculer l’obstacle dans la boucle jusqu’à ce que sa position x soit inférieure à −230.');
  const stride = result.moves.slice(0, offscreen + 1).filter(move => !close(move.dx, 0));
  if (!stride.length || stride.some(move => move.dx < -8 || move.dx > -4)) return retry('Fais reculer l’obstacle de 4 à 8 pas à chaque tour, par exemple en ajoutant −6 à x.');
  const returned = result.moves.slice(offscreen + 1).find(move => close(move.x, OBSTACLE_START.x) && close(move.y, OBSTACLE_START.y));
  if (!returned) return retry('L’obstacle traverse bien la piste. Replace-le à droite, à x = 225 et y = −102, après la boucle.');
  return pass('L’obstacle traverse vers la gauche et revient à droite après être sorti.');
}

function debug({ cube, obstacle }) {
  const motion = traceProject(obstacle, 'flag', OBSTACLE_START);
  if (!motion.moves.some(move => move.dx < 0)) return retry('Pour tester la collision, l’obstacle doit encore se déplacer vers la gauche. Garde son script de défilement.');
  const touchingName = obstacle.getName();
  const contact = traceProject(cube, 'flag', START, { contact: true, touchingName });
  const clear = traceProject(cube, 'flag', START, { contact: false, touchingName });
  if (!contact.hats.length) return retry('Garde le test de collision du carré dans le programme lancé par le drapeau.');
  if (clear.stopped) return retry('Le jeu s’arrête alors que le carré ne touche rien. Remplace le test qui arrête la partie trop tôt.');
  if (!contact.stopped) return retry(`Utilise « touche ${touchingName} ? » pour que le contact déclenche « stop tout ».`);
  return pass('Le contact avec l’obstacle arrête la partie. Sans contact, elle continue.');
}

function countJumps({ cube, stage }) {
  const counter = globalVariable(stage, ['sauts', 'saut', 'nombre de sauts']);
  if (!counter) return retry('Crée la variable Sauts dans Variables et choisis « Pour tous les sprites ».');
  const { id } = counter;
  const variables = value => ({ variables: { [id]: value } });
  const flag = traceProject(cube, 'flag', { ...START, y: -52 }, variables(6));
  if (!flag.readable || !variableEquals(flag, id, 0) || !close(flag.state.y, FLOOR)) {
    return retry('Au drapeau vert, replace le carré au sol et remets Sauts à 0.');
  }
  const first = traceProject(cube, 'space', START, variables(0));
  const second = traceProject(cube, 'space', first.state, variables(1));
  const later = traceProject(cube, 'space', START, variables(7));
  if ([first, second, later].some(result => (
    !result.readable || !result.moves.some(move => move.y > FLOOR) || !close(result.state.y, FLOOR)
  ))) {
    return retry('Garde le saut sous Espace. Il doit partir du sol et s’y terminer.');
  }
  if (!variableEquals(first, id, 1) || !variableEquals(second, id, 2) || !variableEquals(later, id, 8)) {
    return retry('À chaque saut autorisé, augmente Sauts de 1. Le compteur doit passer de 0 à 1, puis de 1 à 2.');
  }
  const canRepeatInAir = [-99, -52].some(y => {
    const result = traceProject(cube, 'space', { ...START, y }, variables(2));
    return !result.readable || !variableEquals(result, id, 2) || result.moves.some(move => !close(move.y, y));
  });
  if (canRepeatInAir) {
    return retry('Place l’ajout de 1 à l’intérieur du « si » du saut. Pendant un saut, Espace doit laisser le compteur intact.');
  }
  return pass('Le drapeau remet Sauts à 0. Chaque saut fait avancer le compteur d’une unité.');
}

function secondKey({ cube }) {
  const flag = traceProject(cube, 'flag', { ...START, y: -52 });
  if (!flag.readable || !close(flag.state.y, FLOOR)) return retry('Garde le retour au point de départ sous le drapeau vert.');
  const space = traceProject(cube, 'space', START);
  const up = traceProject(cube, 'up arrow', START);
  const otherKeys = ['a', '1', 'down arrow', 'left arrow', 'right arrow'];
  if (otherKeys.some(key => traceProject(cube, key, START).moves.some(move => !close(move.dy, 0)))) {
    return retry('Règle les événements sur Espace et Flèche haut pour éviter que les autres touches fassent monter le carré.');
  }
  const raises = result => result.readable && close(result.state.y, FLOOR + 40) && result.moves.some(move => move.dy > 0);
  if (!raises(space)) return retry('Garde le programme qui fait monter le carré de 40 pas avec Espace.');
  if (!raises(up)) return retry('Ajoute un programme qui fait monter le carré de 40 pas quand tu appuies sur Flèche haut.');
  return pass('Espace et Flèche haut font tous les deux monter le carré de 40 pas.');
}

function addMessage(characters) {
  const collision = debug(characters);
  if (!collision.passed) return collision;
  const { cube, obstacle } = characters;
  const touchingName = obstacle.getName();
  const clear = traceProject(cube, 'flag', START, { contact: false, touchingName });
  const contact = traceProject(cube, 'flag', START, { contact: true, touchingName });
  if (clear.speeches.some(speech => speech.text.trim())) return retry('Place le message dans le bloc « si » de la collision pour l’afficher seulement au contact.');
  if (!contact.readable || !contact.speeches.some(speech => speech.text.trim() && speech.seconds >= 1)) {
    return retry('Dans le test de collision, place « dire … pendant … secondes » avant « stop tout ». Écris un message et laisse-le visible au moins une seconde.');
  }
  return pass('À la collision, le carré affiche ton message pendant au moins une seconde, puis le jeu s’arrête.');
}

function changeSpeed({ obstacle, stage }) {
  const speed = globalVariable(stage, ['vitesse']);
  if (!speed) return retry('Garde la variable Vitesse pour tous les sprites.');
  const { id } = speed;
  const keySpeed = key => traceProject(obstacle, key, OBSTACLE_START, { variables: { [id]: 21 } });
  const slow = keySpeed('1');
  const fast = keySpeed('2');
  if (!slow.readable || !variableEquals(slow, id, -4)) return retry('Avec la touche 1, mets Vitesse à −4.');
  if (!fast.readable || !variableEquals(fast, id, -8)) return retry('Avec la touche 2, mets Vitesse à −8.');
  for (const [amount, keyResult] of [[-4, slow], [-8, fast]]) {
    const crossing = traceProject(obstacle, 'flag', OBSTACLE_START, { loopVariables: keyResult.variables });
    const exit = crossing.moves.findIndex(move => move.x < EXIT);
    const strides = crossing.moves.slice(0, exit + 1).filter(move => !close(move.dx, 0));
    if (!crossing.readable || exit < 0 || !strides.length || strides.some(move => !close(move.dx, amount))) {
      return retry('Branche le bloc ovale Vitesse dans « ajouter … à x ». L’obstacle doit faire des pas de −4 ou −8 selon la touche pressée.');
    }
    if (!crossing.moves.slice(exit + 1).some(move => close(move.x, OBSTACLE_START.x) && close(move.y, OBSTACLE_START.y))) {
      return retry('Après avoir traversé, l’obstacle doit revenir à droite de la scène. Garde son bloc de retour.');
    }
  }
  return pass('La touche 1 règle les pas à −4. La touche 2 les règle à −8. L’obstacle utilise Vitesse en cours de jeu.');
}

const CHECKS = {
  declencher: { check: launch },
  ordonner: { check: order },
  sauter: { check: jump },
  tester: { check: oneJump },
  defiler: { check: scroll, needsObstacle: true, needsCube: false },
  deboguer: { check: debug, needsObstacle: true },
  compter: { check: countJumps },
  'double-commande': { check: secondKey },
  message: { check: addMessage, needsObstacle: true },
  vitesse: { check: changeSpeed, needsObstacle: true, needsCube: false },
};

export async function validateMission(vm, id) {
  if (!Object.hasOwn(CHECKS, id)) return retry('Cette mission n’est pas disponible.');
  if (!vm?.runtime?.targets?.length) return retry('Attends que le projet Scratch soit chargé, puis réessaie.');
  const mission = CHECKS[id];
  const characters = actors(vm);
  if (mission.needsCube !== false && !characters.cube) return retry('Il manque le personnage Carré pour vérifier la mission.');
  if (mission.needsObstacle && !characters.obstacle) return retry('Il manque le personnage Obstacle pour vérifier la mission.');
  return mission.check(characters);
}
