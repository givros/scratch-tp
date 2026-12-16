import { tileAt, supportHeight } from '../terrain.js';

const step = (phase, data) => ({ actor: null, editOnly: true, stacks: [], phase, ...data });
const terrain = (data) => step('Terrain', data);
const objects = (data) => step('Objets', data);
const character = (data) => step('Personnage', data);
const cell = (p, x, z) => tileAt(p.map, x, z);
const painted = (p, material, points) => points.every(([x, z]) => cell(p, x, z)?.material === material);
const near = (a, b) => Math.abs(a - b) < 0.4;
const at = (o, x, z) => near(o.x, x) && near(o.z, z);
const placed = (p, kind, points) =>
  points.every(([x, z]) => p.objects.some((o) => o.kind === kind && o.visible && at(o, x, z)));
const clip = (o, name) => o.kind === 'glb' && o.clips?.some((c) => c.name === name && c.duration > 0);

// Each ramp is three tiles long and three tiles wide. Check the full lane
// so the player cannot hit a vertical step at the far end of a narrow slope.
function ramp(p, x, z, dx, dz, height) {
  for (const offset of [-1, 0, 1]) {
    let floor = 0;
    for (let i = 0; i < 3; i++) {
      const edges = cell(p, x + dx * i + dz * offset, z + dz * i - dx * offset)?.corners;
      if (!edges || Math.min(...edges) !== floor || Math.max(...edges) <= floor) return false;
      floor = Math.max(...edges);
    }
    if (floor !== height) return false;
  }
  return true;
}

function dimensions(width, depth, why) {
  return terrain({
    title: 'Dessiner les limites de la carte',
    why,
    actions: [
      'Dans Scène 3D, ouvre « Carte ». Repère « Dimensions » tout en haut.',
      'Saisis ' + width + ' pour X et ' + depth + ' pour Z. Clique sur « Appliquer ».',
      'Au-dessus de la scène, ouvre le menu Isométrique et choisis « Dessus ».',
    ],
    test: 'Survole la case du milieu. Tu dois lire X 0 et Z 0. X augmente vers la droite et Z augmente vers le bas.',
    hint: 'X et Z indiquent une case au sol. Y indique sa hauteur. La molette permet de viser plus précisément.',
    check: (p) => p.map?.width === width && p.map.depth === depth,
    missing: 'Dans Carte, règle X sur ' + width + ' et Z sur ' + depth + ', puis clique sur Appliquer.',
  });
}

