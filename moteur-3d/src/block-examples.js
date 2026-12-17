import { BEHAVIORS, NODES } from './nodes.js';
import { numbers } from './blocks.js';
import { studioBlock as b, studioOutputType } from './studio-blocks.js';
import { additionalObject } from './project.js';
import { suggestClips } from './player.js';
import { stack, condition } from './lessons/code-steps.js';
import { terrain } from './lessons/layout.js';

const help = {
  studio_playerJump:
    'Cette pile démarre quand le joueur appuie sur la touche choisie. Accroche « sauter » en dessous pour que le personnage saute à chaque appui.',
  studio_playerStart: 'Place ici ce qui doit arriver une seule fois au joueur, par exemple le réglage de sa caméra.',
  studio_playerTick:
    'Le jeu répète ces actions à chaque image pour le personnage choisi comme joueur. Place ici les blocs de déplacement et d’animation.',
  studio_tick: 'Cette pile recommence à chaque image. Elle sert par exemple à faire tourner un objet sans arrêt.',
  studio_scoreChanged:
    'Ce bloc déclenche la pile chaque fois que le total des points change. Évite de modifier le score dans cette même pile, sinon elle se relancera.',
  studio_send: 'Envoie le signal choisi à tous les objets. Ceux qui écoutent ce même signal lancent leur pile.',
  studio_receive: 'Cette pile démarre quand un objet envoie le signal qui porte exactement le même nom.',
  studio_contact:
    'Cette pile démarre au début du contact. Il faut se séparer puis se toucher à nouveau pour la relancer.',
  studio_constant: 'Glisse ce bloc dans une case de calcul pour lui donner une valeur fixe.',
  studio_enterMaterial: 'La pile démarre au moment où le personnage pose les pieds sur le sol choisi.',
  studio_cloneAt:
    'Crée une copie à l’endroit indiqué. Elle hérite du programme de l’objet et peut ensuite bouger toute seule.',
  studio_toward: 'À chaque image, fais un pas vers la cible. La vitesse indique la distance parcourue en une seconde.',
  studio_vector: 'Un vecteur réunit trois nombres dans un bloc. Pour indiquer une position, utilise X pour la gauche et la droite, Y pour la hauteur et Z pour la profondeur.',
  studio_timer:
    'La pile se déclenche une première fois après le délai indiqué en secondes, puis à intervalles réguliers. Ici, chaque déclenchement rapporte un point.',
  event_whenflagclicked: 'Dans ton jeu, cette pile démarre une seule fois quand tu cliques sur « Jouer ». Accroche les actions à exécuter au départ sous le drapeau vert.',
  event_whenkeypressed: 'Un appui sur la touche choisie lance les actions accrochées en dessous.',
  game_drive: 'Place ce bloc sous « à chaque image » ou dans « répéter indéfiniment ». L’objet avance tant que tu maintiens une touche de direction.',
  game_jump: 'Le personnage saute depuis le sol ou une plateforme. Indique la hauteur à atteindre au-dessus de son point de départ.',
  game_move: 'Le personnage avance dans la direction où il regarde. Un pas correspond à la largeur d’une case. Avec une valeur négative, il recule.',
  game_turn: 'Ajoute cet angle à la direction actuelle. Un quart de tour correspond à 90°.',
  game_face: 'Choisis une direction précise. Même si tu répètes ce bloc, l’objet garde cette direction.',
  game_change: 'Ajoute la distance à une coordonnée. X déplace de côté, Y en hauteur et Z en profondeur.',
  game_goto: 'Place l’objet aux coordonnées indiquées. Le centre du sol plat est en X 0, Y 0, Z 0.',
  game_axis: 'Lis une seule coordonnée de l’objet. Choisis Y pour mesurer la hauteur pendant un saut.',
  game_setsize: '100 % correspond à la taille de départ du modèle. 200 % double sa taille.',
  game_collect: 'Chaque objet touché du type choisi disparaît et rapporte un point. Ici, Zig ramasse un cristal.',
  game_scoreadd: 'Modifie le score sans effacer les points déjà gagnés. Un nombre négatif retire des points.',
  game_scoreset: 'Remplace le score. Mets-le à zéro pour commencer une nouvelle manche.',
  game_end:
    'Arrête les programmes et affiche le résultat choisi. Place ce bloc sous une condition pour décider quand la partie se termine.',
  game_score: 'Lis le total de points. Tous les objets de la scène partagent ce score.',
  game_ground: 'Pendant un saut, la réponse est fausse. Elle redevient vraie à l’atterrissage.',
  game_touch: 'La réponse devient vraie quand cet objet touche un objet visible du type choisi.',
  game_left:
    'Compte tous les objets visibles du type choisi. Quand il ne reste plus de cristal, le résultat vaut zéro.',
  control_forever: 'Glisse les actions à répéter à l’intérieur de la boucle. Le jeu les répète dans l’ordre jusqu’à la fin de la partie.',
  control_if: 'Glisse une condition dans le losange. Si elle est vraie, le jeu exécute les actions à l’intérieur du « si ». Sinon, il passe à la suite.',
  control_if_else: 'Glisse une condition dans le losange. Si elle est vraie, le jeu exécute les actions de la partie « alors ». Si elle est fausse, il exécute celles de la partie « sinon ».',
  control_wait: 'Fais une pause dans cette pile. Les autres objets peuvent continuer de bouger.',
  control_repeat:
    'Place les actions à répéter dans la boucle. Quand le nombre de répétitions est atteint, le jeu continue avec les blocs du dessous.',
  control_wait_until: 'Glisse une condition dans le losange. Cette pile attend qu’elle devienne vraie. Pendant ce temps, le reste du jeu continue.',
  control_repeat_until:
    'Le jeu répète les actions de la boucle tant que la condition est fausse. Si elle est déjà vraie au départ, il passe directement à la suite.',
  sensing_keypressed: 'La réponse reste vraie pendant tout le temps où la touche est enfoncée.',
  looks_hide: 'L’objet disparaît du jeu, mais ses piles peuvent encore le faire réapparaître.',
  looks_show: 'Un objet caché redevient visible au même endroit.',
  operator_equals: 'Compare les deux valeurs. La réponse est vraie seulement si elles sont égales.',
  operator_gt:
    'Le nombre de gauche doit être strictement plus grand que celui de droite. À égalité, la réponse est fausse.',
  operator_lt: 'Le nombre de gauche doit être strictement plus petit que celui de droite.',
  operator_and: 'Les deux conditions doivent être vraies en même temps.',
  operator_or: 'Une seule condition vraie suffit. Si les deux sont vraies, le résultat est vrai aussi.',
  operator_not: 'Inverse la réponse à une question. Vrai devient faux et faux devient vrai.',
  operator_add: 'Additionne les deux nombres. Glisse le résultat dans une case de valeur.',
  operator_subtract: 'Retire le nombre de droite à celui de gauche. Inverse-les pour obtenir le résultat opposé.',
  operator_multiply: 'Multiplie les deux nombres. Par exemple, multiplie la vitesse par deux pour la doubler.',
  operator_divide: 'Divise le premier nombre par le second. Pour partager un total en deux, divise-le par deux.',
};

