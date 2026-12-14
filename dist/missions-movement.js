import {addCoordinateMonitor} from './extension-tools.js';

const GROUND = -100;
const PLATFORM = -40;
const STEP = 20;
const LIMIT = 160;

function atStart({cube, states}, x = 0) {
  states.cube = { x, y: GROUND };
  cube.top(cube.chain(cube.flag(), cube.go(x, GROUND)));
}

function onKey(cube, key, y, ...blocks) {
  cube.top(cube.chain(cube.key(key), ...blocks), y);
}

function keyReaches(cube, tools, key, from, expected) {
  const result = tools.traceProject(cube, key, from);
  return result.readable && !result.stopped && result.hats.length > 0 &&
    tools.close(result.state.x, expected.x) && tools.close(result.state.y, expected.y);
}

function movesHorizontally(cube, tools, direction) {
  const key = direction > 0 ? 'right arrow' : 'left arrow';
  return [-80, 60].every(x => {
    const from = { x, y: PLATFORM };
    return keyReaches(cube, tools, key, from, { ...from, x: x + direction * STEP });
  });
}

function respectsLimit(cube, tools, direction) {
  const key = direction > 0 ? 'right arrow' : 'left arrow';
  const edge = { x: direction * LIMIT, y: GROUND };
  const approaching = { ...edge, x: edge.x - direction * STEP };
  const opposite = { ...edge, x: -edge.x };
  const near = { ...edge, x: edge.x - 5 * direction };
  const nearResult = tools.traceProject(cube, key, near);
  return movesHorizontally(cube, tools, direction) &&
    keyReaches(cube, tools, key, approaching, edge) &&
    keyReaches(cube, tools, key, edge, edge) &&
    keyReaches(cube, tools, key, opposite, { ...opposite, x: opposite.x + direction * STEP }) &&
    nearResult.readable && !nearResult.stopped && tools.close(nearResult.state.y, near.y) &&
    nearResult.state.x * direction >= near.x * direction && nearResult.state.x * direction <= LIMIT;
}

function atLevel(cube, tools, key, destination) {
  return [-60, 120].every(x => {
    const otherLevel = destination === GROUND ? PLATFORM : GROUND;
    return [otherLevel, destination].every(y => keyReaches(cube, tools, key, { x, y }, { x, y: destination }));
  });
}

function limitBlock(cube, direction, move) {
  const outside = cube.compare(direction > 0 ? 'gt' : 'lt', 'x', direction * (LIMIT - STEP));
  return cube.when(cube.not(outside), move);
}

function stepRun(cube, direction) {
  return cube.chain(cube.changeX(direction * 25), cube.wait(.1));
}

function matchingRepeat(trace, start, end) {
  const delta = Math.sign(end - start) * 25;
  return trace.repetitions.find(({ start: first, end: last, count }) => {
    const steps = trace.moves.slice(first, last);
    return count === 4 && steps.length === 4 && steps.every((move, index) =>
      move.dx === delta && move.x === start + delta * (index + 1) && move.y === GROUND &&
      trace.waits.some(wait => wait.step > move.step && wait.step < (steps[index + 1]?.step ?? move.step + 3) &&
        wait.seconds >= .05 && wait.seconds <= .3));
  });
}

