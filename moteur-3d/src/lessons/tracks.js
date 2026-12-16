import { tileAt } from '../terrain.js';

function build(phase, title, why, actions, test, hint, check, missing, marks) {
  return {
    actor: null,
    editOnly: true,
    stacks: [],
    phase,
    title,
    why,
    actions,
    test,
    hint,
    check,
    missing,
    ...(marks ? { marks } : {}),
  };
}
const terrain = (...args) => build('Terrain', ...args);
const object = (...args) => build('Objets', ...args);
const player = (...args) => build('Personnage', ...args);
const near = (a, b, tolerance = 0.35) => Math.abs(a - b) <= tolerance;
const facing = (o, yaw) => near((o.yaw - yaw + 540) % 360, 180, 4);
const tile = (p, x, z) => tileAt(p.map, x, z);
const at = (p, kind, x, z, extra = () => true) =>
  p.objects.some((o) => o.kind === kind && o.visible && near(o.x, x) && near(o.z, z) && extra(o));
const coordinate = (x, z) => 'X ' + x + ' et Z ' + z;
const grid = 'Dans la vue Dessus, X augmente vers la droite et Z vers le bas. Survole une case pour lire ses coordonnées.';
const properties = 'Dans Propriétés, saisis les valeurs de Position puis valide chaque case avec Entrée.';
const duplicate =
  'Sélectionne le modèle puis clique sur les deux carrés « Dupliquer l’objet et ses programmes » dans Propriétés.';

function dimensions(x, z, reason) {
  return terrain(
    'Dimensionner la carte',
    reason,
    [
      'Ouvre Carte au-dessus de la scène. Sous Dimensions, mets X à ' + x + ' et Z à ' + z + '.',
      'Clique sur Appliquer. Ensuite, ouvre le menu Isométrique et choisis Dessus.',
    ],
    'Survole le milieu de la grille. Tu dois trouver une case à X 0 et Z 0.',
    grid,
    (p) => p.map?.width === x && p.map.depth === z,
    'Saisis ' + x + ' pour X et ' + z + ' pour Z, puis clique sur Appliquer.',
  );
}

// Gate order comes from the route, never from insertion order or the names
// learners choose. The original island circuit has the same travel directions.
const checkpoints = [
  {
    x: -15,
    z: -5,
    yaw: 180,
    name: 'Départ',
    title: 'Placer le premier contrôle',
    purpose: 'Le premier passage à valider se trouve après le damier, juste avant le virage.',
  },
  {
    x: 0,
    z: -15,
    yaw: 90,
    name: 'Sommet',
    title: 'Orienter le passage du haut',
    purpose:
      'Après le premier virage, le kart va vers la droite. Tourne ce portique pour que la route passe entre ses pieds.',
  },
  {
    x: 15,
    z: 0,
    yaw: 0,
    name: 'Lac',
    title: 'Baliser la ligne droite du lac',
    purpose: 'Le troisième contrôle oblige le pilote à prendre la route de droite au lieu de couper par le bassin.',
  },
  {
    x: 0,
    z: 15,
    yaw: -90,
    name: 'Retour',
    title: 'Préparer le retour',
    purpose:
      'En bas de la carte, le kart roule vers la gauche. Le signe de la rotation détermine le sens de passage accepté.',
  },
  {
    x: -15,
    z: 4,
    yaw: 180,
    name: 'Arrivée',
    title: 'Poser le portique sur la ligne',
    purpose: 'Un tour se termine au passage de ce portique. Le damier doit se trouver juste dessous.',
  },
];

export function routeGates(project) {
  const gates = project.objects.filter((o) => o.kind === 'gate' && o.visible);
  const route = [];
  for (const point of checkpoints) {
    const distance = (o) => Math.hypot(o.x - point.x, o.z - point.z);
    const candidates = gates.filter((o) => !route.includes(o) && facing(o, point.yaw));
    if (!candidates.length) return gates.slice(0, 5);
    candidates.sort((a, b) => distance(a) - distance(b));
    route.push(candidates[0]);
  }
  return route;
}