const titles = {
  event_whenflagclicked: 'Au démarrage du jeu',
  event_whenkeypressed: 'Quand une touche est pressée',
  game_drive: 'Se déplacer au clavier',
  game_jump: 'Sauter',
  game_move: 'Avancer',
  game_turn: 'Tourner',
  game_face: 'Choisir une direction',
  game_change: 'Se décaler sur un axe',
  game_goto: 'Aller à une position',
  game_axis: 'Lire une coordonnée',
  game_setsize: 'Changer de taille',
  game_collect: 'Ramasser un objet',
  game_scoreadd: 'Ajouter des points',
  game_scoreset: 'Fixer le score',
  game_end: 'Terminer la partie',
  game_score: 'Lire le score',
  game_ground: 'Toucher le sol',
  game_touch: 'Détecter un contact',
  game_left: 'Compter les objets visibles',
  control_forever: 'Répéter indéfiniment',
  control_if: 'Si … alors',
  control_if_else: 'Si … alors … sinon',
  control_wait: 'Attendre',
  control_repeat: 'Répéter les actions',
  control_wait_until: 'Attendre jusqu’à ce que…',
  control_repeat_until: 'Répéter jusqu’à ce que…',
  sensing_keypressed: 'Détecter une touche maintenue',
  looks_show: 'Montrer un objet',
  looks_hide: 'Cacher un objet',
  operator_equals: 'Égal à',
  operator_gt: 'Plus grand que',
  operator_lt: 'Plus petit que',
  operator_and: 'Et',
  operator_or: 'Ou',
  operator_not: 'Non',
  operator_add: 'Additionner',
  operator_subtract: 'Soustraire',
  operator_multiply: 'Multiplier',
  operator_divide: 'Diviser',
};

