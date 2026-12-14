import {packScratchProject} from './scratch.js';
import {extensionById, extensionMissions} from './extension-missions.js';

export const requiredMissions = [
  {
    id: 'lancer-scratch', title: 'Lance et arrête le projet', topic: 'Découvrir la scène', intro: true,
    subtitle: 'Clique sur le drapeau vert au-dessus de la scène. Regarde le carré bouger, puis clique sur le bouton rouge.',
  },
  {
    id: 'essayer-bloc', title: 'Essaie un bloc', topic: 'Déplacer un bloc', intro: true,
    subtitle: 'Prends le bloc bleu « avancer de 10 pas » à gauche. Glisse-le au milieu, puis clique dessus.',
  },
  {
    id: 'changer-valeur', title: 'Change le nombre', topic: 'Modifier un bloc', intro: true,
    subtitle: 'Dans le bloc au milieu, remplace 10 par 30 et appuie sur Entrée. Clique sur le bloc bleu pour l’essayer.',
  },
  {
    id: 'premier-script', title: 'Crée ton premier programme', topic: 'Assembler les blocs', intro: true,
    subtitle: 'Glisse le bloc bleu sous le bloc jaune, puis clique sur le drapeau vert pour lancer ton programme.',
  },
  {
    id: 'parler-carre', title: 'Fais parler le carré', topic: 'Modifier un texte', intro: true,
    subtitle: 'Dans le bloc violet, remplace « Bonjour ! » par « Salut ! ». Clique sur le bloc pour voir la bulle.',
  },
  {
    id: 'ajouter-bloc', title: 'Ajoute un bloc d’Apparence', topic: 'Trouver un bloc', intro: true,
    subtitle: 'À gauche, clique sur Apparence. Glisse « dire … pendant … secondes » sous le dernier bloc bleu. Clique sur le drapeau vert.',
  },
  {
    id: 'marquer-pause', title: 'Ajoute une pause', topic: 'Insérer un bloc', intro: true,
    subtitle: 'Glisse le bloc orange « attendre » entre les deux blocs « avancer ». Clique sur le drapeau vert et observe la pause.',
  },
  {
    id: 'enlever-bloc', title: 'Enlève le bloc de trop', topic: 'Supprimer un bloc', intro: true,
    subtitle: 'Fais un clic droit sur « avancer de −30 pas » et choisis « Supprimer le bloc ». Essaie avec le drapeau vert.',
  },
  {
    id: 'mini-programme-depart', title: 'Fais avancer et parler le carré', topic: 'Mini-programme', intro: true, checkpoint: true,
    subtitle: 'Au drapeau vert, fais avancer le carré de 30 pas. Attends 1 seconde, puis fais-lui dire « Salut ! ».',
  },
  {
    id: 'repeter-bloc', title: 'Répète un mouvement', topic: 'Répéter 4 fois', intro: true,
    subtitle: 'Glisse le bloc bleu dans « répéter 4 fois », juste au-dessus de « attendre ». Lance le drapeau vert.',
  },
  {
    id: 'decouverte-toujours', title: 'Avance en continu', topic: 'Répéter indéfiniment', intro: true,
    subtitle: 'Glisse « avancer de 20 pas » dans « répéter indéfiniment ». Clique sur le drapeau vert, puis sur le bouton rouge pour arrêter le carré.',
  },
  {
    id: 'decouverte-jusqua', title: 'Avance jusqu’au bord', topic: 'Répéter jusqu’à ce que', intro: true,
    subtitle: 'Glisse « touche le bord ? » dans le trou après « répéter jusqu’à ce que ». Clique sur le drapeau vert.',
  },
  {
    id: 'mini-programme-bord', title: 'Annonce l’arrivée au bord', topic: 'Mini-programme', intro: true, checkpoint: true,
    subtitle: 'Au drapeau vert, fais avancer le carré par petits pas jusqu’au bord droit. Le carré s’arrête au bord, puis dit « Arrivé ! ».',
  },
  {
    id: 'premier-si', title: 'Essaie une condition', topic: 'Si… alors', intro: true,
    subtitle: 'Glisse le bloc bleu dans le bloc orange « si ». Essaie Espace au sol, puis après avoir appuyé sur flèche haut.',
  },
  {
    id: 'decouverte-si-sinon', title: 'Fais parler le carré selon sa position', topic: 'Si… sinon', intro: true,
    subtitle: 'Glisse « Au sol » sous « alors » et « En l’air » sous « sinon ». Teste Espace au sol puis en l’air.',
  },
  {
    id: 'decouverte-et', title: 'Réunis deux conditions', topic: 'Opérateur ET', intro: true,
    subtitle: 'Emboîte les deux tests dans « et ». Essaie Flèche droite puis Espace. Appuie aussi sur Flèche haut et réessaie Espace.',
  },
  {
    id: 'decouverte-ou', title: 'Valide avec l’une des conditions', topic: 'Opérateur OU', intro: true,
    subtitle: 'Emboîte les deux tests dans « ou ». Le carré doit dire « Bravo ! » si tu utilises flèche droite ou flèche haut, puis Espace.',
  },
  {
    id: 'mini-programme-regle', title: 'Donne une réponse selon la position', topic: 'Mini-programme', intro: true, checkpoint: true,
    subtitle: 'Avec Espace, dis « Bravo ! » si le carré est à x = 60 ET y = −52. Dans les autres cas, dis « Réessaie ! ».',
  },
  {
    id: 'creer-variable', title: 'Crée le compteur de sauts', topic: 'Première variable', intro: true,
    subtitle: 'À gauche, clique sur Variables, puis sur « Créer une variable ». Nomme-la Sauts et choisis « Pour tous les sprites ».',
  },
  {
    id: 'decouverte-variable', title: 'Fais évoluer le compteur', topic: 'Initialiser et incrémenter', intro: true,
    subtitle: 'Branche « mettre Sauts à 0 » sous le drapeau et « ajouter 1 à Sauts » sous Espace. Vérifie le compteur sur la scène.',
  },
  {
    id: 'decouverte-total', title: 'Additionne les pièces et le bonus', topic: 'Additionner deux variables', intro: true,
    subtitle: 'Glisse Pièces et Bonus dans « + ». Place le calcul dans « mettre Score à » sous Espace, puis essaie la touche.',
  },
  {
    id: 'decouverte-calcul', title: 'Double les points des sauts', topic: 'Multiplier une variable', intro: true,
    subtitle: 'Glisse Sauts dans le bloc vert « 0 * 2 ». Place le calcul dans « mettre Score à » sous Espace, puis essaie la touche.',
  },
  {
    id: 'mini-programme-score', title: 'Programme un score de jetons', topic: 'Mini-programme', intro: true, checkpoint: true,
    subtitle: 'Crée Jetons et Score. Au drapeau, remets les deux à zéro. Espace ajoute un jeton. Avec D, Score prend le triple de Jetons.',
  },
  {
    id: 'choisir-touche', title: 'Choisis la touche du carré', topic: 'Clavier', bridge: true,
    subtitle: 'Dans le bloc jaune, clique sur « espace » et choisis « flèche droite ». Essaie cette touche.',
  },
  {
    id: 'declencher', title: 'Déclenche le mouvement', topic: 'Événements',
    subtitle: 'Branche le bloc bleu sous le bloc jaune de la touche Espace. Appuie sur Espace pour faire monter le carré.',
  },
  {
    id: 'positionner', title: 'Place le carré au bon endroit', topic: 'Coordonnées',
    subtitle: 'Dans « aller à », règle x sur 60 et y sur −40. Clique sur le drapeau vert pour voir la nouvelle position.',
  },
  {
    id: 'ordonner', title: 'Remets les blocs dans l’ordre', topic: 'Instructions',
    subtitle: 'Place les blocs pour que le carré reparte du sol, monte puis marque une pause. Essaie avec le drapeau vert.',
  },
  {
    id: 'costumes', title: 'Fais briller le carré', topic: 'Costumes',
    subtitle: 'Ouvre Costumes pour voir les deux dessins. Dans Code, fais briller le carré un court instant avec Espace.',
  },
  {
    id: 'sauter', title: 'Fabrique le saut', topic: 'Boucles',
    subtitle: 'Change le nombre de répétitions dans les deux boucles. Le carré doit atteindre le repère puis revenir au sol.',
  },
  {
    id: 'tester', title: 'Autorise un seul saut', topic: 'Conditions',
    subtitle: 'Teste Espace au sol et en l’air. Corrige le « si » pour empêcher un deuxième saut en l’air.',
  },
  {
    id: 'defiler', title: 'Fais défiler l’obstacle', topic: 'Mouvement', actor: 'Obstacle',
    subtitle: 'Règle le déplacement de l’obstacle vers la gauche. Branche son retour à droite à la fin de la traversée.',
  },
  {
    id: 'recommencer', title: 'Enchaîne les traversées', topic: 'Boucles', actor: 'Obstacle',
    subtitle: 'Place la traversée et le retour dans « répéter indéfiniment ». Vérifie que le trajet recommence tout seul.',
  },
  {
    id: 'deboguer', title: 'Corrige la collision', topic: 'Débogage',
    subtitle: 'Lance le jeu. Change le test du carré pour que la partie s’arrête seulement quand il touche l’obstacle.',
  },
  {
    id: 'compter', title: 'Compte les sauts', topic: 'Variables',
    subtitle: 'Crée Sauts, puis règle son départ à zéro. Ajoute 1 seulement quand le carré saute depuis le sol.',
  },
  {
    id: 'premier-message', title: 'Envoie ton premier message', topic: 'Premier message', bridge: true,
    subtitle: 'Glisse « envoyer à tous Départ » sous le bloc jaune de la touche D. Appuie sur D et observe l’obstacle.',
  },
  {
    id: 'signal', title: 'Donne le signal de départ', topic: 'Messages',
    subtitle: 'Envoie Départ avec D chez Carré. Chez Obstacle, branche le défilement au bloc qui reçoit Départ.',
  },
  {
    id: 'vies', title: 'Donne trois vies au carré', topic: 'Variables',
    subtitle: 'Fais démarrer le carré avec 3 vies. Retire une vie à chaque contact et arrête le jeu à zéro.',
  },
];

