import { numbers } from '../blocks.js';
import { studioBlock as b } from '../studio-blocks.js';
import { suggestClips } from '../player.js';

// Each model is the stack as it should look after this one edit. An empty
// branch is intentional when a learner has only placed the surrounding block.
function chain(...blocks) {
  return blocks.reduceRight((next, head) => (next ? { ...head, next: { block: next } } : head), null);
}
function container(type, condition, actions) {
  const inputs = {};
  if (condition) inputs.CONDITION = { block: condition };
  if (actions.length) inputs.SUBSTACK = { block: chain(...actions) };
  return { type, inputs };
}
const flag = (...actions) => chain({ type: 'event_whenflagclicked' }, ...actions);
const key = (KEY_OPTION, ...actions) => chain({ type: 'event_whenkeypressed', fields: { KEY_OPTION } }, ...actions);
const loop = (...actions) => flag(container('control_forever', null, actions));
const when = (test, ...actions) => container('control_if', test, actions);
const kind = (type, KIND) => ({ type, fields: { KIND } });
const drive = (...actions) => loop({ ...numbers('game_drive', { SPEED: 4 }), fields: { KEYS: 'arrows' } }, ...actions);
const jump = () => numbers('game_jump', { HEIGHT: 1.8 });
const sound = (effect) => b('soundEffect', { effect });
const win = () => ({ type: 'game_end', fields: { RESULT: 'win' } });
const moving = (_, live, p) => {
  const start = p.objects.find((o) => o.id === live.id);
  return Math.hypot(live.x - start.x, live.z - start.z) > 0.18;
};
const jumping = (_, live) => live.airborne && live.velocity.y > 0;
const won = (game) => game.outcome === 'win';
const nearChest = (game, live) =>
  game.objects.some((o) => o.kind === 'chest' && Math.hypot(o.x - live.x, o.z - live.z) < 2);

// Observe a sequence in a single attempt. A restart must not carry a first
// action (e.g. pausing the mill) into the next test.
function followedBy(first, then) {
  const started = new WeakSet();
  return (game, live, project) => {
    if (first(game, live, project)) started.add(game);
    return started.has(game) && then(game, live, project);
  };
}

function task(actor, focus, stack, title, why, actions, test, hint, observe, waiting) {
  return {
    actor: actor.id,
    focus: focus ? [focus].flat() : [],
    stacks: stack ? [stack] : [],
    title,
    why,
    actions: Array.isArray(actions) ? actions : [actions],
    test,
    hint,
    ...(observe ? { observe, waiting: waiting ?? test } : { editOnly: true }),
  };
}

function predict(actor, title, why, question, options, answer, explanation, hint) {
  return {
    ...task(actor, null, null, title, why, question, 'Choisis la réponse qui correspond à ton programme.', hint),
    quiz: { options, answer, explanation },
  };
}

function keyboard(actor, goal, test) {
  return [
    task(
      actor,
      'event_whenflagclicked',
      flag(),
      'Le départ du jeu',
      goal,
      [
        'Dans Événements, attrape le bloc jaune avec le drapeau vert.',
        'Glisse-le sur un espace vide de la grille de « ' + actor.name + ' » et relâche.',
      ],
      'Le drapeau est seul en haut. Les blocs accrochés dessous démarreront avec la partie.',
      'Attrape le bord jaune du bloc dans la liste et garde le bouton de la souris enfoncé jusqu’à la grille.',
    ),
    task(
      actor,
      'control_forever',
      loop(),
      'Écouter le clavier en continu',
      'Si le jeu lit le clavier seulement au départ, il ne saura pas quand tu appuies sur une flèche en cours de partie.',
      [
        'Dans Contrôle, glisse « répéter indéfiniment » juste sous le drapeau.',
        'Relâche quand les encoches se rejoignent. Les deux blocs forment une pile.',
      ],
      'Si tu déplaces le drapeau, la boucle orange doit le suivre. Son creux est encore vide.',
      'Rapproche le haut du bloc orange du bas du bloc jaune, comme deux pièces de puzzle.',
    ),
    task(
      actor,
      'game_drive',
      drive(),
      'Faire les premiers pas',
      'La boucle recommence sans arrêt. À chaque passage, le bloc bleu fait un petit pas si une flèche est enfoncée.',
      [
        'Dans Mouvement, glisse « se déplacer avec flèches à 4 » dans le creux de « répéter indéfiniment ».',
        'Relâche quand les deux bras orange entourent le bloc bleu. Clique sur « Tester ».',
      ],
      test,
      'Un seul petit pas ? Le bloc bleu est peut-être entre le drapeau et la boucle. Replace-le à l’intérieur de la boucle.',
      moving,
      'Maintiens une flèche. Le personnage doit quitter son point de départ.',
    ),
  ];
}

function keyboardQuiz(actor) {
  return predict(
    actor,
    'Un pas ou une promenade ?',
    'Imagine que tu remontes le déplacement juste sous le drapeau, au-dessus de la boucle vide.',
    'Si la flèche → était enfoncée au moment où le jeu lit le clavier, que ferait « ' + actor.name + ' » ?',
    ['Un seul petit pas', 'Des pas jusqu’au bord de la carte', 'Un saut sur place'],
    0,
    'Le drapeau lance une seule fois le bloc bleu. Ensuite, seule la boucle vide recommence.',
    'Suis le programme du doigt. Quels blocs se trouvent entre les deux bras orange ?',
  );
}

function leap(actor, why, usePlayer = false) {
  const trigger = (...blocks) => (usePlayer ? chain(b('playerJump'), ...blocks) : key('space', ...blocks));
  return [
    task(
      actor,
      usePlayer ? 'studio_playerJump' : 'event_whenkeypressed',
      trigger(),
      'Réserver une touche pour le saut',
      why,
      [
        usePlayer
          ? 'Dans Joueur, prends « quand le joueur appuie sur Espace ».'
          : 'Dans Événements, prends « quand la touche espace est pressée ».',
        'Pose ce bloc sur une partie vide de la grille pour commencer une nouvelle pile.',
      ],
      'Avec cette nouvelle pile, tu pourras sauter même si tu maintiens une flèche pour avancer.',
      'Un bloc arrondi en haut commence sa propre pile. Il ne peut pas se glisser sous un autre bloc.',
    ),
    task(
      actor,
      'game_jump',
      trigger(jump()),
      'Décoller puis retomber',
      'Espace donne une impulsion vers le haut. La gravité se charge de faire redescendre le personnage.',
      'Dans Mouvement, accroche « sauter de 1.8 unités » juste sous le nouvel événement Espace.',
      usePlayer
        ? 'Sans avancer, appuie sur Espace. Regarde Nova décoller puis retomber sur le chemin.'
        : 'Si tu es en vue « Dessus », choisis « Isométrique » en haut de la scène pour voir le saut de côté. Sans avancer, appuie sur Espace.',
      'Si tu veux sauter une deuxième fois, relâche Espace et attends d’avoir atterri avant de rappuyer.',
      jumping,
      'Appuie sur Espace lorsque le personnage est au sol.',
    ),
  ];
}

function jumpSound(actor, usePlayer = false) {
  const pair = [jump(), sound('jump')];
  return task(
    actor,
    'studio_soundEffect',
    usePlayer ? chain(b('playerJump'), ...pair) : key('space', ...pair),
    'Ajouter un bruitage au saut',
    'Tu peux garder les yeux sur l’obstacle devant toi. Un son bref te confirmera que le personnage a sauté.',
    [
      'Dans Sons, accroche « jouer le son Pièce » sous « sauter ». Ouvre son menu et choisis « Saut ».',
      'Garde ces deux actions dans la pile Espace.',
    ],
    'Marche puis appuie sur Espace. Tu dois entendre le son uniquement au moment du saut.',
    'Si le son se répète, vérifie que le bloc n’est pas dans la boucle du déplacement.',
    jumping,
    'Appuie sur Espace pour essayer le saut avec son bruitage.',
  );
}

function scoreSound(actor, test) {
  return [
    task(
      actor,
      'studio_scoreChanged',
      b('scoreChanged'),
      'Repérer un point gagné',
      'Le compteur change dès que tu ramasses une pièce. Tu peux te servir de ce changement pour lancer un effet.',
      'Dans Événements, pose « quand le score change » à part sur la grille.',
      'La nouvelle pile a son propre départ. Elle attend que le compteur change.',
      'Ce bloc a le haut arrondi. Laisse de la place sous lui pour le son.',
    ),
    task(
      actor,
      'studio_soundEffect',
      chain(b('scoreChanged'), sound('coin')),
      'Faire tinter chaque pièce',
      'Le son doit jouer une fois par pièce. L’événement que tu viens de poser évite de le répéter à chaque pas.',
      'Dans Sons, accroche « jouer le son Pièce » sous « quand le score change ».',
      test,
      'Un bruit continu indique que le son est dans la pile du déplacement. Ramène-le sous le changement de score.',
      (game) => game.score > 0,
      'Rejoins une pièce pour faire passer le score de 0 à 1.',
    ),
  ];
}