// Keep the same ground, direction and role checks after the character is renamed.
function playerSetup(x, z, { pilot = false, reopen = false } = {}) {
  const kind = pilot ? 'Nova GLB' : 'Robot';
  const position = 'X ' + x + ', Z ' + z;
  const yaw = pilot ? 180 : 90;
  const size = pilot ? 90 : 110;
  const start = (p) => p.objects.find((o) => (pilot ? clip(o, 'Walk') : o.kind === 'robot') && o.visible && at(o, x, z));
  return [
    character({
      title: 'Placer Nova au départ',
      marks: [[x, z]],
      why: pilot
        ? 'Le modèle Nova GLB contient déjà les mouvements de marche, de course et de saut. Place-le en bas de la route.'
        : 'Le robot partira sur les pavés à gauche. Cette position laisse quelques pas avant le premier obstacle.',
      actions: [
        ...(reopen ? ['Rouvre « Carte » et choisis la vue « Dessus ».'] : []),
        pilot
          ? 'Dans Carte, ouvre « Objets » et choisis « Nova GLB », tout en haut de la liste.'
          : 'Dans Carte, ouvre « Objets » et choisis « Robot », à côté de « Cristal ».',
        'Survole les pavés jusqu’à lire ' + position + '. Clique une fois, puis sur « Terminer la carte ».',
      ],
      test: 'Dans Propriétés, lis la ligne Position de gauche à droite. Tu dois voir X ' + x + ', Y 0 et Z ' + z + '.',
      hint: 'Si tu vises mal, corrige les cases X et Z de Position. Évite de toucher à Y pour garder les pieds au sol.',
      check: (p) => {
        const o = start(p);
        return !!o && cell(p, x, z)?.material === 'path' && Math.abs(o.y - supportHeight(p.map, o)) < 0.05;
      },
      missing: 'Place « ' + kind + ' » sur les pavés en ' + position + ', à hauteur du sol.',
    }),
    character({
      title: 'Tourner le personnage vers le chemin',
      why: 'Une rotation autour de l’axe vertical Y change la direction du regard sans déplacer les pieds.',
      actions: [
        'Sélectionne le personnage dans Objets. Dans Propriétés, remplace son nom par « Nova » et valide avec Entrée.',
        'Sur la ligne Rotation, saisis ' + yaw + ' dans la case Y. Laisse X et Z à 0.',
      ],
      test: pilot
        ? 'En vue Dessus, Nova regarde vers le haut de la carte, dans la direction du coffre.'
        : 'En vue Dessus, le visage de Nova est tourné à droite, dans la direction du chemin.',
      hint: 'Si Nova a disparu en hauteur, remets Y à 0 sur la ligne Position. La ligne Rotation se trouve juste dessous.',
      check: (p) => {
        const o = start(p);
        return !!o && o.name.trim().toLowerCase() === 'nova' && near((o.yaw + 360) % 360, yaw) && !o.pitch && !o.roll;
      },
      missing: 'Nomme ton personnage Nova. Dans Rotation, mets X et Z à 0 et Y à ' + yaw + '°.',
    }),
    character({
      title: 'Ajuster la taille de Nova',
      why: pilot
        ? 'Le modèle doit pouvoir passer entre les lampadaires. La taille change aussi la place qu’il occupe au sol.'
        : 'Agrandis un peu Nova pour mieux voir sa direction. Les objets solides doivent toujours lui barrer le passage.',
      actions: [
        'Sur Nova, règle « Taille » sur ' + size + ' % dans Propriétés et valide avec Entrée.',
        'Garde « Solide » coché. Vérifie que le personnage reste au milieu des pavés.',
      ],
      test: 'Passe en vue Isométrique. Les pieds de Nova doivent toucher le sol et le chemin doit rester visible autour de lui.',
      hint: 'La taille s’écrit en pourcentage. La valeur 100 correspond à la taille de départ.',
      check: (p) => {
        const o = start(p);
        return !!o?.solid && near(o.scale * 100, size);
      },
      missing: 'Sélectionne Nova et mets sa taille à ' + size + ' %. Coche aussi Solide.',
    }),
    character({
      title: 'Donner le rôle Joueur à Nova',
      why: 'Le rôle Joueur désigne le personnage que les blocs du jeu pourront retrouver. La gravité le ramènera au sol après un saut.',
      actions: [
        'Sélectionne Nova. Dans Propriétés, clique sur « Joueur », puis « Définir comme joueur ».',
        'Vérifie que « Gravité » est cochée. Repère la manette verte à côté de Nova dans la liste des objets.',
      ],
      test: 'Le rôle Joueur est actif sur Nova. Il reste à écrire les commandes qui le feront bouger.',
      hint: 'Si tu as choisi le mauvais objet, sélectionne Nova dans la liste et donne-lui le rôle. Il ne peut y avoir qu’un joueur.',
      check: (p) => {
        const o = start(p);
        return !!o?.player && !!o.gravity;
      },
      missing: 'Dans Propriétés, donne le rôle Joueur à Nova et vérifie que Gravité est cochée.',
    }),
  ];
}