function gateCard({ x, z, yaw, name, title, purpose }, i) {
  const where = coordinate(x, z);
  return object(
    title,
    purpose,
    [
      i === 0
        ? 'En vue Dessus, ouvre Objets dans Carte. Choisis Portique puis clique à ' + where + '.'
        : 'Dans Objets, clique sur + et choisis un nouveau Portique.',
      i === 0
        ? 'Clique sur Terminer la carte. Dans Propriétés, nomme ce portique « ' + name + ' ».'
        : 'Dans Propriétés, nomme-le « ' + name + ' ». Mets sa position à ' + where + '.',
      'Dans Rotation, règle Y sur ' + yaw + '°. Garde Solide et Gravité décochés.',
    ],
    i === 4
      ? 'Vérifie que les deux pieds encadrent la bande à damier.'
      : 'En vue Dessus, vérifie que les deux pieds encadrent la route.',
    'La hauteur se règle dans Position Y. Pour changer le sens de passage, utilise la case Y de Rotation.',
    (p) => at(p, 'gate', x, z, (o) => facing(o, yaw) && !o.solid && !o.gravity && near(o.y, 0, 0.1)),
    'Place un portique à ' + where + ', Rotation Y ' + yaw + '°. Laisse Position Y à 0 et décoche Solide et Gravité.',
    [[x, z]],
  );
}

const paved = (tile) => tile && ['asphalt', 'finish', 'boost', 'stripe', 'concrete'].includes(tile.material);
function roadLine(title, reason, x, z, endX, endZ, tip) {
  const start = coordinate(x, z),
    end = coordinate(endX, endZ);
  return terrain(
    title,
    reason,
    [
      'Dans Terrain, choisis Asphalte puis Ligne, avec le pinceau carré de taille 9.',
      'Pars de la case ' + start + '. Glisse jusqu’à la case ' + end + ' puis relâche.',
    ],
    tip,
    'Repère les deux cases avant de tracer. Si la ligne est en biais, utilise Annuler et recommence en vue Dessus.',
    (p) => {
      const dx = Math.sign(endX - x),
        dz = Math.sign(endZ - z);
      const length = Math.abs(endX - x) + Math.abs(endZ - z);
      for (let i = 0; i <= length; i++)
        for (let offset = -4; offset <= 4; offset++) {
          if (!paved(tile(p, x + dx * i + dz * offset, z + dz * i + dx * offset))) return false;
        }
      // A filled rectangle would validate all four segments without a circuit.
      const innerX = (x + endX) / 2 - 7 * dz,
        innerZ = (z + endZ) / 2 + 7 * dx;
      return !paved(tile(p, innerX, innerZ));
    },
    'Avec Ligne et Asphalte en taille 9, relie ' + start + ' à ' + end + '. Garde le centre de la carte libre.',
    [
      [x, z],
      [endX, endZ],
    ],
  );
}

