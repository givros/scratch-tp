import { numbers } from '../blocks.js';
import { studioBlock as b } from '../studio-blocks.js';
import { terrain } from './layout.js';
import { stack, condition, lesson, question } from './code-steps.js';

function court(floor) {
  const { map, patch } = terrain(17, 13, floor);
  // Raised banks keep the moving target outside the space used by the counters.
  for (const z of [-6, -5, 5, 6]) patch('asphalt', -8, z, 8, z, 1);
  for (const x of [-8, 8]) patch('asphalt', x, -4, x, 4, 1);
  for (const z of [-5, 5]) {
    patch('stripe', -6, z, 6, z, 1);
    patch('finish', -1, z, 1, z, 1);
  }
  for (const x of [-8, 8]) patch('boost', x, -2, x, 2, 1, x > 0 ? 3 : 1);
  patch('asphalt', -2, -1, 2, 1);
  patch('asphalt', -1, -2, 1, 2);
  patch('ice', -1, -1, 1, 1);
  patch('finish', 0, 0, 0, 0);
  return map;
}

const scene = {
  map: court,
  view: 'top',
  surfaces: [
    { label: 'Herbe', value: 'grass' },
    { label: 'Glace', value: 'ice' },
  ],
  player: ['robot', 0, 3.5, { name: 'Pico', yaw: 180, scale: 1.15 }],
  objects: [
    ['ball', 0, 0, { name: 'Bulle', scale: 1.55, color: '#ff2171', solid: false }],
    ...[-1, 1].flatMap((side) => [
      ['skyRail', side * 8, 0, { color: '#26ebff' }],
      ['lamp', side * 7.6, -5.8],
      ['lamp', side * 7.6, 5.8],
      ['flag', side * 6, -5.8, { color: '#ff2171' }],
      ['flag', side * 6, 5.8, { color: '#1485ff' }],
    ]),
  ],
};

const brief = {
  title: 'Une balle à attraper',
  goal: 'Tu as 20 secondes pour attraper Bulle cinq fois. À chaque clic, ton robot se téléportera là où tu vises.',
  preview: 'Les bords surélevés garderont la balle sur la piste. Le damier du centre marquera son point de départ.',
  ground: 'Construire la piste',
  challenge: 'Une cible facile à repérer',
  props: 'Installer Bulle',
  purpose: 'Quand la balle se déplacera, tu devras la retrouver très vite. Sa couleur rose ressortira sur le sol que tu as choisi.',
  route: 'Repère le petit damier au centre. Les deux autres damiers se trouvent sur les bords.',
  landmark: 'Bulle attend sur le damier central. Les deux drapeaux bleus indiquent le côté où ton robot va apparaître.',
  start: 'Pico partira du côté des drapeaux bleus. Il suffit que le robot touche la balle au moment du clic pour marquer un point.',
};

