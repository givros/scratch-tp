import { numbers } from '../blocks.js';
import { studioBlock } from '../studio-blocks.js';
import { tileAt } from '../terrain.js';

function loop(action) {
  const forever = { type: 'control_forever' };
  if (action) forever.inputs = { SUBSTACK: { block: action } };
  return { type: 'event_whenflagclicked', next: { block: forever } };
}

function keyboard(after) {
  const drive = { ...numbers('game_drive', { SPEED: 4 }), fields: { KEYS: 'arrows' } };
  if (after) drive.next = { block: after };
  return loop(drive);
}
const flag = 'Dans Événements, pose « quand le drapeau vert est cliqué » sur la grille.';
const forever = 'Dans Contrôle, accroche « répéter indéfiniment » sous le drapeau.';
const arrows = 'Dans Mouvement, glisse « se déplacer avec flèches à 4 » dans le creux de la boucle orange.';

function repeat(actor, why) {
  return {
    actor: actor.id,
    title: 'Faire tourner une boucle',
    why,
    actions: ['Sélectionne « ' + actor.name + ' ». ' + flag, forever],
    test: 'Clique sur Jouer. La pile s’éclaire. L’objet reste immobile car la boucle est encore vide. Clique sur le carré rouge pour revenir au code.',
    hint: 'Déplace le drapeau sur la grille. Si la boucle le suit, les deux blocs sont bien accrochés.',
    stacks: [loop()],
  };
}

export function driveLessons(_project, actor) {
  return [
    repeat(
      actor,
      'Quand tu maintiens une flèche, l’objet doit relire le clavier à chaque image. La boucle répète cette lecture.',
    ),
    {
      actor: actor.id,
      title: 'Guider l’objet avec les flèches',
      why: 'Dans la boucle, le déplacement recommence tant que tu maintiens une flèche. Dès que tu la relâches, l’objet s’arrête.',
      actions: [arrows, 'Vérifie que le bloc orange entoure le bloc bleu. Garde « flèches » dans le menu.'],
      test: 'Clique sur Jouer. Maintiens → une seconde, relâche, puis maintiens ← pour revenir au départ.',
      hint: 'Un seul petit pas signifie souvent que le déplacement est au-dessus de la boucle. Déplace le bloc bleu entre les deux bras orange.',
      stacks: [keyboard()],
      observe: (_game, live) => live.moving,
    },
  ];
}

export function spinLessons(_project, actor) {
  return [
    repeat(
      actor,
      'Pour voir une rotation continue, il faut enchaîner de petits changements de direction. Prépare une boucle qui les répétera.',
    ),
    {
      actor: actor.id,
      title: 'Faire un tour en quatre secondes',
      why: 'Un tour complet fait 360°. À 90° par seconde, il faut quatre secondes pour retrouver la direction de départ.',
      actions: [
        'Dans Mouvement, prends « pivoter de 90 ° par seconde ».',
        'Glisse ce bloc dans le creux de « répéter indéfiniment ». Le bloc orange doit l’entourer.',
      ],
      test: 'Clique sur Jouer et observe la valeur Y de Rotation dans Propriétés. Elle change de 90° en une seconde, même sur une balle toute ronde.',
      hint: 'Si l’objet tourne trop vite, vérifie le nom du bloc. « Tourner de 15 degrés » ajoute 15° à chaque image.',
      stacks: [loop(studioBlock('spin'))],
      observe: (_game, live, project) => {
        const start = project.objects.find((o) => o.id === live.id);
        return !!start && Math.abs(live.yaw - start.yaw) > 1;
      },
    },
  ];
}

// Later painting replaces the asphalt under the finish line. Count those
// cells as part of the same road when revisiting a completed lesson.
const road = (tile) => tile.material === 'asphalt' || tile.material === 'finish';
function hasStraight({ map }) {
  if (!map) return false;
  let run = 0;
  for (const [i, tile] of map.tiles.entries()) {
    if (i % map.width === 0 || !road(tile)) run = 0;
    if (road(tile) && ++run >= 10) return true;
  }
  return false;
}
function hasRamp({ map }) {
  return !!map?.tiles.some((tile) => road(tile) && tile.corners && Math.max(...tile.corners) > Math.min(...tile.corners));
}
function ready({ map, objects }) {
  const robot = objects.find((o) => o.kind === 'robot');
  if (!robot?.visible || !map) return false;
  const start = tileAt(map, robot.x, robot.z);
  return start?.material === 'asphalt' && map.tiles.some((tile) => tile.material === 'finish' && tile.height > start.height);
}

