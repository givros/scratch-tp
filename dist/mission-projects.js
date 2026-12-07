import {packScratchProject} from './scratch.js';

export const missions = [
  {
    id: 'declencher', title: 'Déclenche le mouvement', topic: 'Événements',
    subtitle: 'Choisis ce qui lance le programme.',
    instruction: 'Emboîte le bloc qui fait monter le carré sous le bon bloc de départ. Sur la scène, compare le drapeau vert et la touche Espace. Le carré doit monter de 40 pas seulement avec Espace.',
  },
  {
    id: 'positionner', title: 'Place le carré au bon endroit', topic: 'Coordonnées',
    subtitle: 'Utilise x et y pour viser un point précis.',
    instruction: 'Modifie les deux valeurs du bloc « aller à » pour que le carré se place en x = 60 et y = −40 au drapeau vert. Vérifie les deux valeurs affichées sur la scène.',
  },
  {
    id: 'ordonner', title: 'Remets les blocs dans l’ordre', topic: 'Instructions',
    subtitle: 'Observe le résultat de chaque bloc.',
    instruction: 'Remets les blocs sous le drapeau dans le bon ordre. Le carré doit d’abord revenir au départ, ensuite monter de 40 pas, puis rester en haut une demi-seconde. Lance le programme pour observer le résultat.',
  },
  {
    id: 'costumes', title: 'Fais briller le carré', topic: 'Costumes',
    subtitle: 'Change son apparence le temps d’un éclair.',
    instruction: 'Quand tu appuies sur Espace, le carré doit prendre le costume « Carré éclairé » pendant au moins 0,4 seconde, puis reprendre le costume « Carré ». Garde le costume normal au drapeau vert.',
  },
  {
    id: 'sauter', title: 'Fabrique le saut', topic: 'Boucles',
    subtitle: 'Répète un petit mouvement pour créer un saut.',
    instruction: 'Règle les nombres de tours des deux boucles. Quand tu cliques sur le drapeau, le carré doit monter jusqu’à y = −36 ou plus haut, puis revenir à y = −100. Observe l’ordonnée y sur la scène pour vérifier.',
  },
  {
    id: 'tester', title: 'Autorise un seul saut', topic: 'Conditions',
    subtitle: 'Décide quand le carré a le droit de sauter.',
    instruction: 'Remplace le bloc vert de comparaison pour qu’Espace fasse monter le carré seulement au sol. Clique sur le drapeau pour partir du sol. Utilise ensuite la flèche Haut pour placer le carré en l’air et reteste Espace.',
  },
  {
    id: 'defiler', title: 'Fais défiler l’obstacle', topic: 'Mouvement', actor: 'Obstacle',
    subtitle: 'Règle le déplacement et fais revenir l’obstacle.',
    instruction: 'Règle le déplacement pour que l’obstacle avance de 4 à 8 pas par tour vers la gauche. Branche le bloc libre qui le remet à droite une fois la traversée terminée. Lance le drapeau pour tester le trajet.',
  },
  {
    id: 'recommencer', title: 'Enchaîne les traversées', topic: 'Boucles', actor: 'Obstacle',
    subtitle: 'Fais revenir l’obstacle encore et encore.',
    instruction: 'L’obstacle traverse déjà la scène et revient à droite une fois. Fais répéter la traversée et le retour, puis observe au moins deux traversées sans recliquer sur le drapeau.',
  },
  {
    id: 'deboguer', title: 'Corrige la collision', topic: 'Débogage',
    subtitle: 'Repère ce qui doit interrompre la partie.',
    instruction: 'Lance le jeu et observe pourquoi il s’arrête trop tôt. Dans le script du carré, remplace le test du bloc « si » pour arrêter la partie seulement au contact de l’obstacle. Vérifie sans sauter, puis utilise Espace pour essayer de le franchir.',
  },
  {
    id: 'compter', title: 'Compte les sauts', topic: 'Variables',
    subtitle: 'Enregistre le nombre de sauts dans une variable.',
    instruction: 'Dans Variables, crée Sauts pour tous les sprites. Au drapeau vert, le compteur repart à 0. Ajoute 1 seulement quand le carré commence un saut au sol. Lance le jeu, fais deux sauts, puis relance avec le drapeau.',
  },
  {
    id: 'signal', title: 'Donne le signal de départ', topic: 'Messages',
    subtitle: 'Fais communiquer le carré et l’obstacle.',
    instruction: 'Relie les deux blocs libres du carré pour que la touche D envoie « Départ ». Déplace le défilement de l’obstacle sous « quand je reçois Départ ». Au drapeau, l’obstacle doit se placer à droite et attendre D.',
  },
  {
    id: 'vies', title: 'Donne trois vies au carré', topic: 'Variables',
    subtitle: 'Décompte les contacts jusqu’à la fin de partie.',
    instruction: 'Au drapeau vert, le compteur Vies doit partir à 3. Chaque nouveau contact enlève une vie. Corrige la comparaison pour arrêter le jeu quand Vies atteint 0.',
  },
];

