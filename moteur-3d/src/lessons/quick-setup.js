import { additionalObject } from '../project.js';
import { specFor } from '../catalog.js';
import { designatePlayer } from '../player.js';
import { cellCenter, fitToGround, stroke, tileIndex } from '../terrain.js';
import { gameCourses } from './game-courses.js';
import { terrain } from './layout.js';

function island(base) {
  const { map, patch, ramp } = terrain(17, 13, 'water');
  for (const [material, size] of [
    ['sand', 9],
    [base, 7],
  ]) {
    stroke(map, tileIndex(map, -3, 0), tileIndex(map, 3, 0), { mode: 'line', material, size, shape: 'circle' });
  }
  patch(base, 3, -1, 5, 1, 1);
  patch('path', -5, 0, 2, 0);
  patch('path', 3, 0, 5, 0, 1);
  ramp(0, 0, 2, 0, 1);
  return map;
}

function valley(base) {
  const { map, patch, ramp } = terrain(21, 15, base);
  patch('sand', -2, -7, 2, 7);
  patch('water', -1, -7, 1, 7);
  patch('path', -8, -1, 8, 1);
  patch('wood', -2, -1, 2, 1);
  patch('wood', -1, -1, 1, 1, 1);
  ramp(-4, 0, -2, 0, 1);
  ramp(4, 0, 2, 0, 1);
  patch(base, 3, -6, 7, -2, 1);
  return map;
}

function trail(base) {
  const { map, patch, ramp } = terrain(15, 21, base);
  patch('sand', -7, -2, 7, 2);
  patch('water', -7, -1, 7, 1);
  patch('wood', -1, -2, 1, 2);
  patch('path', -1, 3, 1, 8);
  patch(base, -2, -10, 2, -6, 1.5);
  patch('path', -1, -8, 1, -6, 1.5);
  patch('path', -1, -5, 1, -3);
  ramp(0, -3, 0, -5, 1.5);
  return map;
}

function road(base) {
  const { map, patch, ramp } = terrain(23, 13, base);
  patch(base, 5, -2, 9, 2, 2);
  patch('asphalt', -10, -1, 5, 1);
  patch('asphalt', 6, -1, 9, 1, 2);
  ramp(0, 0, 5, 0, 2);
  patch('finish', 8, -1, 8, 1, 2);
  patch('water', 0, 2, 4, 4);
  for (const z of [-2, 2]) patch('stripe', -8, z, -2, z);
  return map;
}

function arena(base) {
  const { map, patch } = terrain(25, 25, 'asphalt');
  patch(base, -9, -9, 9, 9);
  for (const x of [-9, 9]) patch('stripe', x, -4, x, 4);
  for (let z = -3; z <= 3; z++) {
    const half = Math.floor(Math.sqrt(3.25 ** 2 - z * z));
    patch('path', -half, z, half, z, 0.5);
  }
  return map;
}

function circuit(base) {
  const { map, patch } = terrain(49, 49, base);
  // Round the four bends while keeping each straight centred on its gates.
  for (const [index, tile] of map.tiles.entries()) {
    const { x, z } = cellCenter(map, index);
    const dx = Math.max(0, Math.abs(x) - 9);
    const dz = Math.max(0, Math.abs(z) - 9);
    const radius = Math.hypot(dx, dz);
    if (Math.abs(radius - 6) < 4.5) tile.material = 'asphalt';
    else if (Math.abs(radius - 6) < 5.5) Object.assign(tile, { material: 'stripe', turn: dx > dz ? 1 : 0 });
    else if (radius > 6 && radius < 12.5) tile.material = 'concrete';
    else if (Math.hypot(x, (z - 1) * 1.15) <= 6) tile.material = 'sand';
  }
  patch('finish', -19, 4, -11, 4);
  patch('boost', 7, 14, 9, 16, 0, 3);
  patch('water', -3, -2, 3, 4);
  patch('water', -4, -1, 4, 3);
  patch('rock', -4, -8, 4, -6, 2);
  patch('rock', -3, -5, 3, -4, 1);
  patch('water', -1, -8, 1, -6, 2);
  patch('water', -1, -5, 1, -3, 1);
  return map;
}

