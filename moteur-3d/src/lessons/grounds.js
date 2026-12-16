import { tileAt, supportHeight } from '../terrain.js';
import { suggestClips } from '../player.js';

const step = (phase, data) => ({ actor: null, editOnly: true, stacks: [], phase, ...data });
const terrain = (data) => step('Terrain', data);
const objects = (data) => step('Objets', data);
const character = (data) => step('Personnage', data);
const both = (check) => check(-1) && check(1);
const tile = (project, x, z) => project.map && tileAt(project.map, x, z);
const area = (project, x1, z1, x2, z2, check) => {
  for (let x = x1; x <= x2; x++)
    for (let z = z1; z <= z2; z++) {
      const t = tile(project, x, z);
      if (!t || !check(t, x, z)) return false;
    }
  return true;
};
const at = (p, kind, x, z) =>
  p.objects.find((o) => o.kind === kind && o.visible && Math.abs(o.x - x) < 0.5 && Math.abs(o.z - z) < 0.5);
const grounded = (p, actor) => !!actor && !!p.map && Math.abs(actor.y - supportHeight(p.map, actor)) < 0.05;

function dimensions(width, depth, why) {
  return terrain({
    title: 'Régler la taille de la carte',
    why,
    actions: [
      'Dans Scène 3D, clique sur Carte.',
      'Dans Dimensions, saisis ' + width + ' pour X et ' + depth + ' pour Z. Clique sur Appliquer.',
      'Au-dessus de la scène, ouvre le menu Isométrique et choisis Dessus.',
    ],
    test: 'Survole la case centrale. Tu dois lire X 0 et Z 0. Vers la droite, X augmente. Vers le bas, Z augmente.',
    hint: 'Les nombres impairs donnent une seule case centrale. Si tu vois des demi-unités, vérifie les deux dimensions.',
    check: (p) => p.map?.width === width && p.map.depth === depth,
    missing: 'Dans Carte, saisis X ' + width + ' et Z ' + depth + ', puis clique sur Appliquer.',
  });
}

function player(name, kind, x, z) {
  return character({
    title: 'Donner les commandes à ' + name,
    why: 'Un seul personnage reçoit les commandes du joueur. Les blocs de la catégorie Joueur utiliseront ce choix.',
    actions: [
      'Sélectionne ' + name + ' dans Objets. Dans Propriétés, clique sur Joueur.',
      'Clique sur Définir comme joueur.',
      'Dans Propriétés, vérifie que Gravité est cochée. Garde Solide coché.',
    ],
    test: 'Repère la manette à côté du nom de ' + name + '. Tu vas maintenant programmer ses commandes dans Scratch.',
    hint:
      'Si la manette est sur un autre objet, sélectionne ' +
      name +
      ' et recommence. La gravité le ramènera au sol après un saut.',
    check: (p) => {
      const o = at(p, kind, x, z);
      return !!(o?.player && o.gravity && o.solid && grounded(p, o));
    },
    missing: 'Place ' + name + ' au sol à son départ. Choisis Joueur puis Définir comme joueur et coche Gravité et Solide.',
  });
}

const pilot = (p) => at(p, 'robot', -8, 0);
const nova = (p) => at(p, 'glb', 0, 7);
const rival = (p, side) => at(p, 'robot', side * 3, -6);