export function islandBuild() {
  return [
    dimensions(17, 13, 'Nova va chercher trois cristaux sur une île. Prévois de la place pour une plage et une colline.'),
    terrain({
      title: 'Remplir la carte d’eau',
      why: 'Commence par la mer. Tu dessineras ensuite le contour de la plage sur ce fond bleu.',
      actions: ['Dans Terrain, sélectionne « Eau » sous Matériaux.', 'Clique sur « Remplir », puis sur une case d’herbe.'],
      test: 'Un seul clic doit colorer toute la surface. Les quatre coins sont bleus.',
      hint: 'Remplir se propage sur les cases voisines de même hauteur et de même matériau. Annuler efface le dernier geste.',
      check: (p) =>
        painted(p, 'water', [
          [-8, -6],
          [8, 6],
          [8, -6],
          [-8, 6],
        ]) && p.map.tiles.filter((t) => t.material === 'water').length >= 90,
      missing: 'Choisis Eau puis Remplir et clique sur l’herbe pour créer la mer.',
    }),
    terrain({
      title: 'Arrondir les plages',
      marks: [
        [-3, 0],
        [3, 0],
      ],
      why: 'Une ligne tracée au pinceau rond donne deux caps arrondis aux extrémités de l’île.',
      actions: [
        'Choisis « Sable » puis « Ligne ». Sélectionne le pinceau rond et la taille 9.',
        'Pars de X -3, Z 0 et glisse sur la même rangée jusqu’à X 3, Z 0. Relâche.',
      ],
      test: 'Tu vois une île de sable au milieu de l’eau. La mer fait le tour complet de la plage.',
      hint: 'Vise trois cases à gauche du centre. Le trajet du pinceau mesure six cases vers la droite.',
      check: (p) =>
        painted(p, 'sand', [
          [-7, 0],
          [7, 0],
          [0, -4],
          [0, 4],
          [-5, -3],
          [5, 3],
        ]),
      missing: 'Trace une ligne de Sable de X -3 à X 3 sur Z 0 avec le pinceau rond de taille 9.',
    }),
    terrain({
      title: 'Garder une bande de sable',
      marks: [
        [-3, 0],
        [3, 0],
      ],
      why: 'En reprenant le même trajet avec un pinceau plus petit, tu laisses une plage autour de la prairie.',
      actions: [
        'Choisis « Herbe », garde Ligne et le pinceau rond. Passe à la taille 7.',
        'Sur Z 0, glisse de X -3 à X 3 comme pour le sable.',
      ],
      test: 'Le centre devient vert et la plage reste visible sur les quatre côtés.',
      hint: 'Si le sable disparaît, annule et vérifie la taille 7 avant de recommencer.',
      check: (p) =>
        painted(p, 'grass', [
          [-5, 1],
          [5, -1],
          [0, 2],
          [0, -2],
        ]) &&
        painted(p, 'sand', [
          [-7, 0],
          [7, 0],
          [0, 4],
          [0, -4],
        ]),
      missing: 'Recouvre le centre de la plage avec une ligne d’Herbe de taille 7. Garde le sable autour.',
    }),
    terrain({
      title: 'Paver la traversée',
      marks: [
        [-5, 0],
        [5, 0],
      ],
      why: 'Les pavés indiqueront au joueur où aller pour rejoindre le sommet.',
      actions: ['Choisis « Pavés », l’outil Ligne et la taille 1.', 'Sur la rangée Z 0, glisse de X -5 à X 5.'],
      test: 'Le chemin traverse la prairie de gauche à droite, sans toucher la plage.',
      hint: 'La ligne doit compter onze cases. Si elle penche, annule puis recommence dans la vue Dessus.',
      check: (p) =>
        painted(
          p,
          'path',
          Array.from({ length: 11 }, (_, i) => [i - 5, 0]),
        ),
      missing: 'Relie X -5 à X 5 sur Z 0 par onze cases de Pavés.',
    }),
    terrain({
      title: 'Élever le sommet',
      marks: [[4, 0]],
      why: 'Le dernier cristal sera posé sur un petit plateau plus haut que le départ.',
      actions: [
        'Prends « Niveler », le pinceau carré et la taille 3. Place le curseur Hauteur sur 1.',
        'Clique une fois sur les pavés en X 4, Z 0.',
      ],
      test: 'Survole le carré à droite. Sa hauteur Y vaut 1. La partie gauche du chemin est encore à 0.',
      hint: 'Le pinceau agit autour de la case visée. Clique une case avant la fin des pavés.',
      check: (p) =>
        [
          [3, 0],
          [4, -1],
          [4, 1],
          [5, 0],
        ].every(([x, z]) => cell(p, x, z)?.height === 1) && cell(p, -5, 0)?.height === 0,
      missing: 'Nivelle un carré de taille 3 à la hauteur 1 autour de X 4, Z 0.',
    }),
    terrain({
      title: 'Monter sans sauter',
      marks: [
        [0, 0],
        [2, 0],
      ],
      why: 'La marche coupe la route. Une pente continue permettra de monter à pied.',
      actions: [
        'Prends « Rampe », taille 3. Règle « Arrivée sur le plat » à 1.',
        'Glisse sur les pavés de X 0, Z 0 à X 2, Z 0, juste avant le carré surélevé.',
      ],
      test: 'En vue Face, le chemin monte de gauche à droite jusqu’au plateau. Reviens en vue Dessus.',
      hint: 'Les deux cases visées sont au départ à hauteur 0. La rampe monte donc jusqu’à la hauteur choisie avec le curseur.',
      check: (p) => ramp(p, 0, 0, 1, 0, 1),
      missing: 'Avec Rampe, taille 3 et hauteur 1, glisse sur les pavés de X 0 vers X 2. Annule d’abord tout essai raté.',
    }),
    objects({
      title: 'Encadrer le chemin de sapins',
      marks: [
        [-5, -2],
        [3, 3],
      ],
      why: 'Les sapins servent de repères. Laisse les pavés libres pour ne pas bloquer Nova.',
      actions: ['Dans Carte, ouvre « Objets ». Choisis « Sapin ».', 'Place un sapin en X -5, Z -2 et un autre en X 3, Z 3.'],
      test: 'Les deux arbres se trouvent de part et d’autre du chemin.',
      hint: 'Le modèle reste sélectionné après chaque clic. Utilise Annuler si tu poses un arbre en trop.',
      check: (p) =>
        placed(p, 'tree', [
          [-5, -2],
          [3, 3],
        ]),
      missing: 'Place les deux sapins en X -5, Z -2 et en X 3, Z 3.',
    }),
    objects({
      title: 'Construire un détour',
      marks: [[-4, 2]],
      why: 'Une caisse solide arrête Nova. Le joueur pourra la contourner ou sauter dessus.',
      actions: ['Dans Objets, choisis « Caisse ».', 'Place-la en X -4, Z 2, deux cases sous la route.'],
      test: 'Entre la caisse et les pavés, une case d’herbe reste libre.',
      hint: 'En vue Dessus, pars du bout gauche des pavés puis compte une case vers la droite et deux vers le bas.',
      check: (p) => placed(p, 'crate', [[-4, 2]]),
      missing: 'Pose une caisse en X -4, Z 2 à côté du chemin.',
    }),
    objects({
      title: 'Montrer le premier cristal',
      marks: [[-2, 0]],
      why: 'Un premier cristal sur le chemin montre au joueur ce qu’il doit chercher.',
      actions: ['Dans Objets, choisis « Cristal ».', 'Clique sur le chemin en X -2, Z 0.'],
      test: 'Le cristal apparaît sur les pavés avant la pente. Il reste trois cases jusqu’au départ à gauche.',
      hint: 'Pour lire les coordonnées, place le pointeur sur la case avant de cliquer.',
      check: (p) => placed(p, 'crystal', [[-2, 0]]),
      missing: 'Ajoute un cristal en X -2, Z 0, sur les pavés.',
    }),
    objects({
      title: 'Attirer Nova vers la caisse',
      marks: [[-2, 2]],
      why: 'Pour ramasser le deuxième cristal, il faudra quitter les pavés.',
      actions: [
        'Garde « Cristal » dans Objets. Repère la caisse.',
        'Pose le deuxième cristal deux cases à sa droite, en X -2, Z 2.',
      ],
      test: 'Le premier et le deuxième cristal forment une ligne verticale. Une case les sépare.',
      hint: 'Si les cristaux se touchent, annule le dernier et compte deux cases sous le premier.',
      check: (p) => placed(p, 'crystal', [[-2, 2]]),
      missing: 'Place le deuxième cristal en X -2, Z 2, à droite de la caisse.',
    }),
    objects({
      title: 'Récompenser la montée',
      marks: [[4, 0]],
      why: 'Le troisième cristal donne au joueur une raison de gravir la rampe.',
      actions: ['Garde « Cristal » et repère le plateau à droite.', 'Clique en X 4, Z 0, au centre du carré surélevé.'],
      test: 'En vue Face, le troisième cristal est plus haut que les deux autres. Reviens en vue Dessus.',
      hint: 'En plaçant le cristal dans Carte, sa hauteur se règle automatiquement sur celle du sol.',
      check: (p) => p.objects.some((o) => o.kind === 'crystal' && o.visible && at(o, 4, 0) && near(o.y, 1)),
      missing: 'Place un cristal sur le plateau à hauteur 1 en X 4, Z 0.',
    }),
    ...playerSetup(-5, 0),
  ];
}

