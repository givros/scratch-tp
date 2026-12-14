import {addBroadcast, addVariable, attachBranches} from './extension-tools.js';

const ground = -100;
const cubeX = -145;
const obstacleX = 225;
const obstacleY = -102;
const exit = -230;
const WIN = 'Partie gagnée !';

function fromFlag(program, ...blocks) {
  program.top(program.chain(program.flag(), ...blocks));
}

function resetObstacle(program) {
  return program.go(obstacleX, obstacleY);
}

function stopGame(program, key) {
  return program.add('control_stop', key, {}, {STOP_OPTION: ['all', null]}, {
    mutation: {tagName: 'mutation', children: [], hasnext: 'false'},
  });
}

function crossing(program) {
  return program.until(program.compare('lt', 'x', exit), program.chain(program.changeX(-6), program.wait(.04)));
}

function passingObstacle(obstacle, passage, dispatch) {
  const cross = crossing(obstacle);
  const send = obstacle.send(passage);
  const home = resetObstacle(obstacle);
  if (!dispatch) obstacle.top(send, 550);
  const trip = dispatch ? obstacle.chain(cross, send, home) : obstacle.chain(cross, home);
  fromFlag(obstacle, resetObstacle(obstacle), obstacle.forever(trip));
}

function guardedJump(cube) {
  const rise = cube.repeat(8, cube.chain(cube.changeY(8), cube.wait(.03)));
  const fall = cube.repeat(8, cube.chain(cube.changeY(-8), cube.wait(.03)));
  const jump = cube.when(cube.compare('equals', 'y', ground), cube.chain(rise, cube.wait(.65), fall));
  cube.top(cube.chain(cube.key('space'), jump), 520);
}

function messageOf(stage, name) {
  return Object.values(stage?.variables ?? {}).find(variable =>
    variable.type === 'broadcast_msg' && variable.name.toLowerCase() === name.toLowerCase());
}

function passSignal({obstacle, stage}, helpers) {
  const {traceProject, OBSTACLE_START, sameBroadcast, close} = helpers;
  const message = messageOf(stage, 'Passage');
  if (!message) return false;
  const trace = traceProject(obstacle, 'flag', OBSTACLE_START, {foreverTurns: 2});
  const sent = trace.broadcasts;
  return trace.readable && !trace.stopped && sent.length === 2 &&
    sent.every(signal => sameBroadcast(signal, message) && signal.x < exit) &&
    trace.foreverLoops.some(turns => turns.length === 2) && close(trace.state.x, obstacleX);
}

function countOnPass({cube, stage}, helpers) {
  const {globalVariable, traceProject, variableEquals, START} = helpers;
  const score = globalVariable(stage, ['score']);
  const message = messageOf(stage, 'Passage');
  if (!score || !message) return false;
  const reset = traceProject(cube, 'flag', START, {variables: {[score.id]: 4}});
  return reset.readable && variableEquals(reset, score.id, 0) && [0, 4].every(value => {
    const trace = traceProject(cube, message, START, {variables: {[score.id]: value}});
    return trace.readable && trace.writes.filter(write => write.id === score.id).length === 1 &&
      variableEquals(trace, score.id, value + 1);
  });
}

function victory(program, score, threshold = 3) {
  return program.when(program.compareVariable('gt', score, threshold - 1),
    program.chain(program.say(WIN, 2), stopGame(program, 'stop-win')));
}

function victoryResult(trace, won) {
  return trace.readable && trace.stopped === won && (won
    ? trace.speeches.some(line => line.text.toLowerCase().includes('gagn') && line.seconds >= 1)
    : trace.speeches.length === 0);
}