export function blockTitle(type) {
  return titles[type] ?? NODES[type.slice(7)]?.title;
}

export function describeBlock(type) {
  return help[type] ?? NODES[type.slice(7)]?.description;
}

const xyz = (x, y, z) => ({ x, y, z });
const flag = (...actions) => stack({ type: 'event_whenflagclicked' }, ...actions);
const tick = (...actions) => stack(b('tick'), ...actions);
const jump = () => numbers('game_jump', { HEIGHT: 1.8 });
const wait = (seconds = 0.6) => numbers('control_wait', { DURATION: seconds });
const move = () => numbers('game_move', { STEPS: 0.65 });
const drive = () => ({ ...numbers('game_drive', { SPEED: 3 }), fields: { KEYS: 'arrows' } });
const touches = () => ({ type: 'game_touch', fields: { KIND: 'crystal' } });
const gain = () => numbers('game_scoreadd', { VALUE: 1 });
const point = xyz(2, 0, 1);
const demoValues = {
  setNumber: { value: 7 },
  setText: { value: 'Bravo' },
  setBoolean: { value: true },
  setVector: { value: point },
  join: { b: '12' },
  asText: { value: 4.25, digits: 2 },
  setScale: { scale: 1.6 },
  setColor: { color: '#6851fa' },
  setPosition: { position: point },
  place: { position: point },
  setRotation: { angles: xyz(0, 120, 0) },
  rotate: { angles: xyz(0, 90, 0) },
  toward: { point, speed: 2 },
  vector: point,
  split: { vector: point },
  cloneAt: { point },
  placeOnTerrain: { point },
  appendVector: { item: point },
  replaceVector: { item: point },
  replaceNumber: { item: 6 },
  replaceText: { item: 'B' },
  gravity: { enabled: true },
  solid: { enabled: false },
  setVelocity: { velocity: xyz(2, 0, 0) },
  accelerate: { acceleration: xyz(3, 0, 0) },
  sky: { color: '#ff86a6' },
  sun: { color: '#ffc16a', intensity: 3 },
  cameraAngle: { yaw: 0, pitch: 85 },
  zoom: { zoom: 2.2 },
  timeScale: { factor: 0.45 },
  startClock: { seconds: 4 },
  displayValue: { value: 12 },
  raceSpeed: { speed: 4 },
  wave: { min: -2, max: 2 },
  setAnimationSpeed: { speed: 2 },
  seekAnimation: { time: 0.4 },
  setVolume: { volume: 35 },
  selectNumber: { test: true, a: 10, b: 5 },
  selectColor: { b: '#7852ff' },
  selectVector: { b: point },
  sameText: { a: 'chat', b: 'chat' },
  pilotKart: { speed: 3 },
  driveKart: { speed: 4 },
};