function rooftops(base) {
  const { map, patch } = terrain(27, 87, 'water');
  patch(base, -4, -43, 4, 43, 3);
  for (const x of [-4, 4]) patch('stripe', x, -39, x, 39, 3);
  return map;
}

function lane(floor, pad, { start = 8, exhibit = false, finish = false } = {}) {
  return (base) => {
    const { map, patch, ramp } = terrain(25, 2 * start + 9, base);
    const cross = exhibit ? -4 : start > 8 ? -9 : -5;
    if (pad === 'wood' && !exhibit) {
      patch('sand', -12, cross - 2, 12, cross + 2);
      patch('water', -12, cross - 1, 12, cross + 1);
    }
    patch(floor, -4, -start - 1, 4, start + 2);
    if (exhibit) {
      patch(pad, -6, cross - 2, 6, cross + 2, 0.5);
      ramp(0, 0, 0, -1, 0.5);
    } else if (pad === 'stripe') {
      patch(pad, -4, cross, 4, cross);
      for (const x of [-5, 5]) patch('stripe', x, -start - 1, x, start + 2, 0, 1);
    } else patch(pad, -6, cross - 1, 6, cross + 1);
    // The finish flag's pole is nearly invisible from directly overhead.
    if (finish) patch('stripe', -1, -9, 1, -9);
    patch('finish', -4, start, 4, start);
    return map;
  };
}

const zig = ['robot', 0, 8, { name: 'Zig', yaw: 180 }];
const nova = ['glb', 0, 8, { name: 'Nova', yaw: 180 }];
const robot = (x) => ['robot', x, 0, { name: 'Nova', yaw: 90, scale: 1.1 }];
const kart = (x, z, scale = 1) => ['kart', x, z, { name: 'Comète', yaw: 180, scale }];
const gate = (x, z, yaw, name, color) => ['gate', x, z, { name, yaw, color }];
const lights = (x, z) => [
  ['lamp', x, z],
  ['lamp', x, -z],
];
const field = [
  { label: 'Herbe', value: 'grass' },
  { label: 'Neige', value: 'snow' },
];
const colors = [
  { label: 'Orange', value: '#ff832b' },
  { label: 'Bleu', value: '#3876eb' },
  { label: 'Rouge', value: '#ef304a' },
];