export const bonusMissions = [
  {
    id: 'double-commande', title: 'Ajoute une deuxième commande', topic: 'Événements', prerequisite: 'declencher',
    subtitle: 'Deux touches déclenchent le même mouvement.',
    instruction: 'Espace fait déjà monter le carré de 40 pas. Ajoute un deuxième programme pour que Flèche haut fasse la même chose. Clique sur le drapeau pour replacer le carré avant le test de chaque touche.',
  },
  {
    id: 'message', title: 'Annonce la fin de partie', topic: 'Apparence', prerequisite: 'deboguer',
    subtitle: 'Affiche un message au moment de la collision.',
    instruction: 'Ajoute un bloc « dire … pendant … secondes ». Le carré doit annoncer la fin de partie pendant au moins une seconde quand il touche l’obstacle, puis seulement arrêter le jeu. Choisis le texte du message.',
  },
  {
    id: 'vitesse', title: 'Change la vitesse de l’obstacle', topic: 'Variables', actor: 'Obstacle', prerequisite: 'compter',
    subtitle: 'Utilise une variable pour régler la difficulté.',
    instruction: 'Règle Vitesse à −4 avec la touche 1 et à −8 avec la touche 2. Place le bloc ovale Vitesse dans « ajouter … à x » pour que l’obstacle utilise cette valeur. Change de vitesse pendant qu’il traverse la scène.',
  },
];

const ground = -100;
const cubeX = -145;
const obstacleX = 225;
const obstacleY = -102;
const SPEED = {id: 'vitesse-variable', name: 'Vitesse'};
const LIVES = {id: 'vies-variable', name: 'Vies'};
const START_SIGNAL = {id: 'signal-depart', name: 'Départ'};
const numberInput = (value, type = 4) => [1, [type, String(value)]];
const variableField = ({id, name}) => ({VARIABLE: [name, id]});