export const movementMissions = [
  {
    id: 'suite-fleches-horizontales',
    title: 'Avance et recule au clavier',
    topic: 'Touches et déplacements',
    subtitle: 'Flèche droite ajoute 20 à x. Flèche gauche retire 20 à x. Termine les deux commandes de Carré.',
    goals: [
      { label: 'Avancer de 20', help: 'Emboîte le bloc bleu qui ajoute 20 à x sous le bloc jaune de la flèche droite. Essaie la touche.' },
      { label: 'Reculer de 20', help: 'Repère le bloc avec −20. Avec la flèche gauche, l’abscisse x doit diminuer de 20.' },
    ],
    correction: {
      explanation: 'Associe un déplacement à chaque touche. Sous Flèche droite, ajoute 20 à x. Sous Flèche gauche, ajoute −20 à x. Les deux déplacements s’annulent quand on appuie une fois sur chaque touche.',
      checks: ['Au drapeau vert, x vaut 0.', 'Appuie sur → puis sur ←. Le compteur affiche 20, puis 0.'],
    },
    build(context, solved) {
      const {cube} = context;
      addCoordinateMonitor(context, 'Carré', 'x', 0);
      atStart(context);
      for (const [key, distance, y] of [['right arrow', STEP, 196], ['left arrow', -STEP, 374]]) {
        const move = cube.changeX(distance);
        if (solved) onKey(cube, key, y, move);
        else {
          onKey(cube, key, y);
          cube.top(move, y + 94, 65);
        }
      }
    },
    check({cube}, tools) {
      return [movesHorizontally(cube, tools, 1), movesHorizontally(cube, tools, -1)];
    },
  },
  {
    id: 'suite-changer-etage',
    title: 'Change d’étage au clavier',
    topic: 'Abscisse et ordonnée',
    subtitle: 'Flèche haut place Carré à y = −40. Flèche bas le ramène à y = −100. Le carré reste à la même abscisse.',
    goals: [
      { label: 'Monter à y = −40', help: 'Teste Flèche haut, puis appuie une deuxième fois. « Mettre y à » donne une position fixe.' },
      { label: 'Revenir à y = −100', help: 'Ajoute l’événement Flèche bas et un bloc « mettre y à ». Observe le compteur après deux appuis.' },
    ],
    correction: {
      explanation: 'Sous Flèche haut, utilise « mettre y à −40 ». Sous Flèche bas, utilise « mettre y à −100 ». L’instruction fixe y sans modifier x.',
      checks: ['Appuie deux fois sur ↑. Le compteur reste à −40 au deuxième appui.', 'Appuie sur ↓. Carré revient à y = −100 sans bouger horizontalement.'],
    },
    build(context, solved) {
      const {cube} = context;
      addCoordinateMonitor(context, 'Carré', 'y', GROUND);
      atStart(context);
      onKey(cube, 'up arrow', 196, cube.setY(PLATFORM));
      if (solved) onKey(cube, 'down arrow', 356, cube.setY(GROUND));
    },
    check({cube}, tools) {
      return [atLevel(cube, tools, 'up arrow', PLATFORM), atLevel(cube, tools, 'down arrow', GROUND)];
    },
  },
  {
    id: 'suite-limites-scene',
    title: 'Délimite le terrain de jeu',
    topic: 'Conditions et limites',
    subtitle: 'Carré avance par pas de 20. Pose deux conditions pour le bloquer à x = −160 et x = 160, tout en lui laissant la possibilité de repartir en sens inverse.',
    goals: [
      { label: 'Respecter la limite droite', help: 'Place le déplacement de 20 dans le « si » du côté droit, puis accroche le « si » à la touche. Pars du centre et vérifie que le neuvième appui ne fait plus avancer Carré.' },
      { label: 'Respecter la limite gauche', help: 'Place le déplacement de −20 dans l’autre « si ». À x = −160, la flèche gauche est bloquée et la flèche droite reste utilisable.' },
    ],
    correction: {
      explanation: 'Place chaque déplacement dans une condition. Vers la droite, avance si x ne dépasse pas 140 avant le pas. Vers la gauche, recule si x ne descend pas sous −140 avant le pas. Carré peut atteindre les deux limites sans les dépasser.',
      checks: ['Au drapeau, x vaut 0. Après huit pas à droite, x vaut 160. Le neuvième appui laisse x à 160.', 'Recommence à gauche pour atteindre −160. Dans les deux cas, la touche inverse permet de s’éloigner de la limite.'],
    },
    build(context, solved) {
      const {cube} = context;
      addCoordinateMonitor(context, 'Carré', 'x', 0);
      atStart(context);
      for (const [key, direction, y] of [['right arrow', 1, 196], ['left arrow', -1, 465]]) {
        const move = cube.changeX(direction * STEP);
        const guard = limitBlock(cube, direction, solved ? move : undefined);
        if (solved) onKey(cube, key, y, guard);
        else {
          onKey(cube, key, y, move);
          cube.top(guard, y + 143, 63);
        }
      }
    },
    check({cube}, tools) {
      return [respectsLimit(cube, tools, 1), respectsLimit(cube, tools, -1)];
    },
  },
  {
    id: 'suite-patrouille',
    title: 'Programme un aller-retour',
    topic: 'Boucles et temporisation',
    subtitle: 'Avec Espace, déplace Carré de x = −100 à x = 0 en quatre pas de 25. Attends 0,5 seconde au milieu, puis fais le trajet inverse.',
    goals: [
      { label: 'Avancer en quatre pas', help: 'Sous le placement de départ, emboîte « répéter 4 fois ». À l’intérieur, ajoute 25 à x puis attends 0,1 seconde pour qu’on voie chaque pas.' },
      { label: 'Attendre au milieu', help: 'Place une attente de 0,5 seconde après la première boucle. Avec Espace, regarde la pause à x = 0.' },
      { label: 'Revenir en quatre pas', help: 'Sous l’attente, ajoute une seconde boucle de quatre tours. À chaque tour, retire 25 à x puis attends 0,1 seconde.' },
    ],
    correction: {
      explanation: 'Sous Espace, place Carré à x = −100 et y = −100. Répète quatre fois « ajouter 25 à x » puis « attendre 0,1 seconde ». Attends 0,5 seconde hors de la boucle, puis répète quatre pas de −25 avec une pause de 0,1 seconde par pas.',
      checks: ['Le compteur indique −75, −50, −25 puis 0. Carré marque une pause au milieu.', 'À la fin de la seconde boucle, x vaut à nouveau −100.'],
    },
    build(context, solved) {
      const {cube} = context;
      addCoordinateMonitor(context, 'Carré', 'x', -100);
      atStart(context, -100);
      const start = cube.go(-100, GROUND);
      const outgoing = cube.repeat(4, solved ? stepRun(cube, 1) : undefined);
      if (solved) {
        const returning = cube.repeat(4, stepRun(cube, -1));
        onKey(cube, 'space', 185, start, outgoing, cube.wait(.5), returning);
      } else {
        onKey(cube, 'space', 185, start);
        cube.top(outgoing, 345, 63);
      }
    },
    check({cube}, {traceProject, close}) {
      const trace = traceProject(cube, 'space', { x: 82, y: -16 });
      if (!trace.readable || trace.stopped) return [false, false, false];
      const outgoing = matchingRepeat(trace, -100, 0);
      const returning = matchingRepeat(trace, 0, -100);
      const midpoint = outgoing && trace.moves[outgoing.end - 1];
      const returnMove = trace.moves[outgoing?.end];
      const pause = midpoint && trace.waits.some(wait => wait.step > midpoint.step && close(wait.x, 0) &&
        close(wait.seconds, .5) && (!returnMove || wait.step < returnMove.step));
      const finishes = returning && (!outgoing || outgoing.end <= returning.start) &&
        close(trace.state.x, -100) && close(trace.state.y, GROUND);
      return [Boolean(outgoing), Boolean(pause), Boolean(finishes)];
    },
  },
  {
    id: 'suite-telecommande',
    title: 'Construis une télécommande',
    topic: 'Mini-programme',
    subtitle: 'Programme les flèches pour avancer à gauche ou à droite de 20 et changer d’étage. Avec R, ramène Carré au point de départ.',
    goals: [
      { label: 'Commander les déplacements horizontaux', help: 'Flèche gauche retire 20 à x et Flèche droite ajoute 20 à x. Garde Carré entre x = −160 et x = 160.' },
      { label: 'Choisir l’étage', help: 'Flèche haut fixe y à −40. Flèche bas fixe y à −100. Les deux touches laissent x inchangé.' },
      { label: 'Revenir au départ', help: 'Avec R, place Carré à x = 0 et y = −100. Essaie après avoir changé à la fois x et y.' },
    ],
    correction: {
      explanation: 'Utilise un événement par touche. Les flèches gauche et droite font varier x par pas de 20 à l’intérieur des limites. Les flèches haut et bas fixent y à −40 ou −100. Sous R, utilise « aller à x : 0 y : −100 ».',
      checks: ['Depuis le départ, appuie sur → puis ↑. Les compteurs affichent x = 20 et y = −40.', 'Appuie sur R. Les compteurs reviennent à x = 0 et y = −100.', 'Vérifie aussi les deux limites horizontales, au sol et à l’étage.'],
    },
    build(context, solved) {
      const {cube} = context;
      addCoordinateMonitor(context, 'Carré', 'x', 0);
      addCoordinateMonitor(context, 'Carré', 'y', GROUND);
      atStart(context);
      if (!solved) return;
      onKey(cube, 'right arrow', 196, limitBlock(cube, 1, cube.changeX(STEP)));
      onKey(cube, 'left arrow', 440, limitBlock(cube, -1, cube.changeX(-STEP)));
      onKey(cube, 'up arrow', 700, cube.setY(PLATFORM));
      onKey(cube, 'down arrow', 856, cube.setY(GROUND));
      onKey(cube, 'r', 1012, cube.go(0, GROUND));
    },
    check({cube}, tools) {
      const returns = [{ x: 60, y: PLATFORM }, { x: -120, y: PLATFORM }]
        .every(from => keyReaches(cube, tools, 'r', from, { x: 0, y: GROUND }));
      return [
        respectsLimit(cube, tools, 1) && respectsLimit(cube, tools, -1),
        atLevel(cube, tools, 'up arrow', PLATFORM) && atLevel(cube, tools, 'down arrow', GROUND),
        returns,
      ];
    },
  },
];