export function raceBuild() {
  return [
    dimensions(
      49,
      49,
      'Pour tourner à pleine vitesse, ton kart a besoin de virages larges. Sur une carte carrée, les quatre côtés du circuit peuvent avoir la même longueur.',
    ),
    roadLine(
      'Dessiner la première ligne droite',
      'Le côté gauche doit être assez large pour accueillir le kart et ses portiques.',
      -15,
      15,
      -15,
      -15,
      'Une bande verticale sombre apparaît à gauche. Laisse de la place au centre pour le bassin.',
    ),
    roadLine(
      'Prendre le premier virage',
      'Les deux bandes doivent se chevaucher pour laisser de la place au kart dans le virage.',
      -15,
      -15,
      15,
      -15,
      'Les deux lignes forment un angle en haut à gauche, sans trou d’herbe.',
    ),
    roadLine(
      'Redescendre à droite',
      'Le pilote repart vers le bas de la carte. Cette portion doit rester parallèle à la première.',
      15,
      -15,
      15,
      15,
      'Compare les deux côtés. Leurs extrémités du bas doivent être à la même hauteur sur la grille.',
    ),
    roadLine(
      'Refermer la piste',
      'La dernière ligne droite ramène le pilote au départ. Tu pourras désormais enchaîner les tours.',
      15,
      15,
      -15,
      15,
      'Suis la route avec la souris. Les quatre virages doivent être reliés sans traverser l’herbe.',
    ),
    terrain(
      'Tracer la ligne d’arrivée',
      'Une bande à damier indique où commencera le prochain tour.',
      [
        'Dans Terrain, choisis Damier, puis Ligne en taille 1.',
        'Trace une bande horizontale de X -19 à X -11 en gardant Z à 4.',
      ],
      'Le damier traverse la route de gauche sur toute sa largeur.',
      'Une seule rangée suffit. Vérifie que le damier se trouve en dessous du centre de la carte.',
      (p) => {
        for (let x = -19; x <= -11; x++) if (tile(p, x, 4)?.material !== 'finish') return false;
        return true;
      },
      'Peins du Damier à Z 4, de X -19 à X -11.',
      [
        [-19, 4],
        [-11, 4],
      ],
    ),
    terrain(
      'Ajouter une accélération',
      'À la sortie du virage du bas, une bande de turbo permet de prendre de la vitesse avant le retour.',
      [
        'Dans Terrain, choisis Peindre puis Turbo en taille 3.',
        'À côté de Matériaux, tourne les flèches jusqu’à 270° pour viser la gauche.',
        'Clique une fois sur la route à X 8 et Z 15.',
      ],
      'Les flèches bleues pointent vers le milieu de la ligne du bas.',
      'Une nouvelle orientation ne modifie pas les cases déjà peintes. Clique à nouveau pour remplacer les flèches.',
      (p) => tile(p, 8, 15)?.material === 'boost' && tile(p, 8, 15).turn === 3,
      'Avec Turbo orienté à 270°, peins la case X 8 et Z 15.',
      [[8, 15]],
    ),
    terrain(
      'Dessiner le bassin',
      'Le lac aide le pilote à repérer le centre du circuit. Une rivière va l’alimenter depuis le haut de la carte.',
      [
        'Dans Terrain, choisis Peindre, le matériau Eau et la taille 7. Clique à X 0 et Z 0.',
        'Choisis Ligne en taille 3. Avec Eau, relie X 0 et Z -8 au centre du bassin.',
      ],
      'En vue Dessus, la rivière rejoint le lac sans toucher la piste.',
      'Peindre change la matière du sol. Pour le moment, l’eau et l’herbe sont à la même hauteur.',
      (p) => {
        for (let z = -8; z <= 2; z++) if (tile(p, 0, z)?.material !== 'water') return false;
        return [-2, 2].every((x) => tile(p, x, 0)?.material === 'water');
      },
      'Peins le lac au centre en taille 7 puis relie-le à X 0 et Z -8 avec une ligne d’eau.',
      [
        [0, 0],
        [0, -8],
      ],
    ),
    terrain(
      'Construire les cascades',
      'Quand deux cases d’eau se touchent à des hauteurs différentes, l’eau descend sur la paroi entre les deux.',
      [
        'Choisis Niveler, le pinceau carré de taille 3 et une hauteur de 2. Clique à X 0 et Z -8.',
        'Règle la hauteur sur 1 et clique à X 0 et Z -5.',
        'Passe en vue Isométrique pour regarder la rivière de côté.',
      ],
      'La rivière descend de deux niveaux avant de rejoindre le lac.',
      'Niveler garde le matériau déjà peint. Si la chute est sur l’herbe, utilise Annuler et recommence sur l’eau.',
      (p) => tile(p, 0, -8)?.height === 2 && tile(p, 0, -5)?.height === 1 && tile(p, 0, 0)?.height === 0,
      'Avec Niveler, règle la source à 2, le palier à 1 et garde le bassin au niveau 0.',
      [
        [0, -8],
        [0, -5],
      ],
    ),
    ...checkpoints.map(gateCard),
    player(
      'Placer le kart sur la grille',
      'Le kart doit avoir de la place pour accélérer avant de franchir le damier.',
      ['Dans Objets, clique sur + puis choisis Kart.', 'Dans Propriétés, place-le à X -15 et Z 11. Garde Position Y à 0.'],
      'En vue Dessus, le kart se trouve au milieu de la route de gauche, sous le damier.',
      properties,
      (p) => at(p, 'kart', -15, 11, (o) => near(o.y, 0, 0.1)),
      'Place le kart au sol à X -15 et Z 11.',
      [[-15, 11]],
    ),
    player(
      'Orienter le kart',
      'La caméra de poursuite va se placer derrière le kart. Le nez doit donc viser le damier.',
      [
        'Sélectionne le kart. Dans Propriétés, règle Rotation Y sur 180°.',
        'Mets Taille à 90 % et coche Solide. Laisse les portiques traversables.',
        'Dans Propriétés, clique sur « Cadrer l’objet » à gauche des deux carrés pour vérifier le sens du kart.',
      ],
      'Le nez du kart vise le haut de la carte et son aileron arrière reste près du bord inférieur.',
      'Le 180 se place dans Rotation Y. Si le kart flotte, remets Position Y à 0.',
      (p) => at(p, 'kart', -15, 11, (o) => facing(o, 180) && near(o.scale, 0.9, 0.01) && o.solid),
      'Sur le kart, règle Rotation Y sur 180°, Taille sur 90 % et coche Solide.',
    ),
    choosePlayer('kart', 'le kart', -15, 11),
  ];
}