function program(prefix) {
  const blocks = {};
  let sequence = 0;

  function add(opcode, key, inputs = {}, fields = {}, extra = {}) {
    const id = `${prefix}-${key ?? ++sequence}`;
    if (Object.hasOwn(blocks, id)) throw new Error(`Identifiant de bloc déjà utilisé : ${id}`);
    blocks[id] = {opcode, next: null, parent: null, inputs, fields, shadow: false, topLevel: false, ...extra};
    return id;
  }

  function chain(first, ...nextBlocks) {
    let previous = first;
    for (const id of nextBlocks) {
      blocks[previous].next = id;
      blocks[id].parent = previous;
      previous = id;
    }
    return first;
  }

  function top(id, y = 44) {
    Object.assign(blocks[id], {topLevel: true, x: 38, y});
  }

  function attach(id, slot, block) {
    blocks[id].inputs[slot] = [2, block];
    blocks[block].parent = id;
  }

  function compareReporter(type, reporter, threshold, key) {
    const id = add(`operator_${type}`, key, {OPERAND1: [3, reporter, [10, '']], OPERAND2: numberInput(threshold, 10)});
    blocks[reporter].parent = id;
    return id;
  }

  function touching(name) {
    const menu = add('sensing_touchingobjectmenu', undefined, {}, {TOUCHINGOBJECTMENU: [name, null]}, {shadow: true});
    const id = add('sensing_touchingobject', undefined, {TOUCHINGOBJECTMENU: [1, menu]});
    blocks[menu].parent = id;
    return id;
  }

  function useCostume(name, key) {
    const menu = add('looks_costume', undefined, {}, {COSTUME: [name, null]}, {shadow: true});
    const id = add('looks_switchcostumeto', key, {COSTUME: [1, menu]});
    blocks[menu].parent = id;
    return id;
  }

  function structure(opcode, key, inputs, test, body) {
    const id = add(opcode, key, inputs);
    if (test) attach(id, 'CONDITION', test);
    if (body) attach(id, 'SUBSTACK', body);
    return id;
  }

  const go = (x, y, key) => add('motion_gotoxy', key, {X: numberInput(x), Y: numberInput(y)});
  const changeY = (amount, key) => add('motion_changeyby', key, {DY: numberInput(amount)});
  const changeX = (amount, key) => add('motion_changexby', key, {DX: numberInput(amount)});
  const wait = (seconds, key) => add('control_wait', key, {DURATION: numberInput(seconds, 5)});

  return {
    blocks, chain, top, go, changeY, changeX, wait, touching, useCostume,
    compare: (type, axis, threshold) => compareReporter(type, add(`motion_${axis}position`), threshold),
    compareVariable: (type, variable, threshold, key) => compareReporter(type, add('data_variable', undefined, {}, variableField(variable)), threshold, key),
    flag: () => add('event_whenflagclicked', 'flag'),
    key: key => add('event_whenkeypressed', key.length === 1 ? `key-${key}` : key.replaceAll(' ', '-'), {}, {KEY_OPTION: [key, null]}),
    send: ({id, name}, key) => add('event_broadcast', key, {BROADCAST_INPUT: [1, [11, name, id]]}),
    receive: ({id, name}, key) => add('event_whenbroadcastreceived', key, {}, {BROADCAST_OPTION: [name, id]}),
    setVariable: (variable, value, key) => add('data_setvariableto', key, {VALUE: numberInput(value, 10)}, variableField(variable)),
    changeVariable: (variable, amount, key) => add('data_changevariableby', key, {VALUE: numberInput(amount)}, variableField(variable)),
    repeat: (count, body, key) => structure('control_repeat', key, {TIMES: numberInput(count, 6)}, null, body),
    until: (test, body, key) => structure('control_repeat_until', key, {}, test, body),
    waitUntil: (test, key) => structure('control_wait_until', key, {}, test),
    forever: (body, key) => structure('control_forever', key, {}, null, body),
    when: (test, body, key) => structure('control_if', key, {}, test, body),
    not(test) {
      const id = add('operator_not');
      attach(id, 'OPERAND', test);
      return id;
    },
    stop: () => add('control_stop', 'stop', {}, {STOP_OPTION: ['all', null]}, {mutation: {tagName: 'mutation', children: [], hasnext: 'false'}}),
  };
}

function prepareGroundedJump(cube, top = 451) {
  const rise = cube.repeat(8, cube.chain(cube.changeY(8), cube.wait(.03)));
  const fall = cube.repeat(8, cube.chain(cube.changeY(-8), cube.wait(.03)));
  const jump = cube.when(cube.compare('equals', 'y', ground), cube.chain(rise, cube.wait(.35), fall), 'saut');
  cube.top(cube.chain(cube.key('space'), jump), top);
}