const scenes = {
  island: {
    map: island,
    view: 'top',
    player: robot(-5),
    objects: [
      ['crystal', -2, 0],
      ['crystal', -2, 2],
      ['crystal', 4, 0],
      ['crate', -4, 2],
      ['tree', -6, -2],
      ['tree', 5, 2],
    ],
  },
  mill: {
    map: valley,
    view: 'top',
    player: robot(-6),
    objects: [
      ['glb', 5, -4, { name: 'Moulin', scale: 2, yaw: 15 }],
      ['crystal', -6, -2],
      ['crystal', 5, 2],
      ['crystal', 8, 0],
      ['tree', -8, -4],
      ['tree', -5, -5],
      ['tree', -8, 4],
      ['flag', 9, 0],
      ['rock', 7, 4],
    ],
  },
  adventure: {
    map: trail,
    player: ['glb', 0, 8, { name: 'Nova', scale: 0.9, yaw: 180 }],
    objects: [
      ['coin', 0, 4],
      ['coin', 0, 0],
      ['coin', 0, -3],
      ['coin', 0, -6],
      ['chest', 0, -8],
      ['flag', 2, -9],
      ...lights(-2, 2),
      ...lights(2, 2),
      ['tree', -5, 6],
      ['tree', 4, 4],
      ['tree', -4, -5],
      ['tree', 5, -7],
    ],
  },
  blank: {
    map: road,
    view: 'front',
    player: ['robot', -8, 0, { name: 'Pilote', yaw: 90, scale: 1.1 }],
    objects: [
      ['crate', -3, 0, { scale: 0.8 }],
      ['coin', -6, 0],
      ['coin', 2, 0],
      ['coin', 6, 0],
      ['flag', 8, -2],
      ['lamp', -9, -2],
      ['tree', -5, -4],
      ['tree', 3, -3],
    ],
  },
  paint: {
    map: arena,
    surfaces: [
      { label: 'Béton', value: 'concrete' },
      { label: 'Bois', value: 'wood' },
    ],
    player: ['glb', 0, 7, { name: 'Nova', yaw: 180, scale: 0.9 }],
    objects: [
      ['robot', -3, -6, { name: 'Pixel', color: '#ee236f' }],
      ['robot', 3, -6, { name: 'Flash', color: '#f14b96' }],
      ...[-6, 6].flatMap((x) => [
        ['cube', x, 0, { scale: 1.25 }],
        ['barrel', x, -6],
        ['barrel', x, 6],
      ]),
      ['flag', -3, 9, { color: '#3581eb' }],
      ['flag', 3, 9, { color: '#3581eb' }],
    ],
  },
  race: {
    map: circuit,
    player: kart(-15, 11, 0.9),
    objects: [
      gate(-15, -5, 180, 'Départ', '#18c6be'),
      gate(0, -15, 90, 'Sommet', '#4973ed'),
      gate(15, 0, 0, 'Lac', '#9354fa'),
      gate(0, 15, -90, 'Retour', '#ff8c17'),
      gate(-15, 4, 180, 'Arrivée', '#ef304a'),
      ['tree', -6, -5],
      ['tree', -4, -7],
      ['tree', 4, -7],
      ['tree', 6, -4],
    ],
  },
  run: {
    map: rooftops,
    surfaces: [
      { label: 'Asphalte', value: 'asphalt' },
      { label: 'Béton', value: 'concrete' },
    ],
    player: ['glb', 0, 24, { name: 'Nova', yaw: 180 }],
    objects: [
      ['hurdle', 0, 11],
      ['scanner', 0, -1, { clearance: 1.4 }],
      ['hurdle', 0, -13],
      ['coin', 0, 20],
      ['coin', 0, 17],
      ['coin', -3, 14],
      ['coin', 3, 2],
      ['skyRail', -4, 17],
      ['skyRail', 4, 17],
      ['laneMark', -1.5, 17],
      ['laneMark', 1.5, 17],
      ['skyTower', -9, 4],
      ['skyTower', 9, -12, { color: '#7769b7' }],
    ],
  },
  's-player': {
    map: lane('path', 'wood'),
    player: nova,
    objects: [
      ['chest', 0, -9],
      ['crate', -2, 1],
      ['coin', 2, 0],
      ['tree', -6, -7],
      ['tree', 5, -9],
      ['lamp', 5, -3],
      ['bush', -6, 5],
    ],
  },
  's-kart': {
    map: lane('asphalt', 'stripe', { start: 18 }),
    player: kart(0, 18),
    objects: [
      gate(0, -15, 180, 'Portique', '#0dbbbb'),
      ['skyRail', -6, 6],
      ['skyRail', 6, 6],
      ['barrel', -5, -3],
      ['flag', 5, -8],
      ['lamp', -6, -14],
    ],
  },
  's-paint': {
    map: lane('concrete', 'path'),
    player: zig,
    objects: [
      ['flag', 0, -9],
      ['cube', -3, 3],
      ['cube', 3, 3],
      ['barrel', -4, -3],
      ['crate', 4, -4],
      ['lamp', 6, 1],
    ],
  },
  's-run': {
    map: lane('asphalt', 'concrete', { start: 16 }),
    player: ['robot', 0, 16, { name: 'Zig', yaw: 180 }],
    objects: [
      ['hurdle', -3, -1],
      ['coin', 3, -1],
      ['flag', 5, -14],
      ['skyTower', -8, -10, { scale: 0.7 }],
      ...[11, 4, -3, -10].flatMap((z) => [
        ['laneMark', -1.5, z],
        ['laneMark', 1.5, z],
      ]),
    ],
  },
  's-drive': {
    map: lane('dirt', 'wood', { finish: true }),
    view: 'top',
    player: zig,
    objects: [
      ['flag', 0, -9],
      ['barrel', -2, 4],
      ['crate', 2, 0],
      ['rock', -2, -4],
      ['coin', 2, 4],
      ['lamp', 5, -6],
    ],
  },
  's-spin': {
    map: lane('path', 'wood', { exhibit: true }),
    player: zig,
    objects: [
      ['crate', 0, -4],
      ['lamp', -5, -4],
      ['flag', 5, -4],
      ['tree', -5, -9],
      ['bush', 5, -9],
      ['coin', 2, 1],
    ],
  },
  's-animation': {
    map: lane('dirt', 'wood', { exhibit: true }),
    player: zig,
    objects: [
      ['glb', 0, -4, { name: 'Moulin', scale: 2 }],
      ['tree', -5, -8],
      ['rock', 5, -7],
      ['barrel', 4, -2],
      ['bush', -5, 0],
      ['flag', 2, 2],
    ],
  },
};

