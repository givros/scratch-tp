import {addBroadcast, addCoordinateMonitor, addVariable} from './extension-tools.js';

function stack(program, event, y, ...commands) {
  program.top(program.chain(event, ...commands), y);
}

function connectOrSeparate(program, event, y, command, solved) {
  stack(program, event, y, ...(solved ? [command] : []));
  if (!solved) program.top(command, y + 78, 70);
}

function broadcast(stage, name) {
  return Object.values(stage?.variables ?? {}).find(variable =>
    variable.type === 'broadcast_msg' && variable.name.toLowerCase() === name.toLowerCase());
}

function sends(trace, message, sameBroadcast) {
  return trace.readable && trace.broadcasts.some(sent => sameBroadcast(sent, message));
}

function says(trace, expected) {
  return trace.readable && trace.speeches.some(speech =>
    speech.text.trim().toLowerCase() === expected.toLowerCase() && speech.seconds >= 1);
}

export const signalMissions = [
  {
    id: 'suite-appel',
    title: 'Fais répondre l’obstacle',
    topic: 'Message et réponse',
    subtitle: 'Fais dire « Reçu ! » à Obstacle quand tu appuies sur D.',
    includeObstacle: true,
    goals: [
      {label: 'Envoyer « Appel » avec D', actor: 'Carré', help: 'Dans le code de Carré, les deux blocs sont déjà posés. Glisse « envoyer à tous Appel » sous le bloc jaune de la touche D.'},
      {label: 'Afficher la bulle « Reçu ! »', actor: 'Obstacle', help: 'Emboîte le bloc violet déjà posé sous « quand je reçois Appel ». Appuie sur D. Obstacle doit dire « Reçu ! » pendant une seconde.'},
    ],
    correction: {
      explanation: 'Chez Carré, la touche D envoie « Appel ». Chez Obstacle, le bloc « quand je reçois Appel » lance la bulle « Reçu ! » pendant une seconde.',
      checks: ['Appuie sur D. La bulle « Reçu ! » apparaît au-dessus d’Obstacle.', 'Le drapeau vert et la touche Espace ne déclenchent pas la bulle.'],
    },
    build(context, solved) {
      const {cube, obstacle} = context;
      const call = addBroadcast(context, 'Appel');
      connectOrSeparate(cube, cube.key('d'), 44, cube.send(call), solved);
      connectOrSeparate(obstacle, obstacle.receive(call), 44, obstacle.say('Reçu !', 1), solved);
    },
    check({cube, obstacle, stage}, {traceProject, START, OBSTACLE_START, sameBroadcast}) {
      const call = broadcast(stage, 'Appel');
      if (!call) return [false, false];
      const press = key => traceProject(cube, key, START);
      const reply = traceProject(obstacle, call, OBSTACLE_START);
      const atFlag = traceProject(obstacle, 'flag', OBSTACLE_START);
      return [
        sends(press('d'), call, sameBroadcast) && !sends(press('space'), call, sameBroadcast) && !sends(press('flag'), call, sameBroadcast),
        says(reply, 'Reçu !') && atFlag.readable && !atFlag.speeches.length,
      ];
    },
  },
  {
    id: 'suite-deux-signaux',
    title: 'Pilote l’obstacle avec deux messages',
    topic: 'Deux événements',
    subtitle: 'La flèche gauche place déjà Obstacle à x = −80. Avec la flèche droite, fais-le aller à x = 120.',
    includeObstacle: true,
    goals: [
      {label: 'Envoyer « Droite » avec →', actor: 'Carré', help: 'Le bloc jaune de la flèche droite est déjà posé. Ajoute « envoyer à tous … » depuis la catégorie Événements, puis choisis « Droite » dans le menu du bloc.'},
      {label: 'Placer Obstacle à x = 120', actor: 'Obstacle', help: 'Sous « quand je reçois Droite », ajoute « mettre x à 120 » depuis la catégorie Mouvement. Essaie les deux flèches et lis x sur la scène.'},
    ],
    correction: {
      explanation: 'Carré a un script par flèche. Chacun envoie son propre message. Obstacle a un script par message reçu. Chaque script règle seulement son abscisse.',
      checks: ['Flèche gauche place Obstacle à x = −80. Flèche droite le place à x = 120.', 'Alterne les deux flèches. Obstacle conserve la même hauteur.'],
    },
    build(context, solved) {
      const {cube, obstacle} = context;
      const left = addBroadcast(context, 'Gauche');
      const right = addBroadcast(context, 'Droite');
      addCoordinateMonitor(context, 'Obstacle', 'x', 225);
      stack(cube, cube.key('left arrow'), 44, cube.send(left));
      stack(cube, cube.key('right arrow'), 174, ...(solved ? [cube.send(right)] : []));
      stack(obstacle, obstacle.receive(left), 44, obstacle.setX(-80));
      stack(obstacle, obstacle.receive(right), 174, ...(solved ? [obstacle.setX(120)] : []));
    },
    check({cube, obstacle, stage}, {traceProject, START, OBSTACLE_START, sameBroadcast, close}) {
      const left = broadcast(stage, 'Gauche');
      const right = broadcast(stage, 'Droite');
      if (!left || !right) return [false, false];
      const directions = [[left, right, 'left arrow', -80], [right, left, 'right arrow', 120]];
      return [
        directions.every(([message, other, key]) => {
          const trace = traceProject(cube, key, START);
          return sends(trace, message, sameBroadcast) && !sends(trace, other, sameBroadcast);
        }),
        directions.every(([message, , , x]) => {
          const initial = {...OBSTACLE_START, x: 30};
          const trace = traceProject(obstacle, message, initial);
          return trace.readable && close(trace.state.x, x) && close(trace.state.y, initial.y);
        }),
      ];
    },
  },
  {
    id: 'suite-visibilite',
    title: 'Affiche ou masque l’obstacle',
    topic: 'Apparence et messages',
    subtitle: 'Fais disparaître Obstacle avec M et revenir au même endroit avec A. Carré envoie déjà les messages.',
    includeObstacle: true,
    actor: 'Obstacle',
    goals: [
      {label: 'Cacher Obstacle avec M', actor: 'Obstacle', help: 'Dans Apparence, prends « cacher » et glisse-le sous le bloc « quand je reçois Masque » déjà posé. Appuie sur M pour vérifier.'},
      {label: 'Montrer Obstacle avec A', actor: 'Obstacle', help: 'Dans Apparence, prends « montrer ». Place-le sous « quand je reçois Affiche ». Essaie M, puis A.'},
    ],
    correction: {
      explanation: 'Chez Obstacle, « quand je reçois Masque » lance « cacher ». « Quand je reçois Affiche » lance « montrer ». Les messages sont déjà envoyés par Carré.',
      checks: ['Appuie sur M. Obstacle disparaît.', 'Appuie ensuite sur A. Obstacle redevient visible à la même position.'],
    },
    build(context, solved) {
      const {cube, obstacle} = context;
      const hide = addBroadcast(context, 'Masque');
      const show = addBroadcast(context, 'Affiche');
      stack(cube, cube.key('m'), 44, cube.send(hide));
      stack(cube, cube.key('a'), 174, cube.send(show));
      stack(obstacle, obstacle.receive(hide), 44, ...(solved ? [obstacle.add('looks_hide')] : []));
      stack(obstacle, obstacle.receive(show), 174, ...(solved ? [obstacle.add('looks_show')] : []));
    },
    check({cube, obstacle, stage}, {traceProject, START, OBSTACLE_START, sameBroadcast, close}) {
      return [
        ['Masque', 'm', false],
        ['Affiche', 'a', true],
      ].map(([name, key, visible]) => {
        const message = broadcast(stage, name);
        if (!message || !sends(traceProject(cube, key, START), message, sameBroadcast)) return false;
        const trace = traceProject(obstacle, message, {...OBSTACLE_START, visible: !visible});
        return trace.readable && trace.state.visible === visible &&
          close(trace.state.x, OBSTACLE_START.x) && close(trace.state.y, OBSTACLE_START.y);
      });
    },
  },
  {
    id: 'suite-accord',
    title: 'Attends l’accord de l’obstacle',
    topic: 'Condition et réponse',
    subtitle: 'Programme la réponse de Carré. Après le drapeau vert, D seul ne doit afficher aucune bulle. Avec P puis D, Carré doit dire « On y va ! ».',
    includeObstacle: true,
    goals: [
      {label: 'Envoyer « Accord » si Prêt vaut 1', actor: 'Obstacle', help: 'Pars du bloc « quand je reçois Demande » déjà posé. Mets l’envoi d’« Accord » dans un « si » qui teste Prêt = 1. Carré règle déjà Prêt avec P.'},
      {label: 'Dire « On y va ! » après « Accord »', actor: 'Carré', help: 'Le bloc « quand je reçois Accord » est prêt. Ajoute le bloc violet qui affiche « On y va ! » pendant une seconde.'},
    ],
    correction: {
      explanation: 'Carré remet Prêt à 0 au drapeau, passe Prêt à 1 avec P et envoie « Demande » avec D. À la réception, Obstacle teste Prêt = 1 avant de renvoyer « Accord ». Le message de retour fait parler Carré.',
      checks: ['Après le drapeau vert, appuie sur D. Carré reste silencieux tant que Prêt vaut 0.', 'Appuie sur P, puis sur D. Carré affiche « On y va ! ». Le drapeau remet Prêt à 0.'],
    },
    build(context, solved) {
      const {cube, obstacle} = context;
      const ready = addVariable(context, 'Prêt');
      const request = addBroadcast(context, 'Demande');
      const approval = addBroadcast(context, 'Accord');
      stack(cube, cube.flag(), 44, cube.setVariable(ready, 0));
      stack(cube, cube.key('p'), 166, cube.setVariable(ready, 1));
      stack(cube, cube.key('d'), 288, cube.send(request));
      stack(cube, cube.receive(approval), 410, ...(solved ? [cube.say('On y va !', 1)] : []));
      const receive = obstacle.receive(request);
      if (!solved) {
        obstacle.top(receive);
        return;
      }
      const readyCheck = obstacle.compareVariable('equals', ready, 1);
      stack(obstacle, receive, 44, obstacle.when(readyCheck, obstacle.send(approval)));
    },
    check({cube, obstacle, stage}, {traceProject, START, OBSTACLE_START, sameBroadcast, globalVariable, variableEquals}) {
      const ready = globalVariable(stage, ['prêt']);
      const request = broadcast(stage, 'Demande');
      const approval = broadcast(stage, 'Accord');
      if (!ready || !request || !approval) return [false, false];
      const press = (key, readyValue) => traceProject(cube, key, START, {variables: {[ready.id]: readyValue}});
      const receive = readyValue => traceProject(obstacle, request, OBSTACLE_START, {variables: {[ready.id]: readyValue}});
      const starts = press('flag', 1);
      const enables = press('p', 0);
      const allowed = receive(1);
      const refused = [receive(0), receive(2)];
      const asks = [press('d', 0), press('d', 1)];
      return [
        starts.readable && variableEquals(starts, ready.id, 0) && enables.readable && variableEquals(enables, ready.id, 1) &&
          asks.every(trace => sends(trace, request, sameBroadcast)) && sends(allowed, approval, sameBroadcast) &&
          refused.every(trace => trace.readable && !sends(trace, approval, sameBroadcast)),
        says(traceProject(cube, approval, START), 'On y va !') &&
          [starts, enables, ...asks].every(trace => trace.readable && !trace.speeches.length),
      ];
    },
  },
  {
    id: 'suite-nouvelle-manche',
    title: 'Relance une manche avec une seule touche',
    topic: 'Mini-programme à deux personnages',
    subtitle: 'Teste T pour déplacer Carré et cacher Obstacle. Programme R pour remettre les personnages au départ et le score à zéro.',
    includeObstacle: true,
    goals: [
      {label: 'Envoyer « Nouvelle manche » avec R', actor: 'Carré', help: 'Crée un script pour R dans le code de Carré. Le message « Nouvelle manche » existe déjà dans le menu du bloc d’envoi.'},
      {label: 'Replacer Carré et remettre Score à 0', actor: 'Carré', help: 'Quand Carré reçoit « Nouvelle manche », il revient à x = −145, y = −100 et remet Score à 0.'},
      {label: 'Faire revenir Obstacle', actor: 'Obstacle', help: 'Le même message doit replacer Obstacle à x = 225, y = −102 et le rendre visible. Essaie T, puis R pour vérifier.'},
    ],
    correction: {
      explanation: 'Le script de R envoie « Nouvelle manche ». À la réception, Carré se replace à x = −145, y = −100 et règle Score à 0. Obstacle reçoit le même message, se place à x = 225, y = −102 et se montre.',
      checks: ['Appuie sur T. Score vaut 3, Carré se déplace et Obstacle disparaît.', 'Appuie sur R. Les deux personnages retrouvent leur position initiale, Obstacle réapparaît et Score indique 0.'],
    },
    build(context, solved) {
      const {cube, obstacle} = context;
      const score = addVariable(context, 'Score');
      const reset = addBroadcast(context, 'Nouvelle manche');
      stack(cube, cube.key('t'), 44, cube.setVariable(score, 3), cube.go(65, -100));
      stack(obstacle, obstacle.key('t'), 44, obstacle.go(15, -102), obstacle.add('looks_hide'));
      if (!solved) return;
      stack(cube, cube.key('r'), 212, cube.send(reset));
      stack(cube, cube.receive(reset), 336, cube.go(-145, -100), cube.setVariable(score, 0));
      stack(obstacle, obstacle.receive(reset), 212, obstacle.go(225, -102), obstacle.add('looks_show'));
    },
    check({cube, obstacle, stage}, {traceProject, START, OBSTACLE_START, sameBroadcast, globalVariable, variableEquals, close}) {
      const score = globalVariable(stage, ['score']);
      const reset = broadcast(stage, 'Nouvelle manche');
      if (!reset) return [false, false, false];
      const go = traceProject(cube, 'r', START);
      const restart = [3, 10].every(value => {
        if (!score) return false;
        const trace = traceProject(cube, reset, {x: 65, y: -70}, {variables: {[score.id]: value}});
        return trace.readable && close(trace.state.x, START.x) && close(trace.state.y, START.y) &&
          variableEquals(trace, score.id, 0);
      });
      const obstacleReset = traceProject(obstacle, reset, {x: 15, y: -50, visible: false});
      return [
        sends(go, reset, sameBroadcast),
        restart,
        obstacleReset.readable && obstacleReset.state.visible === true &&
          close(obstacleReset.state.x, OBSTACLE_START.x) && close(obstacleReset.state.y, OBSTACLE_START.y),
      ];
    },
  },
];