export function blankBuild() {
  return [
    dimensions(
      23,
      13,
      'Ton robot partira à gauche, sautera une caisse et montera vers un damier. Prévois une carte plus longue que large.',
    ),
    terrain({
      title: 'Tracer la piste',
      marks: [
        [-9, 0],
        [8, 0],
      ],
      why: 'Une bande de trois cases laisse une marge de chaque côté du robot.',
      actions: [
        'Dans Terrain, choisis Asphalte puis Ligne. Prends le pinceau carré de taille 3.',
        'Au milieu, sur Z 0, glisse du repère 1 au repère 2, de X −9 à X 8.',
      ],
      test: 'Relâche la souris. Une bande sombre doit traverser la carte de gauche à droite.',
      hint: 'Avant de tracer, survole les deux extrémités pour lire leurs coordonnées. En cas de décalage, clique sur Annuler.',
      check: (p) => area(p, -9, -1, 9, 1, (t) => t.material === 'asphalt' || t.material === 'finish'),
      missing: 'Trace une ligne d’Asphalte de X −9 à X 8 sur Z 0, avec le pinceau carré de taille 3.',
    }),
    terrain({
      title: 'Élever la zone d’arrivée',
      marks: [[7, 0]],
      why: 'L’arrivée sera deux unités plus haut que le départ. Prépare une surface plane pour y poser le damier.',
      actions: [
        'Dans Terrain, choisis Niveler, le pinceau carré de taille 5 et la hauteur 2.',
        'Clique une fois sur la piste à X 7 et Z 0.',
      ],
      test: 'Survole la case X 8, Z 0. Elle doit afficher Y 2. À gauche, le départ est toujours à Y 0.',
      hint: 'Y mesure la hauteur du sol. Si le départ est aussi à Y 2, annule et clique une seule fois à droite.',
      check: (p) => area(p, 6, -2, 9, 2, (t) => t.height === 2) && tile(p, -8, 0)?.height === 0,
      missing: 'Avec Niveler à hauteur 2 et taille 5, clique à X 7, Z 0. Laisse le départ à hauteur 0.',
    }),
    terrain({
      title: 'Relier les deux niveaux',
      marks: [
        [0, 0],
        [5, 0],
      ],
      why: 'Le robot se cognerait au bord du plateau. Une rampe répartit la montée sur plusieurs cases.',
      actions: [
        'Choisis Rampe et le pinceau carré de taille 3.',
        'Sur Z 0, glisse de X 0 à X 5, la première case haute. Relâche quand l’aperçu indique 0 → 2.',
      ],
      test: 'En vue Face, suis la piste des yeux. Le sol monte sans marche jusqu’au plateau. Reviens en vue Dessus.',
      hint: 'La rampe reprend la hauteur des deux cases visées. Si l’arrivée reste à 0, annule et termine ton geste sur le plateau.',
      check: (p) =>
        area(
          p,
          0,
          -1,
          5,
          1,
          (t, x, z) => !!t.corners && t.height > tile(p, x - 1, z)?.height && t.height < tile(p, x + 1, z)?.height,
        ),
      missing: 'Relie X 0 à X 5 sur Z 0 avec Rampe, pinceau carré de taille 3. Pars du bas de la piste.',
    }),
    terrain({
      title: 'Dessiner la ligne d’arrivée',
      marks: [
        [8, -1],
        [8, 1],
      ],
      why: 'Le programme pourra reconnaître le matériau sous le robot. Toute la largeur de la route doit déclencher la victoire.',
      actions: [
        'Dans Terrain, choisis Damier, puis Ligne et taille 1.',
        'À X 8, glisse de Z −1 à Z 1 pour couper la piste en travers.',
      ],
      test: 'Survole les trois cases de la ligne. Chacune doit indiquer Damier et Y 2.',
      hint: 'Avec une taille de 1, la ligne ne déborde pas sur les cases voisines. Un clic seul ne peint que le centre.',
      check: (p) => area(p, 8, -1, 8, 1, (t) => t.material === 'finish' && t.height === 2),
      missing: 'Trace trois cases de Damier à X 8, de Z −1 à Z 1 sur le plateau.',
    }),
    terrain({
      title: 'Border la ligne droite',
      marks: [
        [-8, -2],
        [-2, -2],
        [-8, 2],
        [-2, 2],
      ],
      why: 'Deux bandes rouges et blanches marquent la largeur de la piste là où le robot prendra son élan.',
      actions: ['Choisis Vibreur, Ligne et taille 1.', 'À Z −2, glisse de X −8 à X −2. Recommence à Z 2.'],
      test: 'Les deux bandes encadrent la route. Vérifie que les trois rangées d’Asphalte restent libres entre elles.',
      hint: 'Garde la même valeur de Z pendant chaque tracé. En vue Dessus, les deux lignes doivent être horizontales.',
      check: (p) => both((s) => area(p, -8, s * 2, -2, s * 2, (t) => t.material === 'stripe')),
      missing: 'Trace les deux Vibreurs de X −8 à X −2, l’un à Z −2 et l’autre à Z 2.',
    }),
    terrain({
      title: 'Peindre un bassin',
      marks: [
        [0, 2],
        [4, 4],
      ],
      why: 'Un bassin au pied de la rampe aide à repérer le dénivelé. Sa couleur sert de repère quand on regarde la piste de loin.',
      actions: ['Choisis Eau puis Rectangle.', 'Sous la rampe, glisse de X 0, Z 2 jusqu’à X 4, Z 4.'],
      test: 'L’aperçu affiche 5 × 3. Après avoir relâché, vérifie que l’eau reste à côté de la piste.',
      hint: 'Le rectangle remplit toute la zone entre deux coins. L’eau reste traversable tant que tu ne lui donnes aucun effet en Scratch.',
      check: (p) => area(p, 0, 2, 4, 4, (t) => t.material === 'water'),
      missing: 'Avec Eau et Rectangle, relie le coin X 0, Z 2 au coin X 4, Z 4.',
    }),
    objects({
      title: 'Signaler le sommet',
      marks: [[8, -2]],
      why: 'Vu de face, le damier est mince. Un drapeau placé sur son bord montre la destination du robot.',
      actions: [
        'Dans Carte, ouvre l’onglet Objets. Choisis Drapeau.',
        'Clique à X 8 et Z −2, juste au-dessus du damier en vue Dessus.',
      ],
      test: 'En vue Face, vérifie que le mât repose sur le plateau, à la hauteur du damier. Reviens en vue Dessus.',
      hint: 'Avec Objets, le modèle se pose sur le sol de la case choisie. Si tu le poses au pied du plateau, annule et recommence.',
      check: (p) => grounded(p, at(p, 'flag', 8, -2)),
      missing: 'Pose un Drapeau à X 8, Z −2 sur le bord du plateau.',
    }),
    objects({
      title: 'Bloquer la route',
      marks: [[-3, 0]],
      why: 'Une caisse au milieu de l’asphalte oblige à contourner l’obstacle ou à sauter.',
      actions: ['Dans Objets, choisis Caisse.', 'Sur l’Asphalte, clique à X −3, Z 0. Laisse une case libre de chaque côté.'],
      test: 'La caisse doit se trouver sur la partie plate, avant le début de la montée.',
      hint: 'La caisse est solide. Pour que le robot puisse s’en approcher, garde de la place à gauche.',
      check: (p) => grounded(p, at(p, 'crate', -3, 0)),
      missing: 'Dans Objets, pose une Caisse sur la piste à X −3, Z 0.',
    }),
    objects({
      title: 'Baliser le trajet avec trois pièces',
      marks: [
        [-6, 0],
        [2, 0],
        [6, 0],
      ],
      why: 'La première pièce indique quand préparer le saut. Les deux autres tracent la suite du chemin vers le sommet.',
      actions: [
        'Dans Objets, choisis Pièce. Reste sur la ligne Z 0.',
        'Clique à X −6 avant la caisse, à X 2 sur la rampe puis à X 6 sur le plateau.',
      ],
      test: 'En vue Face, les pièces doivent être à trois hauteurs différentes. Reviens en vue Dessus.',
      hint: 'Un seul clic suffit par pièce. Il faudra programmer leur ramassage pour les faire disparaître.',
      check: (p) => [-6, 2, 6].every((x) => grounded(p, at(p, 'coin', x, 0))),
      missing: 'Place une Pièce à chacune des trois positions X −6, X 2 et X 6, toujours sur Z 0.',
    }),
    objects({
      title: 'Former une porte de départ',
      marks: [
        [-9, -2],
        [-9, 2],
      ],
      why: 'Deux lampadaires espacés de quatre cases indiquent où placer le robot sans lui barrer le passage.',
      actions: [
        'Dans Objets, sélectionne Lampadaire.',
        'Juste à gauche des deux Vibreurs, clique à X −9, Z −2 puis à X −9, Z 2.',
      ],
      test: 'En vue Dessus, la première pièce se trouve trois cases à droite de cette porte.',
      hint: 'Garde la même valeur de X pour les deux pieds. Seul le signe de Z change.',
      check: (p) => [-9, -8].some((x) => both((s) => grounded(p, at(p, 'lamp', x, 2 * s)))),
      missing: 'Pose deux Lampadaires à X −9, l’un à Z −2 et l’autre à Z 2.',
    }),
    objects({
      title: 'Placer le robot au départ',
      marks: [[-8, 0]],
      why: 'Le personnage repartira de cette position à chaque partie. Il doit avoir les deux pieds sur l’asphalte.',
      actions: [
        'Dans Objets, choisis Robot. Clique une case à droite de la porte, à X −8, Z 0.',
        'Clique sur Terminer la carte. Sélectionne le robot dans la liste Objets.',
      ],
      test: 'Dans Propriétés, lis Position. Le robot doit être à X −8, Y 0 et Z 0.',
      hint: 'Pour corriger la position après avoir quitté la carte, saisis les coordonnées dans Propriétés et valide avec Entrée.',
      check: (p) => grounded(p, pilot(p)),
      missing: 'Place le Robot à droite de la porte, à X −8, Y 0 et Z 0.',
    }),
    objects({
      title: 'Adapter la hauteur de la caisse',
      why: 'Une caisse plus basse laisse une marge pendant le saut. Elle doit encore arrêter le robot quand il marche.',
      actions: [
        'Dans la liste Objets, clique sur la caisse.',
        'Dans Propriétés, saisis 80 dans Taille, valide avec Entrée et garde Solide coché.',
      ],
      test: 'La caisse doit être plus basse que le robot. Le bas de la caisse reste posé sur la route.',
      hint: '80 % réduit les trois dimensions. Décoche Solide seulement si tu veux qu’on puisse traverser la caisse.',
      check: (p) => {
        const crate = at(p, 'crate', -3, 0);
        return crate?.scale === 0.8 && crate.solid;
      },
      missing: 'Sélectionne la Caisse, règle Taille sur 80 % et coche Solide.',
    }),
    character({
      title: 'Tourner le robot vers la montée',
      why: 'Pour regarder le damier, le robot doit pivoter sur place autour de l’axe vertical Y.',
      actions: [
        'Sélectionne le robot dans Objets. Repère la ligne Rotation de Propriétés.',
        'Dans Y, saisis 90 et valide avec Entrée. Garde X et Z à 0.',
      ],
      test: 'En vue Dessus, le robot regarde la première pièce, vers la droite.',
      hint: 'Rotation Y fait tourner le personnage. Position Y le soulève au-dessus de la route.',
      check: (p) => {
        const o = pilot(p);
        return !!o && (o.yaw + 360) % 360 === 90 && !o.pitch && !o.roll;
      },
      missing: 'Sur le Robot, règle Rotation sur X 0, Y 90 et Z 0.',
    }),
    character({
      title: 'Préparer le pilote',
      why: 'Un nom court permettra de retrouver le robot dans Scratch. Agrandis-le un peu pour mieux voir ses mouvements depuis la vue Face.',
      actions: ['Dans Propriétés, remplace le nom du robot par Pilote.', 'Saisis 110 dans Taille et valide avec Entrée.'],
      test: 'Le nom Pilote apparaît dans Objets. Vérifie que ses pieds restent sur l’asphalte.',
      hint: '110 % agrandit le robot d’un dixième. La hauteur de son saut sera réglée plus tard dans Scratch.',
      check: (p) => pilot(p)?.name === 'Pilote' && pilot(p).scale === 1.1,
      missing: 'Nomme le robot Pilote et règle sa Taille sur 110 %.',
    }),
    player('Pilote', 'robot', -8, 0),
  ];
}

