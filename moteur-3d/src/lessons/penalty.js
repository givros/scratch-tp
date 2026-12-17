import { numbers } from '../blocks.js';
import { studioBlock as b } from '../studio-blocks.js';
import { terrain } from './layout.js';
import { stack, condition, lesson, question } from './code-steps.js';

function pitch(base) {
  const { map, patch } = terrain(17, 15, 'asphalt');
  patch(base, -6, -7, 6, 6);
  patch('finish', -2, -6, 2, -6);
  for (const sign of [-1, 1]) {
    const x = 8 * sign;
    patch('concrete', x, -5, x, 5, 0.5);
    for (const z of [-4, -1, 2, 5]) patch('stripe', x, z, x, z, 0.5);
  }
  return map;
}

const scene = {
  map: pitch,
  surfaces: [
    { label: 'Pelouse', value: 'grass' },
    { label: 'Terre battue', value: 'dirt' },
  ],
  view: 'top',
  player: ['robot', 0, 4, { name: 'Max', yaw: 180, scale: 1.15 }],
  objects: [
    ['football', 0, 0, { name: 'Ballon' }],
    ['goal', 0, -6, { name: 'Filet' }],
    ['robot', -2, -4, { name: 'Gardien', color: '#563bf4', scale: 1.35 }],
    ...[-1, 1].flatMap((side) => [
      ['flag', side * 6, -6, { color: '#ffd530' }],
      ['lamp', side * 7, 5, { name: side === 1 ? 'Lampe 1' : 'Lampe 2' }],
      ['lamp', side * 7, -4, { name: side === 1 ? 'Lampe 3' : 'Lampe 4' }],
      ['laneMark', side * 4.5, -4.5, { color: '#ffffff' }],
      ['laneMark', side * 3, -3, { yaw: 90, color: '#ffffff' }],
      ['laneMark', side * 1.5, 0, { yaw: 90, scale: 0.55, color: '#ffffff' }],
    ]),
  ],
};

const brief = {
  title: 'Trois buts en trente secondes',
  goal: 'Max doit marquer trois buts en 30 secondes. Tu vas programmer le tir, puis donner au gardien une chance de l’arrêter.',
  ground: 'Tracer le terrain',
  preview: 'Le damier au fond du terrain servira de ligne de but. C’est le ballon qui devra le franchir.',
  challenge: 'Où placer le gardien ?',
  purpose: 'Pour tester ton premier tir, laisse le gardien sur le côté. Plus tard, tu lui apprendras à se déplacer entre les poteaux.',
  props: 'Installer le but et le ballon',
  route: 'Repère les cinq cases à damier. Les poteaux vont encadrer cette ligne.',
  landmark: 'Le ballon est au centre du terrain. Le gardien violet attend à gauche devant le but.',
  start: 'Max partira derrière le ballon. Les flèches lui permettront de s’approcher. Il faudra ensuite appuyer sur Espace pour tirer.',
};