function makeCrossing(obstacle, key) {
  const move = obstacle.chain(obstacle.changeX(-6), obstacle.wait(.03));
  return obstacle.until(obstacle.compare('lt', 'x', -230), move, key);
}

function prepareScrollingObstacle(obstacle) {
  const crossing = makeCrossing(obstacle);
  obstacle.top(obstacle.chain(obstacle.flag(), obstacle.forever(obstacle.chain(obstacle.go(obstacleX, obstacleY), crossing))));
}

function coordinateMonitor(spriteName, axis, value, y = 7) {
  return {
    id: `${spriteName}_${axis}position`, opcode: `motion_${axis}position`, spriteName, mode: 'default', params: {},
    value, visible: true, x: 7, y, width: 0, height: 0, sliderMin: 0, sliderMax: 100, isDiscrete: true,
  };
}

const setups = {
  declencher(cube) {
    cube.top(cube.flag());
    cube.top(cube.key('space'), 145);
    cube.top(cube.changeY(40, 'monter'), 255);
  },
  positionner(cube) {
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'objectif')));
  },
  ordonner(cube) {
    cube.top(cube.chain(cube.flag(), cube.wait(.5, 'pause'), cube.changeY(40, 'monter'), cube.go(cubeX, ground, 'depart')));
  },
  costumes(cube) {
    cube.top(cube.chain(cube.flag(), cube.useCostume('Carré', 'normal')));
    cube.top(cube.key('space'), 192);
  },
  sauter(cube) {
    const rise = cube.repeat(5, cube.chain(cube.changeY(8), cube.wait(.09)), 'montee');
    const fall = cube.repeat(5, cube.chain(cube.changeY(-8), cube.wait(.09)), 'descente');
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground), rise, cube.wait(.35), fall));
  },
  tester(cube) {
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground)));
    const jump = cube.chain(cube.changeY(48), cube.wait(.25), cube.changeY(-48));
    cube.top(cube.chain(cube.key('space'), cube.when(cube.compare('gt', 'y', ground), jump, 'condition')), 196);
    cube.top(cube.chain(cube.key('up arrow'), cube.go(cubeX, -52)), 540);
  },
  defiler(_cube, obstacle) {
    const move = obstacle.chain(obstacle.changeX(6, 'avance'), obstacle.wait(.03));
    const crossing = obstacle.until(obstacle.compare('lt', 'x', -230), move, 'traversee');
    obstacle.top(obstacle.chain(obstacle.flag(), obstacle.go(obstacleX, obstacleY, 'depart'), crossing));
    obstacle.top(obstacle.go(obstacleX, obstacleY, 'retour'), 380);
  },
  recommencer(_cube, obstacle) {
    const crossing = makeCrossing(obstacle, 'traversee');
    obstacle.top(obstacle.chain(obstacle.flag(), obstacle.go(obstacleX, obstacleY, 'depart'), crossing, obstacle.go(obstacleX, obstacleY, 'retour')));
  },
  deboguer(cube, obstacle) {
    const test = cube.when(cube.compare('equals', 'y', ground), cube.stop(), 'collision');
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground), cube.wait(.1), cube.forever(test)));
    prepareGroundedJump(cube);
    prepareScrollingObstacle(obstacle);
  },
  compter(cube) {
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart')));
    prepareGroundedJump(cube, 193);
  },
  signal(cube, obstacle) {
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart')));
    cube.top(cube.key('d'), 184);
    cube.top(cube.send(START_SIGNAL, 'envoi'), 284);
    const crossing = makeCrossing(obstacle, 'traversee');
    const cycle = obstacle.forever(obstacle.chain(crossing, obstacle.go(obstacleX, obstacleY, 'retour')), 'defilement');
    obstacle.top(obstacle.chain(obstacle.flag(), obstacle.go(obstacleX, obstacleY, 'depart'), cycle));
    obstacle.top(obstacle.receive(START_SIGNAL, 'reception'), 468);
  },
  vies(cube, obstacle) {
    const end = cube.when(cube.compareVariable('gt', LIVES, 0, 'comparaison'), cube.stop(), 'fin');
    const waitForExit = cube.waitUntil(cube.not(cube.touching('Obstacle')), 'separation');
    const hit = cube.chain(cube.changeVariable(LIVES, -1, 'perte'), end, waitForExit);
    const collision = cube.when(cube.touching('Obstacle'), hit, 'collision');
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart'), cube.setVariable(LIVES, 1, 'init-vies'), cube.wait(.1), cube.forever(collision)));
    prepareGroundedJump(cube, 730);
    prepareScrollingObstacle(obstacle);
  },
  'double-commande'(cube) {
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart')));
    cube.top(cube.chain(cube.key('space'), cube.changeY(40, 'monter')), 193);
  },
  message(cube, obstacle) {
    const test = cube.when(cube.touching('Obstacle'), cube.stop(), 'collision');
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground), cube.wait(.1), cube.forever(test)));
    prepareGroundedJump(cube);
    prepareScrollingObstacle(obstacle);
  },
  vitesse(_cube, obstacle) {
    const move = obstacle.chain(obstacle.changeX(-4, 'avance'), obstacle.wait(.03));
    const crossing = obstacle.until(obstacle.compare('lt', 'x', -230), move, 'traversee');
    const track = obstacle.forever(obstacle.chain(crossing, obstacle.go(obstacleX, obstacleY, 'retour')));
    obstacle.top(obstacle.chain(obstacle.flag(), obstacle.setVariable(SPEED, -4, 'init-vitesse'), obstacle.go(obstacleX, obstacleY, 'depart'), track));
    obstacle.top(obstacle.chain(obstacle.key('1'), obstacle.setVariable(SPEED, -4, 'lent')), 510);
    obstacle.top(obstacle.chain(obstacle.key('2'), obstacle.setVariable(SPEED, -4, 'rapide')), 630);
  },
};