function finishLine(actor) {
  return {
    actor,
    title: 'Gagner sur le damier',
    why: 'Pour l’instant, le robot peut dépasser l’arrivée. Donne au damier le pouvoir de terminer la partie dès que le robot le touche.',
    actions: [
      'Dans Terrain, pose « quand j’arrive sur Lave » à côté de la pile du drapeau.',
      'Dans le menu Lave, choisis Damier.',
      'Dans Jeu, accroche « fin du jeu victoire » sous ce nouvel événement.',
    ],
    test: 'Clique sur Jouer et avance avec →. Arrête-toi avant le damier, puis repars. La victoire doit apparaître au premier contact avec le damier.',
    hint: 'Si la partie continue, survole la ligne dans Carte. Le matériau doit s’appeler Damier. Reviens ensuite au code avec Terminer la carte.',
    stacks: [
      {
        ...studioBlock('enterMaterial', { material: 'finish' }),
        next: { block: { type: 'game_end', fields: { RESULT: 'win' } } },
      },
    ],
    observe: (game) => game.outcome === 'win',
  };
}

export function blankLessons(_project) {
  const edit = { actor: null, editOnly: true, stacks: [] };
  return [
    {
      ...edit,
      title: 'Préparer le terrain',
      why: 'Ton robot partira de la gauche et montera jusqu’à une ligne d’arrivée. Donne-lui une carte plus longue que large.',
      actions: [
        'Dans Scène 3D, clique sur Carte.',
        'Sous Dimensions, saisis 18 pour X et 12 pour Z. Clique sur Appliquer.',
        'Au-dessus de la scène, ouvre le menu Isométrique et choisis Dessus.',
      ],
      test: 'Survole la grille de gauche à droite. La valeur de X augmente. De haut en bas, c’est Z qui augmente.',
      hint: 'X donne la largeur de la carte et Z sa profondeur. Y indique la hauteur du sol sous ta souris.',
      check: (p) => p.map?.width >= 18 && p.map.depth >= 12,
      missing: 'Dans Carte, choisis au moins 18 cases en X et 12 en Z, puis clique sur Appliquer.',
    },
    {
      ...edit,
      title: 'Tracer une route',
      why: 'Une route de trois cases de large laisse au robot de la place pour corriger sa trajectoire.',
      actions: [
        'Dans Carte, onglet Terrain, choisis le matériau Asphalte.',
        'Sélectionne Ligne, le pinceau carré et la taille 3.',
        'Au milieu de la carte, glisse de la deuxième case à gauche jusqu’à l’avant-dernière à droite, sur la même rangée.',
      ],
      test: 'Relâche la souris. Tu dois voir une bande sombre continue, avec de l’herbe de chaque côté.',
      hint: 'La ligne apparaît au relâchement. Si elle est en biais, utilise Annuler en haut de l’éditeur de carte puis recommence en vue Dessus.',
      check: hasStraight,
      missing: 'Trace au moins dix cases d’Asphalte qui se touchent sur la même rangée, de gauche à droite.',
    },
    {
      ...edit,
      title: 'Faire monter la route',
      why: 'Une marche trop haute arrête le robot. Une rampe répartit la montée sur plusieurs cases.',
      actions: [
        'Dans Terrain, sélectionne Rampe et garde la taille 3.',
        'Règle « Arrivée sur le plat » sur 2.',
        'Pars du milieu de la route et glisse jusqu’à la dernière case à droite, en suivant le centre de la bande.',
      ],
      test: 'Choisis la vue Face pour regarder la pente de côté. La moitié gauche reste plate et la moitié droite monte progressivement.',
      hint: 'Une pente à l’envers se corrige avec Annuler. Commence le geste en bas de la future pente et termine-le au sommet.',
      check: hasRamp,
      missing:
        'Avec Rampe, relie deux cases distinctes de la route. Sur le plat, règle la hauteur d’arrivée au-dessus de 0.',
    },
    {
      ...edit,
      title: 'Placer le départ et l’arrivée',
      why: 'Le robot doit partir sur le plat. Au sommet, un damier indiquera où terminer la partie.',
      actions: [
        'Reviens en vue Dessus. Dans Terrain, choisis Peindre, le matériau Damier et la taille 3.',
        'Clique une fois au centre de la route, sur l’avant-dernière case à droite.',
        'Dans l’onglet Objets, choisis Robot. Clique sur la route à gauche, puis sur Terminer la carte.',
      ],
      test: 'Le robot doit être sur l’asphalte, en bas de la pente. Vérifie que le damier est visible tout en haut.',
      hint: 'Si tu as placé le robot sur l’herbe, quitte la carte et fais-le glisser sur la route avec l’outil flèche.',
      check: ready,
      missing: 'Place le robot sur une case Asphalte et peins au moins une case Damier plus haut sur la pente.',
    },
    {
      actor: '@robot',
      title: 'Gravir la pente au clavier',
      why: 'Le robot suit le sol sous ses pieds. Tu peux donc le faire monter en le dirigeant simplement vers la droite.',
      actions: [flag, forever, arrows],
      test: 'Choisis la vue Face. Clique sur Jouer et maintiens →. Le robot monte la pente et traverse le damier. Arrête le jeu avec le carré rouge.',
      hint: 'Si la route part en diagonale à l’écran, repasse en vue Face. La flèche → suit la droite de la caméra.',
      stacks: [keyboard()],
      observe: (_game, robot, project) => {
        const start = project.objects.find((o) => o.id === robot.id);
        return !!start && robot.y > start.y + 0.1;
      },
    },
    finishLine('@robot'),
  ];
}