export const arcadeMissions = [
  {
    id: 'suite-passages', title: 'Compte les traversées', topic: 'Message et score', includeObstacle: true, actor: 'Obstacle',
    subtitle: 'Fais gagner un point à Carré chaque fois qu’Obstacle termine sa traversée vers la gauche.',
    goals: [
      {label: 'Envoyer « Passage » en fin de trajet', actor: 'Obstacle', help: 'Glisse « envoyer à tous Passage » juste sous « répéter jusqu’à ce que… », avant le bloc qui ramène Obstacle à droite. Ces blocs restent dans « répéter indéfiniment ».'},
      {label: 'Ajouter 1 à Score', actor: 'Carré', help: 'Place le bloc « ajouter 1 à Score », déjà posé dans la zone de code, sous « quand je reçois Passage ». Clique sur le drapeau. Après deux traversées, Score doit afficher 2.'},
    ],
    correction: {
      explanation: 'Obstacle parcourt la scène. À gauche, il envoie Passage avant de revenir à droite. Quand Carré reçoit ce message, il ajoute exactement 1 à Score.',
      checks: ['Au drapeau, Score repart de 0.', 'Regarde deux traversées complètes. Score affiche 1, puis 2.'],
    },
    build(context, solved) {
      const {cube, obstacle} = context;
      const score = addVariable(context, 'Score');
      const passage = addBroadcast(context, 'Passage');
      passingObstacle(obstacle, passage, solved);
      fromFlag(cube, cube.setVariable(score, 0));
      const receive = cube.receive(passage);
      const add = cube.changeVariable(score, 1);
      if (solved) cube.top(cube.chain(receive, add), 165);
      else {
        cube.top(receive, 165);
        cube.top(add, 270);
      }
    },
    check(characters, helpers) {
      return [passSignal(characters, helpers), countOnPass(characters, helpers)];
    },
  },
  {
    id: 'suite-vitesse-score', title: 'Accélère avec le score', topic: 'Deux vitesses', includeObstacle: true, actor: 'Obstacle',
    subtitle: 'Fais défiler Obstacle plus vite à partir de 2 points. Pour essayer, appuie sur Espace pour ajouter un point.',
    goals: [
      {label: 'Défiler lentement à 0 ou 1 point', actor: 'Obstacle', help: 'Le test « Score > 1 » est déjà en place. Glisse « ajouter −4 à x » sous « sinon ». Lance le jeu. Avec 0 puis 1 point, la vitesse doit rester la même.'},
      {label: 'Accélérer dès 2 points', actor: 'Obstacle', help: 'Glisse « ajouter −8 à x » sous « alors ». Appuie sur Espace jusqu’à atteindre 2 points. Obstacle doit aller plus vite et revenir à droite après chaque traversée.'},
    ],
    correction: {
      explanation: 'Dans le défilement d’Obstacle, teste chaque tour si Score est supérieur à 1. Avance de −8 si le test est vrai, et de −4 sous sinon. Le retour à droite et la courte attente restent dans la boucle.',
      checks: ['Lance le drapeau. Avec 0 puis 1 point, le défilement reste lent.', 'Appuie à nouveau sur Espace. Dès 2 points, l’obstacle accélère.'],
    },
    build(context, solved) {
      const {cube, obstacle} = context;
      const score = addVariable(context, 'Score');
      fromFlag(cube, cube.setVariable(score, 0));
      cube.top(cube.chain(cube.key('space'), cube.changeVariable(score, 1)), 165);
      const test = obstacle.compareVariable('gt', score, 1);
      const slow = obstacle.changeX(-4);
      const fast = obstacle.changeX(-8);
      const select = solved ? attachBranches(obstacle, test, fast, slow) : obstacle.whenElse(test);
      const restart = obstacle.when(obstacle.compare('lt', 'x', exit), resetObstacle(obstacle));
      fromFlag(obstacle, resetObstacle(obstacle), obstacle.forever(obstacle.chain(select, restart, obstacle.wait(.04))));
      if (!solved) {
        obstacle.top(slow, 610);
        obstacle.top(fast, 690);
      }
    },
    check({obstacle, stage}, {globalVariable, traceProject, close, OBSTACLE_START}) {
      const score = globalVariable(stage, ['score']);
      if (!score) return [false, false];
      const speedAt = (value, speed) => {
        const run = traceProject(obstacle, 'flag', OBSTACLE_START, {foreverTurns: 120, variables: {[score.id]: value}});
        const movements = run.moves.filter(move => move.dx < 0);
        return run.readable && !run.stopped && movements.length > 100 &&
          movements.every(move => close(move.dx, speed)) &&
          run.moves.some(move => move.x < exit) && run.moves.some(move => move.dx > 400);
      };
      return [[0, 1].every(value => speedAt(value, -4)), [2, 5].every(value => speedAt(value, -8))];
    },
  },
  {
    id: 'suite-pause', title: 'Ajoute une touche pause', topic: 'État du jeu', includeObstacle: true,
    subtitle: 'Programme la touche P. Un appui met Obstacle en pause. Le suivant le fait repartir du même endroit.',
    goals: [
      {label: 'Changer la valeur de Pause avec P', actor: 'Carré', help: 'Sous le bloc jaune de la touche P, ajoute « si… sinon ». Si Pause vaut 0, mets-la à 1. Sinon, remets-la à 0.'},
      {label: 'Déplacer Obstacle quand Pause vaut 0', actor: 'Obstacle', help: 'Dans la grande boucle, place « ajouter −6 à x » et le retour à droite dans « si Pause = 0 ». Laisse le bloc « attendre » après ce « si ». Essaie P deux fois pendant une traversée.'},
    ],
    correction: {
      explanation: 'Au drapeau, Pause vaut 0. P change 0 en 1 et 1 en 0. Obstacle ne défile que si Pause vaut 0. L’attente reste dans la boucle, même en pause.',
      checks: ['Pendant une traversée, appuie sur P. Obstacle s’immobilise et Pause affiche 1.', 'Appuie de nouveau sur P. Obstacle repart de cette position.'],
    },
    build(context, solved) {
      const {cube, obstacle} = context;
      const pause = addVariable(context, 'Pause');
      fromFlag(cube, cube.setVariable(pause, 0));
      const toggle = cube.key('p');
      if (solved) cube.chain(toggle, attachBranches(cube, cube.compareVariable('equals', pause, 0),
        cube.setVariable(pause, 1), cube.setVariable(pause, 0)));
      cube.top(toggle, 165);
      const steps = [obstacle.changeX(-6), obstacle.when(obstacle.compare('lt', 'x', exit), resetObstacle(obstacle))];
      const loop = solved ? [obstacle.when(obstacle.compareVariable('equals', pause, 0), obstacle.chain(...steps))] : steps;
      fromFlag(obstacle, resetObstacle(obstacle), obstacle.forever(obstacle.chain(...loop, obstacle.wait(.05))));
    },
    check({cube, obstacle, stage}, {globalVariable, traceProject, variableEquals, close, START, OBSTACLE_START}) {
      const pause = globalVariable(stage, ['pause']);
      if (!pause) return [false, false];
      const flag = traceProject(cube, 'flag', START, {variables: {[pause.id]: 1}});
      const toggle = flag.readable && variableEquals(flag, pause.id, 0) && [0, 1].every(value => {
        const press = traceProject(cube, 'p', START, {variables: {[pause.id]: value}});
        return press.readable && !press.stopped && variableEquals(press, pause.id, 1 - value);
      });
      const test = value => traceProject(obstacle, 'flag', OBSTACLE_START, {foreverTurns: 5, variables: {[pause.id]: value}});
      const run = test(0);
      const waiting = test(1);
      const stopped = waiting.moves.every(move => close(move.dx, 0));
      const scrolls = run.moves.filter(move => close(move.dx, -6)).length === 5;
      return [toggle, run.readable && waiting.readable && !waiting.stopped && scrolls && stopped];
    },
  },
  {
    id: 'suite-victoire', title: 'Fais gagner à trois points', topic: 'Condition de victoire',
    subtitle: 'Espace ajoute déjà un point. Au troisième point, fais dire « Partie gagnée ! » à Carré, puis arrête le projet.',
    goals: [
      {label: 'Laisser jouer à 1 et 2 points', help: 'Sous « ajouter 1 à Score », place un bloc « si » qui teste « Score > 2 ». Le message doit être dans le « si » pour que Carré reste silencieux aux deux premiers appuis.'},
      {label: 'Annoncer la victoire puis arrêter', help: 'Dans le « si », insère « dire Partie gagnée ! pendant 2 secondes », puis « stop tout ». Clique sur le drapeau et essaie trois appuis sur Espace.'},
    ],
    correction: {
      explanation: 'Sous Espace, ajoute 1 à Score avant de tester sa valeur. Si Score est supérieur à 2, affiche la victoire deux secondes et arrête le projet. Le drapeau remet Score à zéro.',
      checks: ['Deux appuis sur Espace affichent 2 sans terminer la partie.', 'Le troisième appui annonce la victoire. Le drapeau remet le score à zéro pour rejouer.'],
    },
    build(context, solved) {
      const {cube} = context;
      const score = addVariable(context, 'Score');
      fromFlag(cube, cube.setVariable(score, 0));
      const blocks = [cube.changeVariable(score, 1)];
      if (solved) blocks.push(victory(cube, score));
      cube.top(cube.chain(cube.key('space'), ...blocks), 165);
    },
    check({cube, stage}, {globalVariable, traceProject, variableEquals, START}) {
      const score = globalVariable(stage, ['score']);
      if (!score) return [false, false];
      const trace = value => traceProject(cube, 'space', START, {variables: {[score.id]: value}});
      const test = (value, won) => {
        const result = trace(value);
        return variableEquals(result, score.id, value + 1) && victoryResult(result, won);
      };
      return [[0, 1].every(value => test(value, false)), [2, 4].every(value => test(value, true))];
    },
  },
  {
    id: 'suite-mini-jeu', title: 'Termine un jeu en trois passages', topic: 'Mini-programme', includeObstacle: true,
    subtitle: 'Le saut et le défilement sont déjà prêts. Ajoute un point par obstacle évité, la victoire à 3 points et l’arrêt si Carré touche Obstacle.',
    goals: [
      {label: 'Compter un point par passage', actor: 'Carré', help: 'Obstacle envoie « Passage » quand il arrive à gauche. Dans le code de Carré, complète « quand je reçois Passage » avec le bloc qui ajoute un point à Score.'},
      {label: 'Annoncer la victoire à 3 points', actor: 'Carré', help: 'Après le bloc qui ajoute le point, teste si Score dépasse 2. Dans ce cas, affiche « Partie gagnée ! », puis arrête tout. Tu peux reprendre le « si » de la mission 56.'},
      {label: 'Arrêter le jeu au contact', actor: 'Carré', help: 'Dans le script du drapeau, après les blocs de départ, ajoute une boucle qui vérifie le contact avec Obstacle. Prends « touche … ? » dans Capteurs et choisis Obstacle. Si le test est vrai, arrête tout.'},
      {label: 'Vérifier le saut déjà fourni', actor: 'Carré', help: 'Lance le jeu et essaie Espace quand Obstacle approche. Carré doit monter puis retomber. Si tu appuies encore en plein saut, il ne doit pas remonter.'},
    ],
    correction: {
      explanation: 'Le drapeau place les personnages et met Score à 0. Carré saute depuis le sol avec Espace et surveille le contact. Obstacle défile en boucle et envoie Passage à gauche. Carré ajoute un point à la réception et gagne après trois passages.',
      checks: ['Lance, puis laisse l’obstacle toucher Carré. La partie s’arrête avec un score de 0.', 'Relance, puis passe au-dessus de trois obstacles. Le score atteint 3 et la victoire s’affiche.'],
    },
    build(context, solved) {
      const {cube, obstacle} = context;
      const score = addVariable(context, 'Score');
      const passage = addBroadcast(context, 'Passage');
      passingObstacle(obstacle, passage, true);
      const start = [cube.go(cubeX, ground), cube.setVariable(score, 0), cube.wait(.1)];
      if (solved) start.push(cube.forever(cube.when(cube.touching('Obstacle'), stopGame(cube, 'stop-loss'))));
      fromFlag(cube, ...start);
      const receive = cube.receive(passage);
      if (solved) cube.chain(receive, cube.changeVariable(score, 1), victory(cube, score));
      cube.top(receive, 1170);
      guardedJump(cube);
    },
    check(characters, helpers) {
      const {cube, obstacle, stage} = characters;
      const {globalVariable, traceProject, variableEquals, START, close} = helpers;
      const score = globalVariable(stage, ['score']);
      const passage = messageOf(stage, 'Passage');
      if (!score || !passage) return [false, false, false, false];
      const test = (value, won) => {
        const result = traceProject(cube, passage, START, {variables: {[score.id]: value}});
        return variableEquals(result, score.id, value + 1) && victoryResult(result, won);
      };
      const facts = contact => ({contact, touchingName: obstacle.getName()});
      const collision = traceProject(cube, 'flag', START, facts(true));
      const clear = traceProject(cube, 'flag', START, facts(false));
      const jump = traceProject(cube, 'space', START);
      const airborne = traceProject(cube, 'space', {...START, y: -52});
      return [
        passSignal(characters, helpers) && countOnPass(characters, helpers) && [0, 1].every(value => test(value, false)),
        [2, 4].every(value => test(value, true)),
        collision.readable && collision.stopped && clear.readable && !clear.stopped,
        jump.readable && !jump.stopped && jump.moves.some(move => move.y >= -36) && close(jump.state.y, ground) &&
          airborne.readable && !airborne.stopped && airborne.moves.length === 0,
      ];
    },
  },
];
