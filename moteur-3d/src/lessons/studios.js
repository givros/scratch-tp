import { KINDS } from '../catalog.js';
import { MATERIALS, tileAt, supportHeight } from '../terrain.js';
import { suggestClips } from '../player.js';
import { driveLessons } from './workshop.js';

// A script workshop keeps a reference to the requested model in the library.
// Nothing is placed or scripted until the learner does it.
const profiles = {
  's-player': {
    kind: 'glb',
    builtin: 'Nova',
    floor: 'path',
    pad: 'wood',
    depth: 25,
    aim: 'Explore un sentier à la troisième personne. Laisse un passage libre devant la caméra.',
    strip: 'Le chemin de pavés guidera le personnage vers un coffre.',
    crossing: 'Une passerelle en bois reliera les deux bords du sentier.',
    props: [
      [
        'chest',
        0,
        -9,
        'Montrer la destination',
        'Depuis le départ, le coffre doit se voir au bout des pavés.',
        'En vue Dessus, le coffre est aligné avec le milieu du damier. Il reste quatre cases de chemin à sa gauche et quatre à sa droite.',
      ],
      [
        'tree',
        -6,
        -7,
        'Donner un repère de hauteur',
        'Compare le sapin au coffre. Le sommet doit dépasser le couvercle.',
        'Passe en vue Isométrique. Le sapin doit dépasser le coffre, sans le cacher quand on regarde depuis le damier.',
      ],
      [
        'lamp',
        5,
        -3,
        'Signaler le carrefour',
        'Un lampadaire signale le passage sur la passerelle. Laisse le centre dégagé.',
        'En vue Dessus, le pied du lampadaire se trouve à droite du sentier. La jonction du bois et des pavés reste dégagée.',
      ],
      [
        'crate',
        -2,
        1,
        'Préparer le saut',
        'La caisse coupe une partie du passage. Essaie plus tard de sauter dessus, puis de la contourner.',
        'Repère le trajet entre le damier et le coffre. Tu dois pouvoir longer la caisse par la droite.',
      ],
      [
        'coin',
        2,
        0,
        'Proposer un détour',
        'Place une pièce du côté opposé à la caisse pour indiquer le passage au sol.',
        'Compare les deux passages. Pour ramasser la pièce, il faudra passer à droite de la caisse.',
      ],
      [
        'bush',
        -6,
        5,
        'Encadrer le départ',
        'Le buisson reste en bordure pour ne pas masquer le personnage à la caméra.',
        'Regarde depuis le départ. Le buisson doit rester à gauche, sans cacher la caisse.',
      ],
    ],
  },
  's-drive': {
    kind: 'robot',
    floor: 'dirt',
    pad: 'wood',
    depth: 25,
    aim: 'Construis un slalom. Pour rejoindre le drapeau, il faudra alterner les flèches du clavier.',
    strip: 'La terre indique où circuler. Le slalom se fera entre les deux bords du chemin.',
    crossing: 'Une bande de bois coupe le parcours et marque la sortie du slalom.',
    props: [
      [
        'flag',
        0,
        -9,
        'Signaler l’arrivée',
        'Le drapeau montre dans quelle direction partir.',
        'En partant du milieu du damier, suis le chemin du doigt. Le drapeau est dans le prolongement de la ligne droite.',
      ],
      [
        'barrel',
        -2,
        4,
        'Fermer le côté gauche',
        'Laisse la moitié droite libre pour le premier virage.',
        'Depuis le damier, quel côté choisir pour éviter le tonneau ? L’espace le plus large doit être à droite.',
      ],
      [
        'crate',
        2,
        0,
        'Inverser le virage',
        'La caisse oblige à revenir du côté gauche après le tonneau.',
        'Imagine le trajet de la caméra au-dessus de la piste. Après avoir évité le tonneau par la droite, il faut revenir vers la gauche.',
      ],
      [
        'rock',
        -2,
        -4,
        'Former le dernier virage',
        'Le rocher renvoie le joueur vers la droite en sortie de slalom.',
        'En vue Dessus, suis les trois obstacles dans l’ordre du départ. Le rocher est du même côté que le tonneau.',
      ],
      [
        'coin',
        2,
        4,
        'Indiquer le bon côté',
        'La pièce attire le regard du côté libre, à droite du tonneau.',
        'La pièce et le tonneau sont côte à côte sur la même rangée. Le joueur peut rejoindre la pièce sans sauter.',
      ],
      [
        'lamp',
        5,
        -6,
        'Baliser la sortie',
        'Le lampadaire doit rester en dehors du dernier virage.',
        'Vérifie que la sortie du dernier virage reste libre entre le rocher et le lampadaire.',
      ],
    ],
  },
  's-kart': {
    kind: 'kart',
    floor: 'asphalt',
    pad: 'stripe',
    depth: 45,
    aim: 'Aménage une piste d’essai pour accélérer, déraper et tester le turbo sans sortir de la route.',
    strip: 'Le kart a besoin d’une longue ligne droite pour prendre de la vitesse.',
    crossing: 'Les vibreurs annoncent la zone de freinage. Leur couleur tranche avec le bitume.',
    props: [
      [
        'gate',
        0,
        -15,
        'Construire une arrivée',
        'Le portique enjambe toute la piste. Centre-le sur l’asphalte.',
        'Passe en vue Isométrique. Le milieu du portique doit surplomber le milieu de la piste.',
      ],
      [
        'skyRail',
        -6,
        6,
        'Border la ligne droite',
        'La glissière indique où finit le couloir de conduite.',
        'En vue Dessus, la glissière longe le côté gauche. Elle ne coupe pas la trajectoire du kart.',
      ],
      [
        'skyRail',
        6,
        6,
        'Fermer le deuxième côté',
        'Vue de dessus, la piste doit passer entre les deux glissières.',
        'Compare la distance de chaque glissière au bord de l’asphalte. Elle doit être identique des deux côtés.',
      ],
      [
        'barrel',
        -5,
        -3,
        'Matérialiser un virage',
        'Le tonneau sert de point de corde pour essayer un dérapage.',
        'Suis le bord gauche depuis le damier. Tu dois rencontrer la glissière avant le tonneau.',
      ],
      [
        'flag',
        5,
        -8,
        'Identifier le freinage',
        'Le drapeau aide à retrouver la même distance de freinage à chaque essai.',
        'Depuis le départ, repère le tonneau à gauche, le drapeau à droite, puis le portique au fond.',
      ],
      [
        'lamp',
        -6,
        -14,
        'Distinguer la ligne d’arrivée',
        'Place la lumière à côté du portique en laissant la chaussée libre.',
        'Vérifie qu’on distingue le lampadaire du pied gauche du portique en vue Isométrique.',
      ],
    ],
  },
  's-run': {
    kind: 'robot',
    floor: 'asphalt',
    pad: 'concrete',
    depth: 41,
    aim: 'Prépare trois voies parallèles. La course ira vers le haut de la carte, dans le sens des Z décroissants.',
    strip: 'Trois voies de trois cases occupent une bande de neuf cases de large.',
    crossing: 'Une bande de béton aide à estimer la distance parcourue pendant la course.',
    props: [
      [
        'flag',
        5,
        -14,
        'Repérer la fin de piste',
        'Le drapeau se voit de loin, en dehors des trois voies.',
        'En vue Dessus, vérifie que le drapeau est juste à droite de la dernière voie, hors de l’asphalte.',
      ],
      [
        'laneMark',
        -1,
        4,
        'Séparer deux voies',
        'La première balise indique où quitter le couloir central.',
        'Survole la piste juste à droite de la balise. Tu dois lire X 0, au milieu du couloir central.',
      ],
      [
        'laneMark',
        1,
        4,
        'Encadrer la voie centrale',
        'Les deux balises doivent laisser le centre de la piste libre.',
        'Survole les deux balises. Elles sont sur la même rangée et encadrent la case X 0.',
      ],
      [
        'hurdle',
        -3,
        -1,
        'Préparer un saut',
        'Une barrière dans la voie gauche donne une raison de sauter.',
        'En suivant la voie centrale depuis le damier, tu dois pouvoir passer à droite de la barrière.',
      ],
      [
        'coin',
        3,
        -1,
        'Suggérer un autre chemin',
        'La pièce marque la voie de droite. Pour le moment, elle sert de repère et ne donne aucun point.',
        'Au niveau de la barrière, compte les possibilités. À gauche on saute, au centre on continue, à droite on vise la pièce.',
      ],
      [
        'skyTower',
        -7,
        -11,
        'Donner une échelle à la course',
        'La tour passe dans le champ de la caméra quand le personnage avance.',
        'Passe en vue Isométrique. La tour dépasse la piste, mais sa base reste entièrement à gauche de l’asphalte.',
      ],
    ],
  },
  's-paint': {
    kind: 'robot',
    floor: 'concrete',
    pad: 'path',
    depth: 25,
    aim: 'Crée un terrain de peinture. Il te faudra une surface dégagée et des repères pour mesurer la portée.',
    strip: 'Le gris du béton permet de voir où commence et où finit la peinture.',
    crossing: 'Une bande de pavés aide à comparer les traces de chaque côté du terrain.',
    props: [
      [
        'flag',
        0,
        -9,
        'Marquer le camp opposé',
        'Le drapeau donne une cible au fond de la zone à peindre.',
        'Le milieu du damier et le drapeau partagent la même coordonnée X. La ligne qui les relie traverse les pavés.',
      ],
      [
        'cube',
        -3,
        3,
        'Poser une première borne',
        'Le cube délimite le côté gauche du terrain.',
        'Survole le béton à gauche du cube. Tu dois retrouver une case de béton avant le bord du terrain.',
      ],
      [
        'cube',
        3,
        3,
        'Créer une porte',
        'Laisse assez de place pour courir entre les deux cubes.',
        'En vue Dessus, compte cinq cases libres entre les deux cubes. Le milieu de la porte est à X 0.',
      ],
      [
        'barrel',
        -4,
        -3,
        'Préparer un contournement',
        'Le tonneau oblige à changer de direction pour peindre au-delà.',
        'Depuis la porte, suis du doigt le côté gauche de l’arène. Le tonneau doit s’interposer avant le drapeau.',
      ],
      [
        'crate',
        4,
        -4,
        'Diviser le fond du terrain',
        'La caisse laisse un passage vers le drapeau.',
        'Compare la caisse et le tonneau. Ils se trouvent de part et d’autre du passage vers le drapeau.',
      ],
      [
        'lamp',
        6,
        1,
        'Indiquer la portée',
        'Plus tard, essaie de peindre au pied du lampadaire depuis le centre.',
        'Survole le sol sous le lampadaire. Sa position X vaut 6, soit six cases depuis le milieu du terrain.',
      ],
    ],
  },
  's-spin': {
    kind: 'crate',
    floor: 'path',
    pad: 'wood',
    depth: 25,
    aim: 'Aménage une exposition en plein air. Un visiteur pourra faire le tour d’un objet en rotation.',
    strip: 'L’allée mène le visiteur sur le côté de l’objet pour observer sa rotation.',
    crossing: 'Le plancher marque la zone où le visiteur peut se déplacer autour de la pièce.',
    props: [
      [
        'subject',
        0,
        -4,
        'Choisir la pièce à exposer',
        'Au milieu du plancher, la pièce pourra pivoter sans heurter le décor.',
        'Vue du haut, la pièce exposée se trouve au croisement des pavés et du bois. Tu dois pouvoir en faire le tour.',
      ],
      [
        'lamp',
        -5,
        -4,
        'Fixer un repère immobile',
        'Le lampadaire donne un point fixe pour compter les tours.',
        'En vue Dessus, survole le pied du lampadaire et le centre de la pièce. Les deux valeurs de Z sont les mêmes.',
      ],
      [
        'flag',
        5,
        -4,
        'Matérialiser le côté droit',
        'Le drapeau montre la direction opposée au lampadaire.',
        'Compare la distance de la pièce au drapeau et au lampadaire. Les deux repères sont à cinq cases du centre.',
      ],
      [
        'tree',
        -5,
        -9,
        'Dessiner le fond de scène',
        'Le sapin se place derrière la pièce pour laisser sa silhouette visible.',
        'Depuis le damier, le sapin doit se trouver derrière le lampadaire, à gauche de la pièce exposée.',
      ],
      [
        'bush',
        5,
        -9,
        'Dégager la vue de côté',
        'À droite, une plante basse permet de voir l’objet depuis le talus.',
        'Passe en vue Isométrique et tourne autour de la terrasse. Du côté du buisson, la pièce exposée reste visible.',
      ],
      [
        'coin',
        2,
        1,
        'Choisir un point de vue',
        'La pièce au sol indique où arrêter le visiteur pour voir le mouvement de près.',
        'En vue Dessus, imagine le trajet entre le damier et la pièce au sol. Il faut avancer, puis se décaler sur la droite.',
      ],
    ],
  },
  's-animation': {
    kind: 'glb',
    builtin: 'Moulin',
    floor: 'dirt',
    pad: 'wood',
    depth: 25,
    aim: 'Prépare une promenade autour d’un modèle animé. Tu apprendras à lancer son animation, à la suspendre et à la reprendre.',
    strip: 'Le sentier sert de guide entre l’entrée et le modèle animé.',
    crossing: 'La terrasse en bois donne un socle au modèle et laisse de la place pour l’observer.',
    props: [
      [
        'subject',
        0,
        -4,
        'Poser le modèle animé',
        'Le modèle GLB contient déjà des mouvements. Tu choisiras quand les lire dans Scratch.',
        'En vue Isométrique, vérifie que le modèle repose sur les planches. Son animation démarrera quand tu la programmeras.',
      ],
      [
        'tree',
        -5,
        -8,
        'Installer un témoin fixe',
        'Le sapin doit rester visible à côté du modèle quand l’animation tourne.',
        'Depuis le damier, le sapin doit rester à gauche du modèle. Tu pourras ainsi voir si le décor bouge aussi.',
      ],
      [
        'rock',
        5,
        -7,
        'Fermer le fond du décor',
        'La roche marque le bord de la terrasse sans passer devant le modèle.',
        'Compare les deux bords de la terrasse. Le rocher se trouve derrière les planches, du côté opposé au sapin.',
      ],
      [
        'barrel',
        4,
        -2,
        'Repérer le bord droit',
        'Le tonneau marque la dernière rangée de planches du côté de l’entrée.',
        'Survole le sol juste devant le tonneau, vers le damier. Tu dois quitter les planches pour retrouver la terre.',
      ],
      [
        'bush',
        -5,
        0,
        'Arrondir l’entrée',
        'Le buisson laisse au visiteur un passage pour rejoindre la terrasse.',
        'Regarde le trajet depuis le damier. Le buisson se trouve à gauche du sentier, avant la terrasse.',
      ],
      [
        'flag',
        2,
        2,
        'Choisir un poste d’observation',
        'Arrête ton visiteur au drapeau pour comparer la pause et la lecture.',
        'En vue Isométrique, repère le drapeau puis le modèle. Rien ne doit couper la vue entre ces deux points.',
      ],
    ],
  },
};