function collectCoins(actor, test) {
  return task(
    actor,
    'game_collect',
    drive(kind('game_collect', 'coin')),
    'Transformer une pièce en point',
    'Tu peux déjà traverser les pièces. Pour les ramasser, il faut vérifier le contact après chaque pas.',
    [
      'Dans Jeu, accroche « ramasser les cristaux (+1) » sous le déplacement, à l’intérieur de la boucle.',
      'Ouvre le menu « cristaux » et choisis « pièces ».',
    ],
    test,
    'Si la pièce reste en place, vérifie le menu « pièces ». Le bloc orange de la boucle doit entourer deux actions.',
    (game) => game.score > 0,
    'Touche une pièce avec le personnage. Le score doit passer à 1.',
  );
}

function crystalHunt(actor, island) {
  const sensor = () => kind('game_touch', 'crystal');
  const pickup = () => kind('game_collect', 'crystal');
  const check = (...after) => drive(when(sensor(), pickup(), ...(island ? [sound('coin')] : []), ...after));
  const compare = () => {
    const eq = numbers('operator_equals', { OPERAND1: 0, OPERAND2: 0 });
    eq.inputs.OPERAND1.block = kind('game_left', 'crystal');
    return eq;
  };
  return [
    task(
      actor,
      'control_if',
      drive(when()),
      'Prévoir une réaction au contact',
      'Si le robot est loin d’un cristal, rien ne doit se passer. Au contact, le jeu doit exécuter une action.',
      'Dans Contrôle, glisse « si … alors » sous le déplacement, toujours dans « répéter indéfiniment ».',
      'Le grand bloc orange entoure le déplacement et le « si ». Le petit « si » a son propre creux.',
      'Vise le bas du bloc bleu. La boucle doit s’agrandir pour laisser entrer le « si ».',
    ),
    task(
      actor,
      'game_touch',
      drive(when(sensor())),
      'Détecter un cristal',
      'Le trou à six côtés attend une réponse par oui ou par non. Le capteur répond oui quand le robot touche un cristal.',
      'Dans Capteurs, glisse « touche un cristal ? » dans le trou à six côtés juste après « si ».',
      'Lis la ligne entière. Elle doit dire « si touche un cristal ? alors ». Le creux sous cette ligne reste vide.',
      'Prends le capteur qui propose un type d’objet dans son menu. Le compteur « nombre de cristaux visibles » est rond.',
    ),
    task(
      actor,
      'game_collect',
      drive(when(sensor(), pickup())),
      'Ramasser le premier cristal',
      'En ramassant un cristal, le robot le fait disparaître et gagne un point. Le cristal ne pourra plus être compté.',
      'Dans Jeu, glisse « ramasser les cristaux (+1) » dans le creux du « si ».',
      island
        ? 'En vue « Dessus », maintiens → jusqu’au premier cristal violet. Relâche. Il disparaît et le score reste à 1.'
        : 'En vue « Dessus », appuie sur ↑ pour atteindre le cristal au-dessus du départ. Le score passe à 1.',
      'Le bloc « ramasser » doit être entouré à la fois par le « si » et par la grande boucle.',
      (game) => game.score === 1,
      'Rejoins le cristal le plus proche du départ.',
    ),
    ...(island
      ? [
          task(
            actor,
            'studio_soundEffect',
            check(),
            'Écouter le deuxième ramassage',
            'La boucle répète le test, mais chaque cristal disparaît dès que tu le touches. Le son ne jouera donc qu’une fois par cristal.',
            'Dans Sons, accroche « jouer le son Pièce » juste sous « ramasser », dans le même « si ».',
            'Avance avec → pour prendre le premier cristal. Relâche → quand Nova est juste au-dessus du cristal près de la caisse. Descends avec ↓. Tu dois entendre un deuxième son et voir le score passer à 2.',
            'Si le son joue sans arrêt, il est probablement sorti du « si ». Remonte-le contre « ramasser ».',
            (game) => game.score >= 2,
            'Ramasse deux cristaux pendant la même partie.',
          ),
        ]
      : []),
    task(
      actor,
      'control_if',
      check(when()),
      'Décider quand la partie se termine',
      'Après chaque ramassage, le jeu doit vérifier s’il reste un cristal. Fais ce contrôle après avoir retiré le cristal que tu viens de prendre.',
      'Dans Contrôle, accroche un deuxième « si … alors » sous « ' +
        (island ? 'jouer le son Pièce' : 'ramasser') +
        ' », à l’intérieur du premier « si ».',
      'Tu dois voir un petit « si » vide à l’intérieur du premier. Chaque condition a son propre rôle.',
      'Clique sur « Voir le modèle ». Suis les contours orange en partant de la grande boucle pour repérer les deux « si ».',
    ),
    task(
      actor,
      ['operator_equals', 'game_left'],
      check(when(compare())),
      'Compter ce qui reste',
      'S’il reste zéro cristal visible, c’est que tu as tout ramassé. Cette règle fonctionnera même si tu ajoutes un cristal à la carte.',
      [
        'Dans Opérateurs, glisse « = » dans le trou à six côtés du deuxième « si ».',
        'Remplace le 1 à droite du signe par 0.',
        'Dans Capteurs, prends « nombre de cristaux visibles » et dépose-le sur la case de gauche.',
      ],
      'Lis le deuxième test à voix haute. Le nombre de cristaux visibles est-il égal à zéro ?',
      'Pose le milieu du compteur rond sur la case à gauche du signe. La case de droite doit rester visible.',
    ),
    predict(
      actor,
      'À quel moment vas-tu gagner ?',
      'Tu viens de prendre le deuxième des trois cristaux. Le jeu arrive au deuxième « si ».',
      'Quel calcul le jeu est-il en train de vérifier ?',
      ['2 = 0', '1 = 0', '3 = 0'],
      1,
      'Tu as deux points, mais il reste un seul cristal visible. La condition sera vraie au prochain ramassage.',
      'Le bloc rond compte ce que tu vois encore sur le terrain.',
    ),
    task(
      actor,
      'game_end',
      check(when(compare(), win())),
      'Gagner au dernier cristal',
      'La condition est prête. Ajoute la victoire dans son creux pour que le jeu continue tant qu’il reste un cristal.',
      'Dans Jeu, dépose « fin du jeu victoire » dans le deuxième « si », sous le test avec le zéro.',
      island
        ? 'En vue « Dessus », prends le premier cristal avec → puis celui près de la caisse avec ↓. Remonte sur les pavés avec ↑. Suis le chemin vers la droite avec →. La victoire doit apparaître au troisième cristal.'
        : 'En vue « Dessus », prends le premier cristal avec ↑ et redescends au départ. Traverse le pont avec →, descends vers le deuxième cristal puis remonte et avance vers le drapeau.',
      'Victoire dès le premier cristal ? Vérifie que le bloc de fin est à l’intérieur du plus petit « si ».',
      (game) => won(game) && !game.objects.some((o) => o.kind === 'crystal' && o.visible),
      'Ramasse les trois cristaux au cours de la même partie.',
    ),
  ];
}

function landing(actor) {
  return [
    task(
      actor,
      'studio_landed',
      b('landed'),
      'Détecter le retour au sol',
      'Après un saut, le personnage peut retomber sur la route ou sur un obstacle. Le moment de l’arrivée dépend du trajet.',
      'Dans Événements, dépose « quand j’atterris » sur une nouvelle partie de la grille.',
      'Tu as un départ pour la touche de saut et un autre pour le contact avec le sol.',
      'Cherche le bloc au sommet arrondi. Tu pourras lui accrocher une action.',
    ),
    task(
      actor,
      'studio_soundEffect',
      chain(b('landed'), sound('pop')),
      'Faire entendre l’atterrissage',
      'Un bruit différent à l’arrivée aide à savoir quand on peut sauter de nouveau.',
      'Dans Sons, accroche « jouer le son Pièce » sous « quand j’atterris » et choisis « Bulle ».',
      'Saute avec Espace et relâche la touche en vol. Le bruit de bulle doit arriver quand tes pieds retouchent le sol.',
      'Si tu entends la bulle au décollage, vérifie le bloc tout en haut de sa pile.',
      followedBy(jumping, (_, o) => !o.airborne),
      'Saute une fois et laisse le personnage retomber.',
    ),
  ];
}

function island(actor) {
  return [
    ...keyboard(
      actor,
      'Trois cristaux sont éparpillés sur l’île. Pour les atteindre, commence par apprendre au robot à suivre les flèches du clavier.',
      'En vue « Dessus », maintiens → pour rejoindre le cristal, puis relâche. Pour le moment, le cristal reste visible.',
    ),
    keyboardQuiz(actor),
    ...leap(actor, 'La caisse gêne le passage. Tu peux la contourner ou donner au robot la capacité de sauter.'),
    jumpSound(actor),
    ...landing(actor),
    ...crystalHunt(actor, true),
  ];
}

