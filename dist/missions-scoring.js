import {addVariable, attachBranches} from './extension-tools.js';

function fromKey(cube, key, y, ...blocks) {
  cube.top(cube.chain(cube.key(key), ...blocks), y);
}

function checkValues(cube, helpers, event, variable, cases) {
  const {START, traceProject, variableEquals} = helpers;
  return Boolean(variable && cases.every(([before, expected]) => {
    const trace = traceProject(cube, event, START, {variables: {[variable.id]: before}});
    return trace.readable && variableEquals(trace, variable.id, expected);
  }));
}

export const scoringMissions = [
  {
    id: 'suite-points-signes',
    title: 'Gagne et perds des points',
    topic: 'Nombres positifs et négatifs',
    subtitle: 'Le score part de 0 au drapeau. Avec →, gagne 3 points. Avec ←, perds 2 points, même si le score devient négatif.',
    goals: [
      {label: 'Remettre Score à 0', help: 'Le bloc du drapeau remet déjà Score à 0. Relance le drapeau après quelques essais pour vérifier.'},
      {label: 'Gagner 3 points', help: 'Sous la flèche droite, accroche un bloc Variables qui ajoute 3 à Score.'},
      {label: 'Perdre 2 points', help: 'Accroche un autre bloc « ajouter … à Score » sous la flèche gauche. Écris un nombre négatif pour retirer des points.'},
    ],
    correction: {
      explanation: 'Mets Score à 0 au drapeau. Accroche « ajouter 3 à Score » sous la flèche droite et « ajouter −2 à Score » sous la flèche gauche.',
      checks: ['Après le drapeau, appuie sur →, ←, puis ←. Le score indique 3, 1, puis −1.', 'Le drapeau ramène Score à 0.'],
    },
    build(context, solved) {
      const {cube} = context;
      const score = addVariable(context, 'Score');
      cube.top(cube.chain(cube.flag(), cube.setVariable(score, 0)));
      const gain = cube.changeVariable(score, 3);
      if (solved) {
        fromKey(cube, 'right arrow', 185, gain);
        fromKey(cube, 'left arrow', 320, cube.changeVariable(score, -2));
      } else {
        fromKey(cube, 'right arrow', 185);
        fromKey(cube, 'left arrow', 290);
        cube.top(gain, 400);
      }
    },
    check({cube, stage}, helpers) {
      const score = helpers.globalVariable(stage, ['score']);
      return [
        checkValues(cube, helpers, 'flag', score, [[9, 0]]),
        checkValues(cube, helpers, 'right arrow', score, [[0, 3], [4, 7], [-1, 2]]),
        checkValues(cube, helpers, 'left arrow', score, [[0, -2], [4, 2], [1, -1]]),
      ];
    },
  },
  {
    id: 'suite-score-plancher',
    title: 'Garde le score à zéro ou plus',
    topic: 'Condition de limite',
    subtitle: 'La touche → donne 3 points. Avec ←, retire 2 points si le score vaut au moins 2. Sinon, mets le score à 0.',
    goals: [
      {label: 'Retirer 2 points', help: 'Avec au moins 2 points, la flèche gauche doit soustraire 2. Essaie après avoir gagné plusieurs points avec →.'},
      {label: 'Éviter un score négatif', help: 'Regarde le « si… sinon » sous la flèche gauche. Si Score est inférieur à 2, mets-le à 0. Dans l’autre branche, retire 2.'},
    ],
    correction: {
      explanation: 'Sous la flèche gauche, teste « Score < 2 ». Si ce test est vrai, mets Score à 0. Sinon, ajoute −2 à Score.',
      checks: ['Après le drapeau, → donne 3 points, puis ← donne 1 point.', 'Deux autres appuis sur ← donnent 0, puis 0.'],
    },
    build(context, solved) {
      const {cube} = context;
      const score = addVariable(context, 'Score');
      cube.top(cube.chain(cube.flag(), cube.setVariable(score, 0)));
      fromKey(cube, 'right arrow', 185, cube.changeVariable(score, 3));
      const underTwo = cube.compareVariable('lt', score, 2);
      const reset = cube.setVariable(score, 0);
      const loss = cube.changeVariable(score, -2);
      if (solved) {
        fromKey(cube, 'left arrow', 320, attachBranches(cube, underTwo, reset, loss));
      } else {
        fromKey(cube, 'left arrow', 320, cube.whenElse(underTwo));
        cube.top(reset, 555);
        cube.top(loss, 625);
      }
    },
    check({cube, stage}, helpers) {
      const score = helpers.globalVariable(stage, ['score']);
      return [
        checkValues(cube, helpers, 'left arrow', score, [[2, 0], [3, 1], [6, 4], [11, 9]]),
        checkValues(cube, helpers, 'left arrow', score, [[0, 0], [1, 0]]),
      ];
    },
  },
  {
    id: 'suite-elan-energie',
    title: 'Dépense de l’énergie pour avancer',
    topic: 'Action sous condition',
    subtitle: 'Avec Espace, avance de 40 sur l’abscisse x et dépense 2 points d’énergie seulement si tu en as assez. Tu commences avec 3 points. La touche → recharge 1 point.',
    goals: [
      {label: 'Partir avec 3 points', help: 'L’énergie de départ est déjà réglée sous le drapeau. Après un essai, relance-le pour retrouver 3 points.'},
      {label: 'Avancer et dépenser 2 points', help: 'Sous Espace, compare Énergie à 1. Dans le « alors », place le déplacement horizontal et le retrait des 2 points.'},
      {label: 'Attendre de pouvoir repartir', help: 'Essaie Espace avec 1 point. Carré doit rester à la même place et conserver ce point. Recharge avec → pour refaire un essai.'},
    ],
    correction: {
      explanation: 'Sous Espace, teste « Énergie > 1 ». Dans « alors », augmente x de 40 et ajoute −2 à Énergie.',
      checks: ['Le drapeau donne 3 points. Un appui sur Espace déplace Carré de 40 sur x et laisse 1 point.', 'Un autre appui sur Espace laisse le carré en place et conserve 1 point. Recharge avec → pour atteindre 2, puis appuie sur Espace pour avancer et tomber à 0.'],
    },
    build(context, solved) {
      const {cube} = context;
      const energy = addVariable(context, 'Énergie', 3);
      cube.top(cube.chain(cube.flag(), cube.go(-145, -100), cube.setVariable(energy, 3)));
      fromKey(cube, 'right arrow', 225, cube.changeVariable(energy, 1));
      if (solved) {
        const action = cube.chain(cube.changeX(40), cube.changeVariable(energy, -2));
        fromKey(cube, 'space', 375, cube.when(cube.compareVariable('gt', energy, 1), action));
      } else {
        fromKey(cube, 'space', 375, cube.when());
        cube.top(cube.changeX(40), 590);
        cube.top(cube.changeVariable(energy, -2), 660);
      }
    },
    check({cube, stage}, helpers) {
      const {START, traceProject, variableEquals, close} = helpers;
      const energy = helpers.globalVariable(stage, ['énergie', 'energie']);
      if (!energy) return [false, false, false];
      const dash = (points, x, distance, remaining) => {
        const trace = traceProject(cube, 'space', {...START, x}, {variables: {[energy.id]: points}});
        return trace.readable && close(trace.state.x, x + distance) && close(trace.state.y, START.y) &&
          variableEquals(trace, energy.id, remaining) && (distance > 0 || !trace.moves.some(move => move.dx || move.dy));
      };
      return [
        checkValues(cube, helpers, 'flag', energy, [[1, 3]]),
        dash(2, START.x, 40, 0) && dash(5, -40, 40, 3),
        dash(0, START.x, 0, 0) && dash(1, -40, 0, 1),
      ];
    },
  },
  {
    id: 'suite-medailles',
    title: 'Attribue la bonne médaille',
    topic: 'Conditions imbriquées',
    subtitle: 'La touche → ajoute 3 points. Avec M, fais dire « Or » à partir de 9, « Argent » de 6 à 8 et « Bronze » en dessous de 6.',
    goals: [
      {label: 'Or à partir de 9', help: 'Vérifie d’abord le seuil le plus haut. Dans les opérateurs, « Score > 8 » est vrai dès 9 points.'},
      {label: 'Argent de 6 à 8', help: 'Dans « sinon », ajoute un autre « si… sinon » pour distinguer les deux autres médailles.'},
      {label: 'Bronze en dessous de 6', help: 'Utilise la dernière branche « sinon ». Teste aussi M au tout début, avec 0 point.'},
    ],
    correction: {
      explanation: 'Sous M, teste d’abord « Score > 8 » pour dire « Or ». Dans « sinon », teste « Score > 5 » pour dire « Argent » ou, dans le dernier « sinon », « Bronze ».',
      checks: ['Au drapeau, appuie sur M. Carré dit « Bronze ».', 'Appuie deux fois sur →, puis sur M. Carré dit « Argent » avec 6 points.', 'Appuie encore une fois sur →, puis sur M. Carré dit « Or » avec 9 points.'],
    },
    build(context, solved) {
      const {cube} = context;
      const score = addVariable(context, 'Score');
      cube.top(cube.chain(cube.flag(), cube.setVariable(score, 0)));
      fromKey(cube, 'right arrow', 185, cube.changeVariable(score, 3));
      if (solved) {
        const lower = attachBranches(cube, cube.compareVariable('gt', score, 5), cube.say('Argent', 1), cube.say('Bronze', 1));
        const scoreTier = attachBranches(cube, cube.compareVariable('gt', score, 8), cube.say('Or', 1), lower);
        fromKey(cube, 'm', 320, scoreTier);
      } else {
        fromKey(cube, 'm', 320, cube.whenElse(cube.compareVariable('gt', score, 8)));
      }
    },
    check({cube, stage}, helpers) {
      const {START, traceProject, variableEquals} = helpers;
      const score = helpers.globalVariable(stage, ['score']);
      if (!score) return [false, false, false];
      const announces = (medal, ...points) => points.every(value => {
        const trace = traceProject(cube, 'm', START, {variables: {[score.id]: value}});
        return trace.readable && trace.speeches.length === 1 && trace.speeches[0].text.trim().toLowerCase() === medal &&
          variableEquals(trace, score.id, value);
      });
      return [announces('or', 9, 12), announces('argent', 6, 8), announces('bronze', 0, 3, 5)];
    },
  },
  {
    id: 'suite-record',
    title: 'Enregistre ton meilleur score',
    topic: 'Mini-programme',
    subtitle: 'Au drapeau, Score et Record repartent à 0. → ajoute 3 sans dépasser 10. ← retire 2 sans passer sous 0. Avec R, enregistre le score seulement s’il bat Record.',
    goals: [
      {label: 'Initialiser les deux variables', help: 'Mets Score et Record à 0 dans le script du drapeau, même si les compteurs affichent déjà 0 au départ.'},
      {label: 'Limiter le score à 10', help: 'Sous la flèche droite, ajoute d’abord 3 à Score. Compare le résultat à 10 et corrige-le s’il dépasse la limite.'},
      {label: 'Garder le score positif ou nul', help: 'Sous la flèche gauche, retire 2. Utilise une condition pour empêcher le score de passer sous 0.'},
      {label: 'Enregistrer un meilleur score', help: 'Sous R, compare les deux variables. Si Score est supérieur à Record, place le bloc ovale Score dans « mettre Record à … ».'},
    ],
    correction: {
      explanation: 'Au drapeau, mets Score et Record à 0. Après une hausse de 3, ramène Score à 10 s’il est plus grand. Après une baisse de 2, ramène-le à 0 s’il est négatif. Sous R, recopie Score dans Record seulement si Score est plus grand.',
      checks: ['Appuie cinq fois sur → depuis 0. Score reste à 10. Appuie sur R. Record indique 10.', 'Appuie assez de fois sur ← pour arriver à 0. Le score ne baisse plus. Appuie sur R. Record reste à 10.', 'Appuie sur le drapeau. Les deux valeurs reviennent à 0.'],
    },
    build(context, solved) {
      const {cube} = context;
      const score = addVariable(context, 'Score');
      const record = addVariable(context, 'Record');
      if (solved) {
        cube.top(cube.chain(cube.flag(), cube.setVariable(score, 0), cube.setVariable(record, 0)));
        const ceiling = cube.when(cube.compareVariable('gt', score, 10), cube.setVariable(score, 10));
        fromKey(cube, 'right arrow', 210, cube.changeVariable(score, 3), ceiling);
        const floor = cube.when(cube.compareVariable('lt', score, 0), cube.setVariable(score, 0));
        fromKey(cube, 'left arrow', 490, cube.changeVariable(score, -2), floor);
        const better = cube.compareVariable('gt', score, 0);
        cube.attach(better, 'OPERAND2', cube.variable(record));
        const store = cube.setVariable(record, 0);
        cube.attach(store, 'VALUE', cube.variable(score));
        fromKey(cube, 'r', 770, cube.when(better, store));
      } else {
        cube.top(cube.flag());
        fromKey(cube, 'right arrow', 155);
        fromKey(cube, 'left arrow', 265);
        fromKey(cube, 'r', 375);
      }
    },
    check({cube, stage}, helpers) {
      const {START, traceProject, variableEquals} = helpers;
      const score = helpers.globalVariable(stage, ['score']);
      const record = helpers.globalVariable(stage, ['record']);
      if (!score || !record) return [false, false, false, false];
      const reset = traceProject(cube, 'flag', START, {variables: {[score.id]: 5, [record.id]: 9}});
      const best = [[7, 3], [5, 9], [2, 2], [0, 4]].every(([current, previous]) => {
        const trace = traceProject(cube, 'r', START, {variables: {[score.id]: current, [record.id]: previous}});
        return trace.readable && variableEquals(trace, score.id, current) &&
          variableEquals(trace, record.id, Math.max(current, previous));
      });
      return [
        reset.readable && variableEquals(reset, score.id, 0) && variableEquals(reset, record.id, 0),
        checkValues(cube, helpers, 'right arrow', score, [[0, 3], [4, 7], [8, 10], [10, 10]]),
        checkValues(cube, helpers, 'left arrow', score, [[10, 8], [5, 3], [1, 0], [0, 0]]),
        best,
      ];
    },
  },
];
