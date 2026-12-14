import {extensionById} from './extension-missions.js';

const FLOOR = -100;
const START = { x: -145, y: FLOOR };
const OBSTACLE_START = { x: 225, y: -102 };
const EXIT = -230;
const LIMIT = 5500;
const EXIT_SCRIPT = Symbol('exit this script');
const STOP_GAME = Symbol('stop all');
const UNREADABLE = Symbol('unreadable block');

const pass = message => ({ passed: true, message });
const retry = (message, goals) => ({ passed: false, message, goals });
const close = (a, b) => Math.abs(a - b) < 0.00001;
const field = (block, name) => block.fields?.[name]?.value;
const costumeNames = target => (target.getCostumes?.() ?? target.sprite?.costumes ?? []).map(costume => costume.name);
const broadcastId = block => block?.fields?.BROADCAST_OPTION?.id;
const input = (target, block, name) => {
  const socket = block.inputs?.[name];
  return socket ? target.blocks.getBlock(socket.block ?? socket.shadow) : undefined;
};

function sameBroadcast(actual, expected) {
  if (actual.id && expected.id) return actual.id === expected.id;
  return String(actual.name).toLowerCase() === String(expected.name).toLowerCase();
}

function actors(vm) {
  const sprites = vm.runtime?.targets?.filter(target => !target.isStage && target.isOriginal) ?? [];
  const find = name => sprites.find(target => target.getName() === name) ?? sprites.find(target => (
    target.sprite?.costumes?.some(costume => costume.name === name)
  ));
  return { cube: find('Carré'), obstacle: find('Obstacle'), stage: vm.runtime.targets.find(target => target.isStage) };
}

function eventStacks(target, event) {
  return target.blocks.getScripts().map(id => target.blocks.getBlock(id)).filter(block => {
    if (event === 'flag') return block?.opcode === 'event_whenflagclicked';
    if (typeof event === 'object') {
      return block?.opcode === 'event_whenbroadcastreceived' && sameBroadcast({
        id: broadcastId(block), name: field(block, 'BROADCAST_OPTION'),
      }, event);
    }
    return block?.opcode === 'event_whenkeypressed' && [event, 'any'].includes(field(block, 'KEY_OPTION'));
  });
}

const variableId = block => block.fields?.VARIABLE?.id ?? field(block, 'VARIABLE');

function globalVariable(stage, names) {
  return Object.values(stage?.variables ?? {}).find(variable => (
    variable.type === '' && typeof variable.name === 'string' && names.includes(variable.name.trim().toLowerCase())
  ));
}