// In both valleys the boardwalk replaces the middle of the road. Check the
// permanent parts of each stroke so the final map still passes earlier cards.
function crossing(vertical) {
  const river = vertical
    ? [
        [-7, 0],
        [7, 0],
      ]
    : [
        [0, -7],
        [0, 7],
      ];
  const road = vertical
    ? [
        [0, 7],
        [0, -7],
      ]
    : [
        [-7, 0],
        [7, 0],
      ];
  const coords = (pts) => (vertical ? pts.map(([x, z]) => [z, x]) : pts);
  const through = vertical ? 'sur Z 0, de X -7 à X 7' : 'sur X 0, de Z -7 à Z 7';
  const direction = vertical ? 'de gauche à droite' : 'de haut en bas';
  return [
    terrain({
      title: 'Dessiner les berges',
      marks: river,
      why: 'Une bande de sable donnera deux rives bien visibles une fois la rivière dessinée.',
      actions: [
        'Dans Terrain, choisis « Sable » puis « Ligne ». Prends le pinceau carré de taille 5.',
        'Traverse la carte ' + direction + '. Glisse ' + through + '.',
      ],
      test: 'La bande jaune traverse toute la carte. Compte cinq cases dans sa largeur.',
      hint:
        'Commence au milieu du bord ' +
        (vertical ? 'gauche' : 'du haut') +
        '. Le pinceau peut dépasser du bord de la carte.',
      check: (p) =>
        painted(
          p,
          'sand',
          coords([
            [-2, -6],
            [2, -6],
            [-2, 6],
            [2, 6],
            [-2, 3],
            [2, 3],
          ]),
        ),
      missing: 'Trace une ligne de Sable de taille 5 ' + through + '.',
    }),
    terrain({
      title: 'Peindre le lit de la rivière',
      marks: river,
      why: 'Le lit de la rivière occupe trois cases. Il restera une case de sable de chaque côté.',
      actions: [
        'Dans Matériaux, sélectionne « Eau ». Garde Ligne et passe à la taille 3.',
        'Retrace la ligne au milieu du sable ' + through + '.',
      ],
      test: 'Regarde les deux extrémités de la rivière. Chacune atteint le bord de la carte entre deux bandes de sable.',
      hint: 'Si une berge disparaît, annule et place la ligne au milieu de la bande de cinq cases.',
      check: (p) =>
        painted(
          p,
          'water',
          coords([
            [-1, -6],
            [0, -7],
            [1, -6],
            [-1, 6],
            [0, 7],
            [1, 6],
            [0, -3],
            [0, 3],
          ]),
        ),
      missing: 'Trace une ligne d’Eau de taille 3 ' + through + '.',
    }),
    terrain({
      title: 'Aligner les deux routes',
      marks: road,
      why: 'Pour que les deux chemins se rejoignent, dessine-les d’un seul geste. Tu remplaceras ensuite les pavés du milieu par du bois.',
      actions: [
        'Sélectionne « Pavés », Ligne et le pinceau carré de taille 3.',
        vertical
          ? 'Sur X 0, glisse du bas vers le haut, de Z 7 à Z -7.'
          : 'Sur Z 0, glisse de la gauche vers la droite, de X -7 à X 7.',
      ],
      test: 'Les pavés traversent la rivière à angle droit. Il y a assez de place pour marcher sur trois cases de large.',
      hint: 'Si le chemin dévie, annule et repère les deux points avant de tracer.',
      check: (p) =>
        painted(
          p,
          'path',
          coords([
            [-8, 0],
            [-7, -1],
            [-7, 1],
            [-5, 0],
            [-4, 0],
            [-3, 0],
            [3, 0],
            [4, 0],
            [5, 0],
            [7, -1],
            [7, 1],
            [8, 0],
          ]),
        ),
      missing: vertical
        ? 'Trace une ligne de Pavés de taille 3 sur X 0 entre Z 7 et Z -7.'
        : 'Trace une ligne de Pavés de taille 3 sur Z 0 entre X -7 et X 7.',
    }),
    terrain({
      title: 'Poser le tablier du pont',
      marks: coords([
        [-2, -1],
        [2, 1],
      ]),
      why: 'Le tablier est la partie du pont sur laquelle on passe. Il doit couvrir l’eau et rejoindre les deux berges.',
      actions: [
        'Choisis « Bois » puis « Rectangle » dans Terrain.',
        vertical ? 'Glisse du coin X -1, Z -2 au coin X 1, Z 2.' : 'Glisse du coin X -2, Z -1 au coin X 2, Z 1.',
        'Relâche quand l’aperçu indique 15 cases.',
      ],
      test: 'Un rectangle en bois relie les pavés, exactement de la même largeur que le chemin.',
      hint: 'Rectangle remplit toutes les cases entre les deux coins opposés. La taille du pinceau ne change rien ici.',
      check: (p) => painted(p, 'wood', coords(Array.from({ length: 15 }, (_, i) => [Math.floor(i / 3) - 2, (i % 3) - 1]))),
      missing: vertical
        ? 'Recouvre de Bois le rectangle de X -1 à 1 et de Z -2 à 2.'
        : 'Recouvre de Bois le rectangle de X -2 à 2 et de Z -1 à 1.',
    }),
  ];
}