function build(project) {
  const player = project.objects.find((o) => o.player);
  const ball = project.objects.find((o) => o.kind === 'football' && o.visible);
  const goalie = project.objects.find((o) => o.kind === 'robot' && !o.player && o.visible);
  if (!player || !ball || !goalie) return [];
  const drive = { ...numbers('game_drive', { SPEED: 4 }), fields: { KEYS: 'arrows' } };
  const walk = (...extra) => stack(b('playerTick'), drive, ...extra);
  const space = (...extra) => stack(b('playerJump'), ...extra);
  const touch = { type: 'game_touch', fields: { KIND: 'football' } };
  const kick = b('setVelocity', { target: ball.id, velocity: { x: 0, y: 0, z: -10 } });
  const reset = (...extra) => stack({ type: 'event_whenkeypressed', fields: { KEY_OPTION: 'r' } }, ...extra);
  const stop = b('stop');
  const center = numbers('game_goto', { X: 0, Y: 0, Z: 0 });
  const goal = (...extra) => stack(b('enterMaterial', { material: 'finish' }), ...extra);
  const point = numbers('game_scoreadd', { VALUE: 1 });
  const chime = b('soundEffect', { effect: 'coin' });
  const patrol = numbers('game_goto', { X: 0, Y: 0, Z: -4 });
  patrol.inputs.X.block = b('wave', { min: -2, max: 2, seconds: 4 });
  const check = (...extra) => stack(b('scoreChanged'), ...extra);
  const enough = numbers('operator_gt', { OPERAND1: 0, OPERAND2: 2 });
  enough.inputs.OPERAND1.block = { type: 'game_score' };
  const end = (RESULT) => ({ type: 'game_end', fields: { RESULT } });
  const clock = b('displayValue', { label: 'Temps', value: b('timeLeft') });
  const total = b('displayValue', { slot: 'two', label: 'Buts', value: { type: 'game_score' } });
  const liveBall = (game) => game.objects.find((o) => o.id === ball.id);
  const shot = 'Avance avec ↑ jusqu’au ballon, relâche la flèche et appuie sur Espace.';
  const inFlight = new WeakSet();

  return [
    lesson(player, b('playerTick'), ['playerTick'], {
      title: 'Lire les flèches pendant le match',
      why: 'Max doit pouvoir avancer, s’arrêter ou faire demi-tour à tout moment. Son programme doit donc lire le clavier pendant tout le match.',
      actions: ['Dans Joueur, prends « à chaque image du joueur » par le bord gauche. Dépose ce bloc jaune en haut de la grille de Max.'],
      test: 'Tu vois un bloc avec une bosse en haut et une encoche en bas.',
      hint: 'Vérifie le nom au-dessus de la grille. C’est Max qui doit lire tes commandes.',
    }),
    lesson(player, walk(), ['game_drive'], {
      title: 'Rejoindre le point de penalty',
      why: 'Max s’arrête au contact du ballon. Tu utiliseras ce contact pour autoriser le tir.',
      actions: ['Dans Mouvement, emboîte « se déplacer avec flèches à 4 » sous le bloc jaune.'],
      test: 'Maintiens ↑ jusqu’à ce que Max soit contre le ballon.',
      hint: 'Sur la vue de dessus, la flèche ↑ mène vers le but. Ne change pas l’angle de la caméra.',
      observe: (game, live) => game.api.touching(live, liveBall(game)),
    }),
    lesson(player, space(), ['playerJump'], {
      title: 'Une touche pour tirer',
      why: 'Pour surprendre le gardien, tu dois pouvoir choisir le moment du tir. Réserve la touche Espace à cette action.',
      actions: ['Dans Joueur, pose « quand le joueur appuie sur Espace » à côté de la première pile. Laisse un espace entre les deux.'],
      test: 'La grille de Max contient deux blocs jaunes. Chacun déclenchera une action différente.',
      hint: 'La bosse du nouveau bloc indique qu’il commence son propre programme.',
    }),
    lesson(player, space(condition()), ['control_if'], {
      title: 'Empêcher un tir à distance',
      why: 'Une pression sur Espace doit déclencher le tir seulement si Max touche le ballon.',
      actions: ['Dans Contrôle, accroche « si … alors » sous le bloc jaune de la touche Espace.'],
      test: 'Le bloc orange a deux places libres. La question ira dans le trou à six côtés et le tir dans le creux en dessous.',
      hint: 'Choisis le bloc qui a un seul creux. On ne veut rien faire si Max est trop loin.',
    }),
    lesson(player, space(condition(touch)), ['game_touch'], {
      title: 'Détecter le ballon',
      why: 'Le capteur de contact répond par oui ou par non. Il faut lui indiquer quel objet chercher.',
      actions: ['Dans Capteurs, glisse « touche un cristal ? » dans le trou à six côtés du « si ».', 'Ouvre le menu du capteur et choisis « un ballon ».'],
      test: 'Lis la condition. Elle doit demander si Max touche un ballon.',
      hint: 'Le ballon de football et la balle unie sont deux objets différents. Sélectionne « un ballon ».',
    }),
    lesson(player, space(condition(touch, kick)), ['setVelocity'], {
      title: 'Frapper vers le but',
      why: 'Sur ce terrain, le but est en haut de l’écran. Pour y aller, la coordonnée Z du ballon doit diminuer. Une vitesse de −10 sur cet axe l’enverra vers le but.',
      actions: ['Dans Physique, glisse « fixer la vitesse de » dans le creux du « si ».', 'Remplace « moi-même » par « Ballon ». Garde X et Y à 0 et saisis -10 pour Z.'],
      test: 'Teste d’abord Espace à distance. Le ballon doit rester immobile. ' + shot,
      hint: 'Si Max part à la place du ballon, vérifie le menu juste après « vitesse de ».',
      observe: (game) => liveBall(game).z < -1,
      waiting: shot,
    }),
    question(player, 'Le ballon peut-il repartir ?', 'Après un tir, tu veux replacer le ballon au centre avec la touche R.', 'Si tu le déplaces au centre alors qu’il a encore de la vitesse, que va-t-il faire ?', [
      'Il poursuivra son mouvement depuis le centre.',
      'Il deviendra invisible.',
      'Il attendra forcément la prochaine frappe.',
    ], 0, 'La position indique où se trouve le ballon. Sa vitesse détermine comment il se déplace ensuite.', 'Replacer un objet et le freiner sont deux actions distinctes.'),
    lesson(ball, reset(stop), ['event_whenkeypressed', 'stop'], {
      title: 'Préparer un nouvel essai',
      why: 'Tu programmes maintenant le ballon. La touche R doit d’abord l’immobiliser, même en plein tir.',
      actions: ['Dans Événements, dépose « quand la touche Espace est pressée » et choisis R.', 'Dans Physique, accroche « immobiliser moi-même » juste dessous.'],
      test: 'Ici, « moi-même » désigne le ballon. Max conserve ses propres piles de blocs.',
      hint: 'Ouvre le menu du bloc jaune pour changer la touche. Ne modifie pas la touche de tir de Max.',
    }),
    lesson(ball, reset(stop, center), ['game_goto'], {
      title: 'Remettre le ballon au centre',
      why: 'Le point de penalty se trouve à l’origine du terrain. Ses trois coordonnées valent zéro.',
      actions: ['Dans Mouvement, accroche « aller à x 0 y 0 z 0 » sous « immobiliser ».'],
      test: shot + ' Appuie ensuite sur R. Le ballon doit revenir au centre et y rester.',
      hint: 'Relâche ↑ avant de tirer pour que Max ne continue pas dans le but.',
      observe: (game, live) => {
        if (live.z < -1) inFlight.add(game);
        return inFlight.has(game) && live.z === 0 && live.velocity.z === 0;
      },
      waiting: 'Frappe avec Espace au contact du ballon. Attends qu’il parte puis appuie sur R.',
    }),
    lesson(ball, goal(), ['enterMaterial'], {
      title: 'Franchir la ligne',
      why: 'Le but compte quand le centre du ballon passe sur le damier. Si Max traverse cette ligne tout seul, rien ne doit se passer.',
      actions: ['Sur la grille de Ballon, commence une autre pile avec « quand j’arrive sur » dans Terrain. Choisis « Damier ».'],
      test: 'Le bloc du damier et le bloc de la touche R commencent chacun leur pile.',
      hint: 'Prends le bloc à bosse, pas la question « sur le matériau … ? ».',
    }),
    lesson(ball, goal(point), ['game_scoreadd'], {
      title: 'Compter un but une seule fois',
      why: 'L’arrivée sur le damier est un événement. Même si le ballon reste sur la ligne, le point ne sera ajouté qu’à son arrivée.',
      actions: ['Dans Jeu, accroche « ajouter 1 au score » sous « quand j’arrive sur Damier ».'],
      test: shot + ' Regarde le score passer de 0 à 1.',
      hint: 'Le bloc qui ajoute un point doit se trouver sur la pile du damier, pas sur celle de R.',
      observe: (game) => game.score === 1,
    }),
    lesson(ball, goal(point, chime), ['soundEffect'], {
      title: 'Entendre le but',
      why: 'Au moment du tir, tu regardes le ballon. Un son peut annoncer le point sans que tu aies à lire le score.',
      actions: ['Dans Sons, accroche « jouer le son Pièce » sous le bloc qui ajoute le point.'],
      test: 'Suis la pile de haut en bas. Le son doit partir après le franchissement de la ligne.',
      hint: 'Si le son est dans la pile de R, tu entendras le signal en remettant le ballon en jeu.',
    }),
    lesson(goalie, b('tick'), ['tick'], {
      title: 'Donner un rôle au gardien',
      why: 'Le gardien va se déplacer seul entre les poteaux. À chaque image, son programme devra calculer sa nouvelle position.',
      actions: ['Vérifie que « Gardien » est sélectionné. Dans Événements, glisse « à chaque image » sur sa grille.'],
      test: 'Le bloc jaune doit indiquer « à chaque image ». Le bloc « à chaque image du joueur » commanderait seulement Max.',
      hint: 'Si le gardien reste immobile, vérifie le nom affiché au-dessus de la grille.',
    }),
    lesson(goalie, stack(b('tick'), patrol), ['game_goto', 'wave'], {
      title: 'Faire des allers-retours',
      why: 'Pour couvrir le but, le gardien doit aller de gauche à droite. Seule sa position X change. Sa ligne est à Z = −4.',
      actions: ['Accroche « aller à x 0 y 0 z 0 » sous « à chaque image ». Mets -4 dans Z.', 'Dans Opérateurs, glisse « osciller » dans la case X à la place du premier 0.', 'Dans ce bloc vert, écris -2 puis 2 puis 4 pour faire un aller-retour en quatre secondes.'],
      test: 'Teste sans bouger Max. Regarde le gardien quitter le poteau de gauche et passer devant le centre du but.',
      hint: 'Si le gardien avance vers Max, déplace le bloc vert de la case Z à la case X. Y doit rester à 0.',
      observe: (_, live) => live.x > 0.5 && live.z === -4,
    }),
    lesson(player, [], [], {
      title: 'Choisir le moment de tirer',
      why: 'Le ballon met un peu moins d’une demi-seconde à rejoindre le gardien. Vise le moment où le gardien quitte le milieu.',
      actions: ['Avance avec ↑. Relâche la flèche contre le ballon.', 'Appuie sur Espace juste après le passage du gardien au centre. En cas d’arrêt, replace le ballon avec R et réessaie.'],
      test: 'Marque un but en laissant le gardien faire ses allers-retours.',
      hint: 'Quand le gardien est près d’un poteau, il va bientôt revenir. Essaie juste après son passage au centre.',
      observe: (game) => game.score > 0,
      waiting: '↑ pour avancer, Espace pour tirer, R pour replacer le ballon. Marque un but.',
    }),
    lesson(ball, check(), ['scoreChanged'], {
      title: 'Surveiller le troisième but',
      why: 'Le nombre de buts change seulement quand tu marques. Inutile de vérifier le score à chaque image.',
      actions: ['Sur Ballon, commence une troisième pile avec « quand le score change » dans Événements.'],
      test: 'Repère les trois événements sur Ballon. Cherche la touche R, le damier et le changement de score.',
      hint: 'Laisse les deux piles déjà présentes sur la grille. Place ce nouveau bloc dans une zone libre.',
    }),
    lesson(ball, check(condition()), ['control_if'], {
      title: 'Laisser jouer les deux premiers tirs',
      why: 'Le premier et le deuxième point ne doivent pas arrêter la partie. Il faut donc une condition avant de déclarer la victoire.',
      actions: ['Dans Contrôle, glisse « si … alors » sous « quand le score change ».'],
      test: 'Le nouveau « si » est sur Ballon. Celui qui autorise la frappe reste sur Max.',
      hint: 'Si tu vois le capteur « touche un ballon ? », reviens sur la grille de Ballon.',
    }),
    lesson(ball, check(condition(enough)), ['operator_gt', 'game_score'], {
      title: 'Reconnaître le bon score',
      why: 'Comme chaque but rapporte un point, le premier score supérieur à 2 est 3.',
      actions: ['Dans Opérateurs, glisse le bloc vert « > » dans le trou à six côtés du « si ».', 'Dans Jeu, prends le petit bloc arrondi « score ». Place-le à gauche du signe > et saisis 2 à droite.'],
      test: 'Lis « si score > 2 alors ». Avec deux points, la réponse doit encore être non.',
      hint: 'Le signe > est ouvert du côté du score. Vérifie que le nombre 2 est à droite.',
    }),
    lesson(ball, check(condition(enough, end('win'))), ['game_end'], {
      title: 'Gagner le match',
      why: 'L’action qui termine le match doit rester à l’intérieur de la condition pour se déclencher au troisième but.',
      actions: ['Dans Jeu, glisse « fin du jeu victoire » dans le creux du « si ».'],
      test: 'Le bord inférieur orange entoure le bloc de victoire. Tu vas maintenant ajouter une limite de temps.',
      hint: 'Sous le « si » tout entier, la victoire arriverait dès le premier but.',
    }),
    lesson(player, stack(b('playerStart'), b('startClock', { seconds: 30 })), ['playerStart', 'startClock'], {
      title: 'Lancer le chrono au coup d’envoi',
      why: 'Le match dure 30 secondes. Si tu relances le chrono à chaque image, il restera bloqué à 30.',
      actions: ['Sur Max, ajoute une pile avec « au départ du joueur » dans Joueur.', 'Dans Interface, accroche « décompter » juste dessous et saisis 30.'],
      test: 'Le chrono démarre une seule fois, quand Max entre en jeu.',
      hint: 'Garde la pile qui déplace Max séparée du bloc de départ.',
    }),
    lesson(player, walk(clock), ['displayValue', 'timeLeft'], {
      title: 'Afficher les secondes restantes',
      why: 'Le chrono tourne déjà. Pour voir le temps diminuer, il faut actualiser sa valeur à chaque image.',
      actions: ['Sous « se déplacer », accroche « afficher en 1 » dans Interface. Remplace « Points » par « Temps ».', 'Glisse le bloc arrondi « secondes restantes » dans la case « valeur ».'],
      test: 'Teste et regarde le temps descendre sous 29. Le score habituel disparaît dès que tu crées ton propre affichage.',
      hint: 'Le chrono ne bouge pas ? Vérifie que « afficher » se trouve dans la pile du déplacement.',
      observe: (game) => game.hud?.one?.value < 29 && game.hud.one.value > 0,
    }),
    lesson(player, walk(clock, total), ['displayValue', 'game_score'], {
      title: 'Afficher le nombre de buts à côté du chrono',
      why: 'La première zone est prise par le chrono. Si tu l’utilises aussi pour le score, une valeur cachera l’autre.',
      actions: ['Accroche un deuxième « afficher » sous le premier. Choisis la zone 2 et écris « Buts ».', 'Dans Jeu, glisse le bloc arrondi « score » dans la case « valeur » du deuxième affichage.'],
      test: 'Le premier affichage lit le temps et le deuxième lit le score. Les deux sont commandés par le même bloc jaune.',
      hint: 'Les menus de zone doivent indiquer deux numéros différents.',
    }),
    lesson(player, stack(b('clockEnded'), end('lose')), ['clockEnded', 'game_end'], {
      title: 'Jouer la finale',
      why: 'Ta pile de victoire arrête déjà la partie au troisième but. Si le temps arrive à zéro avant, c’est le gardien qui gagne.',
      actions: ['Sur Max, commence une nouvelle pile avec « quand le décompte se termine » dans Interface.', 'Accroche « fin du jeu » sous ce bloc et choisis « défaite ».'],
      test: 'Essaie de marquer trois buts en 30 secondes. Avance avec ↑, relâche, puis tire avec Espace. Une fois le tir terminé, appuie sur R pour replacer le ballon.',
      hint: 'Reste au contact du ballon. Tire juste après le passage du gardien au centre.',
      observe: (game) => game.outcome === 'win' && game.score === 3,
      playTip: 'Approche avec ↑. Tire avec Espace et replace le ballon avec R après chaque tir.',
    }),
  ];
}

export default {
  title: 'Tirs au but',
  goal: 'Programme les tirs de Max et les arrêts du gardien. Marque trois buts en 30 secondes.',
  challenge: 'Le gardien fait un aller-retour en quatre secondes. Quel moment choisiras-tu pour tirer si tu doubles sa vitesse ?',
  topics: 'sport foot football penalty pénalty ballon gardien tir but vitesse physique temps chrono',
  scene,
  brief,
  codeCount: 23,
  build,
};
