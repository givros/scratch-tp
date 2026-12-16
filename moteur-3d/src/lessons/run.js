import { numbers } from '../blocks.js';
import { suggestClips } from '../player.js';
import { studioBlock as block } from '../studio-blocks.js';

function stack(...parts) {
  return parts.reduceRight((next, piece) => (next ? { ...piece, next: { block: next } } : piece), null);
}

function when(test, ...actions) {
  return {
    type: 'control_if',
    inputs: { CONDITION: { block: test }, SUBSTACK: { block: stack(...actions) } },
  };
}

const start = (...actions) => stack(block('playerStart'), ...actions);
const tick = (...actions) => stack(block('playerTick'), ...actions);
const camera = () => block('thirdPerson', { distance: 6.25, height: 2.08, pitch: 14 });
const metres = () =>
  block('displayValue', {
    slot: 'one',
    label: 'Distance (m)',
    value: block('floor', { value: block('raceDistance') }),
  });
const score = () => block('displayValue', { slot: 'two', label: 'Pièces', value: { type: 'game_score' } });
const health = () => block('getNumber', { name: 'vies' });
const gauge = () => block('displayBar', { slot: 'three', label: 'Vies', value: health(), max: 3, tint: '#ff5373' });
const damage = (...actions) =>
  stack(block('raceHit'), when(block('isPlayer'), block('increment', { name: 'vies', delta: -1 }), ...actions));
const impact = () => [gauge(), block('soundEffect', { effect: 'mistake' })];
const flash = () => [
  block('setColor', { color: '#ff536a' }),
  numbers('control_wait', { DURATION: 0.2 }),
  block('setColor', { color: '#ffffff' }),
];