function choosePlayer(kind, label, x, z) {
  return player(
    'Désigner le joueur',
    'Les événements du joueur ne s’exécutent que sur l’objet qui a ce rôle.',
    [
      'Sélectionne ' + label + ' dans Objets et coche Gravité dans Propriétés.',
      'Clique sur Joueur puis sur Définir comme joueur.',
      ...(kind === 'kart'
        ? ['Au-dessus de la scène, clique sur « Rétablir la vue » pour voir toute la piste au premier essai.']
        : []),
    ],
    'Vérifie que la manette apparaît près du nom de l’objet. Tu vas maintenant programmer ses commandes dans Scratch.',
    'Un seul objet possède le rôle Joueur. Si tu as choisi un autre objet, sélectionne ' +
      label +
      ' et attribue-lui le rôle.',
    (p) =>
      at(
        p,
        kind,
        x,
        z,
        (o) => o.player && o.gravity && o.solid && facing(o, 180) && near(o.scale, kind === 'kart' ? 0.9 : 1, 0.01),
      ),
    'Sélectionne ' + label + ', active Gravité et choisis Joueur puis Définir comme joueur.',
  );
}

function onDeck(project, accept) {
  for (let z = -36; z <= 36; z++) {
    for (let x = -3; x <= 3; x++) {
      const t = tile(project, x, z);
      if (!t || !accept(t)) return false;
    }
  }
  return true;
}

const scenery = (p, kind, x, z, y = 3) => at(p, kind, x, z, (o) => !o.solid && !o.gravity && near(o.y, y, 0.08));
const trackEnds = [
  [0, -39],
  [0, 39],
];