function sideRamp(side) {
  const left = side < 0;
  const start = side * 4;
  const end = side * 2;
  const direction = left ? 'gauche' : 'droite';
  return terrain({
    title: left ? 'Monter sur le pont' : 'Redescendre sur l’autre rive',
    marks: [
      [start, 0],
      [end, 0],
    ],
    why: left
      ? 'Une pente reliera la route au tablier surélevé. Il faudra passer sans appuyer sur Espace.'
      : 'Le joueur doit aussi pouvoir revenir sur ses pas. La deuxième rampe monte donc dans le sens opposé.',
    actions: [
      'Choisis « Rampe », taille 3. Règle « Arrivée sur le plat » à 1.',
      'Sur Z 0, pars des pavés à ' + direction + ' en X ' + start + ' et glisse jusqu’au bois en X ' + end + '.',
    ],
    test: left
      ? 'De gauche à droite, la route monte doucement jusqu’au milieu du pont.'
      : 'Choisis Face. Le pont doit avoir deux pentes et un sommet plat. Reviens en vue Dessus.',
    hint: 'Commence sur la route à hauteur 0 et termine sur la première case de bois en allant vers le pont.',
    check: (p) => ramp(p, start, 0, -side, 0, 1),
    missing: 'Trace la rampe de X ' + start + ' vers X ' + end + ' sur Z 0, taille 3 et hauteur d’arrivée 1.',
  });
}