function hill(actor) {
  const finish = (...actions) => chain(b('enterMaterial', { material: 'finish' }), ...actions);
  return [
    ...keyboard(
      actor,
      'Le robot doit atteindre le damier en haut de la pente. La première difficulté est la caisse posée sur la route.',
      'En vue « Face », maintiens →. Le robot traverse la pièce puis bute sur la caisse.',
    ),
    keyboardQuiz(actor),
    ...leap(actor, 'La caisse est solide. Pour la franchir, il faut pouvoir décoller tout en avançant.', true),
    jumpSound(actor, true),
    task(
      actor,
      null,
      null,
      'Franchir la caisse',
      'Les deux piles sont indépendantes. Tu peux garder la flèche enfoncée pendant que la touche Espace déclenche le saut.',
      'En vue « Face », maintiens →. Juste avant la caisse, appuie sur Espace sans lâcher →.',
      'Le robot doit redescendre de l’autre côté de la caisse. Rejoins le début de la pente.',
      'Si tu atterris sur la caisse, garde → enfoncée. Tu peux aussi sauter depuis le dessus.',
      (_, o) => o.x > -1 && !o.airborne,
      'Rejoins la route à droite de la caisse.',
    ),
    ...landing(actor),
    collectCoins(actor, 'En vue « Face », pars vers la droite. La première pièce doit disparaître avant la caisse.'),
    ...scoreSound(actor, 'Avance avec → jusqu’à la première pièce et arrête-toi. Tu dois entendre un seul tintement.'),
    task(
      actor,
      null,
      null,
      'Faire le plein de pièces',
      'Tu as écrit une seule règle pour toutes les pièces. Vérifie qu’elle fonctionne aussi sur la pente et au sommet.',
      'En vue « Face », avance avec →, saute la caisse avec Espace et monte la pente. Après la troisième pièce, continue jusqu’au damier sous le drapeau rouge.',
      'Le score atteint 3. Tu peux encore avancer après la ligne, car le programme ne surveille pas encore le damier.',
      'Si tu as sauté au-dessus d’une pièce, reviens vers elle avec ← en restant au sol.',
      (game) => game.score >= 3,
      'Ramasse les trois pièces dans la même partie.',
    ),
    task(
      actor,
      'studio_enterMaterial',
      finish(),
      'Reconnaître le damier',
      'La ligne d’arrivée fait partie du sol. Le jeu peut repérer le moment où le robot pose un pied sur ce matériau.',
      [
        'Dans Terrain, dépose « quand j’arrive sur Lave » à part.',
        'Ouvre le menu du bloc et remplace « Lave » par « Damier ».',
      ],
      'La pile de la ligne d’arrivée commence par « quand j’arrive sur Damier ».',
      'Le damier est peint sur le sol. Le drapeau rouge sert seulement à repérer la ligne.',
    ),
    task(
      actor,
      'studio_soundEffect',
      finish(sound('success')),
      'Annoncer l’arrivée',
      'Un court signal permet de repérer le franchissement de la ligne avant de terminer le jeu.',
      'Dans Sons, accroche « jouer le son Pièce » sous le bloc du damier et choisis « Victoire ».',
      '« Victoire » est ici le nom d’un son. Il reste à ajouter le bloc qui termine la partie.',
      'Le son des pièces reste sous « quand le score change ». Utilise un deuxième bloc pour le damier.',
    ),
    task(
      actor,
      'game_end',
      finish(sound('success'), win()),
      'Franchir la ligne',
      'Le bloc de fin arrête les programmes. Place-le en dernier pour laisser le temps au son de démarrer.',
      'Dans Jeu, accroche « fin du jeu victoire » sous le son de la ligne d’arrivée.',
      'En vue « Face », avance avec → et saute la caisse avec Espace. Relâche → dès que la troisième pièce disparaît. La partie continue. Appuie de nouveau sur → pour franchir le damier et déclencher la victoire.',
      'Fin immédiate au départ ? Le bloc de fin doit dépendre du damier, dans sa propre pile.',
      won,
      'Atteins le damier en haut de la pente.',
    ),
  ];
}

function slalom(actor) {
  const pick = () => kind('game_collect', 'coin');
  const flagTest = (...actions) => drive(pick(), when(kind('game_touch', 'flag'), ...actions));
  const point = numbers('operator_equals', { OPERAND1: 0, OPERAND2: 1 });
  point.inputs.OPERAND1.block = { type: 'game_score' };
  return [
    ...keyboard(
      actor,
      'Le drapeau est au bout du slalom. Pour passer entre les obstacles, tu dois pouvoir changer de direction à tout moment.',
      'En vue « Dessus », appuie sur ↑ pour quitter le damier. Lâche la flèche et regarde Zig s’arrêter.',
    ),
    keyboardQuiz(actor),
    task(
      actor,
      null,
      null,
      'Prendre le premier virage',
      'Deux flèches enfoncées ensemble permettent de couper en diagonale. Essaie de passer à droite du tonneau.',
      'En vue « Dessus », maintiens ↑ et → ensemble. Quand Zig est juste en dessous de la pièce, relâche → et garde ↑.',
      'Passe à droite du tonneau et remonte jusqu’à la caisse. La pièce reste en place pour l’instant.',
      'Si tu pars trop à droite, corrige avec ←. Avance ensuite vers le haut de l’écran.',
      (_, o) => o.z < 4 && o.x > 0,
      'Passe du côté de la pièce et continue au-delà du tonneau.',
    ),
    collectCoins(
      actor,
      'En vue « Dessus », décale-toi avec → puis avance avec ↑ pour prendre la pièce à droite du tonneau.',
    ),
    ...scoreSound(
      actor,
      'En vue « Dessus », ramasse la pièce à droite du tonneau. Reste sur place pour vérifier que le tintement ne se répète pas.',
    ),
    ...leap(
      actor,
      'Tu peux contourner la caisse en tournant à gauche ou passer par-dessus. Ajoute cette deuxième possibilité.',
    ),
    jumpSound(actor),
    task(
      actor,
      'control_if',
      drive(pick(), when()),
      'Surveiller l’arrivée',
      'Le drapeau rouge est un objet sur la carte. Pour lui donner un rôle, teste après chaque pas si Zig l’a rejoint.',
      'Dans Contrôle, ajoute « si … alors » sous « ramasser », dans le creux de « répéter indéfiniment ».',
      'La grande boucle contient maintenant trois blocs, dont un « si » vide à la fin.',
      'Laisse la pile du son de la pièce à part. Le test doit aussi fonctionner quand le score ne change pas.',
    ),
    task(
      actor,
      'game_touch',
      flagTest(),
      'Toucher le drapeau',
      'Il faut distinguer le drapeau rouge sur le terrain du drapeau vert qui lance ton programme.',
      'Dans Capteurs, place « touche un cristal ? » dans le trou du « si » et choisis « un drapeau » dans son menu.',
      'Le test se lit « si touche un drapeau ? alors ». La place sous la question reste libre.',
      'Prends le capteur à six côtés dans lequel tu peux choisir un type d’objet.',
    ),
    predict(
      actor,
      'Quelle règle manque-t-il ?',
      'La pièce est un passage obligatoire. Un joueur rusé fonce directement au drapeau en l’évitant.',
      'Quelle condition faut-il encore vérifier au drapeau ?',
      ['Le score vaut 0', 'Le joueur a sauté', 'Le score vaut 1'],
      2,
      'Il n’y a qu’une pièce sur la piste. Le seul moyen de marquer un point est de la prendre.',
      'Regarde le « +1 » écrit sur le bloc de ramassage.',
    ),
    task(
      actor,
      'control_if',
      flagTest(when()),
      'Exiger le passage par la pièce',
      'Le premier test vérifie la position de Zig. Une fois au drapeau, le second vérifiera ce qu’il a ramassé.',
      'Dans Contrôle, glisse un nouveau « si … alors » dans le creux de « si touche un drapeau ? alors ».',
      'Le nouveau « si » est entouré par le premier. Ils ne sont pas simplement accrochés l’un sous l’autre.',
      'Prends le nouveau bloc par son bord gauche et vise le creux juste sous la question sur le drapeau.',
    ),
    task(
      actor,
      ['operator_equals', 'game_score'],
      flagTest(when(point)),
      'Lire le compteur',
      'Le compteur mémorise le passage par la pièce. Compare sa valeur au point nécessaire pour gagner.',
      [
        'Dans Opérateurs, fais glisser « = » par le bas jusqu’au trou à six côtés du deuxième « si ». Le capteur bleu doit rester en place au-dessus.',
        'Dans Jeu, glisse le bloc rond « score » sur la case de gauche. Garde 1 dans la case de droite.',
      ],
      'Lis la deuxième question. Est-ce que le score vaut 1 ?',
      'Si le bloc vert a remplacé le capteur bleu, clique sur la flèche « Annuler dans le programme » au-dessus de la grille. Recommence en passant sous les deux « si », puis remonte doucement vers le trou vide.',
    ),
    task(
      actor,
      'game_end',
      flagTest(when(point, win())),
      'Gagner le slalom',
      'Pour gagner, il faut avoir pris la pièce et être au drapeau. Le dernier bloc doit donc être entouré par les deux tests.',
      'Dans Jeu, glisse « fin du jeu victoire » dans le « si » le plus à l’intérieur.',
      'En vue « Dessus », décale Zig avec → puis avance avec ↑ pour prendre la pièce. Reviens au milieu du chemin avec ←. Remonte entre la caisse et le rocher. Vise le centre de la bande rouge et blanche, au pied du drapeau.',
      'Si tu atteins le drapeau sans la pièce, le jeu continue. Retourne la chercher puis reviens au drapeau.',
      (game) => won(game) && game.score === 1,
      'Prends la pièce puis rejoins le drapeau rouge.',
    ),
  ];
}