function controllerCards(actor, endless) {
  const width = 3;
  const speed = () =>
    block('raceSpeed', {
      mode: endless ? 'track' : 'world',
      speed: endless ? 6.5 : 4,
      limit: endless ? 10.5 : 6,
      rate: 0.14,
    });
  const lanes = () => block('raceLanes', { count: 3, width, seconds: 0.24 });
  const clips = suggestClips(actor.clips);
  const animated = Boolean(actor.clips?.length);
  const controller = (...actions) => tick(speed(), lanes(), ...actions, ...(animated ? [block('locomotion', clips)] : []));
  const movements = Object.values(clips)
    .map((i) => actor.clips?.[i - 1]?.name ?? 'aucune')
    .join(', ');
  const setup = endless ? [camera()] : [camera(), block('cameraAngle', { yaw: 0, pitch: 14 })];
  return {
    camera: {
      title: 'Placer la caméra',
      why: endless
        ? 'Aide Nova à ramasser les pièces sans perdre ses trois vies. Pour repérer les obstacles à temps, place la caméra derrière elle.'
        : 'Ton personnage va courir vers les Z négatifs. Pour voir la piste devant lui, place la caméra de l’autre côté.',
      actions: [
        'Dans Joueur, glisse « au départ du joueur » sur la grille.',
        'Accroche « caméra derrière le joueur » dessous. Règle la distance à 6.25, la hauteur à 2.08 et l’angle à 14.',
        ...(endless
          ? []
          : ['Dans Caméra, ajoute « caméra direction » en dessous. Mets 0 en direction et 14 en inclinaison.']),
      ],
      test: endless
        ? 'Clique sur Jouer. Tu dois voir Nova de dos, au milieu des trois voies.'
        : 'Clique sur Jouer. La caméra se place au-dessus de la piste, avec le personnage au premier plan.',
      hint: 'Utilise un point pour les décimales. Clique sur le carré rouge pour revenir au code après chaque essai.',
      stacks: [start(...setup)],
      observe: (game, live) => game.camera.mode === 'thirdPerson' && game.camera.target === live.id,
    },
    lanes: {
      title: 'Changer de voie',
      why: 'Tu peux changer de voie à tout moment. Le jeu doit donc lire les touches à chaque image.',
      actions: [
        'Dans Joueur, prends « à chaque image du joueur ». Pose-le à côté de la première pile.',
        'Dans Parcours, accroche « changer de voie avec ← → » sous ce nouvel événement.',
        'Choisis 3 voies espacées de ' + width + ' et une transition de 0.24 s.',
      ],
      test: 'Appuie une fois sur ← et relâche. Attends que le personnage atteigne la voie de gauche, puis appuie sur → pour revenir au centre.',
      hint: endless
        ? 'Un appui déplace Nova d’une seule voie. Relâche la touche avant de recommencer.'
        : 'Si le personnage reste bloqué, essaie l’autre côté. Un mur ou le bord de la carte peut barrer une voie.',
      stacks: [tick(lanes())],
      observe: (_, live) => Math.abs(live.x - actor.x) > 0.15,
      waiting: 'Appuie sur ← pour quitter la voie du milieu.',
    },
    speed: {
      title: endless ? 'Faire courir Nova' : 'Lancer la course',
      why: endless
        ? 'Sur une piste infinie, Nova court sur place. Sa vitesse va servir à faire défiler les obstacles.'
        : 'La course démarre toute seule. Plus le temps passe, plus le personnage avance vite, jusqu’à sa vitesse maximale.',
      actions: [
        'Dans Parcours, insère « courir sur » juste avant « changer de voie ».',
        endless
          ? 'Choisis « une piste infinie ». Mets 6.5 en vitesse, 10.5 en maxi et 0.14 en accélération.'
          : 'Choisis « la carte ». Mets 4 en vitesse, 6 en maxi et 0.14 en accélération.',
        ...(animated
          ? [
              Object.values(clips).some(Boolean)
                ? 'Dans Joueur, ajoute « animer le joueur » sous « changer de voie ». Choisis dans l’ordre ' +
                  movements +
                  '.'
                : 'Dans Joueur, ajoute « animer le joueur » sous « changer de voie ». Pour ce modèle, garde « aucune » dans les menus. Tu pourras choisir tes animations en création libre.',
            ]
          : []),
      ],
      test: endless
        ? 'Lance le jeu sans toucher au clavier. Nova court sur place. Les obstacles restent fixes.'
        : 'Clique sur Jouer sans toucher au clavier. Le personnage avance jusqu’à un obstacle ou au bord de la carte.',
      hint: endless
        ? 'Si Nova avance jusqu’au bout de la carte, ouvre le premier menu de « courir sur » et sélectionne « une piste infinie ».'
        : 'Prévois de la place devant le personnage. À l’arrêt, déplace-le vers le bord où Z est le plus grand.',
      stacks: [controller()],
      observe: (_, live) => live.runner?.distance > 1,
    },
    jump: {
      title: endless ? 'Franchir les barrières' : 'Sauter avec Espace',
      why: 'Un saut au bon moment permet de franchir un obstacle bas sans changer de voie.',
      actions: [
        'Dans Parcours, prends « sauter de … avec ↑ ou espace ».',
        'Glisse-le juste sous « changer de voie ». Garde une hauteur de 1.8.',
      ],
      test: endless
        ? 'Reste au centre. Appuie sur Espace juste avant la première barrière orange. Nova doit passer au-dessus puis retomber.'
        : 'Appuie sur Espace dès le départ. Le personnage quitte le sol puis retombe sur la piste.',
      hint: 'Le saut commence au sol. Relâche Espace et attends d’atterrir avant de sauter de nouveau.',
      stacks: [controller(block('raceJump'))],
      observe: (_, live) => live.airborne && live.velocity.y > 0,
    },
    slide: {
      title: endless ? 'Glisser sous les drones' : 'Glisser avec la flèche du bas',
      why: endless
        ? 'La flèche d’un drone pointe vers le bas. Pour passer dessous, Nova doit se baisser.'
        : 'Sur un parcours, une glissade permet de passer sous un drone sans changer de voie.',
      actions: [
        'Dans Parcours, prends « glisser … s avec ↓ ».',
        'Emboîte-le sous le saut. Mets 0.75 s pour la durée de la glissade.',
      ],
      test: endless
        ? 'Saute la première barrière. Reste au centre et appuie sur ↓ juste avant le drone rose. Nova passe dessous puis se relève.'
        : 'Appuie sur ↓ au sol. Le personnage glisse puis se redresse sans que tu aies à rappuyer.',
      hint: 'Si tu appuies sur ↓ en plein saut, la glissade ne part pas. Attends que les pieds touchent le sol.',
      stacks: [controller(block('raceJump'), block('raceSlide'))],
      observe: (_, live) => live.runner?.slide > 0.5,
    },
    distance: {
      title: 'Compter les mètres',
      why: 'La distance augmente par petites fractions de mètre. « entier inférieur » permet de lire uniquement les mètres déjà parcourus.',
      actions: [
        'Démarre une nouvelle pile avec « à chaque image du joueur » dans Joueur.',
        'Dans Interface, ajoute « afficher en 1 Points » avec la case « valeur ». Remplace Points par Distance (m).',
        'Dans « valeur », glisse « entier inférieur » des Opérateurs. Insère « distance parcourue » de Parcours dans ce bloc vert.',
      ],
      test: endless
        ? 'Clique sur Jouer. Après deux secondes, le compteur indique environ 13 m, même si Nova reste sur place.'
        : 'Clique sur Jouer. Le nombre de mètres monte puis se stabilise quand le personnage est bloqué.',
      hint: endless
        ? 'Le premier affichage personnalisé remplace le score automatique. Les pièces restent comptées.'
        : 'Le bloc bleu doit tenir dans le bloc vert. Sans « entier inférieur », les décimales changent très vite.',
      stacks: [tick(metres())],
      observe: (game) => game.hud?.one?.value > 0,
    },
  };
}