// Give each choice a purpose in the game and a visible result to look for.
const brief = {
  island: {
    title: 'Une île à explorer',
    goal: 'Pour gagner, Nova devra ramasser trois cristaux. Le dernier se trouve en hauteur.',
    preview: 'Une plage entourera l’île. Un chemin de pavés mènera au sommet.',
    ground: 'Créer l’île',
    route: 'Repère la pente au bout du chemin. Elle permet de monter sans sauter.',
    challenge: 'Un détour près de la caisse',
    props: 'Placer les cristaux',
    purpose:
      'Si les cristaux sont alignés, une seule flèche suffit pour gagner. Un cristal à l’écart obligera Nova à tourner.',
    landmark: 'Deux cristaux sont sur les pavés. Le troisième est près de la caisse.',
    start: 'Nova partira à gauche du chemin. Tu programmeras les flèches pour guider le robot jusqu’aux cristaux.',
  },
  mill: {
    title: 'Relier les deux rives',
    goal: 'Tu vas animer un moulin au clavier, puis guider Nova de l’autre côté de la rivière pour ramasser des cristaux.',
    preview: 'Le pont donnera accès à une colline sur la rive droite. C’est là que tu placeras le moulin.',
    ground: 'Construire le pont',
    route: 'Le pont en bois relie les deux rives. Une pente à chaque bout permet de le traverser sans sauter.',
    challenge: 'Des ailes à faire tourner',
    props: 'Installer le moulin',
    purpose:
      'Le fichier 3D du moulin contient le mouvement des ailes. Tu programmeras deux touches pour les arrêter et les relancer.',
    landmark: 'Le moulin est sur la rive droite. Repère les trois cristaux, un avant le pont et deux après.',
    start: 'Nova partira sur la rive gauche. Tu programmeras d’abord le moulin, puis les déplacements du robot.',
  },
  adventure: {
    title: 'Le coffre sur la colline',
    goal: 'Nova veut atteindre le coffre en haut de la colline. Tu vas lui apprendre à marcher, courir et sauter.',
    preview: 'Le parcours commencera sur les pavés et se terminera en hauteur, de l’autre côté de l’eau.',
    ground: 'Tracer le sentier',
    route: 'Le sentier franchit la rivière puis grimpe jusqu’au plateau.',
    challenge: 'Une piste de pièces',
    props: 'Placer les quatre pièces',
    purpose: 'Les pièces indiquent la route du coffre. Plus tard, chaque pièce devra disparaître au contact de Nova.',
    landmark: 'Compte les quatre pièces. Il y en a une avant le pont, une au milieu du pont et deux dans la montée.',
    start: 'Nova partira face au pont. Grâce au rôle « Joueur », tu pourras demander à la caméra de suivre Nova.',
  },
  blank: {
    title: 'Une course en montée',
    goal: 'Ton robot, Pilote, doit franchir un obstacle et atteindre le damier. Tu le guideras de gauche à droite.',
    preview: 'Une longue ligne droite laissera de la place pour prendre de l’élan avant la montée.',
    ground: 'Construire la route',
    route: 'Repère la ligne à damier en haut de la pente. Tu programmeras la fin de la course au passage de cette ligne.',
    challenge: 'Un obstacle à sauter',
    props: 'Placer la caisse et les pièces',
    purpose: 'La caisse coupe la route après la première pièce. Il faudra programmer un saut pour passer.',
    landmark: 'Repère une pièce avant la caisse, une sur la pente et une près de l’arrivée.',
    start:
      'Pilote démarrera à gauche de la première pièce. Tes blocs lui diront comment avancer et franchir la caisse.',
  },
  race: {
    title: 'Deux tours contre la montre',
    goal: 'Tu vas chronométrer une course de kart. Le circuit tourne autour d’un lac. Comment vérifier que le pilote a fait le tour entier ?',
    preview: 'Quatre virages formeront une boucle. Une bande à damier marquera la fin de chaque tour.',
    ground: 'Créer le circuit',
    route: 'Repère le damier à gauche. Suis la piste en remontant vers le premier virage, puis fais le tour du lac.',
    challenge: 'Empêcher les raccourcis',
    props: 'Poser les cinq portiques',
    purpose: 'Chaque portique servira de point de contrôle. Il faudra les franchir dans l’ordre pour valider un tour.',
    landmark: 'Repère le portique rouge sur le damier. C’est le dernier à valider pour finir un tour.',
    start: 'Comète partira avant le damier. Le premier portique à franchir sera le turquoise, un peu plus loin sur la piste.',
  },
  run: {
    title: 'Une course sans fin',
    goal: 'Nova doit éviter les obstacles sur les toits. Tu feras défiler les obstacles vers elle pour donner l’impression que la piste est sans fin.',
    preview: 'La piste sera assez large pour trois voies. Tu placeras les premiers obstacles au milieu.',
    ground: 'Créer la piste suspendue',
    route: 'La piste surplombe l’eau. Les bandes rouges et blanches marquent ses deux bords.',
    challenge: 'Sauter ou glisser ?',
    props: 'Placer les obstacles',
    purpose: 'Devant une barrière, il faudra sauter. Sous un drone, il faudra glisser.',
    landmark: 'Repère la première barrière au milieu et la pièce qui indique un passage sur la gauche.',
    start:
      'Nova commencera au milieu de la piste. Si elle reste sur cette voie, elle prendra deux pièces puis heurtera la barrière.',
  },
  paint: {
    title: 'Bleu contre rose',
    goal: 'Tu auras 45 secondes pour peindre le terrain. Pour gagner, le bleu de ton équipe devra recouvrir plus de sol que le rose.',
    preview: 'Tu pourras peindre toute la zone de jeu, y compris les bandes sombres sur les côtés.',
    ground: 'Créer l’arène',
    route: 'Repère la plateforme au centre. Tu pourras passer dessus ou la contourner pour peindre les bords.',
    challenge: 'Deux robots dans le camp rose',
    props: 'Installer les adversaires',
    purpose: 'Tu vas programmer deux robots pour qu’ils se déplacent et peignent le sol tout seuls.',
    landmark: 'Pixel et Flash attendent chacun d’un côté de l’arène, en face des drapeaux bleus.',
    start: 'Tu dirigeras Nova. Elle partira entre les drapeaux bleus, face aux deux robots roses.',
  },
  's-player': {
    title: 'Sur les pas de Nova',
    goal: 'Nova doit rejoindre un coffre. Tu vas placer une caméra derrière elle pour suivre ses déplacements et ses sauts.',
    preview: 'Le sentier sera assez large pour choisir entre un saut et un détour.',
    ground: 'Créer le chemin',
    route: 'Repère le damier de départ. Le chemin mène à une passerelle en bois.',
    challenge: 'Deux chemins vers le coffre',
    props: 'Placer la caisse et le coffre',
    purpose: 'Pour atteindre le coffre, Nova pourra contourner la caisse ou sauter par-dessus. Tu programmeras le saut après la marche.',
    landmark: 'Repère la caisse à gauche et la pièce à droite. Le coffre attend de l’autre côté du pont.',
    start: 'Nova partira du damier. Tu vas programmer sa caméra pour garder le coffre en vue pendant la marche.',
  },
  's-kart': {
    title: 'Un sprint en kart',
    goal: 'Le turbo permet-il vraiment de gagner du temps ? Tu vas chronométrer deux passages sur la même piste pour le vérifier.',
    preview: 'Sur cette piste sans virage, tu pourras tester le turbo sans avoir à tourner.',
    ground: 'Tracer la piste',
    route: 'Le damier marque le départ. Repère la bande rouge et blanche qui traverse la piste près de l’arrivée.',
    challenge: 'Une arrivée précise',
    props: 'Poser le portique',
    purpose:
      'Pour comparer tes deux temps, il faut finir au même endroit. Le chrono devra s’arrêter quand le kart franchira le portique.',
    landmark: 'Le portique d’arrivée se trouve juste après la bande rouge et blanche.',
    start: 'Comète démarrera sur le damier, face au portique. Tu vas programmer les commandes du kart.',
  },
  's-paint': {
    title: 'Dessiner en courant',
    goal: 'Pour gagner, Zig devra peindre plus de 5 % du terrain. Tu vas lui apprendre à viser avec la souris et à peindre en courant.',
    preview: 'Un espace dégagé te permettra de dessiner des lignes ou de grandes taches de peinture.',
    ground: 'Créer la zone de peinture',
    route: 'Le damier marque le départ. Le béton clair fera ressortir la peinture bleue.',
    challenge: 'Un passage entre les cubes',
    props: 'Installer les obstacles',
    purpose: 'Passer entre deux cubes te permettra de voir si la peinture suit tes changements de direction.',
    landmark: 'Repère le passage entre les deux cubes. Le drapeau rouge t’indique la direction à suivre.',
    start: 'Zig partira du damier, face aux cubes. Quelle que soit sa couleur, il peindra en bleu.',
  },
  's-run': {
    title: 'Courir sur trois voies',
    goal: 'Zig va courir tout seul. Pour attraper la pièce et éviter la barrière, tu lui apprendras à changer de voie.',
    preview: 'La piste sera assez large pour courir au milieu, à gauche ou à droite.',
    ground: 'Créer la piste',
    route: 'La piste commence au damier et va tout droit. Il reste à séparer les voies.',
    challenge: 'Quel côté choisir ?',
    props: 'Délimiter les trois voies',
    purpose: 'La voie de gauche mène à une barrière. Celle de droite mène à la pièce qui fera gagner la partie.',
    landmark: 'Deux rangées de traits blancs délimitent la voie du milieu.',
    start:
      'Zig partira sur la voie du milieu. Le joueur devra pouvoir choisir la voie de gauche ou de droite dès le départ.',
  },
  's-drive': {
    title: 'Un slalom au clavier',
    goal: 'Avec les flèches, tu vas guider Zig entre les obstacles. Pour gagner, il faudra prendre une pièce puis atteindre le drapeau.',
    preview: 'Trois obstacles obligeront Zig à passer d’un côté à l’autre du chemin.',
    ground: 'Tracer le parcours',
    route: 'Repère le damier au début du chemin de terre. Le pont en bois marque la sortie du slalom.',
    challenge: 'Changer de direction',
    props: 'Placer les trois obstacles',
    purpose: 'Le tonneau gêne le passage à gauche. Pour éviter la caisse de droite, il faudra ensuite revenir vers la gauche.',
    landmark:
      'La pièce est à droite du tonneau. Au bout du chemin, une bande rouge et blanche marque le pied du drapeau.',
    start: 'Zig partira du damier. Pour rejoindre la pièce, tu devras le faire avancer et tourner à droite.',
  },
  's-spin': {
    title: 'Une exposition en mouvement',
    goal: 'Tu vas faire tourner une caisse sur elle-même pendant que Zig se promène autour.',
    preview: 'Un plancher surélevé permettra de voir la caisse depuis le début du chemin.',
    ground: 'Créer la scène',
    route: 'Le chemin relie le damier au plancher en bois où tu exposeras la caisse.',
    challenge: 'Vérifier la rotation',
    props: 'Poser la caisse',
    purpose: 'Le lampadaire et le drapeau resteront fixes. Tu pourras vérifier que seule la caisse tourne.',
    landmark: 'La caisse est au milieu du plancher, entre les deux repères.',
    start: 'Tu déplaceras Zig autour de la caisse avec les flèches. La caisse aura son propre programme de rotation.',
  },
  's-animation': {
    title: 'Le moulin sur la terrasse',
    goal: 'Tu vas mettre en marche les ailes du moulin, les arrêter en plein tour et les relancer au clavier.',
    preview: 'Un chemin de terre permettra à Zig d’approcher du moulin pour observer ses ailes.',
    ground: 'Aménager la terrasse',
    route: 'La terrasse en bois donne assez de place au moulin pour que ses ailes restent visibles.',
    challenge: 'Préparer le mouvement des ailes',
    props: 'Installer le moulin',
    purpose: 'Le mouvement des ailes est déjà enregistré dans le fichier 3D du moulin. Tu choisiras avec quelles touches le lancer et le suspendre.',
    landmark: 'Le moulin est sur la terrasse. Ses ailes sont encore immobiles.',
    start: 'Tu dirigeras Zig pour t’approcher des ailes. Le moulin et Zig auront chacun leur programme.',
  },
};