function subjectInfo(project) {
  const { id, kind, assetId } = project.tutorial;
  const profile = profiles[id];
  const model = project.assets?.find((a) => a.id === assetId);
  const target = kind ?? profile.kind;
  const baseName = model?.name ?? profile.builtin ?? KINDS[target].label;
  const display = target === 'glb' && !/\bGLB$/i.test(baseName) ? baseName + ' GLB' : baseName;
  const exhibit = ['s-spin', 's-animation'].includes(id) || !['robot', 'glb', 'kart'].includes(target);
  const matches = (o) => {
    if (o.kind !== target || (assetId && o.assetId !== assetId)) return false;
    if (id === 's-animation') return o.clips?.some((clip) => clip.duration > 0);
    if (id === 's-player' && target === 'glb' && !assetId) {
      const clips = suggestClips(o.clips);
      return clips.walk && clips.run;
    }
    return true;
  };
  const subject = (p) => p.objects.find((o) => matches(o) && o.visible && (exhibit ? near(o, 0, -4) : o.player));
  return { profile, display, target, exhibit, matches, subject };
}
const near = (o, x, z) => Math.abs(o.x - x) < 0.6 && Math.abs(o.z - z) < 0.6;
const cell = (p, x, z) => p.map && tileAt(p.map, x, z);
const at = (x, z) => 'X ' + x + ' et Z ' + z;
// Subsequent steps can legitimately repaint part of a previous stroke.
// Check every cell and point to a specific gap when the learner asks for help.
function paintedArea(x1, z1, x2, z2, material, overlay) {
  function gap(p) {
    for (let z = z1; z <= z2; z++) {
      for (let x = x1; x <= x2; x++) {
        const actual = cell(p, x, z)?.material;
        if (actual !== material && !overlay?.(z, actual)) return at(x, z);
      }
    }
  }
  return [
    (p) => !gap(p),
    (p) =>
      'Vérifie la case ' +
      gap(p) +
      '. Choisis « ' +
      MATERIALS[material].label +
      ' » et refais le tracé. Pour corriger une seule case, utilise « Peindre » en taille 1.',
  ];
}
const card = (phase, title, why, actions, test, hint, check, missing, marks) => ({
  phase,
  actor: null,
  editOnly: true,
  stacks: [],
  title,
  why,
  actions,
  test,
  hint,
  check,
  missing,
  marks,
});