function millControls(model, custom = false) {
  const index = model.clips.findIndex((clip) => clip.duration > 0) + 1;
  const clip = model.clips[index - 1].name;
  const paused = (_, o) => o.animation?.index === index && !o.animation.playing && !o.animation.ended;
  const running = (_, o) => o.animation?.index === index && o.animation.playing && o.animation.loop;
  return [
    task(
      model,
      'event_whenflagclicked',
      flag(),
      custom ? 'Donner le départ au modèle' : 'Réveiller le moulin',
      custom
        ? 'Le modèle doit s’animer pendant que Zig se promène. Commence par programmer le départ de cette animation.'
        : 'Les ailes doivent tourner pendant que le robot se promène. Le moulin a sa propre grille de code pour commander ses ailes.',
      [
        'Repère le nom « ' + model.name + ' » au-dessus de la grille.',
        'Dans Événements, glisse le bloc jaune au drapeau vert sur la grille.',
      ],
      custom
        ? 'Tout ce que tu accrocheras sous ce drapeau démarrera avec le jeu.'
        : 'Le drapeau est le premier bloc du moulin. Tout ce qui sera accroché dessous démarrera avec le jeu.',
      custom
        ? 'Si tu vois les blocs de Zig, sélectionne « ' + model.name + ' ».'
        : 'Si tu vois la grille du robot, sélectionne « ' + model.name + ' » pour retrouver celle du moulin.',
    ),
    task(
      model,
      'studio_playAnimation',
      flag(b('playAnimation', { index })),
      custom ? 'Lancer la première animation' : 'Mettre les ailes en marche',
      custom
        ? 'Ton fichier contient une animation nommée « ' +
            clip +
            ' ». Tu vas la faire recommencer à chaque fois qu’elle se termine.'
        : 'Le fichier 3D du moulin contient déjà le mouvement des ailes. Ce mouvement enregistré porte le nom « ' +
            clip +
            ' ».',
      [
        'Dans Animations, accroche « jouer … sur moi-même » sous le drapeau vert.',
        'Vérifie que le premier menu indique « ' + clip + ' » et que « en boucle » est sur « vrai ».',
      ],
      custom
        ? 'Observe ton modèle pendant un cycle complet. Retrouves-tu le mouvement du début ?'
        : 'Observe la base du moulin et ses ailes. Seules les ailes tournent, tour après tour.',
      custom
        ? 'Vérifie le nom choisi dans la liste des animations du modèle et la valeur « vrai » du dernier menu.'
        : 'Si le bâtiment pivote en entier, remplace le bloc de mouvement par « jouer » dans Animations.',
      running,
      'Choisis « ' + clip + ' » sur « moi-même » et vérifie que la boucle est activée.',
    ),
    task(
      model,
      'event_whenkeypressed',
      key('p'),
      'Préparer un bouton de pause',
      custom
        ? 'Le mouvement est trop rapide pour observer un détail. Avec P, tu pourras figer le modèle pendant la partie.'
        : 'Imagine devoir inspecter une aile du moulin. Tu veux la figer tout en laissant le reste du jeu fonctionner.',
      'Dans Événements, pose « quand la touche espace est pressée » à côté du drapeau. Ouvre le menu « espace » et choisis « p ».',
      custom
        ? 'Vérifie les deux départs du modèle, le drapeau vert et P.'
        : 'La grille du moulin doit contenir deux piles séparées, une pour le démarrage et une pour P.',
      'Le haut arrondi du bloc jaune indique qu’il commence une nouvelle pile.',
    ),
    task(
      model,
      'studio_pauseAnimation',
      key('p', b('pauseAnimation')),
      custom ? 'Figer le modèle avec P' : 'Figer les ailes avec P',
      custom
        ? 'Une pause conserve la position exacte du modèle pour reprendre le mouvement au même endroit.'
        : 'Une pause garde la position exacte de chaque aile. Le moulin pourra reprendre son mouvement au même endroit.',
      'Dans Animations, accroche « suspendre l’animation de moi-même » sous le bloc de la touche P.',
      custom
        ? 'Lance le jeu. Appuie sur P en plein mouvement. Le modèle doit garder cette pose.'
        : 'Lance le jeu et appuie sur P quand une aile est en diagonale. Elle doit rester dans cette position.',
      custom
        ? 'Le bouton Pause suspend toute la partie. Utilise la lettre P pour agir sur le modèle seul.'
        : 'Le bouton Pause en haut suspend toute la partie. Utilise la lettre P du clavier pour agir sur le moulin seul.',
      paused,
      custom ? 'Appuie sur P pendant la lecture de l’animation.' : 'Appuie sur P pendant que les ailes tournent.',
    ),
    task(
      model,
      'event_whenkeypressed',
      key('r'),
      'Séparer la reprise de la pause',
      custom
        ? 'Si tu accroches la reprise juste sous la pause, la lecture repartira avant même que tu voies l’arrêt.'
        : 'Si tu places la reprise juste sous la pause, les ailes repartiront avant même que tu voies l’arrêt.',
      'Dans Événements, glisse un deuxième bloc « quand la touche espace est pressée » sur une zone vide. Choisis « r ».',
      custom
        ? 'Ton modèle a trois départs. Garde P sur la pile de pause.'
        : 'Sur la grille du moulin, tu dois voir trois piles séparées. La première commence par le drapeau vert, les deux autres par P et R.',
      'Tu peux éloigner la pile de P en la tirant par le bloc jaune pour faire de la place.',
    ),
    task(
      model,
      'studio_resumeAnimation',
      key('r', b('resumeAnimation')),
      'Repartir avec R',
      custom
        ? 'R doit relancer le mouvement à partir de la position choisie avec P.'
        : 'La touche R doit continuer la rotation à partir de la position que tu as choisie avec P.',
      'Dans Animations, accroche « reprendre l’animation de moi-même » sous le nouvel événement R.',
      custom
        ? 'Dans une même partie, appuie sur P, observe la pose puis appuie sur R pour reprendre l’animation.'
        : 'Pendant une même partie, appuie sur P, repère une aile, puis appuie sur R. Regarde cette aile repartir.',
      'Si R ne fait rien, vérifie que tu as choisi « suspendre » sous P. « Arrêter » efface la position.',
      followedBy(paused, running),
      'Appuie sur P puis sur R sans arrêter la partie.',
    ),
  ];
}

function valley(actor, model) {
  return [
    ...millControls(model),
    ...keyboard(
      actor,
      'Les ailes obéissent à P et R. Passe maintenant au robot. C’est lui qui va traverser le pont pour récupérer les cristaux.',
      'En vue « Dessus », maintiens → pour quitter le départ, puis relâche avant le pont. Le robot doit s’arrêter.',
    ),
    task(
      actor,
      null,
      null,
      'Traverser pendant la pause',
      'Le moulin et le robot exécutent chacun leur code. Vérifie que mettre les ailes en pause laisse les commandes du robot actives.',
      'En vue « Dessus », appuie sur P puis maintiens → pour traverser le pont.',
      'Sur l’autre rive, ouvre le menu « Dessus » en haut de la scène et choisis « Isométrique ». Vérifie que les ailes sont immobiles, puis relance-les avec R.',
      'Si toute la scène se fige, tu as peut-être cliqué sur Pause. Reprends le jeu puis utilise la lettre P.',
      (game, live) => live.x > 4 && game.objects.find((o) => o.id === model.id)?.animation?.playing === false,
      'Appuie sur P et maintiens → jusqu’à la fin du pont.',
    ),
    ...leap(
      actor,
      'Le robot peut explorer la rive en sautant. Ajoute Espace sur sa grille pour laisser P et R au moulin.',
    ),
    ...crystalHunt(actor, false),
  ];
}

function visitor(actor, name) {
  return keyboard(
    actor,
    'Retour à « ' +
      actor.name +
      ' ». Programme ses déplacements avec les flèches pour pouvoir observer ' +
      name +
      ' sous plusieurs angles.',
    'En vue « Dessus », maintiens ↑ puis relâche la touche et appuie sur →. Le visiteur doit avancer puis aller à droite.',
  );
}