const scenery = new Set(['tree', 'lamp', 'bush']);

const customBrief = {
  's-spin': {
    goal: 'Tu vas faire tourner ton modèle sur lui-même pendant que Zig se promène autour.',
    preview: 'Un plancher surélevé permettra de voir ton modèle depuis le début du chemin.',
    route: 'La terrasse en bois est au bout du chemin, face au damier.',
    props: 'Exposer mon modèle',
    purpose:
      'Le lampadaire et le drapeau resteront fixes. Regarde ton modèle par rapport à ces deux repères pour vérifier le sens de rotation.',
    landmark: 'Ton modèle se trouve entre le lampadaire et le drapeau.',
    start: 'Tu déplaceras Zig autour de ton modèle avec les flèches. Chaque objet aura son propre programme.',
  },
  's-animation': {
    title: 'Une animation au clavier',
    goal: 'Tu vas lancer une animation de ton modèle 3D, la mettre en pause et la reprendre au clavier.',
    preview: 'Zig pourra remonter le chemin pour regarder ton modèle de près.',
    route: 'Le chemin de terre relie le damier à la terrasse en bois.',
    challenge: 'Préparer l’animation',
    props: 'Installer mon modèle',
    purpose: 'Ton fichier GLB contient déjà un mouvement. Tes blocs décideront quand le jouer et quand l’arrêter.',
    landmark: 'Ton modèle est au centre de la terrasse. Il attend son premier programme pour bouger.',
    start: 'Tu dirigeras Zig pour observer l’animation de près. Zig et ton modèle auront chacun leur programme.',
  },
  's-kart': {
    title: 'Un sprint avec ton modèle',
    purpose: 'Pour comparer tes deux temps, le chrono devra s’arrêter à chaque fois au passage du même portique.',
    start: 'Ton modèle prendra le nom de Comète. Tu lui donneras les commandes d’un kart, avec un turbo.',
  },
};

