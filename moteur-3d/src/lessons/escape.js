import { numbers } from '../blocks.js';
import { studioBlock as b } from '../studio-blocks.js';
import { terrain } from './layout.js';
import { lesson, question, stack } from './code-steps.js';

function courtyard(base) {
  const { map, patch } = terrain(21, 15, base);
  patch('path', -7, -5, 7, 3);
  patch('sand', -7, -1, 7, 1);
  patch('path', -1, -2, 1, 2);
  patch('concrete', -7, -1, -5, 1);
  patch('wood', 5, -1, 7, 1);
  patch('finish', -1, -5, 1, -4);

  // The walls must meet the side of the three-tile doorway. A route round
  // either end would allow the robot to reach the flag without the key.
  for (const z of [-6, 4]) patch('rock', -8, z, 8, z, 1.5);
  for (const side of [-1, 1]) {
    const wall = 8 * side;
    const turn = 3 * side;
    patch('rock', wall, -5, wall, 3, 1.5);
    patch('rock', Math.min(2 * side, wall), -2, Math.max(2 * side, wall), -2, 1.5);
    patch('rock', turn, -1, turn, 0, 1.5);
    patch('water', Math.min(3 * side, 7 * side), -5, Math.max(3 * side, 7 * side), -3);
    for (const x of [wall, 2 * side]) patch('concrete', x, -2, x, -2, 2);
    for (const z of [-6, 4]) patch('concrete', wall, z, wall, z, 2);
  }
  return map;
}

const scene = {
  map: courtyard,
  view: 'top',
  player: ['robot', 0, 2, { name: 'Zig', yaw: 180 }],
  objects: [
    ['crystal', -6, 0, { name: 'Clé', scale: 1.6 }],
    ['hurdle', 0, -2, { name: 'Barrière', scale: 1.3, solid: true }],
    ['flag', 0, -5, { name: 'Sortie', scale: 1.4 }],
    ['lamp', -2, -2],
    ['lamp', 2, -2],
    ['tree', -9, -5],
    ['tree', 9, -4],
    ['tree', -9, 3],
    ['tree', 9, 5],
    ['tree', -6, 6, { scale: 1.25 }],
    ['tree', 5, 6],
    ['bush', -8, 6],
    ['bush', 7, 6],
    ['rock', 2, 6, { scale: 0.75 }],
    ['bush', -3, 6],
  ],
};

const brief = {
  title: 'La sortie est bloquée',
  goal: 'Zig est enfermé dans un fort. Pour sortir, il faut trouver une clé puis marcher sur la dalle qui commande la barrière.',
  preview: 'Un mur coupera la cour en deux. La seule ouverture mènera au damier de la sortie.',
  ground: 'Construire le fort',
  route: 'Repère les deux coins de la cour en bas de la scène. À gauche, le sol est gris. À droite, la dalle est en bois.',
  challenge: 'Le cristal sert de clé',
  purpose: 'Tu vas placer un cristal sur le sol gris. Pour ouvrir le passage, Zig devra le ramasser avant de marcher sur la dalle.',
  props: 'Installer le mécanisme',
  landmark: 'Le cristal violet est à gauche. La barrière bloque le passage du milieu, juste devant le drapeau.',
  start: 'Zig partira face à la barrière. Tu vas lui apprendre à lire les flèches du clavier, puis à transmettre un ordre à la barrière.',
};