function cinema(actor, model, custom) {
  return [
    ...millControls(model, custom),
    predict(
      model,
      'Revoir un geste au ralenti',
      'Le modèle répète son animation. Tu veux la ralentir pour avoir le temps d’observer chaque mouvement.',
      'Quel réglage donnerait deux fois plus de temps pour voir l’animation complète ?',
      ['Vitesse × 2', 'Vitesse × 0,5', 'Vitesse × 1'],
      1,
      'À la moitié de sa vitesse habituelle, le modèle exécute le même mouvement en deux fois plus de temps.',
      'À vitesse normale, le multiplicateur vaut 1. Cherche une valeur plus petite.',
    ),
    task(
      model,
      'event_whenkeypressed',
      key('l'),
      'Réserver L pour le ralenti',
      'L comme « lent ». Cette touche permettra de ralentir le mouvement pendant que la partie continue.',
      'Dans Événements, glisse un nouvel événement de touche à part. Remplace « espace » par la lettre « l ».',
      'La nouvelle pile commence par L. Pour l’instant, rien n’est accroché dessous. Garde les trois piles du drapeau, de P et de R.',
      'Choisis la lettre L minuscule dans le menu, pas le chiffre 1.',
    ),
    task(
      model,
      'studio_setAnimationSpeed',
      key('l', b('setAnimationSpeed', { speed: 0.5 })),
      'Passer au ralenti',
      'Avec × 0.5, l’animation avance à la moitié de sa vitesse habituelle. Les autres objets du jeu gardent leur vitesse.',
      'Dans Animations, accroche « animation de moi-même × 1 » sous L. Dans la case après ×, écris 0.5 avec un point.',
      'Repère un mouvement qui se répète. Appuie sur L. Ce mouvement doit prendre deux fois plus de temps.',
      'Cherche le signe ×. Le bloc avec « s » sert à choisir une position dans le temps.',
      (_, o) => o.animation?.playing && o.animation.speed === 0.5,
      'Appuie sur L. Vérifie que le bloc porte la valeur 0.5.',
    ),
    task(
      model,
      'event_whenkeypressed',
      key('n'),
      'Prévoir la vitesse normale',
      'Tu dois pouvoir comparer les deux vitesses sans relancer le jeu. Il faut une commande pour revenir au rythme de départ.',
      'Dans Événements, glisse un nouveau bloc « quand la touche espace est pressée » à côté de la pile de L. Choisis « n » pour « normal ».',
      'Chaque vitesse a sa propre touche. Garde le bloc du ralenti sous L.',
      'Le bloc de N doit commencer une pile. Si tu as modifié L, remets la lettre l sur la pile du ralenti.',
    ),
    task(
      model,
      'studio_setAnimationSpeed',
      key('n', b('setAnimationSpeed')),
      'Comparer les deux vitesses',
      'Multiplier par 1 restitue le rythme prévu par le modèle, quelle que soit la vitesse utilisée juste avant.',
      'Dans Animations, accroche un nouveau bloc « animation de moi-même × 1 » sous N. Garde la valeur 1.',
      'Pendant la même partie, appuie sur L puis sur N. L’animation reprend sa vitesse habituelle.',
      'Les deux blocs se ressemblent. Vérifie 0.5 sous L et 1 sous N.',
      followedBy(
        (_, o) => o.animation?.speed === 0.5,
        (_, o) => o.animation?.playing && o.animation.speed === 1,
      ),
      'Passe au ralenti avec L, puis reviens à la vitesse normale avec N.',
    ),
    task(
      model,
      'event_whenkeypressed',
      key('i'),
      'Préparer le retour à la première image',
      'Pour comparer plusieurs essais, il est utile de retrouver exactement la même position de départ.',
      'Dans Événements, glisse « quand la touche espace est pressée » sur une zone vide. Choisis « i » pour « image initiale ».',
      'La nouvelle pile est indépendante de P. Tu pourras l’utiliser pendant une pause.',
      'Conserve les quatre autres touches. I sert à revenir à un instant choisi de l’animation.',
    ),
    task(
      model,
      'studio_seekAnimation',
      key('i', b('seekAnimation')),
      'Revenir au début sans relancer le jeu',
      'Dans une animation, la toute première image correspond à zéro seconde. Tu peux y revenir même pendant une pause.',
      'Dans Animations, accroche « animation de moi-même à 0 s » sous I. Laisse la valeur à 0.',
      'Appuie sur P en plein mouvement, puis sur I. Le modèle revient à sa position de départ et reste immobile. R permet de repartir.',
      'Si le modèle continue de bouger, suspends la lecture avec P avant de revenir au début.',
      followedBy(
        (_, o) => o.animation?.time > 0,
        (_, o) => o.animation?.index > 0 && !o.animation.playing && o.animation.time === 0,
      ),
      'Appuie sur P en plein mouvement puis sur I.',
    ),
    ...visitor(actor, 'le modèle'),
    task(
      actor,
      null,
      null,
      'Inspecter le modèle de près',
      'Pendant que les flèches déplacent ' + actor.name + ', tu peux utiliser P et R pour arrêter puis relancer l’animation du modèle. Essaie les deux programmes ensemble.',
      'En vue « Dessus », maintiens ↑ pour quitter le damier. Appuie sur P en chemin. Continue à avancer jusqu’à monter sur la terrasse en bois, juste devant le modèle.',
      'Une fois sur la terrasse, ouvre le menu « Dessus » en haut de la scène et choisis « Isométrique ». Observe le modèle de côté, puis relance son animation avec R.',
      'Si les flèches déplacent le mauvais objet, vérifie que « se déplacer » est bien sur « ' + actor.name + ' ».',
      (game, o) =>
        o.z < (custom ? 0 : -2) && game.objects.find((other) => other.id === model.id)?.animation?.playing === false,
      'Appuie sur P et maintiens ↑ jusqu’à ce que ton personnage soit sur la terrasse, devant le modèle.',
    ),
  ];
}

// Compare successive angles so pressing Space after several turns works
// just as well as pressing it as soon as the test opens.
function turning(direction) {
  const previous = new WeakMap();
  return (game, live) => {
    const last = previous.get(game);
    previous.set(game, live.yaw);
    if (last == null) return false;
    const arc = ((live.yaw - last + 900) % 360) - 180;
    return arc * direction > 0;
  };
}