export function paintBuild() {
  const edges = [
    [-9, -4],
    [-9, 4],
    [9, -4],
    [9, 4],
  ];
  const barrels = [
    [-6, -6],
    [6, -6],
    [-6, 6],
    [6, 6],
  ];
  const cubes = [
    [-6, 0],
    [6, 0],
  ];
  return [
    dimensions(
      25,
      25,
      'Nova va affronter deux robots qui peignent le sol. Une arène carrée donne autant de place pour courir dans chaque direction.',
    ),
    terrain({
      title: 'Préparer le tour de piste',
      why: 'Le pourtour sombre aidera à repérer les limites de l’arène. La partie claire du centre viendra ensuite.',
      actions: [
        'Dans Carte, onglet Terrain, choisis Asphalte puis Remplir.',
        'Clique sur une case d’herbe pour recouvrir le sol.',
      ],
      test: 'Les quatre coins doivent être sombres. Survole chacun d’eux pour lire Asphalte.',
      hint: 'Remplir s’étend aux cases voisines de même matériau et de même hauteur. Utilise-le avant de sculpter le sol.',
      check: (p) =>
        area(p, -12, -12, 12, 12, (t, x, z) => Math.max(Math.abs(x), Math.abs(z)) <= 9 || t.material === 'asphalt'),
      missing: 'Avec Asphalte et Remplir, couvre toute la carte. Les trois cases du bord doivent rester sombres.',
    }),
    terrain({
      title: 'Dessiner la zone de jeu',
      marks: [
        [-9, -9],
        [9, 9],
      ],
      why: 'Sur le béton clair, on distinguera les taches bleues et roses. Garde trois cases d’asphalte sur chaque bord.',
      actions: [
        'Dans Terrain, sélectionne Béton puis Rectangle.',
        'Pars de X −9, Z −9 et glisse jusqu’à X 9, Z 9. Relâche quand l’aperçu indique 19 × 19.',
      ],
      test: 'Le carré clair est centré. Les quatre bandes sombres ont la même largeur.',
      hint: 'Le compteur inclut les cases des deux coins. Si tu as recouvert tout le terrain, annule et choisis Rectangle.',
      check: (p) =>
        area(
          p,
          -9,
          -9,
          9,
          9,
          (t, x, z) =>
            t.material === 'concrete' ||
            (t.material === 'path' && Math.hypot(x, z) < 3.5) ||
            (t.material === 'stripe' && Math.abs(x) === 9 && Math.abs(z) <= 4),
        ),
      missing: 'Trace un rectangle de Béton de X −9, Z −9 à X 9, Z 9.',
    }),
    terrain({
      title: 'Marquer le centre',
      marks: [[0, 0]],
      why: 'Pendant la partie, la caméra va tourner avec Nova. Un disque de pavés permettra de retrouver le centre.',
      actions: [
        'Dans Terrain, choisis Pavés puis Peindre.',
        'Prends le pinceau rond de taille 7. Clique une fois à X 0, Z 0.',
      ],
      test: 'Compte sept cases de pavés sur le diamètre. Les coins du carré qui entoure le disque doivent rester clairs.',
      hint: 'La forme ronde enlève les coins du pinceau. Si tu vois un carré, annule et choisis le cercle.',
      check: (p) => area(p, -3, -3, 3, 3, (t, x, z) => (t.material === 'path') === Math.hypot(x, z) <= 3.25),
      missing: 'Peins des Pavés au centre X 0, Z 0 avec le pinceau rond de taille 7.',
    }),
    terrain({
      title: 'Surélever le disque',
      marks: [[0, 0]],
      why: 'Une marche de 0,5 unité reste franchissable en courant. Avec une marche plus haute, il faudrait sauter.',
      actions: [
        'Choisis Monter et garde le pinceau rond de taille 7.',
        'Clique une seule fois à X 0, Z 0, au milieu des pavés.',
      ],
      test: 'Sur les pavés, le survol indique Y 0,5. Juste à côté, le béton est à Y 0.',
      hint: 'Si tu lis Y 1, clique une fois avec Baisser au même endroit et avec le même pinceau.',
      check: (p) =>
        area(p, -4, -4, 4, 4, (t) => t.height === (t.material === 'path' ? 0.5 : 0)) && tile(p, 0, 0)?.height === 0.5,
      missing: 'Monte les pavés à 0,5 avec le pinceau rond de taille 7. Laisse le béton au niveau 0.',
    }),
    terrain({
      title: 'Baliser les passages latéraux',
      marks: edges,
      why: 'Deux lignes signalent les passages entre les obstacles et le bord sombre. Tu pourras y passer pour éviter les robots.',
      actions: [
        'Choisis Vibreur puis Ligne et taille 1.',
        'À X −9, glisse de Z −4 à Z 4. Trace la deuxième ligne à X 9 entre les mêmes valeurs de Z.',
      ],
      test: 'Les deux lignes rouges et blanches se font face sur les bords gauche et droit du béton.',
      hint: 'En vue Dessus, garde la même valeur de X du début à la fin de chaque ligne verticale.',
      check: (p) => both((s) => area(p, 9 * s, -4, 9 * s, 4, (t) => t.material === 'stripe')),
      missing: 'Trace deux Vibreurs de Z −4 à Z 4, l’un à X −9 et l’autre à X 9.',
    }),
    objects({
      title: 'Séparer les couloirs',
      marks: cubes,
      why: 'De chaque côté du disque, un cube va obliger les joueurs à choisir entre deux chemins.',
      actions: ['Dans Carte, passe à l’onglet Objets. Choisis Cube.', 'Sur Z 0, clique à X −6 puis à X 6.'],
      test: 'Chaque cube est à mi-chemin entre le bord des pavés et une ligne rouge et blanche.',
      hint: 'Si le cube touche les pavés, vérifie X. La valeur de Z doit rester à 0.',
      check: (p) => cubes.every(([x, z]) => grounded(p, at(p, 'cube', x, z))),
      missing: 'Place deux Cubes sur Z 0, à X −6 et X 6.',
    }),
    objects({
      title: 'Créer quatre virages',
      marks: barrels,
      why: 'Les robots devront changer de direction en rencontrant les tonneaux. Laisse un passage libre au centre.',
      actions: [
        'Choisis Tonneau. Sur la rangée Z −6, clique à X −6 et à X 6.',
        'Recommence à Z 6, en gardant les mêmes valeurs de X.',
      ],
      test: 'Tu vois deux rangées de deux tonneaux. Les deux cubes sont alignés entre eux sur les côtés.',
      hint: 'Un tonneau doit tenir dans chaque coin du carré formé par X −6, X 6, Z −6 et Z 6.',
      check: (p) => barrels.every(([x, z]) => grounded(p, at(p, 'barrel', x, z))),
      missing: 'Place un Tonneau à chaque combinaison de X −6 ou 6 et Z −6 ou 6.',
    }),
    objects({
      title: 'Repérer le camp de Nova',
      marks: [
        [-3, 9],
        [3, 9],
      ],
      why: 'Quand tu traverseras la carte, les drapeaux te permettront de retrouver ton camp.',
      actions: ['Dans Objets, choisis Drapeau.', 'Sur la dernière rangée claire en bas, à Z 9, clique à X −3 et à X 3.'],
      test: 'Les deux drapeaux sont sur le béton, du même côté du disque central.',
      hint: 'En vue Dessus, les valeurs positives de Z se trouvent en bas. Le camp adverse sera en haut.',
      check: (p) => both((s) => grounded(p, at(p, 'flag', s * 3, 9))),
      missing: 'Pose les deux Drapeaux à Z 9, aux positions X −3 et X 3.',
    }),
    objects({
      title: 'Répartir les deux adversaires',
      marks: [
        [-3, -6],
        [3, -6],
      ],
      why: 'En partant de deux points différents, les robots peuvent gagner du terrain chacun de leur côté.',
      actions: [
        'Dans Objets, sélectionne Robot. Repère les deux tonneaux du haut sur Z −6.',
        'Entre ces tonneaux, clique à X −3 et à X 3, toujours sur Z −6.',
      ],
      test: 'Chaque robot est à trois cases du tonneau le plus proche. La voie du milieu est libre.',
      hint: 'Si un robot apparaît à côté des drapeaux, vérifie le signe de Z. Les adversaires partent à Z −6.',
      check: (p) => both((s) => grounded(p, rival(p, s))),
      missing: 'Place deux Robots à Z −6. Celui de gauche commence à X −3 et celui de droite à X 3.',
    }),
    objects({
      title: 'Amener Nova sur le terrain',
      marks: [[0, 7]],
      why: 'Le modèle de Nova contient les mouvements de marche, de course et de saut que tu programmeras ensuite.',
      actions: [
        'Dans Objets, choisis Nova GLB. Clique à X 0 et Z 7, deux cases devant les drapeaux.',
        'Clique sur Terminer la carte. Sélectionne Nova dans la liste Objets.',
      ],
      test: 'Dans Propriétés, vérifie la position X 0, Y 0, Z 7. Les deux robots sont de l’autre côté du disque.',
      hint: 'Le modèle GLB possède un menu Animations. Un robot ordinaire ne contient pas les mouvements de Nova.',
      check: (p) => {
        const o = nova(p);
        return grounded(p, o) && Object.values(suggestClips(o.clips)).every(Boolean);
      },
      missing: 'Dans Carte puis Objets, place Nova GLB à X 0, Z 7, sur le béton.',
    }),
    objects({
      title: 'Régler les obstacles',
      why: 'Les cubes doivent bloquer un passage au sol tout en restant assez bas pour être franchis en sautant.',
      actions: [
        'Dans la liste Objets, sélectionne un cube. Dans Propriétés, règle Taille sur 125 % et coche Solide.',
        'Fais la même chose pour le deuxième cube.',
      ],
      test: 'Les deux cubes ont la même hauteur. Il reste de la place pour courir de chaque côté.',
      hint: 'Solide empêche les autres personnages de traverser le cube. Le saut de 1,8 unité dépassera sa hauteur de 1,5.',
      check: (p) =>
        cubes.every(([x, z]) => {
          const cube = at(p, 'cube', x, z);
          return cube?.scale === 1.25 && cube.solid;
        }),
      missing: 'Dans Propriétés, mets les deux Cubes à 125 % et coche Solide sur chacun.',
    }),
    character({
      title: 'Distinguer Pixel et Flash',
      why: 'Les deux adversaires auront chacun leur programme. Leurs noms éviteront de modifier le mauvais robot.',
      actions: [
        'Sélectionne le robot à X −3. Dans Propriétés, saisis Pixel dans Nom et valide avec Entrée.',
        'Sélectionne le robot à X 3 et nomme-le Flash.',
      ],
      test: 'Clique sur Pixel puis sur Flash dans Objets. La valeur de Position X passe de −3 à 3.',
      hint: 'Si tu as inversé les noms, regarde la ligne Position de chaque robot pour les corriger.',
      check: (p) => rival(p, -1)?.name === 'Pixel' && rival(p, 1)?.name === 'Flash',
      missing: 'Nomme Pixel le robot à X −3 et Flash le robot à X 3.',
    }),
    character({
      title: 'Regarder les adversaires',
      why: 'La caméra se placera derrière Nova. Il faut donc orienter Nova vers les robots dès le départ.',
      actions: [
        'Dans Objets, sélectionne Nova. Dans Propriétés, repère la ligne Rotation.',
        'Saisis 180 dans Y. Garde X et Z à 0.',
      ],
      test: 'Nova tourne d’un demi-tour. Les drapeaux sont maintenant dans son dos.',
      hint: 'Si Nova bascule, remets les rotations X et Z à 0. Seule la rotation Y doit changer.',
      check: (p) => {
        const o = nova(p);
        return !!o && Math.abs(o.yaw) === 180 && !o.roll && !o.pitch;
      },
      missing: 'Pour Nova, règle Rotation sur X 0, Y 180 et Z 0.',
    }),
    character({
      title: 'Ajuster la taille de Nova',
      why: 'Un personnage plus petit peut se faufiler entre les obstacles. Sa zone de collision rétrécit aussi.',
      actions: [
        'Dans Propriétés de Nova, mets Taille à 90 % et valide avec Entrée.',
        'Vérifie que Solide est coché et que Position Y reste à 0.',
      ],
      test: 'Nova a les pieds au sol. Sa tête dépasse encore le haut des deux cubes.',
      hint: 'Le pourcentage agit sur tout le modèle. À 90 %, Nova conserve neuf dixièmes de sa taille de départ.',
      check: (p) => nova(p)?.scale === 0.9 && nova(p).solid && grounded(p, nova(p)),
      missing: 'Règle la Taille de Nova sur 90 %, garde Solide coché et replace ses pieds au sol.',
    }),
    player('Nova', 'glb', 0, 7),
  ];
}