export function runControlLessons(project, actor) {
  actor ??= project.objects.find((o) => o.player);
  if (!actor) return [];
  const cards = controllerCards(actor, false);
  if (project.tutorial?.fromZero) {
    cards.lanes.why =
      'La barrière est à X -3 et la pièce à X 3. Depuis le milieu, à X 0, un changement de voie doit donc décaler le personnage de trois cases.';
    cards.lanes.test =
      'Appuie sur ← pour viser la barrière. Appuie deux fois sur → en relâchant entre les appuis. Le personnage doit se retrouver face à la pièce.';
    cards.lanes.hint =
      'Vérifie les deux nombres dans le bloc. Le premier 3 donne le nombre de voies. Le second 3 fixe leur écart.';
    cards.speed.test =
      'Clique sur Jouer sans toucher au clavier. Le personnage traverse le damier puis passe entre les deux balises.';
    cards.speed.hint =
      'Si le personnage court sur place, vérifie que tu as choisi « la carte » dans le bloc « courir sur ».';
    cards.jump.test =
      'Appuie sur ← dès le départ. Quand la barrière est à deux cases devant toi, appuie sur Espace pour la franchir.';
    cards.slide.test =
      'Reste sur la voie du milieu. À la hauteur des deux balises, appuie sur ↓. Le personnage glisse puis se redresse.';
    cards.distance.test = 'Laisse le personnage courir au centre. Au passage des balises, le compteur indique environ 12 m.';
  }
  return [cards.camera, cards.lanes, cards.speed, cards.jump, cards.slide, cards.distance].map((card) => ({
    ...card,
    actor: actor.id,
  }));
}