function setupFor({ id, guided, kind }) {
  if (Object.hasOwn(gameCourses, id)) {
    const { scene, brief } = gameCourses[id];
    return { scene, text: brief };
  }
  const scene = scenes[id];
  if (!guided || !kind || !id.startsWith('s-')) return { scene, text: brief[id] };
  const text = { ...brief[id], ...customBrief[id] };
  if (id === 's-drive' && !['glb', 'robot', 'kart'].includes(kind)) {
    const marker = [kind, 7, 4, { name: 'Modèle', gravity: false }];
    text.props = 'Placer les obstacles et mon modèle';
    text.purpose =
      'Ton modèle servira de repère à droite du parcours. Pour prendre la pièce, guide Zig entre le tonneau et ton modèle.';
    text.landmark = 'Repère ton modèle sur le côté droit du chemin, à la hauteur de la pièce.';
    return { text, scene: { ...scene, objects: [marker, ...scene.objects] } };
  }
  if (id === 's-spin' || id === 's-animation') {
    const exhibit = [kind, 0, -4, { name: 'Modèle', gravity: false }];
    return { text, scene: { ...scene, objects: [exhibit, ...scene.objects.slice(1)] } };
  }
  const [, x, z, options] = scene.player;
  return { text, scene: { ...scene, player: [kind, x, z, { ...options, solid: true }] } };
}