const practiceMissions = [...missions, ...bonusMissions];
const coordinateMissions = ['declencher', 'ordonner', 'sauter', 'tester', 'double-commande'];
const startingVariables = {vitesse: [SPEED, -4], vies: [LIVES, 1]};

export function createMissionProject(id) {
  const mission = practiceMissions.find(mission => mission.id === id);
  if (!mission) throw new RangeError(`Mission inconnue : ${id}`);

  const cube = program(`${id}-carre`);
  const obstacle = program(`${id}-obstacle`);
  setups[id](cube, obstacle);

  const states = {};
  if (coordinateMissions.includes(id) || ['positionner', 'costumes', 'compter'].includes(id)) states.obstacle = {visible: false};
  if (id === 'signal') states.stage = {broadcasts: {[START_SIGNAL.id]: START_SIGNAL.name}};
  if (id === 'ordonner') states.cube = {y: -54};

  const monitors = [];
  if (coordinateMissions.includes(id)) monitors.push(coordinateMonitor('Carré', 'y', states.cube?.y ?? ground));
  if (id === 'positionner') monitors.push(coordinateMonitor('Carré', 'x', cubeX), coordinateMonitor('Carré', 'y', ground, 39));
  if (['defiler', 'recommencer'].includes(id)) monitors.push(coordinateMonitor('Obstacle', 'x', obstacleX));
  if (Object.hasOwn(startingVariables, id)) {
    const [variable, value] = startingVariables[id];
    states.stage = {variables: {[variable.id]: [variable.name, value]}};
    monitors.push({
      id: variable.id, opcode: 'data_variable', spriteName: null, mode: 'default', params: {VARIABLE: variable.name},
      value, visible: true, x: 7, y: 7, width: 0, height: 0, sliderMin: 0, sliderMax: 100, isDiscrete: true,
    });
  }

  return packScratchProject({blocks: {cube: cube.blocks, obstacle: obstacle.blocks}, states, monitors, cubeFlash: id === 'costumes'});
}