function exhibit(actor, crate) {
  const normal = Math.max(10, Math.round(crate.scale * 100));
  const large = Math.round(normal * 1.5);
  const spin = () => b('spin');
  const held = () => b('held', { key: 'space' });
  const reverse = () => b('spin', { speed: -180 });
  const size = (SIZE) => numbers('game_setsize', { SIZE });
  return [
    task(
      crate,
      'event_whenflagclicked',
      flag(),
      'Installer une vitrine tournante',
      'Tu vas animer deux objets. Le modèle tournera sur le plancher et ' + actor.name + ' pourra se déplacer autour pour le regarder.',
      [
        'Vérifie que la grille porte le nom « ' + crate.name + ' ».',
        'Dans Événements, fais glisser le drapeau vert sur la grille.',
      ],
      'Ce premier bloc lance le programme du modèle. Tu programmeras le déplacement de ' + actor.name + ' plus tard.',
      'Si la grille porte le nom de ' + actor.name + ', clique sur son nom et choisis « ' + crate.name + ' ».',
    ),
    task(
      crate,
      'control_forever',
      loop(),
      'Entretenir le mouvement',
      'Si tu tournes le modèle une seule fois, il restera dans la nouvelle direction. Un mouvement continu demande de répéter la rotation.',
      'Dans Contrôle, accroche « répéter indéfiniment » juste sous le drapeau vert.',
      'Tire doucement le drapeau sur la grille. La boucle doit le suivre.',
      'Vise le bas du bloc jaune et relâche quand les encoches se rejoignent.',
    ),
    task(
      crate,
      'studio_spin',
      loop(spin()),
      'Faire un quart de tour',
      'Une rotation de 90° correspond à un quart de tour. Après une seconde, tu vois donc un autre côté de l’objet.',
      'Dans Mouvement, glisse « pivoter de 90 ° par seconde » dans le creux de la boucle.',
      'Repère un coin du modèle ou un détail de sa surface. Suis-le des yeux pendant un tour. Les lignes du plancher, elles, restent fixes.',
      'Prends le bloc qui indique « par seconde ». « Tourner de 15 degrés » tournerait de 15° à chaque passage.',
      (_, o) => Math.abs(o.yaw - crate.yaw) > 10,
      'Observe le modèle. Vérifie que la boucle entoure « pivoter ».',
    ),
    predict(
      crate,
      'Chronométrer un tour',
      'Le modèle tourne de 90° par seconde. Il doit parcourir 360° pour revenir à sa position de départ.',
      'Combien de secondes dure un tour complet ?',
      ['2 secondes', '4 secondes', '90 secondes'],
      1,
      'Quatre quarts de tour forment un tour complet. Il faut donc quatre secondes.',
      'Compte combien de fois tu dois ajouter 90 pour arriver à 360.',
    ),
    task(
      crate,
      'control_if',
      loop(spin(), when()),
      'Quand inverser la rotation ?',
      'Le modèle doit tourner dans l’autre sens tant que tu maintiens Espace. Le programme devra donc vérifier cette touche à chaque passage dans la boucle.',
      'Dans Contrôle, glisse « si … alors » sous le bloc de rotation, à l’intérieur de « répéter indéfiniment ».',
      'La boucle contient à la fois la rotation et le « si » vide.',
      'Vise le bas de « pivoter » et attends que la boucle s’agrandisse.',
    ),
    task(
      crate,
      'studio_held',
      loop(spin(), when(held())),
      'Savoir si Espace est enfoncée',
      'Un événement de touche réagit une seule fois à l’appui. Ce capteur, lui, reste vrai tant que tu ne relâches pas.',
      'Dans Capteurs, glisse « touche Espace pressée ? » dans le trou à six côtés du « si ».',
      'Le capteur complète la condition « si touche Espace pressée ? alors ». Laisse libre le creux en dessous pour l’action à exécuter.',
      'Vise le trou après le mot « si ». La forme du capteur doit correspondre à ce trou.',
    ),
    task(
      crate,
      'studio_spin',
      loop(spin(), when(held(), reverse())),
      'Inverser le sens',
      'Le premier bloc ajoute toujours 90° par seconde. Si le second en retire 180, il reste −90°. Le modèle tourne aussi vite, dans l’autre sens.',
      [
        'Dans Mouvement, glisse un deuxième « pivoter » dans le petit « si ».',
        'Écris -180 dans ce deuxième bloc. Garde 90 dans le premier.',
      ],
      'Observe un détail du modèle, puis maintiens Espace. Ce détail doit repartir dans la direction opposée.',
      'Si le modèle s’arrête au lieu de changer de sens, tu as peut-être écrit -90. Les deux rotations s’annulent alors.',
      turning(-1),
      'Maintiens Espace pour inverser la rotation.',
    ),
    task(
      crate,
      null,
      null,
      'Revenir au sens de départ',
      'Quand Espace est relâchée, le jeu ignore le bloc du « si ». La première rotation reste active.',
      'Maintiens Espace le temps de voir un détail changer de direction, puis relâche la touche.',
      'Le modèle doit d’abord tourner dans le sens inverse, puis retrouver sa direction de départ.',
      'Si les deux rotations restent actives, vérifie que seul le bloc -180 se trouve dans le « si ».',
      followedBy(turning(-1), turning(1)),
      'Maintiens Espace pour inverser le sens, puis relâche la touche.',
    ),
    task(
      crate,
      'event_whenkeypressed',
      key('g'),
      'Préparer une loupe',
      'De loin, certains détails sont difficiles à voir. Tu vas programmer une touche pour agrandir le modèle sans déplacer la caméra.',
      'Dans Événements, pose « quand la touche espace est pressée » à côté du drapeau. Remplace « espace » par « g » pour « grand ».',
      'La touche G démarre sa propre pile. Le modèle continuera à pivoter quand il grandira.',
      'G doit déclencher une seule action. Ce bloc jaune se pose sur une zone vide de la grille.',
    ),
    task(
      crate,
      'game_setsize',
      key('g', size(large)),
      'Agrandir le modèle',
      'La taille de départ est proche de ' +
        normal +
        ' %. À ' +
        large +
        ' %, le modèle devient environ une fois et demie plus grand.',
      'Dans Apparence, accroche « mettre la taille à 100 % » sous G. Remplace 100 par ' + large + '.',
      'Appuie deux fois sur G. Le modèle grandit au premier appui et garde ensuite sa taille.',
      'Ce bloc fixe la taille à une valeur précise. Il n’ajoute rien à chaque nouvel appui.',
      (_, o) => o.scale === large / 100,
      'Appuie sur G et vérifie la valeur ' + large + '.',
    ),
    task(
      crate,
      'event_whenkeypressed',
      key('r'),
      'Prévoir le retour à la taille de départ',
      'G agrandit le modèle. Avec R, tu pourras lui rendre sa taille de départ sans relancer la partie.',
      'Dans Événements, pose un autre bloc « quand la touche espace est pressée » à côté de la pile de G. Choisis « r » pour « retour ».',
      'G et R ont chacun un bloc de départ jaune.',
      'Conserve G sur le bloc qui commande l’agrandissement.',
    ),
    task(
      crate,
      'game_setsize',
      key('r', size(normal)),
      'Retrouver la taille normale',
      'Sous R, la valeur ' + normal + ' % rétablit les dimensions d’origine sans modifier la rotation.',
      'Dans Apparence, accroche un nouveau « mettre la taille à 100 % » sous R. Indique la valeur ' + normal + '.',
      'Appuie sur G pour agrandir puis sur R pour rétablir la taille. La rotation doit continuer.',
      'Si le modèle reste petit, vérifie que tu as deux blocs de taille, chacun sous sa propre touche.',
      followedBy(
        (_, o) => o.scale === large / 100,
        (_, o) => o.scale === normal / 100,
      ),
      'Dans la même partie, appuie sur G puis sur R.',
    ),
    ...visitor(actor, 'le modèle'),
    collectCoins(actor, 'En vue « Dessus », avance avec ↑ puis décale-toi avec →. Prends la pièce à droite du chemin.'),
    task(
      actor,
      null,
      null,
      'Visiter la vitrine',
      'La pièce indique un point de vue pour admirer le modèle. Les deux objets ont maintenant chacun leur programme.',
      'En vue « Dessus », ramasse la pièce puis appuie sur G. Essaie Espace pour inverser le sens et R pour rétablir la taille.',
      'Le score doit passer à 1. Avec G puis R, vérifie que seul le modèle change de taille et que ' + actor.name + ' reste à sa place.',
      'Si G agrandit ' + actor.name + ', vérifie que la pile de G se trouve sur la grille de « ' + crate.name + ' ».',
      (game) => game.score > 0 && game.objects.find((o) => o.id === crate.id)?.scale === large / 100,
      'Ramasse la pièce et agrandis le modèle avec G.',
    ),
  ];
}

const walk = (...actions) => chain(b('playerTick'), b('playerMove'), ...actions);
function clipMap(actor) {
  const first = actor.clips?.findIndex((clip) => clip.duration > 0) ?? -1;
  if (first < 0) return null;
  const clips = suggestClips(actor.clips);
  // Unlabelled animations can still be previewed without guessing a gait.
  if (!Object.values(clips).some(Boolean)) clips.idle = first + 1;
  return clips;
}
function animated(actor, ...actions) {
  const clips = clipMap(actor);
  return clips ? walk(b('locomotion', clips), ...actions) : walk(...actions);
}