// Match unchanged objects first. A moved or renamed prop still counts, so
// repairing one missing piece never duplicates the learner's other objects.
function missingObjects(project, scene) {
  const available = project.objects.filter((o) => o.visible && !o.player);
  function missing([kind, x, z], exact) {
    const index = available.findIndex((o) => o.kind === kind && (!exact || (o.x === x && o.z === z)));
    if (index >= 0) available.splice(index, 1);
    return index < 0;
  }
  return scene.objects.filter((spec) => missing(spec, true)).filter((spec) => missing(spec, false));
}

function step(phase, { button, choose, ...content }) {
  const click = choose ? choose + ', puis clique' : 'Clique';
  return {
    actor: null,
    editOnly: true,
    stacks: [],
    phase,
    button,
    actions: [click + ' sur « ' + button + ' ».'],
    missing: 'Clique sur « ' + button + ' » pour continuer.',
    ...content,
  };
}

export function quickSetup(project) {
  const { scene, text } = setupFor(project.tutorial);
  const [kind, , , { name }] = scene.player;
  const model = { robot: 'robot', kart: 'kart', glb: 'personnage 3D' }[kind] ?? 'modèle 3D';
  // The guided editor advances on click. Point out what is visible *before*
  // the next action, while the learner still has time to inspect it.
  return [
    step('Terrain', {
      title: text.title,
      why: text.goal,
      choose: scene.surfaces ? 'Choisis le sol' : 'Choisis le sol autour du parcours',
      choices: scene.surfaces ?? field,
      button: text.ground,
      test: text.preview,
      hint: 'Les deux sols permettent de suivre le même parcours. Choisis celui que tu préfères.',
      check: (p) => Boolean(p.map),
    }),
    step('Objets', {
      title: text.challenge,
      why: text.purpose,
      button: text.props,
      test: text.route,
      hint: 'Un seul clic suffit pour ajouter tous les objets sur la carte.',
      check: (p) =>
        missingObjects(p, scene).every(([kind, , , props]) => scenery.has(kind) && props?.name !== 'Modèle'),
    }),
    step('Personnage', {
      title: name + ', ton ' + model,
      why: text.start,
      choose: kind === 'glb' ? undefined : 'Choisis la couleur de ' + name,
      choices: kind === 'glb' ? undefined : colors,
      button: 'Définir ' + name + ' comme joueur',
      test: text.landmark,
      hint: 'Le rôle « Joueur » désigne le personnage que tu contrôles. Tu vas maintenant programmer ses commandes.',
      check: (p) => p.objects.some((o) => o.player && o.kind === kind && o.gravity && o.visible),
      view: scene.view ?? 'home',
    }),
  ];
}