function build(project) {
  const pico = project.objects.find((o) => o.player);
  const ball = project.objects.find((o) => o.kind === 'ball' && o.visible);
  if (!pico || !ball) return [];
  const robotStep = (stack, focus, content) => lesson(pico, stack, focus, content);
  const ballStep = (stack, focus, content) => lesson(ball, stack, focus, content);
  const camera = b('cameraAngle', { yaw: 0, pitch: 89 });
  const click = (...parts) => stack(b('clicked'), condition(b('pointerOnMap'), ...parts));
  const move = b('placeOnTerrain', { point: b('pointerPoint') });
  const contact = { type: 'game_touch', fields: { KIND: 'ball' } };
  const capture = (...parts) => click(move, condition(contact, ...parts));
  const point = numbers('game_scoreadd', { VALUE: 1 });
  const vanish = (...parts) => stack(b('scoreChanged'), b('hide'), ...parts);
  const hidden = new WeakSet();
  const points = b('displayValue', { value: { type: 'game_score' } });
  const time = b('displayValue', { slot: 'two', label: 'Secondes', value: b('timeLeft') });
  const panel = (...parts) => stack(b('playerTick'), points, time, ...parts);
  const enough = numbers('operator_gt', { OPERAND1: 0, OPERAND2: 4 });
  enough.inputs.OPERAND1.block = { type: 'game_score' };
  const finish = (RESULT) => ({ type: 'game_end', fields: { RESULT } });

  return [
    robotStep(b('playerStart'), ['playerStart'], {
      title: 'Préparer le départ',
      why: 'Pour viser avec la souris, il faut bien voir le sol. La première pile de Pico servira à installer la caméra au début de la partie.',
      actions: [
        'Dans Joueur, attrape le bloc jaune « au départ du joueur » par son bord gauche.',
        'Glisse-le en haut à gauche de la grille de Pico et relâche.',
      ],
      test: 'Le bloc jaune arrondi en haut commence une pile. Tu peux accrocher une action dessous.',
      hint: 'Vérifie le nom au-dessus de la grille. Pour cette pile, il faut programmer Pico.',
      view: 'home',
    }),
    robotStep(stack(b('playerStart'), camera), ['cameraAngle'], {
      title: 'Viser à la verticale',
      why: 'De côté, la balle peut cacher le sol juste derrière elle. En regardant presque à la verticale, tu vois exactement où cliquer.',
      actions: [
        'Dans Caméra, accroche « caméra direction » sous « au départ du joueur ».',
        'Écris 0 dans « direction » pour garder le départ en bas. Mets 89 dans « inclinaison » pour regarder vers le sol.',
      ],
      test: 'Clique sur « Tester ». Tu vois maintenant la piste de dessus, avec Bulle au centre et Pico près du damier du bas.',
      hint: 'Si tu vois encore la balle de côté, vérifie que le 89 est dans la deuxième case, celle de l’inclinaison.',
      view: 'home',
      observe: (g) => g.camera.pitch === 89 && g.camera.yaw === 0,
      waiting: 'Vérifie les deux angles de la caméra, 0 puis 89.',
    }),
    robotStep(b('clicked'), ['clicked'], {
      title: 'Réagir à chaque clic',
      why: 'Pico doit attendre ton clic avant de bouger. Le départ du jeu a déjà eu lieu, il faut donc un autre événement.',
      actions: [
        'Dans Interface, prends « quand je clique dans le jeu ».',
        'Pose ce bloc jaune sur une partie vide de la grille, à côté de la caméra.',
      ],
      test: 'Tu vois deux débuts de pile. Un clic gauche dans la scène lancera seulement la nouvelle pile.',
      hint: 'Laisse de la place sous le bloc du clic. La caméra reste dans la première pile.',
    }),
    robotStep(click(), ['control_if', 'pointerOnMap'], {
      title: 'Ignorer un clic dans le ciel',
      why: 'Si tu cliques en dehors de la piste, il n’y a aucun sol sous la souris. Pico doit rester là où il est.',
      actions: [
        'Dans Contrôle, accroche « si … alors » sous le bloc du clic.',
        'Dans Interface, glisse « souris sur le terrain ? » dans le trou à six côtés juste après « si ».',
      ],
      test: 'Le bloc orange entoure encore un espace vide. Tout ce que tu y mettras attendra un clic sur le terrain.',
      hint: 'Choisis le « si » avec un seul creux. Le bloc « souris sur le terrain ? » entre dans sa ligne du haut.',
    }),
    robotStep(click(move), ['placeOnTerrain', 'pointerPoint'], {
      title: 'Téléporter Pico',
      why: 'Ton programme sait si tu as cliqué sur la piste. Il reste à indiquer à Pico l’endroit exact où atterrir.',
      actions: [
        'Dans Terrain, glisse « poser moi-même sur la carte » dans le creux du « si ».',
        'Dans Interface, glisse « point au sol sous la souris » sur le bloc vert entier qui contient x, y et z. Garde « moi-même ».',
      ],
      test: 'Clique à trois cases à gauche de la balle, puis dans le ciel. Pico doit se déplacer au premier clic et rester sur place au deuxième.',
      hint: 'Le point remplace les trois coordonnées ensemble. Vise le bord vert près du x, en dehors des cases blanches.',
      observe: (_, o) => o.x < -1,
      waiting: 'Clique sur le sol à gauche de Bulle, à deux cases ou plus de la balle.',
    }),
    robotStep(capture(), ['control_if', 'game_touch'], {
      title: 'Savoir si Pico a touché Bulle',
      why: 'Un clic sur la piste permet de se déplacer. Pour marquer, il faut en plus que Pico arrive sur la balle.',
      actions: [
        'Dans Contrôle, accroche un deuxième « si … alors » sous « poser moi-même », à l’intérieur du premier « si ».',
        'Dans Capteurs, place « touche un cristal ? » dans le nouveau trou à six côtés. Dans son menu, choisis « une balle ».',
      ],
      test: 'Lis les blocs dans l’ordre. Le robot change de place avant de vérifier le contact avec la balle.',
      hint: 'Le premier « si » doit entourer à la fois le déplacement et le deuxième « si ». Clique sur « Voir le modèle » pour comparer.',
    }),
    robotStep(capture(point), ['game_scoreadd'], {
      title: 'Marquer un point',
      why: 'Si le compteur augmente même quand tu rates la balle, il suffit de cliquer n’importe où pour gagner. La place du bloc va faire la différence.',
      actions: [
        'Dans Jeu, glisse « ajouter 1 au score » dans le petit creux juste sous « touche une balle ? ».',
      ],
      test: 'Clique loin de Bulle, puis sur la balle rose. Le score doit rester à 0 au premier clic et passer à 1 au second.',
      hint: 'Si le moindre clic donne un point, remonte « ajouter 1 au score » dans le « si » le plus à l’intérieur.',
      observe: (g) => g.score > 0,
      waiting: 'Vise la balle rose sur le damier central avec le clic gauche.',
    }),
    robotStep(capture(point, b('soundEffect', { effect: 'pop' })), ['soundEffect'], {
      title: 'Entendre la capture',
      why: 'Pendant une partie rapide, tu voudras garder les yeux sur la cible. Un son peut te prévenir que tu as marqué.',
      actions: [
        'Dans Sons, accroche « jouer le son Pièce » sous « ajouter 1 au score », dans le petit « si ».',
        'Ouvre le menu du son et sélectionne « Bulle ».',
      ],
      test: 'Clique une fois sur la balle et une fois à côté. Seule la capture doit faire monter le score et jouer le son.',
      hint: 'Même avec le son coupé, tu peux suivre le score pour savoir si le jeu a compté la capture.',
      observe: (g) => g.score > 0,
      waiting: 'Clique sur la balle pour marquer.',
    }),
    question(
      pico,
      'Un clic, combien de points ?',
      'Pico est sur Bulle. Tu gardes le bouton gauche enfoncé sans déplacer la souris.',
      'Combien de points ce clic rapporte-t-il ?',
      ['Un point à chaque image', 'Un seul point', 'Un point par seconde'],
      1,
      '« Quand je clique » démarre une fois au début du clic. Pour relancer cette pile, tu dois relâcher puis cliquer de nouveau.',
      'Regarde le bloc jaune au-dessus du déplacement. Qu’est-ce qui déclenche cette pile ?',
    ),
    ballStep(stack(b('tick'), b('roam')), ['tick', 'roam'], {
      title: 'Faire bouger la cible',
      why: 'Pour le moment, tu peux marquer plusieurs fois en cliquant au même endroit. Fais avancer Bulle sur une courbe pour obliger le joueur à la suivre.',
      actions: [
        'Au-dessus de la grille, vérifie que tu lis « Bulle ». Pico a gardé ses blocs sur sa propre grille.',
        'Dans Événements, pose « à chaque image ». Dans Clones, accroche « patrouiller à vitesse » dessous. Garde 3 et 20.',
      ],
      test: 'Laisse partir la balle, puis clique un peu devant elle. Pico doit la rejoindre et gagner un point.',
      hint: 'Utilise « à chaque image » dans Événements. « À chaque image du joueur » commanderait seulement Pico.',
      observe: (g, o) => g.score > 0 && Math.hypot(o.x - ball.x, o.z - ball.z) > 1,
      waiting: 'Clique sur Bulle pendant sa course. Vise juste devant son centre.',
    }),
    ballStep(b('scoreChanged'), ['scoreChanged'], {
      title: 'Prévenir Bulle',
      why: 'Pico compte les points. Bulle doit réagir au moment où Pico l’attrape. Les deux objets peuvent lire le même score.',
      actions: ['Dans Événements, commence une autre pile sur la grille de Bulle avec « quand le score change ».'],
      test: 'Les deux blocs jaunes de Bulle sont séparés. L’un sert à avancer et l’autre se déclenche quand tu marques.',
      hint: 'Laisse « patrouiller » sous « à chaque image ». Bulle doit bouger dès le début, avant la première capture.',
    }),
    ballStep(vanish(), ['hide'], {
      title: 'Faire disparaître Bulle',
      why: 'Si la balle disparaît dès que tu la touches, il faudra attendre son retour pour marquer de nouveau.',
      actions: ['Dans Objets, accroche « cacher moi-même » sous « quand le score change ».'],
      test: 'Attrape Bulle. Elle disparaît et le score reste à 1 même si tu cliques à nouveau. Pour le moment, elle ne revient pas.',
      hint: 'Si Pico disparaît, vérifie que tu es sur la grille de Bulle et que le menu indique « moi-même ».',
      observe: (g, o) => g.score === 1 && !o.visible,
      waiting: 'Clique sur la balle pour la faire disparaître.',
    }),
    ballStep(vanish(numbers('control_wait', { DURATION: 1 }), b('show')), ['control_wait', 'show'], {
      title: 'La retrouver après une seconde',
      why: 'Si tu remets la balle en vue tout de suite, sa disparition passera inaperçue. Laisse-lui une seconde pour s’éloigner.',
      actions: [
        'Dans Contrôle, accroche « attendre … secondes » sous « cacher moi-même ». Garde le nombre 1.',
        'Dans Objets, ajoute « montrer moi-même » sous cette attente.',
      ],
      test: 'Attrape Bulle une fois et laisse la souris immobile. Observe où elle réapparaît par rapport à Pico.',
      hint: 'Tu dois lire dans cet ordre « cacher », « attendre », puis « montrer ». La pile qui fait avancer la balle reste à part.',
      observe: (g, o) => {
        if (g.score > 0 && !o.visible) hidden.add(g);
        return hidden.has(g) && o.visible;
      },
      waiting: 'Clique sur Bulle puis attends de la revoir.',
    }),
    question(
      ball,
      'Où est passée la balle ?',
      'Quand Bulle revient, elle a quitté l’endroit où tu l’as attrapée.',
      'Pourquoi le jeu peut-il continuer à déplacer Bulle pendant cette seconde ?',
      ['Pico la pousse en marchant.', 'Le son change sa position.', 'La pile de déplacement continue à tourner.'],
      2,
      '« Attendre » suspend seulement la pile qui cache la balle. L’autre pile continue de la faire avancer à chaque image.',
      'Dans quelle pile as-tu placé « attendre » ? Compare-la à celle de « patrouiller ».',
    ),
    robotStep(stack(b('playerStart'), camera, b('startClock', { seconds: 20 })), ['startClock'], {
      title: 'Donner vingt secondes à Pico',
      why: 'La manche doit commencer dès que la caméra est prête. Si tu relances le décompte à chaque clic, il repartira à 20 au lieu de continuer vers zéro.',
      actions: [
        'Sur la grille de Pico, retrouve « au départ du joueur ».',
        'Dans Interface, accroche « décompter … secondes » sous la caméra et saisis 20.',
      ],
      test: 'Le départ installe la vue puis lance le décompte. Il reste à afficher le temps à l’écran.',
      hint: 'Le décompte va dans la pile de départ, à l’écart de celle qui déplace Pico au clic.',
    }),
    robotStep(stack(b('playerTick'), points), ['playerTick', 'displayValue', 'game_score'], {
      title: 'Créer le compteur de points',
      why: 'Le premier affichage que tu ajoutes remplace le score habituel. Garde une place pour les points avant d’en réserver une au temps.',
      actions: [
        'Dans Joueur, commence une troisième pile avec « à chaque image du joueur ».',
        'Dans Interface, accroche « afficher en 1 Points » avec la ligne « valeur ».',
        'Dans Jeu, glisse le bloc rond « score » sur le 0 de cette ligne.',
      ],
      test: 'Attrape Bulle. La zone « Points » en haut de la scène passe de 0 à 1.',
      hint: 'Le bloc rond « score » fournit un nombre. Il remplace le 0, dans la deuxième ligne de l’affichage.',
      observe: (g) => g.score > 0 && g.hud?.one?.value === g.score,
      waiting: 'Attrape la balle pour vérifier que ton nouveau compteur réagit.',
    }),
    robotStep(panel(), ['displayValue', 'timeLeft'], {
      title: 'Afficher le temps restant',
      why: 'Le temps diminue même si tu ne cliques pas. La pile qui actualise les points peut aussi actualiser les secondes.',
      actions: [
        'Dans Interface, accroche un autre « afficher en 1 Points » sous le premier. Choisis la zone 2 et écris Secondes à la place de Points.',
        'Dans Interface, dépose « secondes restantes » sur le 0 de « valeur ».',
      ],
      test: 'Regarde passer le temps de 20 à 19 secondes. Le compteur de points doit rester visible à côté.',
      hint: 'Si les secondes remplacent les points, le deuxième bloc écrit encore en zone 1. Choisis la zone 2.',
      observe: (g) => g.hud?.two?.value === 19 && g.hud?.one?.value === g.score,
      waiting: 'Observe le deuxième compteur pendant une seconde.',
    }),
    robotStep(stack(b('clockEnded'), finish('lose')), ['clockEnded', 'game_end'], {
      title: 'Arrêter le jeu à zéro',
      why: 'Actuellement, la balle continue de rouler après la dernière seconde. Il faut donner au jeu un signal de fin.',
      actions: [
        'Dans Interface, pose « quand le décompte se termine » à part.',
        'Dans Jeu, accroche « fin du jeu » dessous. Choisis « défaite » dans son menu.',
      ],
      test: 'La défaite attend la fin du décompte. Si tu veux l’essayer, clique sur « Jouer » et laisse passer les 20 secondes sans cliquer.',
      hint: 'Le bloc de fin doit avoir son propre départ jaune. Accroché au lancement du décompte, il arrêterait le jeu immédiatement.',
    }),
    robotStep(panel(condition()), ['control_if'], {
      title: 'Vérifier le score en cours de jeu',
      why: 'Si tu atteins cinq points avant la fin du décompte, la victoire doit être immédiate. La pile des compteurs connaît le score à chaque image.',
      actions: ['Dans Contrôle, accroche « si … alors » sous l’affichage des secondes de Pico.'],
      test: 'La pile commence par « à chaque image du joueur » et finit par le « si » encore vide.',
      hint: 'Cherche la pile avec les deux affichages. La pile de défaite reste séparée.',
    }),
    robotStep(panel(condition(enough)), ['operator_gt', 'game_score'], {
      title: 'Reconnaître le cinquième point',
      why: 'Le signe > veut dire « est plus grand que ». À quatre points, tu joues encore. Au cinquième, tu gagnes.',
      actions: [
        'Dans Opérateurs, glisse « 0 > 1 » dans le trou à six côtés du nouveau « si ».',
        'Dans Jeu, mets un nouveau bloc rond « score » sur le 0 à gauche. Remplace le 1 à droite par 4.',
      ],
      test: 'Lis « si score > 4 alors ». À cinq points, la réponse sera oui.',
      hint: 'Ne déplace pas le score du compteur. Prends un autre exemplaire dans la liste de gauche.',
    }),
    robotStep(panel(condition(enough, finish('win'))), ['game_end'], {
      title: 'Cinq captures pour gagner',
      why: 'Que se passerait-il si tu mettais la victoire sous le bloc orange tout entier ? La partie s’arrêterait dès la première image, avant même ton premier clic.',
      actions: ['Dans Jeu, glisse « fin du jeu » dans le creux du « si score > 4 ». Garde « victoire ».'],
      test: 'Attrape Bulle cinq fois avant la fin des 20 secondes. Dès le cinquième point, tu dois lire « Victoire ! ».',
      hint: 'Quand Bulle disparaît, suis sa trajectoire des yeux. Elle avance encore pendant une seconde. Prépare la souris sur son chemin.',
      observe: (g) => g.outcome === 'win' && g.score >= 5,
      playTip: 'Clique sur Bulle chaque fois qu’elle revient. Il te faut cinq points.',
    }),
  ];
}

export default {
  title: 'Attrape Bulle !',
  goal: 'Téléporte Pico au clic pour attraper cinq fois la balle en 20 secondes.',
  challenge: 'Comment rendre la partie plus difficile sans changer la durée ? Accélère la balle et essaie de marquer cinq points.',
  topics: 'arcade réflexes souris cliquer viser cible balle téléportation points chrono',
  scene,
  brief,
  codeCount: 21,
  build,
};