export function millBuild() {
  const mill = (p) => p.objects.find((o) => o.visible && clip(o, 'Spin') && at(o, 5, -4));
  return [
    dimensions(
      21,
      15,
      'Nova doit franchir une rivière pour atteindre le moulin. Garde assez de place pour les deux rives et un pont en pente.',
    ),
    ...crossing(false),
    terrain({
      title: 'Relever le milieu du pont',
      marks: [[0, 0]],
      why: 'Pour laisser passer l’eau sous le pont, relève seulement son milieu. Les deux extrémités serviront de rampes.',
      actions: [
        'Choisis « Niveler », le pinceau carré de taille 3 et la hauteur 1.',
        'Clique au centre du pont, en X 0, Z 0.',
      ],
      test: 'Les neuf cases du milieu indiquent Y 1. Les pavés restent au niveau de la rivière.',
      hint: 'Si toute la route monte, annule et vérifie que la taille du pinceau est bien 3.',
      check: (p) =>
        [
          [-1, -1],
          [1, -1],
          [0, 0],
          [-1, 1],
          [1, 1],
        ].every(([x, z]) => cell(p, x, z)?.height === 1),
      missing: 'Nivelle les neuf cases centrales du pont à la hauteur 1 autour de X 0, Z 0.',
    }),
    sideRamp(-1),
    sideRamp(1),
    terrain({
      title: 'Préparer le socle du moulin',
      marks: [[5, -4]],
      why: 'Un terrain plat évite de laisser un côté du moulin dans le vide. Sur la butte, ses ailes se verront depuis le pont.',
      actions: [
        'Choisis « Niveler » avec le pinceau carré de taille 5. Règle la hauteur sur 1.',
        'Clique en X 5, Z -4, à droite de la rivière et au-dessus de la route.',
      ],
      test: 'La butte de cinq cases de côté longe la route sans recouvrir les pavés.',
      hint: 'Si la route se soulève, annule et remonte le centre du pinceau de quelques cases.',
      check: (p) =>
        [
          [3, -6],
          [7, -6],
          [3, -2],
          [7, -2],
          [5, -4],
        ].every(([x, z]) => cell(p, x, z)?.height === 1) && cell(p, 5, 0)?.height === 0,
      missing: 'Nivelle le carré de taille 5 autour de X 5, Z -4 à la hauteur 1.',
    }),
    objects({
      title: 'Planter la rive de départ',
      marks: [
        [-8, -4],
        [-5, -5],
        [-8, 4],
      ],
      why: 'Trois sapins permettent de retrouver la rive de départ quand on tourne la caméra.',
      actions: [
        'Ouvre « Objets » dans Carte et choisis « Sapin ».',
        'Plante deux sapins en X -8, Z -4 et X -5, Z -5. Place le troisième en X -8, Z 4.',
      ],
      test: 'Les sapins entourent la rive gauche et la route reste dégagée.',
      hint: 'Les valeurs de X sont négatives à gauche du pont. Si un arbre est au mauvais endroit, clique sur Annuler.',
      check: (p) =>
        placed(p, 'tree', [
          [-8, -4],
          [-5, -5],
          [-8, 4],
        ]),
      missing: 'Ajoute les trois sapins en (-8, -4), (-5, -5) et (-8, 4). Lis X puis Z.',
    }),
    objects({
      title: 'Donner un but à la traversée',
      marks: [
        [9, 0],
        [7, 4],
      ],
      why: 'Un drapeau indique le bout de la route. Un bloc de roche permet de repérer la rive du moulin vue de loin.',
      actions: [
        'Dans Objets, place un « Drapeau » en X 9, Z 0, juste après les pavés.',
        'Choisis « Rocher » et place-le en X 7, Z 4, au-dessous du chemin.',
      ],
      test: 'Le drapeau est dans l’axe du pont. Le rocher reste à droite et laisse le passage libre.',
      hint: 'Le changement de modèle se fait dans l’onglet Objets. Clique sur la miniature avant de viser la nouvelle case.',
      check: (p) => placed(p, 'flag', [[9, 0]]) && placed(p, 'rock', [[7, 4]]),
      missing: 'Pose le drapeau en X 9, Z 0 et le rocher en X 7, Z 4.',
    }),
    objects({
      title: 'Répartir les cristaux',
      marks: [
        [-6, -2],
        [5, 2],
        [8, 0],
      ],
      why: 'Un cristal se trouve derrière le départ. Pour gagner, le joueur devra explorer les deux rives.',
      actions: [
        'Choisis « Cristal » et place le premier en X -6, Z -2, avant le pont.',
        'Sur l’autre rive, place un cristal en X 5, Z 2 et un dernier en X 8, Z 0, près du drapeau.',
      ],
      test: 'Compte trois cristaux. Il doit y en avoir un à gauche de la rivière et deux à droite.',
      hint: 'Si tu ajoutes un cristal de trop, annule le dernier clic. Tous les cristaux visibles compteront pour la victoire.',
      check: (p) =>
        placed(p, 'crystal', [
          [-6, -2],
          [5, 2],
          [8, 0],
        ]),
      missing: 'Place trois cristaux aux coordonnées X et Z (-6, -2), (5, 2) et (8, 0).',
    }),
    objects({
      title: 'Installer le moulin animé',
      marks: [[5, -4]],
      why: 'Le moulin est un modèle GLB. Son fichier contient à la fois sa forme et le mouvement de ses ailes.',
      actions: [
        'Dans Objets, choisis « Moulin GLB ».',
        'Place-le au milieu du socle en X 5, Z -4. Clique sur « Terminer la carte ».',
      ],
      test: 'Dans Propriétés, la position Y du moulin vaut 1. Ses ailes sont encore immobiles.',
      hint: 'Si le moulin est en bas de la butte, corrige X et Z dans Propriétés et vérifie sa hauteur.',
      check: (p) => near(mill(p)?.y, 1),
      missing: 'Place « Moulin GLB » en X 5, Z -4, à la hauteur 1 sur le socle.',
    }),
    objects({
      title: 'Orienter les ailes vers le pont',
      why: 'Depuis la rive de départ, le joueur doit pouvoir voir les ailes tourner au-dessus de la route.',
      actions: [
        'Sélectionne le moulin dans Objets. Dans Propriétés, saisis 200 dans Taille.',
        'Dans Rotation, règle Y sur -15 et valide. Laisse Gravité décochée et Solide coché.',
      ],
      test: 'En vue Isométrique, le moulin domine la rive. Ses pales restent loin de la route.',
      hint: 'Le signe moins tourne les ailes vers la gauche. Si le moulin s’enfonce, vérifie que tu modifies Rotation et non Position.',
      check: (p) => {
        const o = mill(p);
        return !!o?.solid && !o.gravity && near(o.scale * 100, 200) && near((o.yaw + 360) % 360, 345);
      },
      missing: 'Règle le moulin sur 200 %, rotation Y -15°, Solide coché et Gravité décochée.',
    }),
    ...playerSetup(-6, 0, { reopen: true }),
  ];
}