function build(project) {
  const zig = project.objects.find((o) => o.player);
  const gate = project.objects.find((o) => o.visible && o.kind === 'hurdle');
  const flag = project.objects.find((o) => o.visible && o.kind === 'flag');
  if (!zig || !gate || !flag) return [];

  const drive = { ...numbers('game_drive', { SPEED: 4 }), fields: { KEYS: 'arrows' } };
  const walk = (...actions) => stack(b('playerTick'), ...actions);
  const key = (...actions) => stack(b('contact', { kind: 'crystal' }), ...actions);
  const pickUp = { type: 'game_collect', fields: { KIND: 'crystal' } };
  const ring = b('soundEffect', { effect: 'coin' });
  const direction = b('message', { message: 'Va sur la dalle' });
  const plate = (...actions) => stack(b('enterMaterial', { material: 'wood' }), ...actions);
  const hasKey = numbers('operator_equals', { OPERAND1: 0, OPERAND2: 1 });
  hasKey.inputs.OPERAND1.block = { type: 'game_score' };
  const warning = b('message', { message: 'Trouve le cristal' });
  const send = b('send', { signal: 'ouvrir' });
  function branch(test, yes, no) {
    const inputs = {};
    if (test) inputs.CONDITION = { block: test };
    if (yes) inputs.SUBSTACK = { block: yes };
    if (no) inputs.SUBSTACK2 = { block: no };
    return plate({ type: 'control_if_else', inputs });
  }
  const receive = (...actions) => stack(b('receive', { signal: 'ouvrir' }), ...actions);
  const slide = b('soundEffect', { effect: 'slide' });
  const hide = b('hide');
  const exit = (...actions) => stack(b('contact', { kind: 'robot' }), ...actions);
  const chime = b('soundEffect', { effect: 'success' });

  return [
    lesson(zig, walk(), ['playerTick'], {
      title: 'Aux commandes de Zig',
      why: 'La sortie se trouve en face de Zig. Tu veux pouvoir avancer puis t’arrêter dès que tu relâches la flèche. Le jeu doit donc lire le clavier à chaque image.',
      actions: [
        'Repère « Code de Zig » au-dessus de la grille.',
        'Dans Joueur, attrape le bord gauche du bloc jaune « à chaque image du joueur ». Glisse-le en haut à gauche de la grille.',
      ],
      test: 'Le bloc jaune commence une pile. Tu vas accrocher le déplacement juste dessous.',
      hint: 'Laisse de la place à côté ou en dessous pour le code du cristal et de la dalle.',
    }),
    lesson(zig, walk(drive), ['game_drive'], {
      title: 'Essayer le chemin direct',
      why: 'La barrière est solide. Même en tenant une flèche enfoncée, Zig devrait rester de ton côté du mur.',
      actions: [
        'Dans Mouvement, glisse « se déplacer avec flèches à 4 » sous le bloc jaune.',
        'Relâche quand les deux encoches se rejoignent. Clique sur « Tester ».',
      ],
      test: 'En vue « Dessus », maintiens ↑. Zig avance puis s’arrête contre la barrière, avant le damier.',
      hint: 'Si Zig reste au départ, déplace le bloc jaune sur la grille. Le bloc bleu doit le suivre.',
      observe: (_, o) => o.z < -0.8 && Math.abs(o.x) < 1.1,
      waiting: 'Depuis le départ, va tout droit avec ↑ jusqu’à la barrière.',
    }),
    lesson(zig, key(), ['contact'], {
      title: 'Détecter la clé',
      why: 'Le cristal violet, à gauche, est la clé du fort. Le jeu doit réagir au moment précis où Zig le touche.',
      actions: [
        'Dans Événements, prends « au début du contact avec Cristal ».',
        'Pose-le à côté de la pile du déplacement, sur un espace vide de la grille.',
      ],
      test: 'Chaque pile commence par un bloc jaune. La deuxième attend encore une action.',
      hint: 'Le contact a son propre départ. Ne cherche pas à accrocher ce bloc sous le déplacement.',
    }),
    lesson(zig, key(pickUp), ['game_collect'], {
      title: 'Garder une trace du ramassage',
      why: 'Quand Zig ramasse le cristal, celui-ci disparaît. Le point gagné permettra de savoir si Zig a la clé, même loin du cristal.',
      actions: ['Dans Jeu, accroche « ramasser les cristaux (+1) » sous « au début du contact avec Cristal ».'],
      test: 'Va à gauche avec ←. Quand Zig est juste sous le cristal, relâche ← et monte avec ↑. Le cristal disparaît et le score passe à 1.',
      hint: 'Si tu rencontres le mur, redescends sur le chemin du bas avant de continuer vers la gauche.',
      observe: (game) => game.score === 1 && !game.objects.some((o) => o.kind === 'crystal' && o.visible),
      waiting: 'Prends le cristal de gauche avec ← puis ↑.',
    }),
    lesson(zig, key(pickUp, ring), ['soundEffect'], {
      title: 'Faire tinter la clé',
      why: 'Un son court confirme le ramassage, même quand tu regardes déjà la suite du chemin.',
      actions: ['Dans Sons, accroche « jouer le son Pièce » juste sous « ramasser les cristaux (+1) ».'],
      test: 'Le son est dans la pile du cristal. Tu pourras l’entendre au prochain essai.',
      hint: 'Sous « à chaque image du joueur », le son se répéterait sans arrêt.',
    }),
    lesson(zig, key(pickUp, ring, direction), ['message'], {
      title: 'Donner un indice au joueur',
      why: 'Le cristal a disparu. Comment faire comprendre au joueur que la dalle de bois, à droite, commande la barrière ?',
      actions: [
        'Dans Jeu, accroche « afficher Bravo ! » sous le son.',
        'Dans la case blanche, remplace le texte par « Va sur la dalle » sans les guillemets.',
      ],
      test: 'Rejoins le cristal avec ← puis ↑. Au moment du ramassage, le message doit apparaître en bas de la scène.',
      hint: 'Le message et le son partent du même événement. Vérifie que le bloc « afficher » touche le bloc du son.',
      observe: (game) => game.score === 1 && game.message === 'Va sur la dalle',
      waiting: 'Ramasse le cristal pour faire apparaître ton indice.',
    }),
    lesson(zig, plate(), ['enterMaterial'], {
      title: 'Transformer le sol en interrupteur',
      why: 'La dalle est faite de planches. Le jeu peut détecter le moment où le centre de Zig passe sur du bois.',
      actions: [
        'Dans Terrain, glisse « quand j’arrive sur Lave » sur une zone vide pour commencer une troisième pile.',
        'Ouvre le menu « Lave » et choisis « Bois ».',
      ],
      test: 'Sur la grille de Zig, il y a maintenant trois départs jaunes. Le dernier doit indiquer « Bois ».',
      hint: 'Le menu est sur le bloc jaune. Tu n’as rien à repeindre sur la carte.',
    }),
    lesson(zig, branch(), ['control_if_else'], {
      title: 'Prévoir deux réactions',
      why: 'On peut marcher sur la dalle dès le début. Avec la clé, il faut ouvrir le passage. Sans la clé, il faut expliquer ce qui manque.',
      actions: ['Dans Contrôle, accroche « si … alors … sinon » sous « quand j’arrive sur Bois ».'],
      test: 'Le bloc orange a deux creux, un sous « alors » et un sous « sinon ». Un seul des deux sera exécuté à chaque arrivée.',
      hint: 'Le trou à six côtés tout en haut accueillera la question qui permet de choisir entre les deux creux.',
    }),
    lesson(zig, branch(hasKey), ['operator_equals', 'game_score'], {
      title: 'Zig a-t-il la clé ?',
      why: 'Le cristal est le seul objet qui rapporte un point. Comparer le score à 1 suffit pour reconnaître un joueur qui a pris la clé.',
      actions: [
        'Dans Opérateurs, glisse le bloc vert « = » dans le trou à six côtés du « si ».',
        'Dans Jeu, glisse le bloc rond « score » sur le 0 à gauche du signe égal. Garde 1 à droite.',
      ],
      test: 'Tu dois pouvoir lire « si score = 1 alors ». Les deux creux restent vides.',
      hint: 'Si le score remplace le 1, retire-le en le faisant glisser sur la grille, puis vise la case de gauche.',
    }),
    question(
      zig,
      'Un essai sans la clé',
      'Imagine que tu vas directement sur la dalle de bois, sans passer par le cristal. Le score vaut encore 0.',
      'Dans quelle partie du bloc orange faut-il placer le rappel « Trouve le cristal » ?',
      ['Sous « alors »', 'Sous « sinon »', 'Après tout le bloc orange'],
      1,
      'Avec un score de 0, « score = 1 » est faux. Le jeu choisit donc le creux sous « sinon ».',
      'Le creux « alors » sert quand la réponse est oui. Est-ce que 0 est égal à 1 ?',
    ),
    lesson(zig, branch(hasKey, null, warning), ['message'], {
      title: 'Tester le refus',
      why: 'Si le joueur arrive trop tôt, un indice lui évitera de rester devant la barrière à chercher la bonne touche.',
      actions: [
        'Dans Jeu, glisse « afficher Bravo ! » dans le creux du bas, juste sous « sinon ».',
        'Remplace « Bravo ! » par « Trouve le cristal ».',
      ],
      test: 'Laisse le cristal en place. Va à droite avec → puis monte avec ↑ sur la dalle de bois. Le rappel doit apparaître et la barrière doit rester fermée.',
      hint: 'Si le message ne vient pas, place Zig au milieu des planches. Vérifie aussi que le bloc orange entoure le message.',
      observe: (game) => game.score === 0 && game.message === 'Trouve le cristal',
      waiting: 'Va directement à droite puis monte sur les planches, sans prendre la clé.',
    }),
    lesson(zig, branch(hasKey, send, warning), ['send'], {
      title: 'Envoyer l’ordre d’ouverture',
      why: 'Zig peut prévenir la barrière en lui envoyant un signal. Ce signal doit partir uniquement quand le joueur a la clé.',
      actions: [
        'Dans Événements, glisse « envoyer le signal départ » dans le creux du haut, sous « alors ».',
        'Remplace « départ » par « ouvrir » en minuscules.',
      ],
      test: 'Le creux du haut envoie « ouvrir ». Le creux du bas affiche « Trouve le cristal ».',
      hint: '« Envoyer le signal » se glisse dans un creux. Le bloc « quand je reçois » commencera une autre pile.',
    }),
    question(
      zig,
      'Qui doit écouter ?',
      'Zig a la clé. Dès son arrivée sur le bois, il envoie « ouvrir ». Pourtant, la barrière reste en place.',
      'Quel programme manque encore ?',
      ['Un deuxième déplacement de Zig', 'Un compteur sur le cristal', 'Une pile qui reçoit « ouvrir » sur la barrière'],
      2,
      'Le signal transporte un ordre. C’est le programme de la barrière qui décidera de sa réaction.',
      'Quel objet de la scène doit disparaître pour libérer le chemin ?',
    ),
    lesson(gate, receive(), ['receive'], {
      title: 'Passer à la barrière',
      why: 'Chaque objet possède sa propre grille de code. Celle de la barrière est vide. Tu retrouveras les trois piles de Zig en sélectionnant son nom.',
      actions: [
        'Vérifie que la grille indique « Code de ' + gate.name + ' ».',
        'Dans Événements, pose « quand je reçois départ » sur la grille. Remplace « départ » par « ouvrir ».',
      ],
      test: 'Le bloc jaune doit lire « quand je reçois ouvrir ». Le nom du signal est le même que sur Zig.',
      hint: 'Écris « ouvrir » sans majuscule, sans guillemets et sans espace après le r.',
    }),
    lesson(gate, receive(slide), ['soundEffect'], {
      title: 'Faire entendre l’ouverture',
      why: 'Même si le joueur regarde la dalle, un bruit de glissement lui indiquera que la barrière a reçu le signal.',
      actions: [
        'Dans Sons, accroche « jouer le son Pièce » sous « quand je reçois ouvrir ».',
        'Choisis « Glissade » dans le menu du son.',
      ],
      test: 'La barrière jouera ce son uniquement quand elle recevra le signal.',
      hint: 'Tu utilises le même bloc que pour le cristal, avec un autre son pour distinguer les deux événements.',
    }),
    lesson(gate, receive(slide, hide), ['hide'], {
      title: 'Libérer le passage',
      why: 'Quand tu caches un objet, il cesse aussi de bloquer les déplacements. Zig pourra donc franchir le mur.',
      actions: ['Dans Objets, accroche « cacher moi-même » sous le son Glissade. Garde « moi-même » dans le menu.'],
      test: 'En haut, vérifie le nom de la barrière. Ici, « moi-même » désigne la barrière.',
      hint: 'Si le nom de Zig apparaît au-dessus de la grille, sélectionne « ' + gate.name + ' » pour retrouver la pile de réception.',
    }),
    lesson(gate, receive(slide, hide, b('message', { message: 'Rejoins le damier' })), ['message'], {
      title: 'Essayer la clé sur la dalle',
      why: 'La sortie se trouve sur le damier, en haut de la scène. Préviens le joueur quand le passage est libre.',
      actions: ['Dans Jeu, accroche « afficher Bravo ! » sous « cacher moi-même ». Écris « Rejoins le damier ».'],
      test: 'Prends le cristal à gauche avec ← puis ↑. Redescends sur le chemin du bas. Traverse vers la droite puis monte sur le bois. La barrière disparaît et le message change.',
      hint: 'Si la barrière reste en place, vérifie que le score vaut 1. Quitte la dalle, puis reviens au centre.',
      observe: (game, live) => game.score === 1 && !live.visible && game.message === 'Rejoins le damier',
      waiting: 'Ramasse la clé puis marche sur les planches à droite.',
    }),
    lesson(flag, exit(), ['contact'], {
      title: 'Détecter la sortie',
      why: 'La barrière est ouverte. Il faut maintenant détecter le contact de Zig avec le drapeau planté sur le damier.',
      actions: [
        'Repère « Code de ' + flag.name + ' » au-dessus de la grille du drapeau.',
        'Dans Événements, pose « au début du contact avec Cristal ». Dans son menu, sélectionne « Robot ».',
      ],
      test: 'La pile du drapeau attend le contact avec un robot. Zig est le seul robot de la cour.',
      hint: 'Le menu du bloc indique ce qui arrive sur le drapeau. Choisis le type « Robot », même si ton robot s’appelle Zig.',
    }),
    lesson(flag, exit(chime), ['soundEffect'], {
      title: 'Faire sonner le drapeau',
      why: 'Quand Zig touche le drapeau, une mélodie annonce sa victoire. Le joueur pourra la distinguer du petit tintement de la clé.',
      actions: ['Dans Sons, accroche « jouer le son Pièce » sous le contact avec Robot. Choisis « Victoire » dans le menu.'],
      test: 'La pile du drapeau contient deux blocs. La mélodie seule ne termine pas encore le jeu.',
      hint: 'Le drapeau est l’objet « ' + flag.name + ' ». Le son doit être sur sa grille.',
    }),
    lesson(flag, exit(chime, { type: 'game_end', fields: { RESULT: 'win' } }), ['game_end'], {
      title: 'Sortir du fort',
      why: 'Dès que Zig touchera le drapeau, la partie devra se terminer par une victoire. Vérifie le trajet complet, de la clé jusqu’à la sortie.',
      actions: ['Dans Jeu, accroche « fin du jeu victoire » sous le son du drapeau. Clique sur « Tester ».'],
      test: 'Ramasse le cristal à gauche, puis marche sur le bois à droite. Redescends sur le chemin du bas. Avec ←, aligne Zig sur le couloir central. Maintiens ↑ jusqu’au pied du drapeau, au milieu du damier.',
      hint: 'Pour changer de couloir, suis le chemin du bas. Si le mur te bloque encore, vérifie que le message « Rejoins le damier » est apparu.',
      observe: (game) => game.outcome === 'win' && game.score === 1 && !game.objects.find((o) => o.id === gate.id)?.visible,
      playTip: 'Prends la clé à gauche. Active la dalle à droite, puis rejoins le drapeau.',
    }),
  ];
}

export default {
  title: 'Le fort verrouillé',
  goal: 'Programme une porte qui s’ouvre quand Zig apporte la clé sur la dalle.',
  challenge: 'Ajoute une seconde clé dans la cour. Comment obliger Zig à ramasser les deux cristaux avant d’ouvrir la barrière ?',
  topics: 'escape game énigme puzzle labyrinthe évasion clé porte signal condition logique',
  scene,
  brief,
  codeCount: 20,
  build,
};