export function studioBuild(project) {
  const { profile, display, target, exhibit, matches } = subjectInfo(project);
  const { floor, pad, depth } = profile;
  const props = [...profile.props];
  if (exhibit && project.tutorial.id === 's-drive')
    props[5] = [
      'subject',
      0,
      -4,
      'Choisir le modèle à déplacer',
      'Tu vas commander cet objet avec les flèches. Le robot sur le damier te servira de repère fixe.',
      'Vérifie que le modèle repose sur le bois au niveau du dernier virage, à droite du rocher.',
    ];
  const ground = MATERIALS[floor].label,
    stripe = MATERIALS[pad].label;
  const start = (depth - 1) / 2 - 4;
  const type = exhibit ? 'robot' : target;
  const hero = exhibit ? 'Robot' : display;
  const actor = (p) => p.objects.find((o) => o.kind === type && o.visible && (exhibit || matches(o)) && near(o, 0, start));
  const end = -start - 1;
  const band = exhibit ? -4 : depth > 30 ? -9 : -5;
  const box = exhibit ? 2 : 1;
  const terrain = [
    card(
      'Terrain',
      'Délimiter le terrain',
      profile.aim,
      [
        'Ouvre « Carte » au-dessus de la scène. Dans Dimensions, choisis 25 pour X et ' +
          depth +
          ' pour Z. Clique sur « Appliquer ».',
        'Dans le menu « Isométrique », choisis « Dessus ». Survole une case pour lire ses coordonnées.',
      ],
      'Au centre, cherche X 0 et Z 0. En allant à droite, X augmente. Vers le bas, c’est Z qui augmente.',
      'Les deux dimensions sont impaires. Le centre tombe donc au milieu d’une case.',
      (p) => p.map?.width === 25 && p.map.depth === depth,
      'Dans Carte, applique une largeur de 25 et une profondeur de ' + depth + '.',
    ),
    card(
      'Terrain',
      'Dessiner l’axe du parcours',
      profile.strip,
      [
        'Dans Terrain, sélectionne « ' + ground + ' », puis « Rectangle ».',
        'Glisse du repère 1 (' + at(-4, end) + ') au repère 2 (' + at(4, start + 2) + '). Relâche la souris.',
      ],
      'La bande centrale doit mesurer neuf cases de large. Il reste de la place de chaque côté.',
      'La taille du pinceau ne modifie pas les rectangles. Les deux cases visées définissent les coins opposés.',
      ...paintedArea(
        -4,
        end,
        4,
        start + 2,
        floor,
        (z, actual) => (Math.abs(z - band) <= box && actual === pad) || (z === start && actual === 'finish'),
      ),
      [
        [-4, end],
        [4, start + 2],
      ],
    ),
    card(
      'Terrain',
      'Créer un passage transversal',
      profile.crossing,
      [
        'Choisis « ' + stripe + ' » puis « Rectangle ».',
        'Relie les coins ' + at(-6, band - box) + ' et ' + at(6, band + box) + '.',
      ],
      'Cette bande traverse la première et dépasse de deux cases de chaque côté.',
      'Si le rectangle part dans la mauvaise direction, clique sur « Annuler » en haut de Carte.',
      ...paintedArea(-6, band - box, 6, band + box, pad),
      [
        [-6, band - box],
        [6, band + box],
      ],
    ),
    card(
      'Terrain',
      'Élever un belvédère',
      'Sur le côté droit, un point haut permet de regarder le trajet de profil.',
      [
        'Choisis « Niveler ». Règle la hauteur sur 2, le pinceau sur carré et la taille sur 5.',
        'Clique une fois sur ' + at(9, -5) + '. Observe le relief en vue Isométrique, puis reviens en vue Dessus.',
      ],
      'Le plateau doit rester en dehors de la bande centrale.',
      'Niveler donne la même hauteur aux cases que tu touches. Monter ajoute de la hauteur à chaque passage.',
      (p) => [7, 8, 9, 10, 11].every((x) => [-7, -6, -5, -4].every((z) => cell(p, x, z)?.height === 2)),
      'Avec Niveler, forme une terrasse de hauteur 2 autour du repère.',
      [[9, -5]],
    ),
    card(
      'Terrain',
      'Relier le haut et le bas',
      'Un personnage bute sur une paroi verticale. Une rampe lui permet de monter par étapes.',
      [
        'Prends « Rampe » avec la taille 3 et un pinceau carré.',
        'Pars du sol à ' + at(9, 4) + ' et glisse jusqu’au bord de la terrasse à ' + at(9, -3) + '.',
      ],
      'En vue Face ou Isométrique, la pente doit rejoindre le sommet. Reviens ensuite en vue Dessus.',
      'Commence sur l’herbe en bas de la pente. La dernière case fixe la hauteur visée.',
      (p) =>
        [0, 1, -1].some((z) => {
          const t = cell(p, 9, z);
          return t?.corners && Math.max(...t.corners) > Math.min(...t.corners);
        }),
      'Trace la rampe dans le sens des repères, en terminant sur la plateforme haute.',
      [
        [9, 4],
        [9, -3],
      ],
    ),
    card(
      'Terrain',
      'Tracer la rive gauche',
      'Une rive bleue à gauche et une pente à droite permettent de se repérer après un demi-tour.',
      [
        'Dans Matériaux, choisis « Eau ». Passe en mode « Ligne », taille 3.',
        'Trace la rive du point ' + at(-9, -7) + ' au point ' + at(-9, 6) + '.',
      ],
      'Vue du haut, l’eau longe la piste sans la recouvrir. Tu peux arrondir les extrémités avec le pinceau.',
      'L’eau est ici un matériau de sol. Il faudra des blocs pour lui donner un effet sur le joueur.',
      ...paintedArea(-10, -7, -8, 6, 'water'),
      [
        [-9, -7],
        [-9, 6],
      ],
    ),
    card(
      'Terrain',
      'Marquer le départ',
      'Le damier te permettra de retrouver le point de départ après chaque essai.',
      [
        'Sélectionne « Damier », puis « Ligne ». Règle la taille sur 1.',
        'Relie les deux bords de la piste de ' + at(-4, start) + ' à ' + at(4, start) + '.',
      ],
      'La ligne doit être horizontale. Son milieu recevra le personnage.',
      'Les deux extrémités ont la même valeur de Z. Si le trait penche, annule et compare les deux coordonnées.',
      ...paintedArea(-4, start, 4, start, 'finish'),
      [
        [-4, start],
        [4, start],
      ],
    ),
  ];

  const objects = props.map(([kind, x, z, title, why, test], i) => {
    const special = kind === 'subject';
    const name = special ? display : KINDS[kind].label;
    const how = i === 0 ? 'Dans Carte, ouvre l’onglet « Objets ». ' : 'Dans l’onglet Objets, ';
    return card(
      'Objets',
      title,
      why,
      [how + (i === 0 ? 'Choisis' : 'choisis') + ' « ' + name + ' ».', 'Pose le modèle sur le repère à ' + at(x, z) + '.'],
      test,
      'Si tu rates la case, clique sur « Annuler » dans Carte et replace le modèle. Une seule pression suffit.',
      (p) => p.objects.some((o) => o.visible && (special ? matches(o) : o.kind === kind) && near(o, x, z)),
      'Place « ' + name + ' » à ' + at(x, z) + ' dans Carte, onglet Objets.',
      [[x, z]],
    );
  });
  const lamp = props.some((item) => item[0] === 'lamp');
  const other = lamp ? 'lamp' : 'flag';
  const label = KINDS[other].label;
  objects.push(
    card(
      'Objets',
      'Installer un signal en hauteur',
      'Un objet placé sur la terrasse doit reposer sur le sol en hauteur. Sa position Y dépend du terrain.',
      [
        'Choisis « ' + label + ' » et pose-le sur le belvédère à ' + at(9, -6) + '.',
        'Passe en vue Isométrique pour vérifier son appui. Reviens en vue Dessus.',
      ],
      'Le pied du modèle doit toucher le plateau sans être suspendu ni enterré.',
      'Pour corriger le relief, retourne dans Terrain. Un objet déjà posé suit le sol quand tu modifies la hauteur.',
      (p) =>
        p.objects.some(
          (o) =>
            o.visible && o.kind === other && near(o, 9, -6) && o.y > 1 && Math.abs(o.y - supportHeight(p.map, o)) < 0.02,
        ),
      'Le repère du belvédère doit porter un « ' + label + ' » à la hauteur du plateau.',
      [[9, -6]],
    ),
  );

  const person = [
    card(
      'Personnage',
      'Placer ' + (type === 'kart' ? 'le kart' : 'le personnage') + ' au départ',
      'Le centre du damier laisse autant de place à gauche qu’à droite pour démarrer.',
      [
        'Dans Carte, onglet Objets, choisis « ' + hero + ' ». Clique au milieu du damier à ' + at(0, start) + '.',
        'Clique sur « Terminer la carte ». Sélectionne le modèle posé sur le damier dans Objets.',
      ],
      'Dans Propriétés, lis les trois valeurs de Position. X vaut 0, Y est au niveau de la piste et Z vaut ' + start + '.',
      'Si le modèle est décalé, clique sur son nom dans Objets puis corrige Position X et Z.',
      (p) => !!actor(p),
      'Place « ' + hero + ' » au centre du damier à ' + at(0, start) + '.',
      [[0, start]],
    ),
    card(
      'Personnage',
      'Regarder vers le parcours',
      'En vue Dessus, le haut de la piste correspond aux Z négatifs. Un demi-tour suffit pour regarder vers le fond de la piste.',
      [
        'Si la carte est encore ouverte, clique sur « Terminer la carte ». Clique sur le modèle du départ dans la scène.',
        'Dans Propriétés, repère la ligne Rotation. Dans la case verte Y, saisis 180 puis valide avec Entrée.',
      ],
      type === 'kart'
        ? 'Le nez du kart vise le portique. Le centre du kart reste sur la ligne de départ.'
        : 'Observe le demi-tour en vue Isométrique. Les pieds du personnage restent sur le damier.',
      'Rotation Y fait pivoter autour de l’axe vertical. Position Y soulève le modèle.',
      (p) => Math.abs(actor(p)?.yaw) % 360 === 180,
      'Règle Rotation Y du modèle du départ sur 180°.',
    ),
    card(
      'Personnage',
      'Identifier le joueur',
      'Dans une scène remplie de modèles, un nom court aide à retrouver le bon programme.',
      [
        'Sélectionne le modèle du damier. Remplace son nom par le surnom de ton choix, par exemple « Éclair ».',
        'Vérifie que « Solide » est coché. Le joueur doit pouvoir buter contre un obstacle.',
      ],
      'Retrouve le nouveau nom dans la liste des objets puis sélectionne-le à nouveau.',
      'Si tu as renommé un autre objet, retrouve le modèle en cliquant au centre du damier.',
      (p) => {
        const o = actor(p);
        if (!o?.solid || !o.name.trim()) return false;
        const base = type === 'glb' ? p.assets?.find((a) => a.id === o.assetId)?.name : KINDS[type].label;
        return !/ \d+$/.test(o.name) || o.name.replace(/ \d+$/, '') !== base?.replace(/ \d+$/, '');
      },
      'Remplace le nom automatique du modèle du damier par un surnom et coche Solide.',
    ),
    card(
      'Personnage',
      'Désigner le joueur',
      'Les blocs « au départ du joueur » et « à chaque image du joueur » agiront sur le modèle qui porte la manette verte.',
      [
        'Sur le modèle du damier, clique sur « Joueur » dans Propriétés. Choisis « Définir comme joueur ».',
        'Vérifie la manette verte dans la liste et la case « Gravité ». Le modèle doit rester au sol.',
      ],
      'Le modèle est prêt. À l’étape suivante, tu assembleras toi-même les premiers blocs.',
      'Une seule manette verte doit apparaître. Si elle est sur le mauvais objet, redonne le rôle au modèle du damier.',
      (p) => !!actor(p)?.player && actor(p).gravity && Math.abs(actor(p).y - supportHeight(p.map, actor(p))) < 0.05,
      'Sur le modèle du départ, confirme le rôle Joueur. Vérifie que Gravité est cochée et que Position Y vaut 0.',
    ),
  ];
  return [...terrain, ...objects, ...person];
}