function sampleInputs(key, asset, target) {
  const values = { ...demoValues[key] };
  const def = NODES[key];
  if (!def) return values;
  if (def.category === 'Vecteurs') {
    if (def.inputs.vector) values.vector = xyz(3, 1, 0);
    if (def.inputs.a) Object.assign(values, { a: xyz(3, 0, 0), b: xyz(0, 0, 4) });
  }
  if (['Calculs', 'Logique'].includes(def.category)) {
    for (const [name, port] of Object.entries(def.inputs)) {
      if (port.type === 'number' && ['a', 'b', 'value'].includes(name)) values[name] = name === 'b' ? 2 : 5;
    }
  }
  if (['sqrt', 'abs', 'sign', 'sin', 'cos', 'tan', 'floor', 'ceil', 'round', 'radians'].includes(key))
    values.value =
      key === 'sqrt' ? 25 : ['abs', 'sign'].includes(key) ? -3 : ['ceil', 'round', 'floor'].includes(key) ? 2.6 : 45;
  if (['overlap', 'lineOfSight', 'objectDistance', 'directionTo', 'addGate', 'name'].includes(key))
    values.target = target.id;
  if (asset) {
    const clips = suggestClips(asset.clips);
    if (key === 'locomotion') return clips;
    if (def.inputs.index) values.index = clips.jump || clips.walk || 1;
  }
  return values;
}

function exampleBlock(raw, values) {
  const { type } = raw;
  if (type.startsWith('studio_')) return b(type.slice(7), values);
  const fields = {
    game_drive: { KEYS: 'arrows' },
    game_axis: { AXIS: 'x' },
    game_change: { AXIS: 'x' },
    game_end: { RESULT: 'win' },
    event_whenkeypressed: { KEY_OPTION: 'space' },
    game_left: { KIND: 'crystal' },
    game_collect: { KIND: 'crystal' },
    game_touch: { KIND: 'crystal' },
  };
  const defaults = {
    game_goto: { X: 2, Y: 0, Z: 1 },
    game_move: { STEPS: 2 },
    game_change: { VALUE: 3 },
    game_turn: { ANGLE: 90 },
    game_setsize: { SIZE: 150 },
    game_scoreset: { VALUE: 8 },
    game_scoreadd: { VALUE: 3 },
    control_repeat: { TIMES: 4 },
  };
  const block = defaults[type] ? numbers(type, defaults[type]) : structuredClone(raw);
  if (fields[type]) block.fields = fields[type];
  if (type.startsWith('operator_')) {
    if (['operator_and', 'operator_or', 'operator_not'].includes(type)) {
      block.inputs =
        type === 'operator_not'
          ? { OPERAND: { block: touches() } }
          : { OPERAND1: { block: { type: 'game_ground' } }, OPERAND2: { block: touches() } };
    } else {
      const [a, c] = Object.keys(block.inputs);
      Object.assign(block, numbers(type, { [a]: 6, [c]: 2 }));
    }
  }
  return block;
}

function resultType(key, type) {
  if (BEHAVIORS[key]?.mode === 'pure') return studioOutputType(key);
  if (/^(game_ground|game_touch|sensing_keypressed|operator_(gt|lt|equals|and|or|not))$/.test(type)) return 'boolean';
  if (/^operator_|^(game_axis|game_score|game_left)$/.test(type)) return 'number';
}

function persistResult(type, value) {
  if (type === 'color') return b('setColor', { color: value });
  return b('set' + type[0].toUpperCase() + type.slice(1), { name: 'Résultat', value });
}

export function wantsModel(entry) {
  return entry.category === 'Animations' || entry.type === 'studio_locomotion';
}