export function adventureBuild() {
  return [
    dimensions(
      15,
      21,
      'Le joueur suivra Nova de dos jusqu’au coffre. Prépare une longue route du bas vers le haut, avec un pont et une montée.',
    ),
    ...crossing(true),
    terrain({
      title: 'Construire la terrasse du trésor',
      marks: [[0, -8]],
      why: 'La terrasse surélève le coffre. Depuis le pont, le joueur pourra repérer la fin du chemin.',
      actions: [
        'Choisis « Niveler » avec le pinceau carré de taille 5. Règle la hauteur sur 1,5.',
        'En haut de la route, clique en X 0, Z -8.',
      ],
      test: 'Survole les derniers pavés. Ils doivent afficher Y 1,5. Le pont, lui, reste à 0.',
      hint: 'Sur la carte, le haut correspond aux valeurs négatives de Z. Vise le dernier pavé, à deux cases du bord.',
      check: (p) =>
        [
          [0, -8],
          [-2, -6],
          [2, -6],
          [-2, -10],
          [2, -10],
        ].every(([x, z]) => cell(p, x, z)?.height === 1.5),
      missing: 'Avec Niveler, fais un carré de taille 5 à hauteur 1,5 autour de X 0, Z -8.',
    }),
    terrain({
      title: 'Relier le pont à la terrasse',
      marks: [
        [0, -3],
        [0, -5],
      ],
      why: 'La route monte dès la sortie du pont. La rampe doit rejoindre la terrasse sans marche à franchir.',
      actions: [
        'Choisis « Rampe », taille 3 et règle « Arrivée sur le plat » à 1,5.',
        'Sur X 0, pars du premier pavé après le pont en Z -3 et remonte jusqu’à Z -5.',
      ],
      test: 'Passe en vue Isométrique et suis la ligne des pavés du regard. Il doit y avoir une pente entre le bois et le sommet.',
      hint: 'Reviens en vue Dessus pour viser. Trois cases de pavés séparent le tablier du carré surélevé.',
      check: (p) => ramp(p, 0, -3, 0, -1, 1.5),
      missing: 'Sur X 0, trace une rampe de taille 3 de Z -3 à Z -5 vers la hauteur 1,5.',
    }),
    objects({
      title: 'Baliser les entrées du pont',
      marks: [
        [-2, 2],
        [2, 2],
        [-2, -2],
        [2, -2],
      ],
      why: 'Les lampadaires marquent les bords du pont. Garde trois cases libres entre les deux rangées pour le personnage.',
      actions: [
        'En vue Dessus, ouvre « Objets » dans Carte et choisis « Lampadaire ».',
        'À l’entrée du pont, en Z 2, place un lampadaire en X -2 puis en X 2.',
        'À la sortie, en Z -2, place la même paire en X -2 et X 2.',
      ],
      test: 'Les quatre lampadaires sont dans le sable, juste à côté des quatre coins du pont.',
      hint: 'Si un lampadaire se trouve sur le bois, annule et place-le une case plus loin du centre.',
      check: (p) =>
        placed(p, 'lamp', [
          [-2, 2],
          [2, 2],
          [-2, -2],
          [2, -2],
        ]),
      missing: 'Ajoute quatre lampadaires sur le sable en X -2 et X 2, sur les rangées Z 2 et Z -2.',
    }),
    objects({
      title: 'Ouvrir une clairière',
      marks: [
        [-5, 6],
        [4, 4],
        [-4, -5],
        [5, -7],
      ],
      why: 'La caméra suivra Nova. En laissant le centre libre, les arbres encadrent la vue sans cacher le personnage.',
      actions: [
        'Dans Objets, choisis « Sapin ». Place deux arbres en X -5, Z 6 et X 4, Z 4.',
        'Sur l’autre rive, plante deux sapins en X -4, Z -5 et X 5, Z -7.',
      ],
      test: 'De chaque côté de la rivière, le chemin passe entre deux sapins.',
      hint: 'Pour garder la route en vue, éloigne les troncs du milieu de la carte. X indique leur distance par rapport à la route.',
      check: (p) =>
        placed(p, 'tree', [
          [-5, 6],
          [4, 4],
          [-4, -5],
          [5, -7],
        ]),
      missing: 'Plante les quatre sapins en (-5, 6), (4, 4), (-4, -5) et (5, -7). Lis X puis Z.',
    }),
    objects({
      title: 'Poser le coffre au sommet',
      marks: [[0, -8]],
      why: 'Le coffre solide arrêtera Nova au bout du chemin. Laisse la rampe dégagée pour que le joueur puisse l’atteindre.',
      actions: ['Choisis « Coffre » dans Objets.', 'Pose-le sur le dernier pavé, en X 0, Z -8.'],
      test: 'Le coffre est au centre du carré surélevé. Il reste deux cases plates entre la fin de la pente et lui.',
      hint: 'Si le coffre flotte, vérifie la hauteur de la terrasse sous ses pieds. Elle doit être de 1,5.',
      check: (p) => p.objects.some((o) => o.kind === 'chest' && o.visible && o.solid && at(o, 0, -8) && near(o.y, 1.5)),
      missing: 'Place un coffre solide à hauteur 1,5 sur la case X 0, Z -8.',
    }),
    objects({
      title: 'Signaler l’arrivée de loin',
      marks: [[2, -9]],
      why: 'Le coffre est bas et peut disparaître derrière la pente. Un drapeau plus haut permet de viser la bonne direction.',
      actions: [
        'Dans Objets, sélectionne « Drapeau ».',
        'Depuis le coffre, compte deux cases à droite et une vers le haut. Clique en X 2, Z -9.',
      ],
      test: 'Le drapeau est à côté du coffre et laisse libre la ligne de pavés.',
      hint: 'Si le drapeau apparaît en contrebas, replace-le sur la dernière colonne du plateau.',
      check: (p) => placed(p, 'flag', [[2, -9]]),
      missing: 'Ajoute un drapeau en X 2, Z -9, près du coffre.',
    }),
    objects({
      title: 'Placer la première pièce',
      marks: [[0, 4]],
      why: 'Programme d’abord une seule pièce. En la dupliquant plus tard, tu copieras aussi son programme.',
      actions: [
        'Choisis « Pièce » dans Objets et repère les pavés entre le départ et le pont.',
        'Clique une fois en X 0, Z 4. Garde les autres cases libres.',
      ],
      test: 'La pièce est à deux cases de l’entrée du pont, bien au centre de la route.',
      hint: 'Si tu as placé plusieurs pièces, utilise Annuler pour garder seulement la première.',
      check: (p) => p.objects.some((o) => o.kind === 'coin' && o.visible && !o.solid && at(o, 0, 4)),
      missing: 'Pose une pièce en X 0, Z 4 sur le chemin. Elle doit rester traversable.',
    }),
    ...playerSetup(0, 8, { pilot: true }),
  ];
}