// In the new course the route and the player have been built by the learner.
// Reuse the same Scratch primitives as the original six-card workshop.
export function mapCode(project) {
  const pilot = project.objects.find((o) => o.kind === 'robot' && o.player);
  if (!pilot) return [];
  const actor = pilot.id;
  const pickup = keyboard({ type: 'game_collect', fields: { KIND: 'coin' } });
  return [
    {
      ...repeat(
        pilot,
        'Pilote doit surveiller les flèches pendant toute la course. Commence par une boucle qui restera active après le départ.',
      ),
      observe: (game) => game.elapsed >= 0.2,
    },
    {
      actor,
      title: 'Marcher jusqu’à la caisse',
      why: 'Le bloc de déplacement lit le clavier une fois par passage dans la boucle. Pilote avance tant que tu gardes une flèche enfoncée.',
      actions: [arrows, 'Garde « flèches » et la vitesse 4. Vérifie que le bloc bleu est entre les deux bras de la boucle.'],
      test: 'Clique sur Jouer et tester. Au-dessus de la scène, choisis Face. Maintiens →. Pilote traverse la première pièce et s’arrête contre la caisse.',
      hint: 'Si Pilote ne fait qu’un petit pas, replace le bloc bleu dans le creux de « répéter indéfiniment ».',
      stacks: [keyboard()],
      observe: (_, o) => o.x > -5,
      waiting: 'En vue Face, maintiens → pour rejoindre la caisse.',
    },
    {
      actor,
      title: 'Sauter au-dessus de la caisse',
      why: 'La flèche commande la marche. Un autre événement permet de sauter sans arrêter de marcher.',
      actions: [
        'Dans Joueur, pose « quand le joueur appuie sur » à côté du drapeau. Choisis Espace.',
        'Dans Mouvement, accroche « sauter de 1.8 unités » sous ce nouvel événement.',
      ],
      test: 'En vue Face, garde → enfoncée. Après la première pièce, appuie sur Espace juste avant la caisse. Continue jusqu’à la rampe.',
      hint: 'Bloqué devant la caisse ? Garde → enfoncée et appuie sur Espace. Pilote peut monter sur la caisse puis en descendre.',
      stacks: [{ ...studioBlock('playerJump'), next: { block: numbers('game_jump', { HEIGHT: 1.8 }) } }],
      observe: (_, o) => o.jumpDuration > 0 && o.airborne,
      waiting: 'Maintiens → et appuie sur Espace à l’approche de la caisse.',
    },
    {
      actor,
      title: 'Compter les pièces',
      why: 'Le jeu doit vérifier le contact après chaque déplacement. Une pièce ramassée disparaît et ajoute un point au score.',
      actions: [
        'Dans Jeu, accroche « ramasser les cristaux (+1) » sous le déplacement, à l’intérieur de « répéter indéfiniment ».',
        'Dans le bloc que tu viens de poser, clique sur « cristaux » et choisis « pièces ». Vérifie que le bloc reste dans la boucle.',
      ],
      test: 'En vue Face, avance avec →, saute avec Espace et monte la rampe. Sur le damier, les trois pièces ont disparu et le score vaut 3.',
      hint: 'Si la première pièce reste visible, vérifie le menu « pièces ». Garde le bloc dans la boucle de la marche pour ramasser les suivantes.',
      stacks: [pickup],
      observe: (game) => game.score >= 3,
      waiting: 'Ramasse les trois pièces sur le trajet. Tu peux revenir en arrière avec ←.',
    },
    {
      ...finishLine(actor),
      test: 'En vue Face, maintiens → et saute avec Espace avant la caisse. Arrête-toi avant la ligne puis repars. La victoire apparaît dès que Pilote arrive sur le damier.',
      waiting: 'Franchis la caisse avec Espace et avance avec → jusqu’au damier.',
    },
  ];
}