export const missions = [...requiredMissions, ...extensionMissions];

export const bonusMissions = [
  {
    id: 'double-commande', title: 'Ajoute une deuxième commande', topic: 'Événements', prerequisite: 'declencher',
    subtitle: 'Deux touches déclenchent le même mouvement.',
  },
  {
    id: 'message', title: 'Annonce la fin de partie', topic: 'Apparence', prerequisite: 'deboguer',
    subtitle: 'Affiche un message au moment de la collision.',
  },
  {
    id: 'vitesse', title: 'Change la vitesse de l’obstacle', topic: 'Variables', actor: 'Obstacle', prerequisite: 'compter',
    subtitle: 'Utilise une variable pour régler la difficulté.',
  },
];

const ground = -100;
const cubeX = -145;
const obstacleX = 225;
const obstacleY = -102;
const SPEED = {id: 'vitesse-variable', name: 'Vitesse'};
const LIVES = {id: 'vies-variable', name: 'Vies'};
const START_SIGNAL = {id: 'signal-depart', name: 'Départ'};
const JUMPS = {id: 'sauts-variable', name: 'Sauts'};
const COINS = {id: 'pieces-variable', name: 'Pièces'};
const BONUS = {id: 'bonus-variable', name: 'Bonus'};
const SCORE = {id: 'score-variable', name: 'Score'};
const numberInput = (value, type = 4) => [1, [type, String(value)]];
const variableField = ({id, name}) => ({VARIABLE: [name, id]});