export function studioCode(project, build) {
  const { subject, exhibit } = subjectInfo(project);
  const actor = subject(project);
  const player = project.objects.find((o) => o.player);
  if (!actor || !player) return [];
  const cards = build(project, actor);
  if (project.tutorial.id === 's-drive' && !exhibit) {
    cards[1].title = 'Slalomer jusqu’au drapeau';
    cards[1].test =
      'Clique sur Jouer et choisis la vue « Dessus ». Avec les flèches, passe à droite du tonneau, à gauche de la caisse puis à droite du rocher. Rejoins le drapeau.';
    cards[1].hint =
      'Avance avec ↑ et ajoute → pour aller en diagonale vers la pièce. Relâche → puis maintiens ↑ et ← ensemble pour contourner la caisse.';
    cards[1].waiting = 'Passe la bande de bois et approche-toi du pied du drapeau rouge.';
    cards[1].observe = (game, live) =>
      game.objects.some(
        (o) => o.kind === 'flag' && o.visible && near(o, 0, -9) && Math.hypot(live.x - o.x, live.z - o.z) <= 1.5,
      );
  }
  if (project.tutorial.id === 's-player') {
    cards[2].test =
      'Avec ←, aligne-toi face à la caisse. Maintiens ↑ et Maj. À deux cases de la caisse, appuie sur Espace. Tu dois passer au-dessus et retomber sur les pavés.';
  }
  if (!exhibit || project.tutorial.id === 's-drive') return cards;
  const walk = driveLessons(project, player)[1];
  walk.actions.unshift(
    'Sur ton visiteur, dépose le drapeau vert d’Événements puis accroche « répéter indéfiniment » de Contrôle.',
  );
  walk.title = 'Déplacer le visiteur';
  walk.test =
    'Clique sur Jouer, puis choisis la vue « Dessus ». Avance avec ↑ jusqu’au plancher de bois. Utilise ← et → pour faire le tour du modèle.';
  cards[0].test =
    'Clique sur Jouer, choisis « Isométrique » puis double-clique sur « ' +
    actor.name +
    ' » dans la liste Objets pour le voir de près. ' +
    (project.tutorial.id === 's-animation'
      ? 'Regarde son animation recommencer.'
      : 'La boucle s’éclaire. L’objet reste immobile tant que la boucle est vide.');
  return [walk, ...cards];
}

export function studioCount(id, model) {
  const hasWalk = !model || !!(suggestClips(model.clips).walk || suggestClips(model.clips).run);
  const animated = model && Object.values(suggestClips(model.clips)).some(Boolean);
  return {
    's-drive': 2,
    's-spin': 3,
    's-animation': 4,
    's-player': hasWalk ? 4 : 3,
    's-run': 6,
    's-kart': 5,
    's-paint': animated ? 7 : 6,
  }[id];
}