// Every example is a real Scratch program. Preview and playback use the same
// stacks in a private scene, so edits or trials cannot change the learner's work.
export function makeExample(entry, model) {
  const { type, category } = entry;
  const key = type.startsWith('studio_') ? type.slice(7) : type;
  const asset = wantsModel(entry) ? model : null;
  const race = category === 'Course',
    runner = category === 'Parcours';
  const { map, patch } = terrain(11, 9, race || runner ? 'asphalt' : 'grass');
  if (race || runner) {
    for (const x of [-5, 5]) patch('stripe', x, -4, x, 4);
    patch('finish', -3, 1, 3, 1);
  } else {
    patch('path', -5, -1, 5, 1);
    patch('sand', -1, -3, 1, 3);
    if (key === 'enterMaterial' || key === 'onMaterial') patch('lava', -1, -1, 1, 1);
  }
  const objects = [];
  function add(kind, name, x, z, options = {}) {
    const obj = additionalObject(objects, kind, null, map, asset, { x, z });
    Object.assign(obj, { name, ...options });
    objects.push(obj);
    return obj;
  }
  const actor = add(
    asset ? 'glb' : race ? 'kart' : 'robot',
    asset ? 'Nova' : race ? 'Kart' : 'Zig',
    race || runner ? 0 : -1.5,
    race ? -2.6 : 0,
    { player: true, gravity: true, yaw: race ? 0 : 35 },
  );
  const ai = category === 'Intelligence';
  const target = race
    ? add('gate', 'Arrivée', 0, 1)
    : ai
      ? add('robot', 'Joueur', 2.6, 0, { player: true, color: '#3885ec', yaw: -90 })
      : add('crystal', 'Cristal', 2, 0);
  add('flag', 'Drapeau', 4, -3);
  add('tree', 'Sapin', -4, -3);
  if (!race && !runner) add('bush', 'Buisson', 3.8, 2.4);
  const block = exampleBlock(entry.block, sampleInputs(key, asset, target));
  const mode = BEHAVIORS[key]?.mode;
  const output = resultType(key, type);
  const stacks = [],
    before = [],
    after = [];
  let repeated = false,
    tip = '',
    controls = '';
  const position = (x, z) => Object.assign(actor, { x, z });
  const attach = (name, value) => ((block.inputs ??= {})[name] = { block: value });
  const run = (...actions) => stacks.push(tick(...actions));
  const event = mode === 'event' || type.startsWith('event_');
  if (['game_touch', 'game_collect', 'collect', 'touching', 'exit', 'overlap'].includes(key)) {
    target.x = actor.x + 0.45;
    if (key === 'exit') run(drive());
  }
  if (['enterMaterial', 'onMaterial'].includes(key)) position(0, 0);
  if (key === 'contact') run(drive());
  if (key === 'paintPointer') repeated = true;
  if (key === 'game_score') before.push(gain());
  if (key === 'scoreChanged') before.push(wait(), gain());
  if (key === 'receive') before.push(wait(), b('send'));
  if (key === 'send') stacks.push(stack(b('receive'), jump()));
  if (['landed', 'velocity', 'game_ground', 'timeScale', 'game_axis'].includes(key)) before.push(jump());
  if (key === 'game_axis') block.fields.AXIS = 'y';
  if (key === 'game_ground' || key === 'velocity' || key === 'game_axis') repeated = true;
  if (key === 'ground' || key === 'gravity') Object.assign(actor, { y: 2, gravity: false });
  if (key === 'looks_show' || key === 'show') actor.visible = false;
  if (key === 'brake' || key === 'stop') {
    before.push(b('setVelocity', { velocity: xyz(3, 0, 0) }));
    if (key === 'stop') before.push(wait());
    else {
      repeated = true;
      tip = 'Zig avance vers la droite. Essaie un freinage de 2 puis de 6 et compare la distance parcourue avant l’arrêt.';
    }
  }
  if (key === 'selectNumber')
    tip = 'Le test est vrai. Le résultat est donc le nombre qui suit « alors ». Modifie ce nombre et relance l’essai.';
  if (key === 'solid') {
    actor.solid = true;
    tip = 'Le robot peut traverser la caisse une fois qu’elle n’est plus solide.';
    const box = add('crate', 'Caisse', 0.4, 0, { solid: true });
    block.inputs.target.shadow.fields.value = box.id;
    run(drive());
  }
  if (key === 'raycast') add('crate', 'Caisse', 0, 2.6);
  if (key === 'freeCamera') before.push(b('follow'), wait());
  if (key === 'follow' || key === 'thirdPerson') run(drive());
  if (['game_drive', 'playerMove', 'spin', 'toward', 'accelerate', 'roam', 'locomotion'].includes(key)) repeated = true;
  if (['playerMove', 'isRunning', 'locomotion'].includes(key)) {
    if (key !== 'playerMove') run(b('playerMove'));
    controls = 'player';
  }
  if (key === 'cloneHere') stacks.push(stack(b('whenClone'), b('move', { delta: point })));
  if (['newestClone', 'isClone', 'whenClone', 'removeClone', 'cloneCount'].includes(key)) {
    before.push(b('cloneAt', { point, target: key === 'cloneCount' ? target.id : 'self' }));
    if (key === 'isClone') repeated = true;
    if (key === 'removeClone') {
      stacks.push(stack(b('whenClone'), wait(), block));
      tip = 'Le clone disparaît après une courte pause. Le personnage de départ reste en jeu.';
    }
  }
  if (key === 'stat' || key === 'addStat') before.push(b('setStat'));
  if (key === 'adjustClock' || key === 'timeLeft' || key === 'clockEnded') before.push(b('startClock', { seconds: 2 }));
  if (key === 'hideSlot') before.push(b('displayValue', { value: 10 }), wait());
  if (ai) {
    delete actor.player;
    position(-2.6, 0);
    actor.yaw = 90;
    if (['pathTo', 'chasePlayer', 'patrol'].includes(key)) {
      repeated = true;
      add('crate', 'Caisse', 0, 0);
      if (key === 'pathTo') block.inputs.target.shadow.fields.value = target.id;
      if (key === 'patrol') {
        block.inputs.a.shadow.fields.value = target.id;
        block.inputs.b.shadow.fields.value = objects.find((o) => o.kind === 'flag').id;
      }
      tip =
        key === 'patrol'
          ? 'Zig rejoint le joueur puis le drapeau. Il continue à faire des allers-retours entre ces deux repères.'
          : 'Zig contourne la caisse pour rejoindre le joueur bleu. Place ce bloc sous « à chaque image » sur un adversaire.';
    } else {
      repeated = true;
      run(b('spin', { speed: 90 }));
      if (key === 'seesPlayer')
        tip = 'Quand Zig tourne le dos au joueur bleu, le résultat devient faux. Essaie ensuite un angle de 360°.';
      if (key === 'playerNear') tip = 'Les deux robots sont séparés de 5,2 unités. Essaie une portée de 4 puis de 6.';
    }
  }
  if (key === 'inventoryCount' || key === 'inventoryClear') before.push(b('inventoryAdd', { amount: 3 }), wait());
  if (key === 'inventoryVisible') before.push(b('inventoryAdd'));
  if (key === 'cycleDay')
    tip = 'Essaie un cycle de 12 secondes. Le jeu commence à midi et le soleil se couche 3 secondes plus tard.';
  if (key === 'loopEffect') run(drive());
  if (key === 'stopEffect') before.push(b('loopEffect', { effect: 'particles' }), wait(1.2));
  if (key === 'readHour') {
    before.push(b('cycleDay', { seconds: 12 }));
    repeated = true;
  }
  if (key === 'stopMusic') before.push(b('loopMusic'), wait(1.45));
  if (['loopMusic', 'playAudio', 'stopMusic'].includes(key))
    tip = 'Le carillon sert d’exemple. Dans ton jeu, ouvre « Atelier », puis « Sons » pour importer ton propre fichier.';
  if (key === 'nextLevel' || key === 'goLevel') {
    before.push(gain(), wait(1));
    tip = 'Zig marque un point. Une seconde après, il change de niveau et conserve ce point.';
  }
  if (key === 'setVolume') after.push(b('soundEffect'));
  if (key === 'game_end') tip = 'L’exemple se termine par une victoire. Dans ton jeu, tu peux aussi choisir une défaite dans le menu du bloc.';
  if (key === 'control_if') tip = 'Au départ, Zig touche le sol. Le test est donc vrai et Zig saute.';
  if (key === 'control_repeat_until') tip = 'Zig avance et gagne un point à chaque tour. Quand le score atteint 4, la boucle s’arrête.';
  if (key === 'control_wait_until') tip = 'Le jeu attend que le compteur de temps atteigne une seconde. Zig saute ensuite.';
  if (key === 'control_forever') tip = 'Zig avance par petits pas. Ici, l’essai s’arrête au bout de quelques secondes, même si la boucle pourrait continuer.';
  if (key === 'game_collect') tip = 'Regarde le cristal à côté de Zig. Dès qu’il disparaît, le score passe à 1.';
  if (key === 'contact' || key === 'exit') tip = 'Zig traverse le cristal. Observe le moment où son score augmente.';
  if (key === 'displayBar') tip = 'La jauge indique la part de vie restante. Essaie 25 puis 100 pour comparer.';
  if (key === 'isClone') tip = 'Zig et son clone exécutent le même programme. Le clone répond « vrai » en dernier.';
  if (key === 'goLevel') tip = 'Choisis le niveau 1, 2 ou 3. Zig change de carte en gardant son point. Dans ton jeu, crée d’abord tes niveaux dans « Atelier ».';
  if (key === 'landed') tip = 'Zig saute au départ. C’est quand il retouche le sol qu’il gagne un point et change de couleur.';
  if (key === 'stopSounds') before.push(b('playTone', { duration: 2 }), wait());
  if (key.startsWith('get')) {
    const write = key.replace('get', 'set');
    before.push(b(write, demoValues[write]));
  }
  if (key.startsWith('replace') || key.startsWith('list')) before.push(b('appendNumber', { item: 9 }));
  if (['coverage', 'myCoverage', 'paintUnder', 'myPaint', 'paintColor', 'enterPaint', 'clearPaint'].includes(key)) {
    position(0, 0);
    before.push(b('setTeam'), b('paintHere', { radius: 2 }));
    if (key === 'clearPaint') before.push(wait());
  }
  if (key === 'setTeam') after.push(b('paintHere', { radius: 2 }));
  if (asset && !['playAnimation', 'locomotion', 'animationInfo'].includes(key)) {
    const { walk, jump } = suggestClips(asset.clips);
    before.push(b('playAnimation', { index: jump || walk || 1, loop: key !== 'animationEnded' }));
    if (key === 'resumeAnimation') before.push(b('pauseAnimation'));
    if (!event) before.push(wait(0.35));
  }
  if (key === 'whenClone') tip = 'Le nouveau robot saute dès sa création. L’original ne reçoit pas cet événement.';
  if (runner) {
    position(0, 1);
    add('skyRail', 'Rail', -4, 0);
    if (key !== 'raceSpeed')
      run(b('raceSpeed', { speed: 4, mode: ['raceScroll', 'raceRows'].includes(key) ? 'track' : 'world' }));
    if (key === 'raceRows') {
      add('hurdle', 'Barrière', -3, -3, { solid: false });
      add('coin', 'Pièce', 0, -2, { solid: false });
      run(b('raceLanes'));
    }
    if (key === 'raceJump') controls = 'space';
    if (key === 'raceSliding' || key === 'raceSlide') controls = 'slide';
    if (key === 'raceHit') add('hurdle', 'Obstacle', 0, 1);
    if (key === 'raceSliding') run(b('raceSlide'));
    if (key === 'raceLane') run(b('raceLanes'));
    repeated = true;
  }
  if (race) {
    controls = 'kart';
    if (!/Kart|kart/.test(key)) {
      if (key !== 'startRace') before.push(b('startRace', { laps: 1 }));
      if (key !== 'addGate') after.push(b('addGate', { target: target.id, width: 7 }));
      if (key !== 'checkRace') run(b('checkRace'));
    }
    if (key !== 'pilotKart' && key !== 'driveKart') run(b('driveKart', { speed: 4 }));
    if (key === 'resetKart') before.push(wait(1));
    if (['pilotKart', 'driveKart', 'checkRace'].includes(key)) repeated = true;
  }
  if (type.startsWith('control_')) {
    if (type === 'control_if' || type === 'control_if_else') {
      Object.assign(block, condition(type === 'control_if' ? { type: 'game_ground' } : touches(), jump()), { type });
      if (type === 'control_if_else') attach('SUBSTACK2', numbers('game_turn', { ANGLE: 120 }));
    } else if (type === 'control_repeat' || type === 'control_forever') {
      attach('SUBSTACK', stack(move(), wait(0.35)));
    } else if (type === 'control_repeat_until') {
      attach('CONDITION', b('atLeast', { a: { type: 'game_score' }, b: 4 }));
      attach('SUBSTACK', stack(gain(), move(), wait(0.35)));
    } else {
      if (type === 'control_wait_until') attach('CONDITION', b('atLeast', { a: b('time'), b: 1 }));
      after.push(jump());
    }
  }
  if (
    output &&
    (category === 'Course' ||
      runner ||
      [
        'time',
        'age',
        'wave',
        'timeLeft',
        'held',
        'axis',
        'inputVector',
        'mouseHeld',
        'pointerOnMap',
        'pointerPoint',
        'sensing_keypressed',
        'isRunning',
      ].includes(key))
  )
    repeated = true;
  if (event) {
    // Avoid re-triggering the event by changing the score or jumping on landing.
    if (['tick', 'playerTick'].includes(key)) stacks.push(stack(block, b('spin')));
    else if (key === 'scoreChanged') stacks.push(stack(block, jump()));
    else if (['landed', 'contact', 'enterMaterial'].includes(key))
      stacks.push(stack(block, gain(), b('setColor', { color: '#8351f9' })));
    else stacks.push(stack(block, gain(), jump()));
  } else if (key !== 'removeClone') {
    const instruction = output ? persistResult(output, block) : block;
    if (repeated) run(instruction);
    else before.push(instruction);
  }
  before.push(...after);
  if (before.length) stacks.unshift(flag(...before));
  if (['driveKart', 'game_drive', 'playerMove', 'raceJump', 'raceSlide', 'raceLanes'].includes(key)) {
    tip = {
      driveKart: 'Le kart accélère puis ralentit tout seul pendant cet essai. Change sa vitesse maximale pour comparer la distance parcourue.',
      game_drive: 'Le jeu maintient la flèche → enfoncée pendant un instant. Change la vitesse et compare la distance parcourue.',
      playerMove: 'Le jeu simule un appui sur → et Maj. Essaie une vitesse de course de 2 puis de 5 et compare la distance parcourue.',
      raceJump: 'Une pression sur Espace fait sauter le personnage pendant sa course.',
      raceSlide: 'Une pression sur ↓ fait glisser le personnage pendant sa course.',
      raceLanes: 'Le jeu simule un appui sur →. Avec trois voies, le personnage passe du milieu à la voie de droite.',
    }[key];
  }
  if (!tip && key === 'playerStart')
    tip = 'Au départ, Zig gagne un point et saute. Même après son retour au sol, le score reste à 1.';
  if (!tip && key === 'game_jump')
    tip = 'Essaie une hauteur de 3. Observe le sommet du saut, puis compare avec une hauteur de 1.';
  if (!tip && key === 'control_if_else')
    tip = 'Zig est loin du cristal. La réponse est fausse, il va donc tourner sur place.';
  if (!tip && output)
    tip =
      output === 'color' ? 'Le robot prend la couleur calculée.' : 'Regarde la valeur de « Résultat » pendant l’essai.';
  if (!tip && category === 'Sons') tip = 'Le son est joué uniquement pendant cet essai.';
  if (['clicked', 'mouseHeld', 'pointerPoint', 'pointerOnMap', 'paintPointer'].includes(key)) {
    controls = 'pointer';
    tip = 'Clique sur « Tester », puis sur le terrain à droite. Tu peux aussi appuyer sur Espace pour viser le centre.';
  }
  if (['event_whenkeypressed', 'playerJump', 'released', 'sensing_keypressed', 'held'].includes(key)) {
    controls = 'space';
    tip = 'L’essai simule un appui sur Espace puis le relâchement de la touche.';
  }
  actor.script.blocks = { languageVersion: 0, blocks: stacks };
  return { actor, objects, map, stacks, block, tip, controls, key, output, category };
}

// Pick a setting whose effect can actually be observed in this example.
export function exampleSetting(demo) {
  const preferred = { seesPlayer: 'angle', playerMove: 'run' }[demo.key];
  return Object.entries(demo.block.inputs ?? {}).find(
    ([name, v]) => (!preferred || name === preferred) && !v.block && v.shadow?.fields?.NUM != null,
  );
}

export function demoKeys(example, time) {
  if (time < 0.15 || time > 1.55) return new Set();
  if (example.controls === 'space') return new Set(['space']);
  if (example.controls === 'slide') return new Set(['down arrow']);
  if (example.controls === 'kart') return new Set(['z', 'up arrow']);
  if (example.controls === 'player') return new Set(['right arrow', 'shift']);
  return new Set(['right arrow']);
}