export function runLessons(project) {
  const nova = project.objects.find((o) => o.player) ?? project.objects.find((o) => o.kind === 'glb');
  if (!nova) return [];
  const cards = controllerCards(nova, true);
  const named = (text) => text?.replaceAll('Nova', () => nova.name);
  const initialZ = new Map(project.objects.map((o) => [o.id, o.z]));
  const moved = (game, kind) => game.objects.some((o) => o.kind === kind && o.z > initialZ.get(o.id) + 1);
  cards.camera.actions.unshift('Au-dessus de la grille Scratch, vérifie que le personnage choisi est « Nova ».');
  const rows = () => block('raceRows', { barrier: 'hurdle', drone: 'scanner', prize: 'coin', spacing: 12 });
  const course = (...actions) =>
    tick(rows(), ...['skyRail', 'skyTower', 'laneMark'].map((kind) => block('raceScroll', { kind, span: 72 })), ...actions);

  return [
    cards.camera,
    cards.lanes,
    cards.speed,
    {
      title: 'Faire arriver les obstacles',
      why: 'Quand une rangée passe derrière Nova, le jeu la replace au loin et redistribue les obstacles. Il laisse un passage libre.',
      actions: [
        'Dans Joueur, pose un autre « à chaque image du joueur » dans un espace libre.',
        'Dans Parcours, accroche « rangées tous les … m » dessous. Garde 12 m entre les rangées.',
        'Choisis Barrière au sol, Drone en l’air et Pièce en bonus.',
      ],
      test: 'Lance le jeu et reste au centre. Une barrière orange arrive, puis un drone rose. Les chocs ne coûtent encore rien.',
      hint: 'Si rien ne défile, vérifie que les deux piles sont sur Nova et que « courir sur » est réglé sur « une piste infinie ».',
      stacks: [tick(rows())],
      observe: (game) => moved(game, 'hurdle'),
    },
    cards.jump,
    cards.slide,
    {
      title: 'Faire défiler la ville',
      why: 'Quand les tours restent fixes, on voit que Nova court sur place. Donne au décor la même vitesse qu’aux obstacles.',
      actions: [
        'Ajoute « faire défiler les objets » de Parcours sous les rangées. Choisis Glissière et 72 m.',
        'Ajoute deux autres exemplaires dessous. Choisis Tour puis Balise, avec 72 m pour chaque boucle.',
      ],
      test: 'Regarde le bord de la piste pendant la course. Les tours, les glissières et les traits entre les voies défilent ensemble.',
      hint: 'Les pièces font déjà partie des rangées. Si tu les fais aussi défiler ici, elles se décalent par rapport aux obstacles.',
      stacks: [course()],
      observe: (game) => ['skyRail', 'skyTower', 'laneMark'].every((kind) => moved(game, kind)),
    },
    {
      title: 'Ramasser les pièces',
      why: 'Pour marquer un point, Nova doit toucher une pièce. La pièce disparaît aussitôt pour éviter de la compter plusieurs fois.',
      actions: [
        'Dans Jeu, prends le bloc « ramasser » dont le nombre de points est modifiable.',
        'Accroche-le sous le défilement des balises. Sélectionne Pièce et laisse le gain à 1.',
      ],
      test: 'Reste au centre au départ. Les deux premières pièces disparaissent et le score passe à 2. Appuie sur ← pour attraper la troisième.',
      hint: 'Si le menu indique « cristaux » au pluriel, cherche le deuxième bloc « ramasser » avec le nombre dans un rond blanc.',
      stacks: [course(block('collect', { kind: 'coin', points: 1 }))],
      observe: (game) => game.score > 0,
    },
    {
      title: 'Faire sonner chaque pièce',
      why: 'Le score change une seule fois par pièce. Cet événement permet de jouer un son sans le répéter à chaque image.',
      actions: [
        'Dans Événements, pose « quand le score change » à part.',
        'Ajoute « si … alors » de Contrôle. Dans l’hexagone, glisse « moi-même est le joueur ? » de Joueur.',
        'Dans Sons, place « jouer le son Pièce » à l’intérieur du « si ».',
      ],
      test: 'Lance le jeu sans bouger. Écoute les deux premières pièces. Chacune produit un son bref.',
      hint: 'La condition réserve le son au joueur actif. Si tu copies le programme sur un autre personnage, tu n’entendras pas le son en double.',
      stacks: [stack(block('scoreChanged'), when(block('isPlayer'), block('soundEffect', { effect: 'coin' })))],
      observe: (game) => game.score > 0,
      waiting: 'Reste sur la voie du milieu pour prendre une pièce.',
    },
    cards.distance,
    {
      title: 'Afficher le nombre de pièces',
      why: 'La distance et le score mesurent deux choses différentes. Avec deux zones, tu peux suivre les deux en même temps.',
      actions: [
        'Dans Interface, reprends « afficher en 1 Points » avec la case « valeur ». Place-le sous la distance.',
        'Choisis la zone 2, écris « Pièces » et glisse le bloc rond « score » de Jeu dans « valeur ».',
      ],
      test: 'Lance la course. Les mètres augmentent en continu. Le nombre de pièces change seulement quand Nova en prend une.',
      hint: 'Si un seul compteur reste visible, vérifie les zones. Deux blocs qui écrivent dans la même zone se remplacent.',
      stacks: [tick(metres(), score())],
      observe: (game) => game.score > 0 && game.hud?.two?.value === game.score,
    },
    {
      title: 'Donner trois vies à Nova',
      why: 'Chaque nouvelle partie commence avec trois vies. La jauge doit lire cette réserve à chaque image.',
      actions: [
        'Dans Variables, place « mettre le nombre … à … » sous la caméra au départ. Écris « vies » et mets 3.',
        'Dans Interface, ajoute « jauge en » sous les pièces. Choisis la zone 3, le titre Vies et la couleur #ff5373.',
        'À la place de 75, mets « nombre » de Variables. Écris « vies ». Remplace le maximum 100 par 3.',
      ],
      test: 'Clique sur Jouer. La jauge des vies apparaît pleine dès le départ et reste pleine si tu heurtes une barrière.',
      hint: 'Dans les deux blocs de Variables, saisis exactement « vies » en minuscules. Le titre « Vies » est seulement une étiquette.',
      stacks: [start(camera(), block('setNumber', { name: 'vies', value: 3 })), tick(metres(), score(), gauge())],
      observe: (game) => game.hud?.three?.value === 3 && game.hud.three.ratio === 1,
    },
    {
      title: 'Retirer une vie par choc',
      why: 'Un contact dure plusieurs images. L’événement de choc se déclenche au premier contact pour retirer une seule vie.',
      actions: [
        'Dans Parcours, démarre une pile avec « quand je heurte ». Garde Barrière et Drone dans les deux menus.',
        'Accroche « si … alors » de Contrôle. Insère « moi-même est le joueur ? » de Joueur dans la condition.',
        'Dans Variables, place « ajouter … à … » à l’intérieur du « si ». Mets -1 et écris « vies ».',
      ],
      test: 'Reste au centre sans sauter. La première barrière fait passer la jauge de 3 à 2. Rejoue et saute pour garder tes 3 vies.',
      hint: 'Si la jauge revient sans cesse à 3, déplace « mettre le nombre vies à 3 » dans la pile « au départ du joueur ».',
      stacks: [damage()],
      observe: (game) => game.hud?.three?.value === 2,
    },
    {
      title: 'Signaler le choc',
      why: 'Sur le dernier choc, le jeu va s’arrêter avant l’image suivante. La jauge doit montrer la perte de vie dès le choc.',
      actions: [
        'Si la pile « quand je heurte » arrive en bas de la grille, clique dans une zone vide du fond sombre et fais-la glisser vers le haut pour dégager de la place.',
        'Dans Interface, prends une seconde « jauge en ». Accroche-la juste sous « ajouter -1 à vies », à l’intérieur du « si ».',
        'Reprends la zone 3, le titre Vies, « nombre vies » de Variables, le maximum 3 et la couleur #ff5373.',
        'Ajoute « jouer le son » de Sons juste après cette jauge. Choisis Erreur.',
      ],
      test: 'Fonce dans la première barrière. Tu dois entendre un son différent de celui des pièces au moment où la jauge baisse.',
      hint: 'Garde la première jauge dans la pile des compteurs. Elle permet de voir les trois vies avant le premier choc.',
      stacks: [damage(...impact())],
      observe: (game) => game.hud?.three?.value === 2,
      waiting: 'Reste au milieu et laisse arriver la première barrière.',
    },
    {
      title: 'Faire clignoter Nova',
      why: 'Après un choc, une brève couleur rouge indique quel personnage vient de perdre une vie.',
      actions: [
        'Dans Objets, glisse « couleur de moi-même #ff8238 » sous le son Erreur. Remplace #ff8238 par #ff536a.',
        'Ajoute « attendre … secondes » de Contrôle et mets 0.2.',
        'Ajoute un second « couleur de moi-même » de la catégorie Objets. Écris #ffffff.',
      ],
      test: 'Reste au centre. Au choc, Nova devient rouge un court instant, puis reprend ses couleurs. La ville continue à défiler.',
      hint: 'Sans l’attente, les deux couleurs se succèdent dans la même image. Le rouge reste invisible.',
      stacks: [damage(...impact(), ...flash())],
      observe: (_, live) => live.color?.toLowerCase() === '#ff536a',
      waiting: 'Laisse Nova heurter une barrière pour voir le changement de couleur.',
    },
    {
      title: 'Arrêter la partie à zéro',
      why: 'Nova peut encore courir avec une seule vie. Dès que la réserve atteint zéro, le jeu doit annoncer la défaite.',
      actions: [
        'Saisis le premier bloc violet sous le son Erreur. Pose-le à côté de la pile. L’attente et la seconde couleur viennent avec lui.',
        'Sous le son, accroche un deuxième « si … alors » de Contrôle. Glisse « ≤ » des Opérateurs dans son hexagone. À gauche, mets « nombre » de Variables et écris vies. À droite, mets 0.',
        'Dans Jeu, glisse « fin du jeu » dans ce deuxième « si ». Choisis « défaite ».',
        'Raccroche les trois blocs mis de côté sous ce deuxième « si », toujours à l’intérieur du premier. Le bord gauche des couleurs doit être aligné avec celui du son Erreur.',
      ],
      test: 'Ne touche à rien. La partie doit s’arrêter au troisième choc. Rejoue, suis les pièces avec ← et → et essaie de dépasser 100 m.',
      hint: 'Si le deuxième « si » entoure les couleurs, détache-les en tirant le premier bloc violet. Glisse « fin du jeu » seul dans le creux. Raccroche les couleurs sous le bord inférieur du deuxième « si ».',
      stacks: [
        damage(
          ...impact(),
          when(block('atMost', { a: health(), b: 0 }), { type: 'game_end', fields: { RESULT: 'lose' } }),
          ...flash(),
        ),
      ],
      observe: (game) => game.outcome === 'lose',
      waiting: 'Laisse arriver trois obstacles pour tester la défaite.',
    },
  ].map((card) => ({
    ...card,
    actor: nova.id,
    title: named(card.title),
    why: named(card.why),
    actions: card.actions.map(named),
    test: named(card.test),
    hint: named(card.hint),
    waiting: named(card.waiting),
  }));
}