export function runBuild() {
  return [
    dimensions(
      27,
      87,
      'La course se déroule sur les toits. Garde assez de longueur devant le personnage pour voir venir les obstacles.',
    ),
    terrain(
      'Couvrir la carte d’eau',
      'Tu vas construire une chaussée au-dessus de l’eau. Commence par remplir la carte tant que toutes les cases se touchent.',
      ['Dans Terrain, sélectionne Eau puis Remplir.', 'Clique une seule fois au centre de la carte.'],
      'Vérifie les deux bords de la carte. Tu dois voir de l’eau des deux côtés.',
      'Remplir s’arrête quand la hauteur ou le matériau change. Clique dans chaque zone d’herbe restante.',
      (p) => [-10, 10].every((x) => [-30, 0, 30].every((z) => tile(p, x, z)?.material === 'water')),
      'Utilise Remplir avec Eau pour couvrir les deux côtés de la carte.',
    ),
    terrain(
      'Dessiner les trois voies',
      'Chaque voie mesure trois cases. Avec une ligne de neuf cases de large, tu peux les peindre en un seul geste.',
      ['Choisis Asphalte puis Ligne, avec le pinceau carré de taille 9.', 'Garde X à 0. Glisse de Z -39 à Z 39 et relâche.'],
      'La route sombre sépare l’eau en deux parties de même largeur.',
      'Si la route penche, annule ton trait. Repère les deux cases à X 0 en vue Dessus avant de recommencer.',
      (p) => onDeck(p, (t) => t.material === 'asphalt'),
      'Trace une ligne d’Asphalte de X 0 et Z -39 à X 0 et Z 39 en taille 9.',
      trackEnds,
    ),
    terrain(
      'Surélever la chaussée',
      'Pour courir au-dessus de l’eau, les trois voies doivent atteindre la même hauteur sur toute la piste.',
      [
        'Dans Terrain, choisis Niveler. Règle Hauteur sur 3 et garde le carré de taille 9.',
        'Glisse sur le milieu de l’asphalte de Z -39 à Z 39, toujours à X 0.',
        'Passe en vue Isométrique pour regarder la chaussée de côté.',
      ],
      'L’eau reste au niveau 0. La piste forme une terrasse sans trou à la hauteur 3.',
      'Si tu vois un creux, repasse dessus avec Niveler à 3. Cet outil fixe la hauteur même si tu passes plusieurs fois.',
      (p) => onDeck(p, (t) => t.height === 3),
      'Avec Niveler à 3 et la taille 9, repasse sur l’axe X 0 tout le long de la route.',
      trackEnds,
    ),
    terrain(
      'Marquer les bords',
      'Une bande colorée de chaque côté permet de voir où finit la route, même quand les glissières sont loin.',
      [
        'Reviens en vue Dessus. Choisis Vibreur puis Ligne en taille 1.',
        'À X -4, trace une ligne de Z -39 à Z 39.',
        'Refais le même trait à X 4, sur le bord droit.',
      ],
      'Les deux lignes encadrent la chaussée. Le centre reste en asphalte.',
      'Si la bande traverse la route, compare les X de ses deux extrémités. Ils doivent être identiques.',
      (p) => [-4, 4].every((x) => [-36, -18, 0, 18, 36].every((z) => tile(p, x, z)?.material === 'stripe')),
      'Trace deux lignes de Vibreur à X -4 et X 4, de Z -39 à Z 39.',
      [
        [-4, -39],
        [-4, 39],
        [4, -39],
        [4, 39],
      ],
    ),
    object(
      'Installer les glissières',
      'Une paire de glissières va défiler sur les bords pour donner une impression de vitesse.',
      [
        'Dans Carte, ouvre Objets. Choisis Glissière et clique à X -4 et Z 17.',
        'Clique sur Terminer la carte. Dans Propriétés, garde Solide et Gravité décochés.',
        'Clique sur les deux carrés pour dupliquer la glissière. Place la copie à X 4 et Z 17.',
      ],
      'Les deux glissières reposent sur les bandes aux bords de la piste.',
      'La copie apparaît à côté de l’original. Vérifie X et Z après chaque duplication. Les deux glissières doivent être à Y 3.',
      (p) => [-4, 4].every((x) => scenery(p, 'skyRail', x, 17)),
      'Place les glissières à X -4 et 4, Y 3, Z 17. Décoche Solide et Gravité.',
      [
        [-4, 17],
        [4, 17],
      ],
    ),
    object(
      'Séparer les voies',
      'Les centres des voies se trouvent à X -3, 0 et 3. Les balises doivent tomber à mi-chemin entre ces positions.',
      [
        'Ajoute une Balise avec le + des Objets. Place-la à X -1.5 et Z 17.',
        'Duplique la balise. Place la copie à X 1.5 et Z 17. Garde Y à 3 sur les deux.',
      ],
      'En vue Dessus, regarde entre les glissières. Les deux traits blancs délimitent la voie du milieu.',
      'Les balises sont très fines. Sélectionne une balise dans Objets et clique sur Cadrer l’objet pour la retrouver.',
      (p) => [-1.5, 1.5].every((x) => scenery(p, 'laneMark', x, 17)),
      'Place les balises à X -1.5 et 1.5, Y 3, Z 17. Décoche Solide et Gravité.',
      [
        [-1.5, 17],
        [1.5, 17],
      ],
    ),
    object(
      'Construire la ville',
      'Les tours forment des repères au loin. Tu vas les décaler pour que le personnage passe devant chacune à un moment différent.',
      [
        'Dans Objets, ajoute une Tour. Mets X à -9 et Z à 4. Vérifie que Y est à 0.',
        'Duplique-la et mets la copie à X 9 et Z -12. Change sa couleur.',
        'Tu peux ajouter d’autres tours le long de l’eau. Laisse la piste libre.',
      ],
      'En vue Isométrique, repère une tour de chaque côté de la route. Leur base touche l’eau.',
      'Si une tour flotte, règle sa Position Y à 0 après avoir réglé X et Z.',
      (p) => scenery(p, 'skyTower', -9, 4, 0) && scenery(p, 'skyTower', 9, -12, 0),
      'Place deux tours au niveau 0, l’une à X -9 et Z 4, l’autre à X 9 et Z -12. Décoche Solide et Gravité.',
      [
        [-9, 4],
        [9, -12],
      ],
    ),
    object(
      'Créer le premier saut',
      'Une barrière bloque la voie centrale. Le personnage pourra la sauter ou changer de voie.',
      [
        'Dans Objets, ajoute une Barrière. Règle Position sur X 0 et Z 11.',
        'Garde Y à 3. Décoche Solide et Gravité pour que le programme puisse gérer le choc.',
      ],
      'La barrière orange touche le sol. Les deux voies sur les côtés restent libres.',
      'Un obstacle peut déclencher un événement de contact même quand Solide est décoché.',
      (p) => scenery(p, 'hurdle', 0, 11),
      'Place la barrière à X 0, Y 3 et Z 11, sans Solide ni Gravité.',
      [[0, 11]],
    ),
    object(
      'Laisser un passage sous le drone',
      'Pour glisser sous le drone, il faut un espace de 1.4 au-dessus de la piste. La piste est à 3, il faut donc placer le drone à 4.4.',
      ['Ajoute un Drone. Dans Position, règle d’abord X à 0 et Z à -1.', 'Mets Y à 4.4. Décoche Gravité et Solide.'],
      'Regarde le drone rose de côté. Le passage est trop bas pour courir debout, mais assez haut pour glisser.',
      'Si le drone retombe dès que tu lances le jeu, vérifie que la case Gravité est bien décochée sur le drone.',
      (p) => scenery(p, 'scanner', 0, -1, 4.4),
      'Place le drone à X 0, Y 4.4 et Z -1. Décoche Gravité et Solide.',
      [[0, -1]],
    ),
    object(
      'Répéter l’écart de 12 mètres',
      'Le drone se trouve 12 mètres après la barrière. Garde le même écart pour laisser le temps de préparer le saut suivant.',
      [
        'Sélectionne la première Barrière dans Objets. Duplique-la avec les deux carrés dans Propriétés.',
        'Sur la copie, remets X à 0 et règle Z sur -13.',
      ],
      'Les trois obstacles sont alignés. Le drone est exactement au milieu des deux barrières.',
      'Le personnage court vers les Z négatifs. Pour avancer de 12 mètres à partir de -1, retire 12.',
      (p) => scenery(p, 'hurdle', 0, -13),
      'Ajoute une autre barrière à X 0, Y 3 et Z -13, sans Solide ni Gravité.',
      [[0, -13]],
    ),
    object(
      'Placer les premières pièces',
      'Les deux premières pièces vont récompenser le joueur dès le départ, avant le premier obstacle.',
      ['Ajoute une Pièce à X 0 et Z 20. Vérifie que Y vaut 3.', 'Duplique-la. Place la copie à X 0 et Z 17.'],
      'Les deux pièces sont alignées sur la voie du milieu. Celle à Z 17 se trouve entre les deux balises.',
      duplicate,
      (p) => [20, 17].every((z) => scenery(p, 'coin', 0, z)),
      'Place deux pièces au centre à X 0 et Y 3. Choisis Z 20 puis Z 17. Décoche Gravité et Solide.',
      [
        [0, 20],
        [0, 17],
      ],
    ),
    object(
      'Indiquer un passage libre',
      'En suivant les pièces, le joueur va apprendre à quitter une voie avant de heurter un obstacle.',
      [
        'Duplique une pièce. Place-la à X -3 et Z 14, sur la gauche avant la barrière.',
        'Duplique-la encore. Place la nouvelle pièce à X 3 et Z 2, sur la droite avant le drone.',
      ],
      'Dans le sens de la course, les pièces quittent le milieu pour la gauche puis repartent à droite.',
      'Laisse Y à 3 pour chaque pièce. Les voies de gauche et de droite sont à trois cases du centre.',
      (p) => scenery(p, 'coin', -3, 14) && scenery(p, 'coin', 3, 2),
      'Place une pièce à X -3 et Z 14 et une autre à X 3 et Z 2. Garde Y à 3 et décoche Gravité et Solide.',
      [
        [-3, 14],
        [3, 2],
      ],
    ),
    player(
      'Placer Nova au départ',
      'Le départ doit être sur la voie du milieu, quatre mètres avant la première pièce.',
      [
        'Dans Objets, clique sur + et choisis Nova GLB.',
        'Dans Propriétés, place Nova à X 0 et Z 24. Vérifie que Position Y vaut 3.',
        'Clique sur « Cadrer l’objet » à côté du bouton Dupliquer pour retrouver Nova.',
      ],
      'Nova se tient sur l’asphalte, du côté où Z est le plus grand.',
      'Les animations de course et de saut sont incluses dans Nova GLB. Tu les choisiras dans les blocs Joueur.',
      (p) => at(p, 'glb', 0, 24, (o) => near(o.y, 3, 0.08) && o.clips?.length >= 4),
      'Choisis Nova GLB et règle sa position sur X 0, Y 3 et Z 24.',
      [[0, 24]],
    ),
    player(
      'Regarder vers la piste',
      'Avec une rotation de 180°, Nova regarde vers les Z négatifs. Sa taille détermine si elle peut passer sous le drone.',
      [
        'Sur Nova, dans Rotation, mets Y à 180°.',
        'Règle Taille sur 100 % et coche Solide. Laisse les obstacles sans Solide.',
      ],
      'En vue Isométrique, Nova fait face aux deux premières pièces.',
      'Si Nova se retrouve en hauteur, remets Position Y à 3. Saisis 180 dans la ligne Rotation.',
      (p) => at(p, 'glb', 0, 24, (o) => facing(o, 180) && near(o.scale, 1, 0.01) && o.solid),
      'Sur Nova, règle Rotation Y sur 180°, Taille sur 100 % et coche Solide.',
    ),
    choosePlayer('glb', 'Nova', 0, 24),
  ];
}