export async function applySetup(project, index, loadModel, value) {
  const { scene } = setupFor(project.tutorial);
  const steps = quickSetup(project);
  if (steps[index].check(project)) return;
  const previous = steps.slice(0, index).find((s) => !s.check(project));
  if (previous) throw new Error(previous.missing);
  const choices = steps[index].choices;
  const choice = choices?.find((item) => item.value === value) ?? choices?.[0];
  if (index === 0) {
    project.map = scene.map(choice.value);
    return;
  }
  const specs = index === 1 ? missingObjects(project, scene) : [scene.player];
  const objects = [...project.objects];
  const needsModel = specs.some(([kind]) => kind === 'glb');
  const custom = project.tutorial.guided && project.tutorial.kind;
  const model = needsModel ? await loadModel(custom ? 'custom' : index === 1 ? 'mill' : 'pilot') : null;
  if (model && custom && project.tutorial.assetId && model.id !== project.tutorial.assetId)
    throw new Error('Retrouve le modèle GLB choisi au début de cet atelier.');
  let selected = null;
  for (const [kind, x, z, options = {}] of specs) {
    const { clearance = 0, ...properties } = options;
    const existing = objects.find(
      (o) =>
        o.kind === kind &&
        (index === 1 ? !o.player && !o.visible && o.x === x && o.z === z : o.player || o.name === properties.name),
    );
    const actor = existing ? { ...existing } : additionalObject(objects, kind, null, project.map, model, { x, z });
    Object.assign(actor, properties, { visible: true });
    if (custom && (properties.name === 'Modèle' || (index === 2 && kind === custom))) {
      // Wide props and imported models must fit on the podium or in a single lane.
      const { halfX, halfZ, height } = specFor(actor);
      const span = index === 1 ? 3.5 : 2;
      actor.scale = Math.min(1, span / Math.max(2 * halfX, 2 * halfZ, height));
    }
    if (index === 2 && choice) actor.color = choice.value;
    fitToGround(actor, project.map, clearance);
    if (existing) objects[objects.indexOf(existing)] = actor;
    else objects.push(actor);
    selected ??= actor;
  }
  if (index === 2) {
    designatePlayer(objects, selected);
    if (scene.view) project.initialView = scene.view;
  }
  if (model && !project.assets?.some((a) => a.id === model.id)) {
    const { id, name, bytes } = model;
    project.assets = [...(project.assets ?? []), { id, name, bytes }];
  }
  project.objects = objects;
  project.selected = selected.id;
}
