import { numbers } from '../blocks.js';
import { studioBlock as b } from '../studio-blocks.js';
import { lesson, question, stack } from './code-steps.js';
import { terrain } from './layout.js';

function arena(base) {
  const { map, patch } = terrain(19, 13, 'asphalt');
  patch(base, -8, -5, 8, 5);
  for (const z of [-6, 6]) patch('stripe', -5, z, 5, z);
  for (const x of [-9, 9]) patch('stripe', x, -2, x, 2, 0, 1);
  for (const x of [-5, 5]) {
    patch('concrete', x - 1, -1, x + 1, 1);
    patch(x < 0 ? 'ice' : 'dirt', x, -1, x, 1);
  }
  patch('asphalt', -2, -1, 2, 1);
  patch('asphalt', -1, -2, 1, 2);
  patch('finish', -1, -1, 1, 1);
  return map;
}

const scene = {
  map: arena,
  view: 'top',
  surfaces: [
    { label: 'Herbe', value: 'grass' },
    { label: 'Neige', value: 'snow' },
  ],
  player: ['robot', -5, 0, { name: 'Volt', yaw: 90, scale: 1.2 }],
  objects: [
    ['ball', 5, 0, { name: 'Braise', color: '#f3312f', scale: 1.3, solid: false }],
    ['lamp', -8, -5, { name: 'Lampe 1' }],
    ['lamp', 8, -5, { name: 'Lampe 2' }],
    ['lamp', -8, 5, { name: 'Lampe 3' }],
    ['lamp', 8, 5, { name: 'Lampe 4' }],
  ],
};

const brief = {
  title: 'Quinze secondes à tenir',
  goal: 'Une balle rouge va pourchasser Volt. Pour gagner, tu devras esquiver la balle et ses copies pendant 15 secondes.',
  ground: 'Tracer l’arène',
  preview: 'Le damier au centre marquera le point de départ des copies. Tu auras de la place pour en faire le tour.',
  challenge: 'Une seule balle au départ',
  purpose: 'Tu vas placer Braise, la première balle. Plus tard, tes blocs créeront des copies capables de suivre Volt.',
  props: 'Placer Braise et les lampes',
  route: 'Repère la bande bleue à gauche du damier. C’est le départ de Volt. La balle partira en face, sur la terre.',
  start: 'Tu dirigeras Volt avec les flèches. En voyant l’arène du dessus, tu pourras repérer les balles qui arrivent derrière lui.',
  landmark: 'Braise attend à droite. Les quatre lampes marquent les coins à éviter pour ne pas te retrouver bloqué.',
};