export function createProgram(prefix) {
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

  function top(id, y = 44, x = 38) {
    Object.assign(blocks[id], {topLevel: true, x, y});
  }

  function attach(id, slot, block) {
    const previous = blocks[id].inputs[slot];
    blocks[id].inputs[slot] = previous?.[0] === 1 ? [3, block, previous[1]] : [2, block];
    blocks[block].parent = id;
  }

  function compareReporter(type, reporter, threshold, key) {
    const id = add(`operator_${type}`, key, {OPERAND1: [3, reporter, [10, '']], OPERAND2: numberInput(threshold, 10)});
    blocks[reporter].parent = id;
    return id;
  }

  function touching(name, key) {
    const menu = add('sensing_touchingobjectmenu', undefined, {}, {TOUCHINGOBJECTMENU: [name, null]}, {shadow: true});
    const id = add('sensing_touchingobject', key, {TOUCHINGOBJECTMENU: [1, menu]});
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
  const glide = (seconds, x, y, key) => add('motion_glidesecstoxy', key, {SECS: numberInput(seconds), X: numberInput(x), Y: numberInput(y)});
  const moveSteps = (steps, key) => add('motion_movesteps', key, {STEPS: numberInput(steps)});
  const changeY = (amount, key) => add('motion_changeyby', key, {DY: numberInput(amount)});
  const changeX = (amount, key) => add('motion_changexby', key, {DX: numberInput(amount)});
  const wait = (seconds, key) => add('control_wait', key, {DURATION: numberInput(seconds, 5)});
  const say = (message, seconds, key) => add('looks_sayforsecs', key, {MESSAGE: [1, [10, message]], SECS: numberInput(seconds)});

  return {
    blocks, add, attach, chain, top, go, glide, moveSteps, changeY, changeX, wait, say, touching, useCostume,
    compare: (type, axis, threshold, key) => compareReporter(type, add(`motion_${axis}position`), threshold, key),
    compareVariable: (type, variable, threshold, key) => compareReporter(type, add('data_variable', undefined, {}, variableField(variable)), threshold, key),
    setX: (x, key) => add('motion_setx', key, {X: numberInput(x)}),
    setY: (y, key) => add('motion_sety', key, {Y: numberInput(y)}),
    flag: () => add('event_whenflagclicked', 'flag'),
    key: key => add('event_whenkeypressed', key.length === 1 ? `key-${key}` : key.replaceAll(' ', '-'), {}, {KEY_OPTION: [key, null]}),
    send: ({id, name}, key) => add('event_broadcast', key, {BROADCAST_INPUT: [1, [11, name, id]]}),
    receive: ({id, name}, key) => add('event_whenbroadcastreceived', key, {}, {BROADCAST_OPTION: [name, id]}),
    setVariable: (variable, value, key) => add('data_setvariableto', key, {VALUE: numberInput(value, 10)}, variableField(variable)),
    changeVariable: (variable, amount, key) => add('data_changevariableby', key, {VALUE: numberInput(amount)}, variableField(variable)),
    variable: (variable, key) => add('data_variable', key, {}, variableField(variable)),
    arithmetic: (type, second, key) => add(`operator_${type}`, key, {NUM1: numberInput(0), NUM2: numberInput(second)}),
    logic: (type, key) => add(`operator_${type}`, key),
    repeat: (count, body, key) => structure('control_repeat', key, {TIMES: numberInput(count, 6)}, null, body),
    until: (test, body, key) => structure('control_repeat_until', key, {}, test, body),
    waitUntil: (test, key) => structure('control_wait_until', key, {}, test),
    forever: (body, key) => structure('control_forever', key, {}, null, body),
    when: (test, body, key) => structure('control_if', key, {}, test, body),
    whenElse: (test, key) => structure('control_if_else', key, {}, test),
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

function prepareLogicDiscovery(cube, operation) {
  const condition = cube.when(cube.logic(operation, 'logique'), cube.say('Bravo !', 1, 'bravo'), 'choix');
  cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart')));
  cube.top(cube.chain(cube.key('space'), condition), 178);
  cube.top(cube.compare('equals', 'x', -60, 'test-x'), 414);
  cube.top(cube.compare('equals', 'y', -52, 'test-y'), 482);
  cube.top(cube.chain(cube.key('right arrow'), cube.setX(-60, 'a-droite')), 567);
  cube.top(cube.chain(cube.key('up arrow'), cube.setY(-52, 'en-air')), 710);
}

const setups = {
  'lancer-scratch'(cube) {
    const crossing = cube.chain(cube.glide(2, 145, ground, 'droite'), cube.glide(2, cubeX, ground, 'gauche'));
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart'), cube.forever(crossing)));
  },
  'essayer-bloc'() {},
  'changer-valeur'(cube) {
    cube.top(cube.moveSteps(10, 'avance'));
  },
  'premier-script'(cube) {
    cube.top(cube.flag());
    cube.top(cube.moveSteps(30, 'avance'), 171);
  },
  'parler-carre'(cube) {
    cube.top(cube.say('Bonjour !', 2, 'message'));
  },
  'ajouter-bloc'(cube) {
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart'), cube.moveSteps(30, 'avance')));
  },
  'marquer-pause'(cube) {
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart'), cube.moveSteps(30, 'avance'), cube.moveSteps(30, 'avance-encore')));
    cube.top(cube.wait(1, 'pause'), 276);
  },
  'enlever-bloc'(cube) {
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart'), cube.moveSteps(30, 'avance'), cube.moveSteps(-30, 'recul')));
  },
  'mini-programme-depart'() {},
  'decouverte-toujours'(cube) {
    const reset = cube.when(cube.touching('_edge_'), cube.go(cubeX, ground, 'retour'), 'au-bord');
    const repetition = cube.forever(cube.chain(cube.wait(.25, 'pause'), reset), 'boucle');
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart'), repetition));
    cube.top(cube.moveSteps(20, 'avance'), 463);
  },
  'decouverte-jusqua'(cube) {
    const movement = cube.chain(cube.moveSteps(20, 'avance'), cube.wait(.12, 'pause'));
    const repetition = cube.until(null, movement, 'boucle');
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart'), repetition));
    cube.top(cube.touching('_edge_', 'bord'), 390);
  },
  'mini-programme-bord'() {},
  'decouverte-si-sinon'(cube) {
    const choice = cube.whenElse(cube.compare('equals', 'y', ground), 'choix');
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart')));
    cube.top(cube.chain(cube.key('space'), choice), 183);
    cube.top(cube.say('Au sol', 1, 'sol'), 491);
    cube.top(cube.say('En l’air', 1, 'air'), 567);
    cube.top(cube.chain(cube.key('up arrow'), cube.setY(-52, 'en-air')), 658);
  },
  'decouverte-et'(cube) {
    prepareLogicDiscovery(cube, 'and');
  },
  'decouverte-ou'(cube) {
    prepareLogicDiscovery(cube, 'or');
  },
  'mini-programme-regle'(cube) {
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart')));
    cube.top(cube.chain(cube.key('right arrow'), cube.setX(60, 'a-droite')), 185);
    cube.top(cube.chain(cube.key('up arrow'), cube.setY(-52, 'en-air')), 326);
  },
  'decouverte-variable'(cube) {
    cube.top(cube.flag());
    cube.top(cube.setVariable(JUMPS, 0, 'remise-zero'), 143);
    cube.top(cube.key('space'), 245);
    cube.top(cube.changeVariable(JUMPS, 1, 'increment'), 337);
  },
  'decouverte-total'(cube) {
    const setCoins = cube.setVariable(COINS, 3, 'init-pieces');
    const setBonus = cube.setVariable(BONUS, 2, 'init-bonus');
    cube.top(cube.chain(cube.flag(), setCoins, setBonus, cube.setVariable(SCORE, 0, 'init-score')));
    cube.top(cube.chain(cube.key('space'), cube.setVariable(SCORE, 0, 'score')), 282);
    cube.top(cube.arithmetic('add', 0, 'somme'), 435);
    cube.top(cube.variable(COINS, 'pieces'), 505);
    cube.top(cube.variable(BONUS, 'bonus'), 505, 163);
    cube.top(cube.chain(cube.key('d'), cube.changeVariable(COINS, 1, 'plus-piece')), 593);
    cube.top(cube.chain(cube.key('b'), cube.changeVariable(BONUS, 1, 'plus-bonus')), 735);
  },
  'decouverte-calcul'(cube) {
    const setJumps = cube.setVariable(JUMPS, 3, 'init-sauts');
    cube.top(cube.chain(cube.flag(), setJumps, cube.setVariable(SCORE, 0, 'init-score')));
    cube.top(cube.chain(cube.key('space'), cube.setVariable(SCORE, 0, 'score')), 234);
    cube.top(cube.arithmetic('multiply', 2, 'double'), 386);
    cube.top(cube.variable(JUMPS, 'sauts'), 386, 201);
    cube.top(cube.chain(cube.key('d'), cube.changeVariable(JUMPS, 1, 'plus-saut')), 480);
  },
  'mini-programme-score'() {},
  'choisir-touche'(cube) {
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart')));
    cube.top(cube.chain(cube.key('space'), cube.moveSteps(30, 'avance')), 171);
  },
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
  'repeter-bloc'(cube) {
    const repetition = cube.repeat(4, cube.wait(.25, 'pause'), 'boucle');
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart'), repetition));
    cube.top(cube.moveSteps(20, 'avance'), 335);
  },
  sauter(cube) {
    const rise = cube.repeat(5, cube.chain(cube.changeY(8), cube.wait(.09)), 'montee');
    const fall = cube.repeat(5, cube.chain(cube.changeY(-8), cube.wait(.09)), 'descente');
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground), rise, cube.wait(.35), fall));
  },
  'premier-si'(cube) {
    const condition = cube.when(cube.compare('equals', 'y', ground), null, 'condition');
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart')));
    cube.top(cube.chain(cube.key('space'), condition), 192);
    cube.top(cube.changeY(40, 'monter'), 412);
    cube.top(cube.chain(cube.key('up arrow'), cube.go(cubeX, -52, 'en-air')), 488);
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
  'creer-variable'() {},
  compter(cube) {
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart')));
    prepareGroundedJump(cube, 193);
  },
  'premier-message'(cube, obstacle) {
    cube.top(cube.chain(cube.flag(), cube.go(cubeX, ground, 'depart')));
    cube.top(cube.key('d'), 184);
    cube.top(cube.send(START_SIGNAL, 'envoi'), 284);
    obstacle.top(obstacle.chain(obstacle.flag(), obstacle.go(obstacleX, obstacleY, 'depart')));
    obstacle.top(obstacle.chain(obstacle.receive(START_SIGNAL, 'reception'), obstacle.changeX(-60, 'recul')), 184);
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

const practiceMissions = [...requiredMissions, ...bonusMissions];
const coordinateMissions = ['declencher', 'ordonner', 'sauter', 'tester', 'double-commande'];
const startingVariables = {
  vitesse: [[SPEED, -4]],
  vies: [[LIVES, 1]],
  'decouverte-variable': [[JUMPS, 3]],
  'decouverte-total': [[COINS, 3], [BONUS, 2], [SCORE, 0]],
  'decouverte-calcul': [[JUMPS, 3], [SCORE, 0]],
};

export function getMissionProjectOptions(id) {
  const mission = practiceMissions.find(mission => mission.id === id);
  if (!mission) throw new RangeError(`Mission inconnue : ${id}`);

  const states = {};
  if (coordinateMissions.includes(id) || ['positionner', 'costumes', 'compter'].includes(id)) {
    states.obstacle = {visible: false};
  }
  if (id === 'signal' || id === 'premier-message') states.stage = {broadcasts: {[START_SIGNAL.id]: START_SIGNAL.name}};
  if (id === 'ordonner') states.cube = {y: -54};

  const monitors = [];
  if (coordinateMissions.includes(id)) monitors.push(coordinateMonitor('Carré', 'y', states.cube?.y ?? ground));
  if (['positionner', 'decouverte-et', 'decouverte-ou', 'mini-programme-regle'].includes(id)) {
    monitors.push(coordinateMonitor('Carré', 'x', cubeX), coordinateMonitor('Carré', 'y', ground, 39));
  }
  if (['defiler', 'recommencer'].includes(id)) monitors.push(coordinateMonitor('Obstacle', 'x', obstacleX));
  const variables = startingVariables[id];
  if (variables) {
    states.stage = {variables: Object.fromEntries(variables.map(([{id, name}, value]) => [id, [name, value]]))};
    for (const [index, [variable, value]] of variables.entries()) {
      monitors.push({
        id: variable.id, opcode: 'data_variable', spriteName: null, mode: 'default', params: {VARIABLE: variable.name},
        value, visible: true, x: 7, y: 7 + index * 26, width: 0, height: 0, sliderMin: 0, sliderMax: 100, isDiscrete: true,
      });
    }
  }

  return {
    states, monitors,
    cubeFlash: id === 'costumes',
    includeObstacle: !mission.intro && (!mission.bridge || id === 'premier-message'),
  };
}

export function createMissionProject(id, {solved = false} = {}) {
  const cube = createProgram(`${id}-carre`);
  const obstacle = createProgram(`${id}-obstacle`);
  const extension = extensionById(id);
  let options;
  if (extension) {
    const states = {};
    const monitors = [];
    extension.build({cube, obstacle, states, monitors}, solved);
    options = {states, monitors, includeObstacle: extension.includeObstacle === true, cubeFlash: extension.cubeFlash === true};
  } else {
    options = getMissionProjectOptions(id);
    setups[id](cube, obstacle);
  }
  return packScratchProject({
    blocks: {cube: cube.blocks, obstacle: obstacle.blocks},
    ...options,
  });
}