function thirdPerson(actor, trail, custom = false) {
  const clips = clipMap(actor);
  const title = (role) => actor.clips?.[clips?.[role] - 1]?.name ?? 'aucune';
  const pitch = trail ? 30 : 15;
  return [
    task(
      actor,
      'studio_playerStart',
      b('playerStart'),
      'Prendre la place de Nova',
      trail
        ? 'Quatre pièces balisent le chemin du coffre. Pour voir la première devant toi, tu vas placer la caméra derrière Nova dès le départ.'
        : 'Tu vas marcher, courir et sauter dans la peau de Nova. Commence par préparer la caméra qui suivra ses déplacements.',
      'Dans Joueur, clique sur le bloc jaune « au départ du joueur ». Maintiens le bouton enfoncé, fais glisser le bloc sur une zone vide de la grille et relâche.',
      'Ce bloc jaune commence une pile. Au début de la partie, le jeu exécutera une fois les blocs que tu accrocheras dessous.',
      'Cherche les mots « au départ ». Le bloc « à chaque image » te servira plus tard pour le clavier.',
    ),
    task(
      actor,
      'studio_thirdPerson',
      chain(b('playerStart'), b('thirdPerson', { pitch })),
      'Regarder par-dessus son épaule',
      'La caméra va suivre Nova. Son angle détermine si tu vois surtout l’horizon ou le chemin sous ses pieds.',
      [
        'Dans Joueur, accroche « caméra derrière le joueur » sous « au départ du joueur ».',
        trail
          ? 'Dans la case « angle », remplace 15 par 30 pour mieux voir la première pièce.'
          : 'Garde les trois réglages proposés, y compris l’angle de 15°.',
      ],
      'La caméra passe derrière Nova. Pour tourner autour du personnage, maintiens le bouton gauche de la souris enfoncé sur la scène et déplace la souris.',
      'Si la vue reste en hauteur, déplace le bloc jaune sur la grille. Le bloc de caméra doit le suivre.',
      (game, o) =>
        game.camera.mode === 'thirdPerson' &&
        game.camera.target === o.id &&
        (!trail || Math.abs(game.camera.pitch - pitch) <= 2),
      trail
        ? 'Règle la dernière case « angle » sur 30 puis relance le test.'
        : 'Vérifie que le bloc de caméra est accroché sous « au départ du joueur ».',
    ),
    task(
      actor,
      'studio_playerTick',
      b('playerTick'),
      'Lire le clavier à chaque image',
      'Tu règles la caméra au départ. Pour marcher et t’arrêter à tout moment, Nova doit vérifier à chaque image quelles touches sont enfoncées.',
      'Dans Joueur, dépose « à chaque image du joueur » à côté de la pile de caméra. Garde les deux piles séparées.',
      'Vérifie les deux départs jaunes. La pile « à chaque image du joueur » attend encore une action.',
      'Pour faire de la place, déplace la première pile en la tirant par son bloc jaune.',
    ),
    task(
      actor,
      'studio_playerMove',
      walk(),
      'Marcher sur le chemin',
      custom
        ? 'Quand tu appuies sur une flèche, Nova se déplace par rapport à ce que tu vois à l’écran.'
        : 'Le bloc de déplacement utilise le clavier pour changer la position de Nova. On animera ses jambes juste après les premiers essais.',
      [
        'Dans Joueur, accroche « déplacer le joueur avec ZQSD » sous « à chaque image du joueur ».',
        'Garde ZQSD et Maj. Le bloc accepte également les flèches du clavier.',
      ],
      custom
        ? 'Maintiens ↑ puis relâche. Nova doit avancer le long du chemin et s’arrêter.'
        : 'Maintiens ↑ puis relâche. Nova avance et s’arrête. Si ses pieds glissent sur le sol, c’est normal pour le moment.',
      'Si Nova ne fait qu’un pas, regarde le début de la pile. « À chaque image » doit se trouver juste au-dessus du déplacement.',
      (_, o) => o.moving && !o.sprinting,
      'Maintiens ↑ sans appuyer sur Maj pour marcher.',
    ),
    task(
      actor,
      null,
      null,
      'Comparer les deux allures',
      'Le même bloc contient une vitesse de marche et une vitesse de course. Maj permet de choisir entre les deux.',
      'Maintiens ↑ pour marcher. Sans relâcher ↑, ajoute Maj. Relâche seulement Maj pour ralentir.',
      'Le chemin défile plus vite avec Maj. Tu peux changer d’allure en pleine partie.',
      'Maj porte souvent une grande flèche vers le haut, à gauche du clavier. Garde aussi une flèche de direction enfoncée.',
      followedBy(
        (_, o) => o.moving && !o.sprinting,
        (_, o) => o.sprinting && o.moving,
      ),
      'Commence par marcher avec ↑, puis garde ↑ et ajoute Maj.',
    ),
    predict(
      actor,
      'Si Nova ne fait qu’un pas…',
      'Un ami place le déplacement sous « au départ du joueur ». Quand il lance son jeu, Nova refuse de marcher.',
      'Où doit-il accrocher le bloc de déplacement ?',
      ['Sous la caméra au départ', 'Sous « à chaque image du joueur »', 'Sous la touche Espace'],
      1,
      'À chaque image, le programme vérifie si une touche est encore enfoncée. Un seul passage au départ ne suffit pas.',
      'Quelle pile recommence pendant toute la partie ?',
    ),
    ...leap(
      actor,
      'Le joueur doit pouvoir sauter en plein mouvement. Ajoute une commande indépendante de la marche.',
      true,
    ),
    !clips
      ? task(
          actor,
          'studio_soundEffect',
          chain(b('playerStart'), b('thirdPerson', { pitch }), sound('pop')),
          'Donner un signal de départ',
          'Ce modèle n’a pas d’animation enregistrée. Un signal sonore peut indiquer au joueur quand les commandes sont prêtes.',
          'Dans Sons, accroche « jouer le son Pièce » sous la caméra dans la pile du départ. Choisis « Bulle ».',
          'Au démarrage, écoute le signal puis avance avec ↑. La bulle doit se faire entendre une seule fois.',
          'Si la bulle se répète, vérifie que le son est sous la caméra et non sous la marche.',
          moving,
          'Appuie sur ↑ après le signal de départ.',
        )
      : custom
        ? task(
            actor,
            'studio_locomotion',
            animated(actor),
            'Associer les mouvements de ton modèle',
            'Les noms viennent de ton fichier. Essaie les choix proposés. « aucune » laisse un rôle sans animation spécifique.',
            [
              'Dans Joueur, accroche « animer le joueur » sous « déplacer le joueur avec ZQSD ».',
              'Pour le repos, choisis « ' + title('idle') + ' ». Pour la marche, choisis « ' + title('walk') + ' ».',
              'Pour la course, choisis « ' + title('run') + ' ». Pour le saut, choisis « ' + title('jump') + ' ».',
            ],
            'Avance avec ↑ puis relâche. Compare la pose du modèle en mouvement et à l’arrêt.',
            'Observe le modèle dans chaque situation. Tu pourras essayer d’autres associations après le tutoriel.',
            followedBy(
              (_, o) => o.locomotion?.state === 'walk',
              (_, o) => o.locomotion?.state === 'idle',
            ),
            'Marche avec ↑ puis relâche la touche.',
          )
        : task(
            actor,
            'studio_locomotion',
            animated(actor),
            'Donner vie aux jambes de Nova',
            'Le fichier 3D de Nova contient quatre mouvements. Associe chacun à une situation pour que les jambes suivent le déplacement.',
            [
              'Dans Joueur, accroche « animer le joueur » juste sous « déplacer le joueur avec ZQSD ».',
              'Ouvre les menus de la première ligne. Choisis « Idle » pour le repos et « Walk » pour la marche.',
              'Sur la ligne suivante, choisis « Run » pour la course et « Jump » pour le saut.',
            ],
            'Marche avec ↑. Regarde les pieds alterner. Relâche ↑ pour retrouver la posture de repos.',
            'Si une animation manque, compare les quatre menus à « Voir le modèle ». Le nom anglais indique le mouvement enregistré.',
            followedBy(
              (_, o) => o.locomotion?.state === 'walk',
              (_, o) => o.locomotion?.state === 'idle',
            ),
            'Marche avec ↑, puis relâche la touche pour voir Nova s’arrêter.',
          ),
    task(
      actor,
      null,
      null,
      'Sauter en pleine course',
      custom
        ? 'Le saut commence dans une pile séparée. La pile du déplacement reste active pendant que Nova est en l’air.'
        : 'La pile de marche reste active pendant le saut. Le bloc d’animation doit passer de la course au saut, puis revenir à la course.',
      'Maintiens ↑ et Maj. Une fois lancé, appuie brièvement sur Espace et continue d’avancer.',
      custom
        ? 'Regarde la position de Nova. Elle doit avancer pendant le saut et continuer sa course après avoir touché le sol.'
        : 'Regarde le mouvement des jambes à l’atterrissage. Nova doit se remettre à courir sans s’arrêter.',
      'Si tu sautes sur place, vérifie que tu gardes ↑ et Maj enfoncées pendant tout le saut.',
      !clips
        ? followedBy(
            (_, o) => o.sprinting && o.airborne,
            (_, o) => o.sprinting && !o.airborne,
          )
        : followedBy(
            (_, o) => o.sprinting && o.locomotion?.state === 'jump',
            (_, o) => o.locomotion?.state === 'run',
          ),
      'Garde ↑ et Maj enfoncées, saute avec Espace et continue à courir après l’atterrissage.',
    ),
  ];
}

function explorer(actor, custom) {
  return [
    ...thirdPerson(actor, false, custom),
    jumpSound(actor, true),
    ...landing(actor),
    task(
      actor,
      'game_collect',
      animated(actor, kind('game_collect', 'coin')),
      'Donner un but à la promenade',
      'Une pièce se trouve sur la droite du chemin. Nova doit la ramasser dès qu’elle la touche en marchant ou en courant.',
      [
        'Dans Jeu, accroche « ramasser les cristaux (+1) » sous « ' +
          (clipMap(actor) ? 'animer le joueur' : 'déplacer le joueur avec ZQSD') +
          ' ».',
        'Dans le menu « cristaux », choisis « pièces ».',
      ],
      'Avance avec ↑ jusqu’à la hauteur de la pièce. Relâche ↑ puis appuie sur → pour la toucher. Elle disparaît et ton score passe à 1.',
      'Si tu peux traverser la pièce, vérifie le menu « pièces ». Garde le bloc dans la pile qui recommence à chaque image.',
      (game) => game.score === 1,
      'Rejoins la pièce à droite du chemin.',
    ),
    ...scoreSound(actor, 'Avance avec ↑ jusqu’à la hauteur de la pièce. Relâche ↑ puis va à droite avec →. Tu dois entendre un tintement et gagner un point.'),
    task(
      actor,
      null,
      null,
      'Rapporter la pièce au coffre',
      'Les commandes et le score sont prêts. Combine-les pour récupérer la pièce et atteindre le coffre.',
      [
        'Avance avec ↑ jusqu’à la hauteur de la pièce. Relâche ↑ puis appuie sur → pour la ramasser.',
        'Reviens au centre du chemin avec ←. Relâche ← puis maintiens ↑ et Maj ensemble pour courir jusqu’au coffre.',
      ],
      'Le score doit passer à 1 avant que Nova traverse le pont. Approche-toi ensuite du coffre pour terminer le tutoriel.',
      'Si tu dépasses la pièce, recule avec ↓. Si tu es sur l’herbe à droite, reviens vers le chemin avec ←.',
      (game, o) => game.score === 1 && nearChest(game, o),
      'Ramasse la pièce puis approche-toi du coffre.',
    ),
  ];
}