function departureMessage(stage) {
  return Object.values(stage?.variables ?? {}).find(variable => (
    variable.type === 'broadcast_msg' && String(variable.name).trim().toLowerCase() === 'départ'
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
  const costumes = costumeNames(target);
  const moves = [];
  const waits = [];
  const speeches = [];
  const repetitions = [];
  const tests = [];
  const appearances = [];
  const broadcasts = [];
  const foreverLoops = [];
  const writes = [];
  const { contactFrames, foreverTurns = 1 } = facts;
  let step = 0;
  let stepsUsed = 0;
  let elapsed = 0;
  let frame = 0;
  let stopped = false;
  let stoppedFrame = null;
  let readable = true;

  function budget(depth) {
    if (++stepsUsed > LIMIT || depth >= 18) throw UNREADABLE;
  }

  function nextFrame() {
    if (!contactFrames) return;
    if (++frame >= contactFrames.length) throw EXIT_SCRIPT;
  }

  function setVariable(block, value) {
    const id = variableId(block);
    writes.push({ id, previous: variables.get(id), value, frame, block });
    variables.set(id, value);
  }

  function recordAppearance() {
    appearances.push({ costume: state.costume, visible: state.visible !== false, elapsed });
  }

  function switchCostume(value) {
    if (costumes.includes(value)) state.costume = value;
    else {
      const number = Number(value);
      if (!costumes.length || !Number.isFinite(number) || String(value).trim() === '') return;
      const index = Math.round(number) - 1;
      state.costume = costumes[((index % costumes.length) + costumes.length) % costumes.length];
    }
    recordAppearance();
  }

  function evaluate(block, depth = 0) {
    if (!block) return 0;
    budget(depth);
    const read = name => evaluate(input(target, block, name), depth + 1);
    switch (block.opcode) {
      case 'math_number': case 'math_positive_number': case 'math_whole_number':
      case 'math_integer': case 'math_angle': return scalar(field(block, 'NUM'));
      case 'text': return field(block, 'TEXT') ?? '';
      case 'looks_costume': return field(block, 'COSTUME') ?? '';
      case 'event_broadcast_menu': return field(block, 'BROADCAST_OPTION') ?? '';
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
        const contact = contactFrames ? contactFrames[frame] : facts.contact;
        return Boolean(name && name === facts.touchingName && contact);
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
    tests.push({ result, x: state.x, y: state.y, step, block, reporter });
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
        case 'motion_gotoxy': case 'motion_glidesecstoxy':
          move(num('X'), num('Y'));
          if (block.opcode === 'motion_glidesecstoxy') elapsed += Math.max(0, num('SECS'));
          break;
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
        case 'control_wait': {
          const seconds = Math.max(0, num('DURATION'));
          waits.push({ ...state, seconds, step });
          elapsed += seconds;
          break;
        }
        case 'control_wait_until':
          while (!condition(block)) {
            if (!contactFrames) throw EXIT_SCRIPT;
            nextFrame();
          }
          break;
        case 'data_setvariableto': setVariable(block, read('VALUE')); break;
        case 'data_changevariableby': {
          const id = variableId(block);
          setVariable(block, scalar(variables.get(id)) + num('VALUE'));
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
        case 'control_forever': {
          // The trace samples a bounded number of turns without modifying the running editor.
          if (facts.loopVariables && depth === 0) {
            // Model a key press after the flag has initialized the project.
            for (const [id, value] of facts.loopVariables) variables.set(id, value);
          }
          const turns = [];
          foreverLoops.push(turns);
          for (let turn = 0; turn < foreverTurns; turn += 1) {
            budget(depth);
            const start = moves.length;
            branch(block, depth);
            turns.push({ start, end: moves.length });
            nextFrame();
          }
          throw EXIT_SCRIPT;
        }
        case 'control_stop': {
          const mode = field(block, 'STOP_OPTION');
          if (mode === 'all') throw STOP_GAME;
          if (mode === 'this script') throw EXIT_SCRIPT;
          break;
        }
        case 'looks_say': case 'looks_sayforsecs': {
          const text = block.inputs?.MESSAGE ? String(read('MESSAGE')) : '';
          const seconds = block.opcode === 'looks_say' ? 0 : Math.max(0, num('SECS'));
          speeches.push({ text, seconds, step });
          elapsed += seconds;
          break;
        }
        case 'looks_switchcostumeto': switchCostume(read('COSTUME')); break;
        case 'looks_nextcostume': switchCostume(costumes[costumes.indexOf(state.costume) + 1] ?? costumes[0]); break;
        case 'looks_show': case 'looks_hide':
          state.visible = block.opcode === 'looks_show';
          recordAppearance();
          break;
        case 'event_broadcast': case 'event_broadcastandwait': {
          const selection = input(target, block, 'BROADCAST_INPUT');
          broadcasts.push({ id: broadcastId(selection), name: evaluate(selection), x: state.x });
          break;
        }
        case 'looks_think': case 'sound_play': case 'sound_playuntildone': break;
        default: throw UNREADABLE;
      }
    }
  }

  const hats = eventStacks(target, event);
  for (const hat of hats) {
    frame = 0;
    try { run(hat.next); }
    catch (signal) {
      if (signal === EXIT_SCRIPT) continue;
      if (signal !== STOP_GAME && signal !== UNREADABLE) throw signal;
      stopped = signal === STOP_GAME;
      if (stopped) stoppedFrame = frame;
      readable = signal !== UNREADABLE;
      break;
    }
  }
  return { state, moves, waits, repetitions, tests, variables, speeches, appearances, broadcasts, foreverLoops, writes, stopped, stoppedFrame, readable, hats, elapsed };
}

function launch({ cube }) {
  const flag = traceProject(cube, 'flag', START);
  const space = traceProject(cube, 'space', START);
  const spaceMoves = space.hats.length > 0 && space.moves.some(move => move.dy > 0);
  const flagMoves = flag.moves.some(move => !close(move.y, FLOOR));
  const goals = [space.readable && spaceMoves && close(space.state.y, -60), flag.readable && !flagMoves];
  if (!flag.readable || !space.readable) return retry('Pour ce défi, relie le bloc qui monte le carré à un seul événement.', goals);
  if (flagMoves) return retry('Le drapeau fait monter le carré. C’est la touche Espace qui doit le déclencher.', goals);
  if (!spaceMoves) return retry('Emboîte le bloc qui monte le carré sous « quand la touche espace est pressée ».', goals);
  if (!goals[0]) return retry('Le carré doit monter de 40 pas à partir du sol. Vérifie la valeur du déplacement.', goals);
  return pass('Espace fait monter le carré de 40 pas. Le drapeau ne déclenche pas la montée.');
}

function order({ cube }) {
  const result = traceProject(cube, 'flag', { x: -122, y: -54 });
  if (!result.hats.length) return retry('Le script doit démarrer au clic sur le drapeau vert.');
  if (!result.readable) return retry('Relie les trois blocs fournis au drapeau, dans l’ordre où ils doivent se lancer.');
  const placement = result.moves.find(move => close(move.y, FLOOR) && close(move.x, START.x));
  const rise = result.moves.find(move => placement && move.step > placement.step && close(move.y, -60) && close(move.x, START.x));
  const pause = result.waits.some(wait => rise && wait.step > rise.step && close(wait.y, -60) && close(wait.seconds, 0.5));
  const goals = [Boolean(placement && placement === result.moves[0]), Boolean(rise && pause && close(result.state.y, -60) && close(result.state.x, START.x))];
  if (!placement || !rise || !close(result.state.y, -60) || !close(result.state.x, START.x)) {
    return retry('Place d’abord le carré au départ, puis fais-le monter de 40 pas. Un retour au départ après la montée efface son déplacement.', goals);
  }
  if (!pause) {
    return retry('Le carré monte bien. Place l’attente de 0,5 seconde après la montée.', goals);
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
  const reachesMarker = result.moves.some(move => move.y >= -36);
  const returnsToFloor = close(result.state.y, FLOOR);
  const goals = [climbs.length > 0 && reachesMarker, landings.length > 0 && returnsToFloor];
  if (!climbs.length || !landings.some(landing => climbs.some(climb => landing.start >= climb.end))) {
    return retry('Utilise une boucle qui ajoute 8 à y pour la montée, puis une boucle qui enlève 8 à y pour la descente.', goals);
  }
  if (!reachesMarker) return retry('Le saut est trop bas. Augmente le nombre de tours de la boucle de montée pour atteindre y = −36.', goals);
  if (!returnsToFloor) return retry('Le carré atteint le repère. Règle la descente pour le ramener au sol, à y = −100.', goals);
  return pass('Le carré atteint le repère puis revient au sol grâce aux deux boucles.');
}

function oneJump({ cube }) {
  const ground = traceProject(cube, 'space', START);
  const air = [-99, -52].map(y => ({ y, trace: traceProject(cube, 'space', { ...START, y }) }));
  if (!ground.hats.length) return retry('Garde le test du saut sous « quand la touche espace est pressée ».');
  if (!ground.readable || air.some(({ trace }) => !trace.readable) || !ground.tests.length) return retry('Place le test dans un bloc « si » qui autorise ou bloque le saut.');
  const rises = ground.moves.some(move => move.y > FLOOR);
  const remainsInAir = air.every(({ y, trace }) => trace.moves.every(move => close(move.y, y)));
  const lands = close(ground.state.y, FLOOR);
  const goals = [rises && lands, remainsInAir];
  if (!rises) return retry('Ton test bloque le carré au sol. À cet endroit, y vaut −100.', goals);
  if (!remainsInAir) return retry('Le carré peut sauter en plein vol. Il doit rester à la même hauteur quand il est déjà en l’air.', goals);
  if (!lands) return retry('Le saut démarre au sol. Il faut aussi terminer en revenant à y = −100.', goals);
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
  const stridesCorrectly = stride.length > 0 && stride.every(move => move.dx >= -8 && move.dx <= -4);
  const returned = result.moves.slice(offscreen + 1).some(move => close(move.x, OBSTACLE_START.x) && close(move.y, OBSTACLE_START.y));
  const goals = [stridesCorrectly, returned];
  if (!stridesCorrectly) return retry('Fais reculer l’obstacle de 4 à 8 pas à chaque tour, par exemple en ajoutant −6 à x.', goals);
  if (!returned) return retry('L’obstacle traverse bien la piste. Replace-le à droite, à x = 225 et y = −102, après la boucle.', goals);
  return pass('L’obstacle traverse vers la gauche et revient à droite après être sorti.');
}

function debug({ cube, obstacle }) {
  const motion = traceProject(obstacle, 'flag', OBSTACLE_START);
  if (!motion.moves.some(move => move.dx < 0)) return retry('Pour tester la collision, l’obstacle doit encore se déplacer vers la gauche. Garde son script de défilement.');
  const touchingName = obstacle.getName();
  const contact = traceProject(cube, 'flag', START, { contact: true, touchingName });
  const clear = traceProject(cube, 'flag', START, { contact: false, touchingName });
  if (!contact.hats.length) return retry('Garde le test de collision du carré dans le programme lancé par le drapeau.');
  const goals = [clear.readable && !clear.stopped, contact.readable && contact.stopped];
  if (clear.stopped) return retry('Le jeu s’arrête alors que le carré ne touche rien. Remplace le test qui arrête la partie trop tôt.', goals);
  if (!contact.stopped) return retry(`Utilise « touche ${touchingName} ? » pour que le contact déclenche « stop tout ».`, goals);
  return pass('Le contact avec l’obstacle arrête la partie. Sans contact, elle continue.');
}

function countJumps({ cube, stage }) {
  const counter = globalVariable(stage, ['sauts', 'saut', 'nombre de sauts']);
  if (!counter) return retry('Crée la variable Sauts dans Variables et choisis « Pour tous les sprites ».');
  const { id } = counter;
  const variables = value => ({ variables: { [id]: value } });
  const flag = traceProject(cube, 'flag', { ...START, y: -52 }, variables(6));
  const first = traceProject(cube, 'space', START, variables(0));
  const second = traceProject(cube, 'space', first.state, variables(1));
  const later = traceProject(cube, 'space', START, variables(7));
  const startsAtZero = flag.readable && variableEquals(flag, id, 0) && close(flag.state.y, FLOOR);
  const jumps = [first, second, later].every(result => (
    result.readable && result.moves.some(move => move.y > FLOOR) && close(result.state.y, FLOOR)
  ));
  const counts = variableEquals(first, id, 1) && variableEquals(second, id, 2) && variableEquals(later, id, 8);
  const canRepeatInAir = [-99, -52].some(y => {
    const result = traceProject(cube, 'space', { ...START, y }, variables(2));
    return !result.readable || !variableEquals(result, id, 2) || result.moves.some(move => !close(move.y, y));
  });
  const goals = [startsAtZero, jumps && counts && !canRepeatInAir];
  if (!startsAtZero) {
    return retry('Au drapeau vert, replace le carré au sol et remets Sauts à 0.', goals);
  }
  if (!jumps) return retry('Garde le saut sous Espace. Il doit partir du sol et s’y terminer.', goals);
  if (!counts) return retry('À chaque saut autorisé, augmente Sauts de 1. Le compteur doit passer de 0 à 1, puis de 1 à 2.', goals);
  if (canRepeatInAir) {
    return retry('Place l’ajout de 1 à l’intérieur du « si » du saut. Pendant un saut, Espace doit laisser le compteur intact.', goals);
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
  const slowReady = slow.readable && variableEquals(slow, id, -4);
  const fastReady = fast.readable && variableEquals(fast, id, -8);
  function crossingIssue(amount, keyResult) {
    const loopVariables = new Map(keyResult.variables);
    loopVariables.set(id, amount);
    const crossing = traceProject(obstacle, 'flag', OBSTACLE_START, { loopVariables });
    const exit = crossing.moves.findIndex(move => move.x < EXIT);
    const strides = crossing.moves.slice(0, exit + 1).filter(move => !close(move.dx, 0));
    if (!crossing.readable || exit < 0 || !strides.length || strides.some(move => !close(move.dx, amount))) {
      return 'Branche le bloc ovale Vitesse dans « ajouter … à x ». L’obstacle doit faire des pas de −4 ou −8 selon la touche pressée.';
    }
    if (!crossing.moves.slice(exit + 1).some(move => close(move.x, OBSTACLE_START.x) && close(move.y, OBSTACLE_START.y))) {
      return 'Après avoir traversé, l’obstacle doit revenir à droite de la scène. Garde son bloc de retour.';
    }
  }
  const issue = crossingIssue(-4, slow) ?? crossingIssue(-8, fast);
  const goals = [slowReady && fastReady, !issue];
  if (!slowReady) return retry('Avec la touche 1, mets Vitesse à −4.', goals);
  if (!fastReady) return retry('Avec la touche 2, mets Vitesse à −8.', goals);
  if (issue) return retry(issue, goals);
  return pass('La touche 1 règle les pas à −4. La touche 2 les règle à −8. L’obstacle utilise Vitesse en cours de jeu.');
}

function placeCube({ cube }) {
  const starts = [START, { x: 146, y: 88 }, { x: 60, y: -40 }];
  const traces = starts.map(start => traceProject(cube, 'flag', start));
  const reaches = (axis, coordinate) => traces.every(trace => trace.readable && trace.moves.length > 0 && close(trace.state[axis], coordinate));
  const goals = [reaches('x', 60), reaches('y', -40)];
  if (!goals.every(Boolean)) return retry('Au drapeau vert, le carré doit arriver à x = 60 et y = −40, même s’il part d’un autre endroit.', goals);
  return pass('Le drapeau place le carré au même point, x = 60 et y = −40, quel que soit son départ.');
}

function changeCostume({ cube }) {
  const normal = 'Carré';
  const lit = 'Carré éclairé';
  const names = costumeNames(cube);
  if (![normal, lit].every(name => names.includes(name))) return retry('Garde les deux costumes « Carré » et « Carré éclairé ».');
  const start = costume => ({ ...START, costume, visible: true });
  const flags = [normal, lit].map(costume => traceProject(cube, 'flag', start(costume)));
  const resets = flags.every(trace => trace.readable && trace.state.costume === normal && trace.state.visible !== false);
  const space = traceProject(cube, 'space', start(normal));
  const lightOn = space.appearances.findIndex(({ costume, visible }) => costume === lit && visible);
  const lightOff = space.appearances.slice(lightOn + 1).find(({ costume, visible }) => costume !== lit || !visible);
  const lights = space.readable && lightOn >= 0;
  const returns = lights && lightOff?.visible && lightOff.costume === normal && space.state.costume === normal && space.state.visible !== false;
  const lasts = lights && (lightOff?.elapsed ?? space.elapsed) - space.appearances[lightOn].elapsed >= 0.4 - 0.00001;
  const goals = [lasts, resets && Boolean(returns)];
  if (!resets) return retry('Sous le drapeau vert, affiche le costume « Carré » pour repartir avec le carré normal.', goals);
  if (!lights) return retry('Relie le costume « Carré éclairé » au script de la touche Espace.', goals);
  if (!returns) {
    return retry('Après avoir affiché le carré éclairé, reviens au costume « Carré » dans le même script.', goals);
  }
  if (!lasts) {
    return retry('Intercale une attente d’au moins 0,4 seconde entre le costume éclairé et le costume normal.', goals);
  }
  return pass('Espace allume le carré pendant au moins 0,4 seconde, puis le costume normal revient.');
}

function repeatsCrossing(trace) {
  return trace.readable && trace.foreverLoops.some(turns => turns.length >= 2 && turns.every(({ start, end }) => {
    const moves = trace.moves.slice(start, end);
    const edge = moves.findIndex(move => move.x < EXIT);
    if (edge < 0 || edge === moves.length - 1) return false;
    const strides = moves.slice(0, edge + 1).filter(move => !close(move.dx, 0));
    const last = moves.at(-1);
    return strides.length >= 2 && strides.every(move => move.dx < 0 && close(move.y, OBSTACLE_START.y)) &&
      close(last.x, OBSTACLE_START.x) && close(last.y, OBSTACLE_START.y);
  }));
}

function keepScrolling({ obstacle }) {
  const trace = traceProject(obstacle, 'flag', OBSTACLE_START, { foreverTurns: 2 });
  if (!repeatsCrossing(trace)) {
    return retry('Place la traversée et le retour à x = 225, y = −102 ensemble dans « répéter indéfiniment ». L’obstacle doit franchir x = −230 et repartir à droite à chaque tour.');
  }
  return pass('Chaque traversée se termine par un retour à droite. La boucle relance alors la traversée.');
}

function startOnSignal({ cube, obstacle, stage }) {
  const message = departureMessage(stage);
  if (!message) return retry('Garde le message « Départ » pour le carré et l’obstacle.');
  const sendsDeparture = trace => trace.broadcasts.some(sent => sameBroadcast(sent, message));
  const key = traceProject(cube, 'd', START);
  const cubeFlag = traceProject(cube, 'flag', START);
  const otherKeys = ['a', 'e', 'space', 'up arrow', '1'];
  const sendsOnD = key.readable && sendsDeparture(key);
  const sendsOnOtherEvents = sendsDeparture(cubeFlag) || otherKeys.some(key => sendsDeparture(traceProject(cube, key, START)));
  const idle = traceProject(obstacle, 'flag', { x: -110, y: -60 });
  const alreadyAtStart = traceProject(obstacle, 'flag', OBSTACLE_START);
  const directKey = traceProject(obstacle, 'd', OBSTACLE_START);
  const waitsAtStart = idle.readable && alreadyAtStart.readable && directKey.readable &&
    close(idle.state.x, OBSTACLE_START.x) && close(idle.state.y, OBSTACLE_START.y) &&
    alreadyAtStart.moves.every(move => close(move.dx, 0) && close(move.dy, 0)) &&
    directKey.moves.every(move => move.dx >= 0) && !sendsDeparture(idle);
  const received = traceProject(obstacle, message, idle.state, { variables: Object.fromEntries(idle.variables) });
  const reacts = received.readable && received.moves.some(move => move.dx < 0);
  const goals = [sendsOnD && !sendsOnOtherEvents, waitsAtStart && reacts];
  if (!sendsOnD) return retry('Sous « quand la touche d est pressée », relie le bloc qui envoie « Départ ».', goals);
  if (sendsOnOtherEvents) return retry('Le carré doit envoyer « Départ » avec D seulement. Vérifie le bloc qui déclenche l’envoi.', goals);
  if (!waitsAtStart) {
    return retry('Au drapeau vert, place l’obstacle à x = 225, y = −102. Fais-le défiler dans le script qui reçoit le message.', goals);
  }
  if (!reacts) {
    return retry('Accroche le déplacement de l’obstacle sous « quand je reçois Départ » et fais-le partir vers la gauche.', goals);
  }
  return pass('L’obstacle attend à droite. Quand le carré envoie « Départ » avec D, il commence à défiler.');
}

function trackLives({ cube, obstacle, stage }) {
  const lives = globalVariable(stage, ['vies', 'vie']);
  if (!lives) return retry('Garde la variable Vies pour tous les sprites.');
  const { id } = lives;
  const touchingName = obstacle.getName();
  const clear = traceProject(cube, 'flag', START, {
    touchingName, variables: { [id]: 7 }, contactFrames: Array(24).fill(false), foreverTurns: 24,
  });
  // Distinct contact episodes include sustained collisions and time back on the clear track.
  const impacts = [[5, 0], [24, 1], [9, 0], [31, 2], [6, 0], [20, 3], [8, 0]]
    .flatMap(([length, impact]) => Array(length).fill(impact));
  const collision = traceProject(cube, 'flag', START, {
    touchingName, variables: { [id]: 3 }, contactFrames: impacts.map(Boolean), foreverTurns: impacts.length,
  });
  const changes = collision.writes.filter(write => write.id === id && Number(write.previous) !== Number(write.value));
  const singleHits = changes.length === 3 && changes.every((write, index) => (
    impacts[write.frame] === index + 1 && Number(write.previous) === 3 - index && Number(write.value) === 2 - index
  ));
  const resetsLives = clear.readable && variableEquals(clear, id, 3);
  const remainsAtThree = !clear.stopped && clear.writes.every(write => write.id !== id || Number(write.value) === 3);
  const stopsAtZero = collision.stopped && variableEquals(collision, id, 0);
  const obstacleRun = traceProject(obstacle, 'flag', OBSTACLE_START);
  const movesObstacle = obstacleRun.moves.some(move => move.dx < 0);
  const goals = [resetsLives && remainsAtThree, movesObstacle && collision.readable && singleHits, stopsAtZero && impacts[collision.stoppedFrame] === 3];
  if (!movesObstacle) return retry('Garde le défilement de l’obstacle pour que le carré puisse le toucher.', goals);
  if (!resetsLives) return retry('Au drapeau vert, remets Vies à 3 avant le test de collision.', goals);
  if (!remainsAtThree) return retry('Quand le carré ne touche rien, Vies doit rester à 3 et la partie doit continuer.', goals);
  if (collision.stopped && !stopsAtZero) {
    return retry('Place « stop tout » dans le test qui vérifie que Vies vaut 0. La partie doit continuer après les deux premiers chocs.', goals);
  }
  if (!collision.readable || !singleHits) {
    return retry('Retire une seule vie au contact de l’obstacle, puis attends que les personnages se séparent avant de tester le choc suivant.', goals);
  }
  if (!collision.stopped || impacts[collision.stoppedFrame] !== 3) {
    return retry('Au troisième choc, Vies vaut 0. Ajoute « stop tout » à cet endroit.', goals);
  }
  return pass('Les trois chocs font passer Vies de 3 à 2, puis à 1 et à 0. La partie s’arrête au troisième choc.');
}

export function beginnerMovementAmount(target, block) {
  if (block?.opcode !== 'motion_movesteps') return null;
  const steps = input(target, block, 'STEPS');
  return steps?.opcode === 'math_number' ? scalar(field(steps, 'NUM')) : null;
}

function startAndStop(_characters, activity) {
  if (!activity.started) return retry('Clique sur le drapeau vert au-dessus de la scène, à droite.');
  if (!activity.stopped) return retry('Le carré bouge. Clique sur le bouton rouge situé à côté du drapeau.', [true, false]);
  return pass('Tu as lancé le projet avec le drapeau vert, puis tu l’as arrêté.');
}

function tryMovement({ cube }, activity, amount) {
  const movements = cube.blocks.getScripts().map(id => cube.blocks.getBlock(id))
    .filter(block => beginnerMovementAmount(cube, block) === amount);
  if (movements.length === 0) {
    return retry(amount === 10
      ? 'Glisse le bloc bleu « avancer de 10 pas » depuis la colonne de gauche vers la zone vide au milieu.'
      : 'Clique sur le nombre 10 dans le bloc bleu, écris 30, puis appuie sur Entrée.');
  }
  if (!movements.some(block => activity.usedBlocks?.has(block.id))) {
    return retry('Clique sur le bloc bleu au milieu et regarde le carré sur la scène.', [true, false]);
  }
  return pass(amount === 10 ? 'Ton premier bloc a fait avancer le carré.' : 'Le carré a avancé de 30 pas.');
}

function firstScript({ cube }, activity) {
  const scripts = eventStacks(cube, 'flag').filter(hat => beginnerMovementAmount(cube, cube.blocks.getBlock(hat.next)) === 30);
  if (scripts.length === 0) return retry('Glisse « avancer de 30 pas » juste sous le bloc jaune du drapeau.');
  if (!scripts.some(hat => activity.testedFlags?.has(hat.id))) {
    return retry('Tes blocs sont emboîtés. Clique sur le drapeau vert au-dessus de la scène pour les lancer.', [true, false]);
  }
  return pass('Le drapeau vert a lancé ton programme et le carré a avancé.');
}

function greet({ cube }) {
  const saysHi = cube.blocks.getScripts().some(id => {
    const block = cube.blocks.getBlock(id);
    if (block?.opcode !== 'looks_sayforsecs') return false;
    const message = input(cube, block, 'MESSAGE');
    const seconds = input(cube, block, 'SECS');
    const greeting = String(message && field(message, 'TEXT')).trim().toLowerCase().replace(/[\s.!?]+$/, '');
    return greeting === 'salut' && scalar(seconds && field(seconds, 'NUM')) > 0;
  });
  if (!saysHi) return retry('Clique sur « Bonjour ! » dans le bloc violet et écris « Salut ! ».');
  return pass('Le bloc violet contient « Salut ! ». Clique dessus pour voir la bulle.');
}

function traceFlagWalk(cube, advancesCount) {
  const trace = traceProject(cube, 'flag', { x: 0, y: FLOOR });
  const [reset, ...advances] = trace.moves;
  const walks = trace.readable && reset && close(reset.x, START.x) && close(reset.y, FLOOR) &&
    advances.length === advancesCount && advances.every(move => close(move.dx, 30) && close(move.dy, 0));
  return { trace, advances, walks };
}

function addAppearanceBlock({ cube }) {
  const { trace, advances, walks } = traceFlagWalk(cube, 1);
  const speaksAfterMoving = walks && trace.speeches.some(({ text, seconds, step }) => (
    step > advances[0].step && text.trim() && seconds >= 1.5 && seconds <= 2.5
  ));
  if (!speaksAfterMoving) return retry('Dans Apparence, glisse « dire … pendant 2 secondes » sous le bloc « avancer ».');
  return pass('Au drapeau vert, le carré avance puis affiche son message.');
}

function insertPause({ cube }) {
  const { trace, advances, walks } = traceFlagWalk(cube, 2);
  const waitsBetweenMoves = walks && trace.waits.some(({ seconds, step }) => (
    step > advances[0].step && step < advances[1].step && close(seconds, 1)
  ));
  if (!waitsBetweenMoves) return retry('Glisse « attendre 1 seconde » entre les deux blocs « avancer ».');
  return pass('Le carré avance, attend une seconde, puis avance de nouveau.');
}

function removeExtraBlock({ cube }) {
  const { walks } = traceFlagWalk(cube, 1);
  if (!walks || cube.blocks.getBlock('enlever-bloc-carre-recul')) {
    return retry('Fais un clic droit sur le dernier bloc « avancer de −30 pas » et supprime-le.');
  }
  return pass('Le carré avance de 30 pas et reste à sa nouvelle place.');
}

function chooseKey({ cube }) {
  const right = traceProject(cube, 'right arrow', START);
  const secondPress = traceProject(cube, 'right arrow', right.state);
  const space = traceProject(cube, 'space', START);
  const startsWithRight = right.hats.some(hat => field(hat, 'KEY_OPTION') === 'right arrow');
  const advances = right.readable && secondPress.readable && close(right.state.x, START.x + 30) &&
    close(secondPress.state.x, START.x + 60) && close(right.state.y, FLOOR) && close(secondPress.state.y, FLOOR);
  const spaceDoesNotMove = space.readable && space.moves.every(move => close(move.dx, 0) && close(move.dy, 0));
  if (!startsWithRight || !advances || !spaceDoesNotMove) {
    return retry('Dans le bloc jaune du clavier, ouvre le menu « espace » et choisis « flèche droite ». Garde le bloc bleu branché en dessous.');
  }
  return pass('Chaque pression sur Flèche droite fait avancer le carré de 30 pas.');
}

function repeatBlock({ cube }) {
  const trace = traceProject(cube, 'flag', START);
  const repeatsMovement = trace.repetitions.some(({ start, end, count }) => {
    const moves = trace.moves.slice(start, end);
    return count === 4 && moves.length === 4 && moves.every(move => close(move.dx, 20) && close(move.dy, 0));
  });
  if (!trace.readable || !repeatsMovement || !close(trace.state.x, START.x + 80) || !close(trace.state.y, FLOOR)) {
    return retry('Glisse « avancer de 20 pas » à l’intérieur de « répéter 4 fois », avec le bloc d’attente.');
  }
  return pass('La boucle fait avancer le carré de 20 pas, quatre fois.');
}

function continuousLoop({ cube }) {
  const trace = traceProject(cube, 'flag', { x: 0, y: FLOOR }, { foreverTurns: 3 });
  const reset = trace.moves[0];
  const keepsMoving = trace.foreverLoops.some(turns => turns.length === 3 && turns.every(({ start, end }) => {
    const movement = trace.moves[start];
    return end === start + 1 && close(movement.dx, 20) && close(movement.dy, 0);
  }));
  if (!trace.readable || !reset || !close(reset.x, START.x) || !keepsMoving) {
    return retry('Glisse « avancer de 20 pas » à l’intérieur de « répéter indéfiniment », avec le bloc d’attente.');
  }
  return pass('Le carré avance de 20 pas à chaque tour. Cette boucle recommence jusqu’à ce que tu arrêtes le programme.');
}

function edgeLoopTests(cube, trace) {
  return trace.tests.filter(({ block, reporter }) => {
    if (block.opcode !== 'control_repeat_until' || reporter?.opcode !== 'sensing_touchingobject') return false;
    const menu = input(cube, reporter, 'TOUCHINGOBJECTMENU');
    return menu && field(menu, 'TOUCHINGOBJECTMENU') === '_edge_';
  });
}

function repeatToEdge({ cube }) {
  const trace = traceProject(cube, 'flag', { x: 0, y: FLOOR });
  const edgeTests = edgeLoopTests(cube, trace);
  const [reset, ...moves] = trace.moves;
  const last = edgeTests.at(-1);
  const reachesEdge = trace.readable && reset && close(reset.x, START.x) && close(reset.y, FLOOR) &&
    moves.length > 1 && moves.every(move => close(move.dx, 20) && close(move.dy, 0)) &&
    edgeTests.length === moves.length + 1 && edgeTests.slice(0, -1).every(test => !test.result) &&
    last?.result && last.x >= 224 && close(last.x, trace.state.x) && close(last.y, trace.state.y);
  if (!reachesEdge) return retry('Emboîte « touche le bord ? » dans le trou de « répéter jusqu’à ce que ». Garde le déplacement dans la boucle.');
  return pass('Le carré avance tant qu’il ne touche pas le bord. Dès que le capteur détecte le bord, la boucle s’arrête.');
}

function firstCondition({ cube }) {
  const ground = traceProject(cube, 'space', START);
  const risesAtGround = ground.readable && ground.tests.some(test => test.result) &&
    close(ground.state.x, START.x) && close(ground.state.y, FLOOR + 40);
  const remainsInAir = [-52, FLOOR + 40].every(y => {
    const trace = traceProject(cube, 'space', { ...START, y });
    return trace.readable && trace.tests.some(test => !test.result) &&
      trace.moves.every(move => close(move.dx, 0) && close(move.dy, 0));
  });
  if (!risesAtGround || !remainsInAir) {
    return retry('Glisse « ajouter 40 à y » dans le bloc « si ». Le carré doit monter avec Espace seulement quand il est au sol.');
  }
  return pass('Grâce à la condition, Espace fait monter le carré seulement depuis le sol.');
}

function textWords(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function choiceOfMessage({ cube }) {
  const says = (y, expected, branch) => {
    const trace = traceProject(cube, 'space', { ...START, y });
    const words = trace.speeches.map(speech => textWords(speech.text)).filter(Boolean);
    return trace.readable && trace.tests.some(test => test.block.opcode === 'control_if_else' && test.result === branch) &&
      words.length === 1 && words[0] === expected;
  };
  if (!says(FLOOR, 'au sol', true)) return retry('Place « dire Au sol » dans la première ouverture, juste sous « si ».');
  if (!says(-52, 'en l air', false)) return retry('Place « dire En l’air » dans la deuxième ouverture, sous « sinon ».');
  return pass('Espace affiche « Au sol » quand le test est vrai, et « En l’air » quand il est faux.');
}

function combineTests({ cube }, operator) {
  const bothNeeded = operator === 'and';
  const name = bothNeeded ? 'et' : 'ou';
  const cases = [
    { ...START, expected: false },
    { ...START, x: -60, expected: !bothNeeded },
    { ...START, y: -52, expected: !bothNeeded },
    { x: -60, y: -52, expected: true },
  ];
  const combines = cases.every(({ x, y, expected }) => {
    const trace = traceProject(cube, 'space', { x, y });
    const messages = trace.speeches.map(speech => textWords(speech.text)).filter(Boolean);
    const test = trace.tests.find(({ reporter }) => reporter?.opcode === `operator_${operator}`);
    return trace.readable && test?.result === expected &&
      (expected ? messages.length === 1 && messages[0] === 'bravo' : messages.length === 0);
  });
  if (!combines) return retry(`Emboîte les deux blocs verts de comparaison dans les deux ouvertures du bloc « ${name} ». Essaie avec Espace.`);
  return pass(bothNeeded ? 'Avec « et », le carré dit « Bravo ! » quand les deux tests sont vrais.' :
    'Avec « ou », le carré dit « Bravo ! » dès qu’au moins un des deux tests est vrai.');
}

function createCounter({ stage }) {
  if (!globalVariable(stage, ['sauts'])) {
    return retry('Dans Variables, clique sur « Créer une variable ». Nomme-la Sauts et choisis « Pour tous les sprites ».');
  }
  return pass('La variable Sauts est créée. Tous les personnages peuvent l’utiliser.');
}

function changeCounter({ cube, stage }) {
  const counter = globalVariable(stage, ['sauts']);
  if (!counter) return retry('Garde la variable Sauts pour remettre le compteur à zéro et l’augmenter.');
  const { id } = counter;
  const writesValue = (event, initial, expected, opcode) => {
    const trace = traceProject(cube, event, START, { variables: { [id]: initial } });
    const writes = trace.writes.filter(write => write.id === id);
    return trace.readable && writes.length === 1 && writes[0].block.opcode === opcode && variableEquals(trace, id, expected);
  };
  const reset = writesValue('flag', 3, 0, 'data_setvariableto');
  const counts = [0, 3].every(value => writesValue('space', value, value + 1, 'data_changevariableby'));
  const goals = [reset, counts];
  if (!reset) return retry('Emboîte « mettre Sauts à 0 » sous le drapeau vert.', goals);
  if (!counts) return retry('Emboîte « ajouter 1 à Sauts » sous « quand la touche espace est pressée ».', goals);
  return pass('Le drapeau remet Sauts à zéro. Chaque appui sur Espace ajoute 1 au compteur.');
}

function writesCalculatedScore(cube, score, operator, variables, result, event = 'space') {
  const trace = traceProject(cube, event, START, { variables });
  if (!trace.readable || !variableEquals(trace, score, result)) return false;
  const write = trace.writes.filter(write => write.id === score).at(-1);
  if (write?.block.opcode !== 'data_setvariableto') return false;
  const formula = input(cube, write.block, 'VALUE');
  if (formula?.opcode !== operator) return false;
  const operands = ['NUM1', 'NUM2'].map(slot => input(cube, formula, slot));
  return Object.keys(variables).every(id => operands.some(block => block?.opcode === 'data_variable' && variableId(block) === id));
}

function calculateTotal({ cube, stage }) {
  const coins = globalVariable(stage, ['pièces', 'pieces']);
  const bonus = globalVariable(stage, ['bonus']);
  const score = globalVariable(stage, ['score']);
  if (!coins || !bonus || !score) return retry('Garde les variables Pièces, Bonus et Score.');
  const sums = [[3, 2], [4, 2], [3, 5]].every(([amount, extra]) =>
    writesCalculatedScore(cube, score.id, 'operator_add', { [coins.id]: amount, [bonus.id]: extra }, amount + extra));
  if (!sums) return retry('Glisse Pièces et Bonus dans le bloc « + ». Emboîte ensuite le calcul dans « mettre Score à ».');
  return pass('Sur Espace, Score prend le total des Pièces et du Bonus. Le calcul s’adapte quand l’une des variables change.');
}

function doubleScore({ cube, stage }) {
  const jumps = globalVariable(stage, ['sauts']);
  const score = globalVariable(stage, ['score']);
  if (!jumps || !score) return retry('Garde les variables Sauts et Score.');
  const doubles = [0, 3, 4].every(value =>
    writesCalculatedScore(cube, score.id, 'operator_multiply', { [jumps.id]: value }, value * 2));
  if (!doubles) return retry('Glisse Sauts dans le bloc vert « 0 * 2 ». Emboîte le calcul dans « mettre Score à » sous la touche Espace.');
  return pass('Sur Espace, Score prend le double de Sauts, même si Sauts change.');
}

function hasOneActiveFlag(trace) {
  return trace.hats.filter(hat => hat.next).length === 1;
}

function hasKeyScript(cube, key) {
  return eventStacks(cube, key).some(hat => hat.next && field(hat, 'KEY_OPTION') === key);
}

function departureCheckpoint({ cube }) {
  const trials = [START, { x: 0, y: FLOOR }].map(start => {
    const trace = traceProject(cube, 'flag', start);
    const [firstMove] = trace.moves;
    const resets = firstMove && close(firstMove.x, START.x) && close(firstMove.y, FLOOR);
    const moves = trace.moves.slice(resets ? 1 : 0).filter(move => !close(move.dx, 0) || !close(move.dy, 0));
    return { trace, moves, startX: resets ? START.x : start.x };
  });
  const advances = trials.every(({ trace, moves, startX }) => (
    trace.readable && hasOneActiveFlag(trace) && moves.every(move => move.dx > 0 && close(move.dy, 0)) &&
    close(trace.state.x - startX, 30)
  ));
  const pausesAndSpeaks = trials.every(({ trace, moves }) => {
    if (!trace.readable || !hasOneActiveFlag(trace) || !moves.length) return false;
    const messages = trace.speeches.filter(speech => textWords(speech.text));
    const lastMove = moves.at(-1).step;
    const [message] = messages;
    if (messages.length !== 1 || textWords(message.text) !== 'salut' || message.step <= lastMove) return false;
    const pause = trace.waits.filter(wait => wait.step > lastMove && wait.step < message.step)
      .reduce((seconds, wait) => seconds + wait.seconds, 0);
    return pause >= .9 && pause <= 1.1;
  });
  const goals = [advances, pausesAndSpeaks];
  if (!advances) return retry('Au drapeau vert, le carré doit avancer de 30 pas vers la droite. Assemble les instructions sous un seul drapeau.', goals);
  if (!pausesAndSpeaks) return retry('Après le déplacement, le carré doit attendre une seconde avant de dire « Salut ! ».', goals);
  return pass('Au drapeau vert, le carré avance de 30 pas, attend une seconde puis dit « Salut ! ».');
}

function edgeCheckpoint({ cube }) {
  const trace = traceProject(cube, 'flag', START);
  const tests = edgeLoopTests(cube, trace);
  const first = tests[0];
  const last = tests.at(-1);
  const moves = first ? trace.moves.filter(move => move.step > first.step && move.step < last.step) : [];
  const atEdge = trace.readable && hasOneActiveFlag(trace) && tests.length > 2 &&
    tests.slice(0, -1).every(test => !test.result && test.block.id === last.block.id) &&
    moves.length > 1 && moves.every(move => move.dx > 0 && move.dx <= 60 && close(move.dy, 0)) &&
    last.result && last.x >= 224 && close(last.x, trace.state.x) && close(last.y, trace.state.y);
  const messages = trace.speeches.filter(speech => textWords(speech.text));
  const announcesArrival = atEdge && messages.length === 1 && messages[0].step > last.step &&
    textWords(messages[0].text) === 'arrive';
  const goals = [atEdge, announcesArrival];
  if (!atEdge) return retry('Au drapeau vert, fais avancer le carré par petits pas dans une boucle qui s’arrête quand il touche le bord droit.', goals);
  if (!announcesArrival) return retry('Le carré doit dire « Arrivé ! » une seule fois après la boucle.', goals);
  return pass('Le carré avance par petits pas, s’arrête au bord droit puis dit « Arrivé ! ».');
}

function ruleCheckpoint({ cube }) {
  const cases = [START, { ...START, x: 60 }, { ...START, y: -52 }, { x: 60, y: -52 },
    { x: 59, y: -52 }, { x: 60, y: -51 }];
  const traces = cases.map(position => traceProject(cube, 'space', position));
  const truthValues = cases.map(({ x, y }) => x === 60 && y === -52);
  const combinesTests = hasKeyScript(cube, 'space') && traces.every((trace, index) => (
    trace.readable && trace.tests.some(test => test.block.opcode === 'control_if_else' &&
      test.reporter?.opcode === 'operator_and' && test.result === truthValues[index])
  ));
  const choosesMessage = combinesTests && traces.every((trace, index) => {
    const messages = trace.speeches.map(speech => textWords(speech.text)).filter(Boolean);
    const expected = truthValues[index] ? ['bravo'] : ['reessaie', 'reessaye'];
    return messages.length === 1 && expected.includes(messages[0]);
  });
  const goals = [combinesTests, choosesMessage];
  if (!combinesTests) return retry('Avec Espace, ton « si… sinon » doit tester ensemble x = 60 et y = −52 avec le bloc « et ».', goals);
  if (!choosesMessage) return retry('Dis « Bravo ! » quand les deux tests sont vrais. Dis « Réessaie ! » dans les autres cas.', goals);
  return pass('Le carré réserve « Bravo ! » aux deux conditions réunies et dit « Réessaie ! » dans les autres cas.');
}

function scoreCheckpoint({ cube, stage }) {
  const tokens = globalVariable(stage, ['jetons'])?.id;
  const score = globalVariable(stage, ['score'])?.id;
  const resets = Boolean(tokens && score && [[4, 19], [8, 3]].every(([amount, points]) => {
    const trace = traceProject(cube, 'flag', START, { variables: { [tokens]: amount, [score]: points } });
    return trace.readable && variableEquals(trace, tokens, 0) && variableEquals(trace, score, 0);
  }));
  const counts = Boolean(tokens && hasKeyScript(cube, 'space') && [0, 2, 7].every(value => {
    const trace = traceProject(cube, 'space', START, { variables: { [tokens]: value } });
    return trace.readable && variableEquals(trace, tokens, value + 1);
  }));
  const triples = Boolean(tokens && score && hasKeyScript(cube, 'd') && [0, 2, 7].every(value =>
    writesCalculatedScore(cube, score, 'operator_multiply', { [tokens]: value }, value * 3, 'd')));
  const goals = [resets, counts, triples];
  if (!tokens || !score) return retry('Crée les variables Jetons et Score pour tous les sprites.', goals);
  if (!resets) return retry('Au drapeau vert, remets Jetons et Score à zéro.', goals);
  if (!counts) return retry('Chaque appui sur Espace doit ajouter exactement un jeton.', goals);
  if (!triples) return retry('Avec D, mets dans Score le nombre actuel de jetons multiplié par trois.', goals);
  return pass('Le drapeau remet les compteurs à zéro, Espace ajoute un jeton et D calcule le triple dans Score.');
}

function sendFirstMessage({ cube, obstacle, stage }) {
  const message = departureMessage(stage);
  if (!message) return retry('Garde le message « Départ » dans le bloc à envoyer.');
  const key = traceProject(cube, 'd', START);
  const sendsOnD = key.readable && key.hats.some(hat => field(hat, 'KEY_OPTION') === 'd') &&
    key.broadcasts.some(sent => sameBroadcast(sent, message));
  if (!sendsOnD) return retry('Glisse « envoyer à tous Départ » sous « quand la touche d est pressée », dans le code du carré.');
  const receiving = traceProject(obstacle, message, OBSTACLE_START);
  if (!receiving.readable || !close(receiving.state.x, OBSTACLE_START.x - 60) || !close(receiving.state.y, OBSTACLE_START.y)) {
    return retry('L’obstacle doit toujours reculer de 60 pas à la réception de Départ. Vérifie son code ou recharge le projet de départ.');
  }
  return pass('D envoie le message Départ à l’obstacle, qui recule de 60 pas.');
}

const CHECKS = {
  'lancer-scratch': { check: startAndStop },
  'essayer-bloc': { check: (characters, activity) => tryMovement(characters, activity, 10) },
  'changer-valeur': { check: (characters, activity) => tryMovement(characters, activity, 30) },
  'premier-script': { check: firstScript },
  'parler-carre': { check: greet, goalCount: 1 },
  'ajouter-bloc': { check: addAppearanceBlock, goalCount: 1 },
  'marquer-pause': { check: insertPause, goalCount: 1 },
  'enlever-bloc': { check: removeExtraBlock, goalCount: 1 },
  'mini-programme-depart': { check: departureCheckpoint },
  'decouverte-toujours': { check: continuousLoop, goalCount: 1 },
  'decouverte-jusqua': { check: repeatToEdge, goalCount: 1 },
  'mini-programme-bord': { check: edgeCheckpoint },
  'decouverte-si-sinon': { check: choiceOfMessage, goalCount: 1 },
  'decouverte-et': { check: characters => combineTests(characters, 'and'), goalCount: 1 },
  'decouverte-ou': { check: characters => combineTests(characters, 'or'), goalCount: 1 },
  'mini-programme-regle': { check: ruleCheckpoint },
  'decouverte-variable': { check: changeCounter },
  'decouverte-total': { check: calculateTotal, goalCount: 1 },
  'decouverte-calcul': { check: doubleScore, goalCount: 1 },
  'mini-programme-score': { check: scoreCheckpoint, goalCount: 3 },
  'choisir-touche': { check: chooseKey, goalCount: 1 },
  declencher: { check: launch },
  positionner: { check: placeCube },
  ordonner: { check: order },
  costumes: { check: changeCostume },
  'repeter-bloc': { check: repeatBlock, goalCount: 1 },
  sauter: { check: jump },
  'premier-si': { check: firstCondition, goalCount: 1 },
  tester: { check: oneJump },
  defiler: { check: scroll, needsObstacle: true, needsCube: false },
  recommencer: { check: keepScrolling, needsObstacle: true, needsCube: false, goalCount: 1 },
  'premier-message': { check: sendFirstMessage, needsObstacle: true, goalCount: 1 },
  signal: { check: startOnSignal, needsObstacle: true },
  deboguer: { check: debug, needsObstacle: true },
  vies: { check: trackLives, needsObstacle: true, goalCount: 3 },
  'creer-variable': { check: createCounter, goalCount: 1 },
  compter: { check: countJumps },
  'double-commande': { check: secondKey, goalCount: 1 },
  message: { check: addMessage, needsObstacle: true, goalCount: 1 },
  vitesse: { check: changeSpeed, needsObstacle: true, needsCube: false },
};

const extensionHelpers = {traceProject, close, globalVariable, variableEquals, eventStacks, field, input, sameBroadcast, START, FLOOR, OBSTACLE_START};

function validateExtension(vm, mission) {
  const unchecked = mission.goals.map(() => false);
  if (!vm?.runtime?.targets?.length) return retry('Attends que le projet Scratch soit chargé.', unchecked);
  const characters = actors(vm);
  if (!characters.cube || (mission.includeObstacle && !characters.obstacle)) {
    return retry('Il manque un des personnages. Recharge le projet de départ.', unchecked);
  }
  const checks = mission.check(characters, extensionHelpers);
  const goals = mission.goals.map((_, index) => Boolean(checks[index]));
  const pending = goals.indexOf(false);
  return pending === -1
    ? {passed: true, goals, message: 'Mission validée. Ton programme remplit tous les objectifs.'}
    : retry(mission.goals[pending].help, goals);
}

export async function validateMission(vm, id, activity = {}) {
  const extension = extensionById(id);
  if (extension) return validateExtension(vm, extension);
  if (!Object.hasOwn(CHECKS, id)) return retry('Cette mission n’est pas disponible.', []);
  const mission = CHECKS[id];
  const fillGoals = outcome => ({
    ...outcome,
    goals: outcome.goals ?? Array(mission.goalCount ?? 2).fill(outcome.passed),
  });
  if (!vm?.runtime?.targets?.length) return fillGoals(retry('Attends que le projet Scratch soit chargé, puis réessaie.'));
  const characters = actors(vm);
  if (mission.needsCube !== false && !characters.cube) return fillGoals(retry('Il manque le personnage Carré pour vérifier la mission.'));
  if (mission.needsObstacle && !characters.obstacle) return fillGoals(retry('Il manque le personnage Obstacle pour vérifier la mission.'));
  return fillGoals(mission.check(characters, activity));
}

function workshopScrolling({ cube, obstacle, stage }) {
  const flag = traceProject(obstacle, 'flag', { x: -110, y: -60 }, { foreverTurns: 2 });
  if (repeatsCrossing(flag)) return true;
  if (!cube || !flag.readable || !close(flag.state.x, OBSTACLE_START.x) || !close(flag.state.y, OBSTACLE_START.y)) return false;
  const departure = traceProject(cube, 'd', START);
  if (!departure.readable) return false;
  return Object.values(stage?.variables ?? {}).some(message => (
    message.type === 'broadcast_msg' && departure.broadcasts.some(sent => sameBroadcast(sent, message)) &&
    repeatsCrossing(traceProject(obstacle, message, flag.state, { foreverTurns: 2 }))
  ));
}

export function inspectWorkshopGoals(vm) {
  if (!vm?.runtime?.targets?.length) return Array(5).fill(false);
  const characters = actors(vm);
  const { cube, obstacle } = characters;
  const scrolling = obstacle ? workshopScrolling(characters) : false;
  if (!cube) return [false, false, scrolling, false, false];
  const touchingName = obstacle?.getName();
  const clear = traceProject(cube, 'flag', { x: 113, y: -24 }, { contact: false, touchingName });
  const placed = clear.readable && close(clear.state.x, START.x) && close(clear.state.y, FLOOR);
  const contact = obstacle && traceProject(cube, 'flag', START, { contact: true, touchingName });
  const stopsOnContact = Boolean(clear.readable && !clear.stopped && contact?.readable && contact.stopped);
  return [placed, oneJump(characters).passed, scrolling, stopsOnContact, countJumps(characters).passed];
}
