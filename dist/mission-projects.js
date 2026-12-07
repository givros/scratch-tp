import {packScratchProject} from './scratch.js';

export const missions = [
  {
    id: 'declencher', title: 'Déclenche le mouvement', topic: 'Événements',
    subtitle: 'Choisis ce qui lance le programme.',
    instruction: 'Emboîte le bloc qui fait monter le carré sous le bon bloc de départ. Sur la scène, compare le drapeau vert et la touche Espace. Le carré doit monter de 40 pas seulement avec Espace.',
  },
  {
    id: 'ordonner', title: 'Remets les blocs dans l’ordre', topic: 'Instructions',
    subtitle: 'Observe le résultat de chaque bloc.',
    instruction: 'Remets les blocs sous le drapeau dans le bon ordre. Le carré doit d’abord revenir au départ, ensuite monter de 40 pas, puis rester en haut une demi-seconde. Lance le programme pour observer le résultat.',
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
    id: 'deboguer', title: 'Corrige la collision', topic: 'Débogage',
    subtitle: 'Repère ce qui doit interrompre la partie.',
    instruction: 'Lance le jeu et observe pourquoi il s’arrête trop tôt. Dans le script du carré, remplace le test du bloc « si » pour arrêter la partie seulement au contact de l’obstacle. Vérifie sans sauter, puis utilise Espace pour essayer de le franchir.',
  },
  {
    id: 'compter', title: 'Compte les sauts', topic: 'Variables',
    subtitle: 'Enregistre le nombre de sauts dans une variable.',
    instruction: 'Dans Variables, crée Sauts pour tous les sprites. Au drapeau vert, le compteur repart à 0. Ajoute 1 seulement quand le carré commence un saut au sol. Lance le jeu, fais deux sauts, puis relance avec le drapeau.',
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
const speedVariable = 'vitesse-variable';
const numberInput = (value, type = 4) => [1, [type, String(value)]];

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

  function compare(type, axis, threshold) {
    const reporter = add(`motion_${axis}position`);
    const id = add(`operator_${type}`, undefined, {OPERAND1: [3, reporter, [10, '']], OPERAND2: numberInput(threshold, 10)});
    blocks[reporter].parent = id;
    return id;
  }

  function touching(name) {
    const menu = add('sensing_touchingobjectmenu', undefined, {}, {TOUCHINGOBJECTMENU: [name, null]}, {shadow: true});
    const id = add('sensing_touchingobject', undefined, {TOUCHINGOBJECTMENU: [1, menu]});
    blocks[menu].parent = id;
    return id;
  }

  function structure(opcode, key, inputs, test, body) {
    const id = add(opcode, key, inputs);
    if (test) attach(id, 'CONDITION', test);
    attach(id, 'SUBSTACK', body);
    return id;
  }

  const go = (x, y, key) => add('motion_gotoxy', key, {X: numberInput(x), Y: numberInput(y)});
  const changeY = (amount, key) => add('motion_changeyby', key, {DY: numberInput(amount)});
  const changeX = (amount, key) => add('motion_changexby', key, {DX: numberInput(amount)});
  const wait = (seconds, key) => add('control_wait', key, {DURATION: numberInput(seconds, 5)});

  return {
    blocks, chain, top, compare, go, changeY, changeX, wait, touching,
    flag: () => add('event_whenflagclicked', 'flag'),
    key: key => add('event_whenkeypressed', key.length === 1 ? `key-${key}` : key.replaceAll(' ', '-'), {}, {KEY_OPTION: [key, null]}),
    setSpeed: (value, key) => add('data_setvariableto', key, {VALUE: numberInput(value, 10)}, {VARIABLE: ['Vitesse', speedVariable]}),
    repeat: (count, body, key) => structure('control_repeat', key, {TIMES: numberInput(count, 6)}, null, body),
    until: (test, body, key) => structure('control_repeat_until', key, {}, test, body),
    forever: (body, key) => structure('control_forever', key, {}, null, body),
    when: (test, body, key) => structure('control_if', key, {}, test, body),
    stop: () => add('control_stop', 'stop', {}, {STOP_OPTION: ['all', null]}, {mutation: {tagName: 'mutation', children: [], hasnext: 'false'}}),
  };
}

function prepareGroundedJump(cube, top = 451) {
  const rise = cube.repeat(8, cube.chain(cube.changeY(8), cube.wait(.03)));
  const fall = cube.repeat(8, cube.chain(cube.changeY(-8), cube.wait(.03)));
  const jump = cube.when(cube.compare('equals', 'y', ground), cube.chain(rise, cube.wait(.35), fall), 'saut');
  cube.top(cube.chain(cube.key('space'), jump), top);
}

function prepareScrollingObstacle(obstacle) {
  const move = obstacle.chain(obstacle.changeX(-6), obstacle.wait(.03));
  const crossing = obstacle.until(obstacle.compare('lt', 'x', -230), move);
  obstacle.top(obstacle.chain(obstacle.flag(), obstacle.forever(obstacle.chain(obstacle.go(obstacleX, obstacleY), crossing))));
}

function coordinateMonitor(spriteName, axis, value) {
  return {
    id: `${spriteName}_${axis}position`, opcode: `motion_${axis}position`, spriteName, mode: 'default', params: {},
    value, visible: true, x: 7, y: 7, width: 0, height: 0, sliderMin: 0, sliderMax: 100, isDiscrete: true,
  };
}

const setups = {
  declencher(cube) {
    cube.top(cube.flag());
    cube.top(cube.key('space'), 145);
    cube.top(cube.changeY(40, 'monter'), 255);
  },
  ordonner(cube) {
    cube.top(cube.chain(cube.flag(), cube.wait(.5, 'pause'), cube.changeY(40, 'monter'), cube.go(cubeX, ground, 'depart')));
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
    obstacle.top(obstacle.chain(obstacle.flag(), obstacle.setSpeed(-4, 'init-vitesse'), obstacle.go(obstacleX, obstacleY, 'depart'), track));
    obstacle.top(obstacle.chain(obstacle.key('1'), obstacle.setSpeed(-4, 'lent')), 510);
    obstacle.top(obstacle.chain(obstacle.key('2'), obstacle.setSpeed(-4, 'rapide')), 630);
  },
};

const practiceMissions = [...missions, ...bonusMissions];
const coordinateMissions = ['declencher', 'ordonner', 'sauter', 'tester', 'double-commande'];

export function createMissionProject(id) {
  const mission = practiceMissions.find(mission => mission.id === id);
  if (!mission) throw new RangeError(`Mission inconnue : ${id}`);

  const cube = program(`${id}-carre`);
  const obstacle = program(`${id}-obstacle`);
  setups[id](cube, obstacle);

  const states = {};
  if (coordinateMissions.includes(id) || id === 'compter') states.obstacle = {visible: false};
  if (id === 'vitesse') states.stage = {variables: {[speedVariable]: ['Vitesse', -4]}};
  if (id === 'ordonner') states.cube = {y: -54};

  const monitors = [];
  if (coordinateMissions.includes(id)) monitors.push(coordinateMonitor('Carré', 'y', states.cube?.y ?? ground));
  if (id === 'defiler') monitors.push(coordinateMonitor('Obstacle', 'x', obstacleX));
  if (id === 'vitesse') monitors.push({
    id: speedVariable, opcode: 'data_variable', spriteName: null, mode: 'default', params: {VARIABLE: 'Vitesse'},
    value: -4, visible: true, x: 7, y: 7, width: 0, height: 0, sliderMin: 0, sliderMax: 100, isDiscrete: true,
  });

  return packScratchProject({blocks: {cube: cube.blocks, obstacle: obstacle.blocks}, states, monitors});
}