function build(project) {
  const player = project.objects.find((o) => o.player);
  const ball = project.objects.find((o) => o.kind === 'ball' && o.visible);
  if (!player || !ball) return [];
  const robot = player.name;
  const hazard = ball.name;
  const onPlayer = (blocks, focus, content) => lesson(player, blocks, focus, content);
  const tick = (...actions) => stack(b('playerTick'), ...actions);
  const drive = { ...numbers('game_drive', { SPEED: 4 }), fields: { KEYS: 'arrows' } };
  const time = b('displayValue', { label: 'Temps', value: b('timeLeft') });
  const copies = b('displayValue', { slot: 'two', label: 'Copies', value: b('cloneCount', { kind: 'ball' }) });
  const chase = stack(b('tick'), b('toward', { point: b('position', { target: player.id }), speed: 2 }));
  const hit = (...actions) => stack(b('contact', { kind: 'ball' }), ...actions);
  const wave = (...actions) => stack(b('timer', { seconds: 4 }), ...actions);
  const finish = (...actions) => stack(b('clockEnded'), ...actions);
  const sound = (effect) => b('soundEffect', { effect });
  const end = (RESULT) => ({ type: 'game_end', fields: { RESULT } });
  return [
    onPlayer(tick(), ['playerTick'], {
      title: 'Pouvoir tourner à tout moment',
      why: `Tu vas devoir changer de direction dès qu’une balle approche. ${robot} doit donc vérifier les touches tout au long de la partie.`,
      actions: [
        'Dans Joueur, attrape « à chaque image du joueur » par son bord gauche.',
        'Glisse ce bloc jaune en haut à gauche de la grille. Laisse de la place dessous.',
      ],
      test: 'Tu vois une bosse au-dessus du bloc. Ce sera le début de la pile qui commande le robot.',
      hint: 'Cherche les mots « à chaque image ». Avec « au départ du joueur », le clavier ne serait lu qu’une seule fois.',
    }),
    onPlayer(tick(drive), ['game_drive'], {
      title: 'Prendre les commandes',
      why: 'Sur la vue du dessus, tu peux suivre le bord du terrain avec les quatre flèches. Entraîne-toi à tourner avant de programmer la balle.',
      actions: [
        'Dans Mouvement, glisse « se déplacer avec flèches à 4 » sous le bloc jaune.',
        'Quand les encoches se rejoignent, relâche le bloc bleu. Garde la vitesse 4.',
      ],
      test: 'Clique sur « Tester ». Maintiens ↑ pour quitter la bande bleue. Relâche ↑ et appuie sur → pour tourner.',
      hint: 'En déplaçant le bloc jaune sur la grille, tu dois emporter le bloc bleu avec lui.',
      observe: (_, o) => Math.abs(o.z - player.z) > 0.6 && Math.abs(o.x - player.x) > 0.6,
      waiting: 'Avance avec ↑ puis tourne avec →. Essaie les deux directions dans la même partie.',
    }),
    onPlayer(b('playerStart'), ['playerStart'], {
      title: 'Donner le départ du chrono',
      why: 'Le robot peut tourner cent fois en une partie. Le chrono, lui, doit démarrer une seule fois.',
      actions: ['Dans Joueur, glisse « au départ du joueur » sur une zone vide de la grille, à l’écart de la pile de déplacement.'],
      test: 'Tu dois voir deux blocs jaunes. Pour l’instant, seul « à chaque image du joueur » a un bloc bleu dessous.',
      hint: 'Si les piles se chevauchent, déplace le nouveau bloc par sa bosse. Tu peux aussi réduire la vue avec le bouton −.',
    }),
    onPlayer(stack(b('playerStart'), b('startClock', { seconds: 15 })), ['startClock'], {
      title: 'Fixer la durée de la manche',
      why: 'Un compte à rebours part du temps choisi et descend jusqu’à zéro. Ici, une manche durera 15 secondes.',
      actions: [
        'Dans Interface, accroche « décompter 45 secondes » sous « au départ du joueur ».',
        'Clique sur 45, saisis 15 et valide avec Entrée.',
      ],
      test: 'La pile de départ lance le décompte. Il reste à afficher le temps dans la scène.',
      hint: 'Le bloc « ajouter … s au décompte » sert à donner un bonus pendant la partie. Cherche celui qui commence par « décompter ».',
    }),
    onPlayer(tick(drive, time), ['displayValue', 'timeLeft'], {
      title: 'Voir les secondes défiler',
      why: 'Le décompte avance tout seul. Pour voir le nombre changer à l’écran, il faut le lire et l’afficher à chaque image.',
      actions: [
        'Dans Interface, accroche « afficher en 1 Points » sous le déplacement du robot. Choisis le bloc avec « valeur ».',
        'Remplace « Points » par « Temps ».',
        'Glisse le bloc rond « secondes restantes » sur le 0 à côté de « valeur ».',
      ],
      test: 'Lance un essai et reste immobile. En haut de la scène, le compteur passe de 15 à 14.',
      hint: 'Si le compteur reste sur 15, retrouve le bloc qui lit les flèches. L’affichage doit être accroché juste dessous.',
      observe: (g) => g.elapsed > 1 && g.hud?.one?.value === 14,
      waiting: 'Laisse passer une seconde et regarde le compteur dans la scène.',
    }),
    question(
      player,
      'Un chrono qui reste sur 15',
      'Imagine que le bloc « décompter 15 secondes » se retrouve juste avant l’affichage dans la pile de déplacement.',
      'Pourquoi le compteur resterait-il sur 15 ?',
      ['Il attendrait un appui sur une flèche.', 'Il repartirait de 15 à chaque image.', 'Il faudrait une balle en mouvement.'],
      1,
      'La pile de déplacement se répète même à l’arrêt. À chaque passage, le décompte repartirait du début.',
      'Relis le bloc jaune de la pile de déplacement. Combien de fois lance-t-il les blocs qui sont dessous ?',
    ),
    lesson(ball, b('tick'), ['tick'], {
      title: 'Passer au programme de la balle',
      why: `${robot} lit tes touches. La balle, elle, doit choisir sa direction toute seule. Pour cela, elle a sa propre grille de code.`,
      actions: [
        `Vérifie que « ${hazard} » est affiché au-dessus de la grille.`,
        'Dans Événements, glisse « à chaque image » sur la grille vide.',
      ],
      test: 'La balle a son premier bloc jaune. Les deux piles du robot restent enregistrées sur le robot.',
      hint: 'Le bloc « à chaque image du joueur » ne s’exécute que sur le joueur. Pour la balle, prends celui des Événements.',
    }),
    lesson(ball, chase, ['toward', 'position'], {
      title: 'Donner une cible à la balle',
      why: `Pour suivre ${robot}, la balle a besoin de savoir où il se trouve. Le bloc « position de » donne ses trois coordonnées en une fois.`,
      actions: [
        'Dans Mouvement, accroche « aller vers » sous « à chaque image ». Remplace la vitesse 5 par 2.',
        'Glisse le bloc rond « position de moi-même » sur le groupe de cases x, y, z de « aller vers ».',
        `Dans le menu « moi-même », choisis « ${robot} ».`,
      ],
      test: `Lis ton bloc bleu. La balle doit aller vers « position de ${robot} » à la vitesse 2.`,
      hint: 'Vise le bord du bloc arrondi qui entoure les trois coordonnées. Si tu vises la vitesse, le bloc de position ne peut pas s’emboîter.',
    }),
    lesson(ball, chase, [], {
      title: 'Faire dévier la balle',
      why: 'La balle et le robot démarrent sur la même ligne. En quittant cette ligne, tu peux vérifier que la balle vise bien une cible en mouvement.',
      actions: [
        'Clique sur « Tester » et maintiens ↑ pour monter vers le bord.',
        'Regarde la trajectoire de la balle. Essaie ensuite de redescendre avec ↓.',
      ],
      test: 'La balle dévie vers le haut quand le robot monte. Elle peut encore le toucher sans arrêter la partie.',
      hint: `Si elle reste immobile, ouvre le menu de « position de » et choisis « ${robot} ». Avec « moi-même », elle vise sa propre position.`,
      observe: (_, o) => Math.abs(o.z - ball.z) > 0.3,
      waiting: 'Maintiens ↑ jusqu’à ce que la balle quitte sa ligne de départ.',
    }),
    onPlayer(hit(), ['contact'], {
      title: 'Détecter le premier contact',
      why: 'Quand la balle atteint le robot, le jeu doit réagir une fois, même si les deux objets restent collés.',
      actions: [
        `De retour sur « ${robot} », commence une troisième pile avec « au début du contact avec Cristal » dans Événements.`,
        'Ouvre le menu « Cristal » et choisis « Balle ».',
      ],
      test: 'Le bloc jaune commence par « au début du contact » et se termine par « Balle ».',
      hint: 'Le menu donne le type d’objet. Toutes les balles pourront déclencher cette pile, même celles que tu créeras plus tard.',
    }),
    onPlayer(hit(sound('mistake')), ['soundEffect'], {
      title: 'Prévenir le joueur',
      why: 'Un signal bref permettra au joueur de reconnaître le moment où la balle le touche.',
      actions: [
        'Dans Sons, accroche « jouer le son Pièce » sous le bloc de contact.',
        'Dans le menu « Pièce », choisis « Erreur ».',
      ],
      test: 'Au contact d’une balle, le robot jouera le son « Erreur ». Tu vas maintenant décider de la suite.',
      hint: 'Vérifie que le son est sous le contact. Sous le déplacement, il serait joué à chaque image.',
    }),
    onPlayer(hit(sound('mistake'), end('lose')), ['game_end'], {
      title: 'Perdre la manche au contact',
      why: 'Le son donne l’alerte. Pour empêcher le joueur de continuer après un choc, il faut aussi arrêter le jeu.',
      actions: [
        'Dans Jeu, accroche « fin du jeu » sous le son « Erreur ».',
        'Ouvre son menu et remplace « victoire » par « défaite ».',
      ],
      test: 'Lance un essai sans bouger. Au premier contact, le jeu doit afficher « Partie terminée » avant la fin du décompte.',
      hint: 'Si tu vois « Victoire ! », change le choix dans le dernier bloc de la pile de contact.',
      observe: (g) => g.outcome === 'lose' && g.elapsed < g.deadline,
      waiting: 'Reste sur la bande bleue et laisse la balle te toucher.',
    }),
    onPlayer(wave(), ['timer'], {
      title: 'Faire arriver des renforts',
      why: 'Une seule balle est facile à semer. Toutes les 4 secondes, une nouvelle balle va entrer sur le terrain.',
      actions: [
        'Dans Événements, pose le bloc jaune « toutes les … secondes » à part, sur la grille du robot.',
        'Remplace 1 par 4. Laisse de la place dessous.',
      ],
      test: 'Cette nouvelle pile se déclenchera après 4 secondes, puis après 8 et 12 secondes de jeu.',
      hint: 'Le bloc jaune « toutes les … secondes » répète une action. Le bloc « décompter » mesure déjà la durée de toute la partie.',
    }),
    onPlayer(wave(b('cloneAt', { target: ball.id })), ['cloneAt'], {
      title: 'Créer une copie sur le damier',
      why: 'Une copie créée pendant le jeu s’appelle un clone. Elle reprend la forme et le programme de la balle. Le centre du damier a pour coordonnées x = 0, y = 0 et z = 0.',
      actions: [
        'Dans Clones, accroche « créer un clone de moi-même » sous « toutes les 4 secondes ».',
        `Dans « moi-même », choisis « ${hazard} ». Laisse les trois coordonnées à 0.`,
      ],
      test: 'Lance le jeu et monte avec ↑. Quand il reste 11 secondes, une deuxième balle apparaît sur le damier et se dirige vers toi.',
      hint: 'Si un robot apparaît, tu as copié le joueur. Choisis la balle dans le menu du bloc de création.',
      observe: (g) => g.objects.some((o) => o.kind === 'ball' && o.birthTick != null && o.moving),
      waiting: 'Éloigne-toi du damier avec ↑. Reste en jeu jusqu’à l’arrivée de la deuxième balle.',
    }),
    question(
      player,
      'Pourquoi la copie te suit-elle ?',
      'Tu n’as écrit la poursuite que sur une seule balle. Pourtant, la nouvelle balle se dirige elle aussi vers le robot.',
      'Qu’a reçu la copie quand elle est apparue ?',
      ['Les commandes du robot.', 'Le trajet déjà parcouru par la première balle.', 'Les blocs qui lisent la position du robot à chaque image.'],
      2,
      'Chaque copie exécute ses propres blocs de poursuite. Elle rejoint le robot en partant du damier.',
      'Une balle part du côté droit, l’autre du centre. Elles visent le même robot depuis deux endroits différents.',
    ),
    onPlayer(tick(drive, time, copies), ['displayValue', 'cloneCount'], {
      title: 'Compter les nouvelles balles',
      why: 'Quand les balles se rapprochent, il devient difficile de les compter à l’œil. Un deuxième compteur indiquera le nombre de copies.',
      actions: [
        'Dans Interface, accroche un autre « afficher en 1 Points » avec « valeur » sous le compteur Temps.',
        'Choisis la zone 2 et remplace « Points » par « Copies ».',
        'Dans Clones, glisse « nombre de clones de Cristal » sur le 0 de « valeur ». Dans son menu, choisis « Balle ».',
      ],
      test: 'Lance un essai et monte avec ↑. Le compteur Copies passe de 0 à 1 quand la deuxième balle apparaît. La première balle ne compte pas comme copie.',
      hint: 'Si le temps a disparu, vérifie les zones. Garde 1 pour Temps et choisis 2 pour Copies.',
      observe: (g) => g.hud?.two?.value === 1 && g.hud.one?.value > 0,
      waiting: 'Survis au moins 4 secondes pour voir le compteur Copies passer à 1.',
    }),
    onPlayer(finish(), ['clockEnded'], {
      title: 'Repérer la fin de la manche',
      why: 'Tu peux déjà perdre quand une balle te touche. Pour gagner, le jeu doit repérer le moment précis où le décompte atteint zéro.',
      actions: ['Dans Interface, glisse « quand le décompte se termine » sur une zone vide de la grille du robot.'],
      test: 'Cette pile est indépendante de celle qui crée les copies. Elle se déclenchera une seule fois à la fin des 15 secondes.',
      hint: 'Cherche le bloc avec une bosse. Le bloc rond « secondes restantes » sert à lire un nombre.',
    }),
    onPlayer(finish(sound('success')), ['soundEffect'], {
      title: 'Distinguer les deux fins',
      why: 'Le joueur entend déjà un son quand il se fait attraper. Donne-lui un signal différent quand il tient jusqu’au bout.',
      actions: [
        'Dans Sons, accroche un nouveau « jouer le son Pièce » sous « quand le décompte se termine ».',
        'Choisis le son « Victoire ». Garde le son « Erreur » sous le contact.',
      ],
      test: 'Compare les deux piles. L’une réagit à une collision, l’autre à la fin du temps.',
      hint: 'Le son « Victoire » ne suffit pas pour arrêter la partie. Tu vas ajouter la règle de victoire à l’étape suivante.',
    }),
    onPlayer(finish(sound('success'), end('win')), ['game_end'], {
      title: 'Tenir quinze secondes',
      why: 'Il reste à faire gagner le joueur qui échappe à toutes les balles. Le décompte doit arrêter la partie avant le prochain contact.',
      actions: ['Dans Jeu, accroche « fin du jeu » sous le son « Victoire ». Garde « victoire » dans le menu.'],
      test: 'Lance la manche. Monte avec ↑, longe le bord avec →, puis redescends avec ↓. Reviens vers la gauche avec ←. Continue à tourner autour du damier jusqu’à zéro.',
      hint: 'Évite les coins et laisse le centre libre pour les nouvelles balles. Le robot va deux fois plus vite que les balles.',
      observe: (g) => g.outcome === 'win',
      playTip: 'Fais de grands tours avec les flèches. Évite les balles jusqu’à zéro.',
    }),
  ];
}

export default {
  title: 'L’arène des braises',
  goal: 'Tiens 15 secondes face à une balle qui te poursuit et se multiplie.',
  topics: 'survie esquive poursuite ennemi clones décompte chrono compte à rebours robot',
  challenge: 'Essaie de créer une balle toutes les 3 secondes. Combien de copies devras-tu éviter avant la fin ?',
  scene,
  brief,
  codeCount: 19,
  build,
};