function treasure(actor, coins) {
  const [first, ...others] = coins;
  const pickup = (...actions) => loop(when(b('overlap', { target: b('player') }), ...actions));
  const hide = { type: 'looks_hide' };
  const gain = numbers('game_scoreadd', { VALUE: 1 });
  const complete = pickup(hide, gain, sound('coin'));
  return [
    ...thirdPerson(actor, true),
    task(
      first,
      'event_whenflagclicked',
      flag(),
      'Passer de Nova à la première pièce',
      'Nova sait déjà avancer. C’est maintenant la pièce qui va surveiller son arrivée. Chaque objet possède sa propre grille de code.',
      [
        'Vérifie que la grille est celle de « ' + first.name + ' ». Les blocs de Nova restent sur Nova.',
        'Dans Événements, dépose le bloc du drapeau vert sur cette grille.',
      ],
      'Le drapeau est seul. La pièce commencera à surveiller le chemin au début de la partie.',
      'Si tu vois les commandes du joueur, sélectionne « ' + first.name + ' ».',
    ),
    task(
      first,
      'control_forever',
      loop(),
      'Surveiller le passage',
      'Au départ, Nova est encore loin de la pièce. Il faut vérifier le contact tout au long de la partie.',
      'Dans Contrôle, accroche « répéter indéfiniment » au drapeau vert de la pièce.',
      'Le bloc orange laisse un creux disponible sous le drapeau.',
      'Tire le drapeau par le bord jaune. La boucle doit le suivre.',
    ),
    task(
      first,
      'control_if',
      loop(when()),
      'Attendre que Nova arrive',
      'La pièce doit rester visible tant que Nova est loin. Le « si » permet de réserver une action au moment du contact.',
      'Dans Contrôle, glisse « si … alors » dans le creux de « répéter indéfiniment ».',
      'Une petite forme orange se trouve dans la grande. Le « si » a un trou à six côtés et un espace pour une action.',
      'Le « si » ne doit pas se trouver entre le drapeau et la boucle.',
    ),
    task(
      first,
      ['studio_overlap', 'studio_player'],
      pickup(),
      'Reconnaître le joueur',
      'La pièce doit réagir au personnage que tu contrôles. Le bloc « joueur actif » donne son identité au capteur.',
      [
        'Dans Physique, glisse « touche moi-même ? » dans le trou à six côtés du « si ».',
        'Dans Joueur, prends le bloc rond « joueur actif ». Dépose-le sur « moi-même » dans le capteur.',
      ],
      'Lis la question du « si ». La pièce demande maintenant si elle touche le joueur actif.',
      'Prends le bloc de Physique avec le menu « moi-même ». La pièce ne peut pas se toucher elle-même.',
    ),
    task(
      first,
      'looks_hide',
      pickup(hide),
      'Faire disparaître la pièce',
      'Tu viens de programmer la question. Ajoute l’action que la pièce doit effectuer si la réponse est oui.',
      'Dans Apparence, glisse « cacher » dans le creux du « si », sous la question.',
      'Avance avec ↑. La première pièce disparaît au contact de Nova. Observe le score, encore à zéro.',
      'Si elle disparaît dès le départ, remonte « cacher » dans le creux du « si ».',
      (_, coin) => !coin.visible,
      'Avance avec ↑ jusqu’à la première pièce.',
    ),
    task(
      first,
      'game_scoreadd',
      pickup(hide, gain),
      'Gagner un seul point',
      'Après avoir disparu, la pièce ne peut plus toucher Nova. Tu peux donc ajouter un point sans risquer de le compter deux fois.',
      'Dans Jeu, accroche « ajouter 1 au score » directement sous « cacher », dans le même « si ».',
      'Avance avec ↑ puis reste à la place de la pièce. Le score doit passer à 1 et y rester.',
      'Si le score grimpe tout seul, le bloc est sorti du « si ». Remonte-le contre « cacher ».',
      (game, coin) => game.score === 1 && !coin.visible,
      'Touche la première pièce pour marquer un point.',
    ),
    task(
      first,
      'studio_soundEffect',
      complete,
      'Confirmer la collecte',
      'Un son court indique le ramassage sans obliger le joueur à quitter le chemin des yeux.',
      'Dans Sons, accroche « jouer le son Pièce » sous « ajouter 1 au score », à l’intérieur du « si ».',
      'Rejoins la première pièce. Le tintement, la disparition et le point doivent arriver ensemble.',
      'Les trois actions du « si » doivent être alignées à la même distance du bord orange.',
      (game, coin) => !coin.visible && game.score > 0,
      'Rejoins la première pièce avec ↑.',
    ),
    ...others.map((coin, i) => ({
      ...task(
        coin,
        null,
        complete,
        ['Programmer la pièce du pont', 'Baliser la montée', 'Placer la dernière récompense'][i],
        [
          'La pièce du pont est encore inactive. Tu peux réutiliser les blocs de la première car chaque pièce exécute sa propre pile.',
          'La pièce au pied de la pente doit réagir de la même façon. « Cacher » agira sur cette pièce, même si les blocs viennent de la première.',
          'Il reste une pièce en haut de la montée. Ajoute-lui la même réaction pour garder le joueur sur la piste du coffre.',
        ][i],
        'Vérifie que « ' + coin.name + ' » est sélectionnée au-dessus de la grille. Clique sur « Copier les piles de ' + first.name + ' » sous cette consigne.',
        [
          'Avance jusqu’au pont avec ↑. Le score doit passer à 2 au milieu du pont.',
          'Ouvre « Voir le modèle » et compare la pile à celle de la grille. Dans les deux cas, le capteur doit indiquer « touche joueur actif ? ».',
          'Vérifie que la dernière pile contient « cacher », le point et le son dans le même « si ».',
        ][i],
        'Si le bouton de copie est grisé, la grille contient déjà des blocs. Clique sur « Voir le modèle », compare les deux piles et ajoute les blocs qui manquent.',
        i === 0 ? (game, o) => game.score >= 2 && !o.visible : undefined,
        'Prends la première pièce puis celle du pont avec ↑.',
      ),
      copyFrom: first.id,
    })),
    task(
      actor,
      null,
      null,
      'Rallier le coffre avec quatre points',
      'Les quatre pièces réagissent chacune au passage de Nova. Une dernière traversée va vérifier que le même code fonctionne tout le long du trajet.',
      'Avance avec ↑ au milieu du chemin. Traverse le pont et monte la pente vers le coffre.',
      'Chaque pièce rapporte un point. Au coffre, relâche ↑ et vérifie que le score affiche 4. Le coffre sert de repère. Pour finir, clique sur « Terminer » sous la consigne.',
      'Une pièce reste visible ? Reviens à son étape et compare sa pile à celle de la première pièce.',
      (game, o) => game.score === 4 && nearChest(game, o),
      'Ramasse les quatre pièces puis rejoins le coffre.',
    ),
  ];
}

const counts = {
  island: 17,
  mill: 19,
  adventure: 21,
  blank: 17,
  's-drive': 17,
  's-spin': 17,
  's-animation': 17,
  's-player': 17,
};

export function worldCount(id) {
  return counts[id];
}

export function worldCode(project) {
  const { id, guided, kind: subject, assetId } = project.tutorial;
  const custom = !!(guided && subject);
  const displayed = () =>
    project.objects.find((o) => !o.player && o.visible && o.kind === subject && (!assetId || o.assetId === assetId));
  const player = project.objects.find((o) => o.player);
  if (!player) return [];
  const visible = (kind) => project.objects.find((o) => o.kind === kind && o.visible);
  // Show the animated object from the side, then align the path with the
  // arrow keys once the visitor takes over. Keep the view across code edits.
  const withVisitor = (steps) =>
    steps.map((step) => ({
      ...step,
      view: step.actor === player.id ? 'top' : 'home',
    }));
  switch (id) {
    case 'island':
      return island(player);
    case 'blank':
      return hill(player);
    case 'mill':
    case 's-animation': {
      const model = id === 's-animation' && custom ? displayed() : visible('glb');
      if (!model?.clips?.some((clip) => clip.duration > 0)) return [];
      return withVisitor(id === 'mill' ? valley(player, model) : cinema(player, model, custom));
    }
    case 's-drive':
      return slalom(player);
    case 's-spin': {
      const crate = custom ? displayed() : visible('crate');
      return crate ? withVisitor(exhibit(player, crate)) : [];
    }
    case 's-player':
      return explorer(player, custom);
    case 'adventure': {
      const coins = project.objects.filter((o) => o.kind === 'coin' && o.visible).slice(0, 4);
      return coins.length === 4 ? treasure(player, coins) : [];
    }
    default:
      return [];
  }
}
