import { lampLabels, passageLabels } from './lessons.js';
import { createRuntime } from './runtime.js';

const lamps = Object.keys(lampLabels);
const red = ['red', 'red', 'red', 'red', 'red'];
const firstGreen = ['green', 'red', 'red', 'red', 'red'];
const firstAmber = ['amber', 'red', 'red', 'red', 'red'];
const axisAGreen = ['green', 'green', 'red', 'red', 'red'];
const axisAAmber = ['amber', 'amber', 'red', 'red', 'red'];
const axisBGreen = ['red', 'red', 'green', 'green', 'red'];
const axisBAmber = ['red', 'red', 'amber', 'amber', 'red'];
const walk = ['red', 'red', 'red', 'red', 'green'];
const walkSecond = ['red', 'red', 'red', 'red', 'red', 'green'];
const colors = { red: 'au rouge', amber: 'à l’orange', green: 'au vert' };
const firstAxis = ['a1', 'a2'];
const secondAxis = ['b1', 'b2'];
const unsafeReadings = [
  ['amber', 'red'], ['green', 'red'], ['red', 'amber'], ['red', 'green'],
  ['amber', 'amber'], ['green', 'green'], ['amber', 'green'], ['green', 'amber'],
];
const secondsFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

function moment(time, calls = [], dualCrossing = false) {
  const rounded = Math.round(time);
  const offset = time - rounded;
  let timeLabel = `À ${secondsFormat.format(time)} s`;
  if (time < .03) timeLabel = 'Au démarrage';
  else if (offset > 0 && offset < .03) timeLabel = `Juste après ${rounded} s`;
  else if (offset < 0 && offset > -.03) timeLabel = `Juste avant ${rounded} s`;
  if (!calls.length) return timeLabel;
  if (!dualCrossing) return `Essai avec un appui à ${calls[0].time} s. ${timeLabel}`;
  const sequence = calls.map(({ time, target }) => `${passageLabels[target].toLowerCase()} à ${time} s`).join(', puis au ');
  return `${calls.length === 1 ? 'Appel' : 'Appels'} au ${sequence}. ${timeLabel}`;
}

function lampName(lamp, dualCrossing = false) {
  if (passageLabels[lamp]) return dualCrossing ? `les feux du ${passageLabels[lamp].toLowerCase()}` : 'les feux piétons';
  return `le ${lampLabels[lamp].toLowerCase()}`;
}

function describeMismatch({ time, calls, dualCrossing, lamp, observed, expected }) {
  const at = moment(time, calls, dualCrossing);
  if (!lamp) return `${at}, le minuteur affiche ${observed} s. Il devrait afficher ${expected} s à cet instant.`;
  const plural = Boolean(passageLabels[lamp]);
  const state = plural ? 'sont' : 'est';
  const expectation = plural ? 'Ils devraient' : 'Il devrait';
  return `${at}, ${lampName(lamp, dualCrossing)} ${state} ${colors[observed]}. ${expectation} être ${colors[expected]} à cet instant.`;
}

function describeInterruption(state, calls, dualCrossing) {
  if (!state.issue) return null;
  const at = moment(state.elapsed, calls, dualCrossing);
  if (state.conflict) {
    const { target, color, blocker, blockerColor } = state.conflict;
    const stateVerb = passageLabels[blocker] ? 'étaient' : 'était';
    return {
      issue: state.issue,
      observation: `${at}, le simulateur a refusé le passage ${colors[color]} pour ${lampName(target, dualCrossing)}. À ce moment, ${lampName(blocker, dualCrossing)} ${stateVerb} ${colors[blockerColor]}.`,
      hint: 'Relis les changements de couleur dans l’ordre où ils s’exécutent. Regarde quels feux sont encore au vert ou à l’orange quand l’essai s’arrête.',
    };
  }
  return {
    issue: state.issue,
    observation: `${at}, l’essai s’est arrêté. ${state.issue}`,
    hint: 'Relance la simulation et repère la dernière instruction exécutée avant l’arrêt.',
  };
}

function observe(program, { calls = [], dualCrossing = false } = {}) {
  const activeLamps = dualCrossing ? lamps : lamps.filter(lamp => lamp !== 'pedestrian2');
  let observedPhase = null;
  const runtime = createRuntime({
    dualCrossing,
    onUpdate(state) {
      if (observedPhase) observedPhase.failure ??= difference(state, observedPhase.colors, observedPhase.counter);
    },
  });
  runtime.start(program);
  let time = 0;
  let nextCall = 0;
  function difference(state, expectedColors, expectedCounter) {
    if (!state.running) return { interrupted: true };
    const differences = activeLamps.flatMap((lamp, index) => {
      const expected = expectedColors[index] ?? 'red';
      const observed = state.signals[lamp];
      return observed === expected ? [] : [{ lamp, observed, expected }];
    });
    const differentPassage = differences.find(({ lamp, expected }) => passageLabels[lamp] && expected === 'green')
      ?? differences.find(({ lamp }) => passageLabels[lamp]);
    const mismatch = differentPassage ?? differences.find(({ expected }) => expected !== 'red') ?? differences[0];
    if (mismatch) return { time: state.elapsed, calls, dualCrossing, ...mismatch };
    if (expectedCounter !== null && state.counter !== expectedCounter) {
      return { time: state.elapsed, calls, dualCrossing, observed: state.counter, expected: expectedCounter };
    }
    return null;
  }
  function sample(at, expectedColors, expectedCounter = 0) {
    while (calls[nextCall]?.time <= at) {
      const { time: callAt, target } = calls[nextCall++];
      runtime.tick(callAt - time);
      runtime.pressCall(target);
      time = callAt;
    }
    const state = runtime.tick(at - time);
    time = at;
    return difference(state, expectedColors, expectedCounter);
  }
  function phase(start, end, expectedColors, counter = 0) {
    const initial = sample(start + .02, expectedColors, counter);
    // Check changes between probes as well, after each group of blocks at the same simulated instant.
    observedPhase = { colors: expectedColors, counter, failure: null };
    const middle = sample((start + end) / 2, expectedColors, counter);
    const final = sample(end - .02, expectedColors, counter);
    const failure = initial ?? observedPhase.failure ?? middle ?? final;
    observedPhase = null;
    return failure;
  }
  function restart(at, expectedColors) {
    const before = sample(at - .02, red);
    const after = phase(at, at + 4, expectedColors);
    return before ?? after;
  }
  return { sample, phase, restart, interruption: () => describeInterruption(runtime.getState(), calls, dualCrossing) };
}

function result(name, failure, detail, hint) {
  const blocked = failure?.interrupted ?? false;
  return { name, passed: !failure, blocked, detail,
    observation: failure && !blocked ? describeMismatch(failure) : null,
    hint: failure && !blocked ? hint : null,
  };
}

function verifyOne(program) {
  const test = observe(program);
  const green = test.phase(0, 4, firstGreen);
  const amber = test.phase(4, 6, firstAmber);
  const stopped = test.phase(6, 10, red);
  const secondGreen = test.restart(10, firstGreen);
  const secondAmber = test.phase(14, 16, firstAmber);
  const secondRed = test.phase(16, 20, red);
  const thirdGreen = test.restart(20, firstGreen);
  const repeat = secondGreen ?? secondAmber ?? secondRed ?? thirdGreen;
  const amberHint = amber?.observed === 'green'
    ? 'Note le moment où le feu quitte le vert. Relis les temps d’attente qui précèdent ce changement.'
    : 'Repère la première instruction qui change la couleur après le vert. Compare sa couleur à la consigne.';
  return { results: [
    result('Début au vert', green, 'Le feu 1 est vert pendant les quatre premières secondes.',
      green?.time > .03 ? 'Observe la durée du vert avant le premier changement de couleur.'
        : 'Relis ce qui se passe au clic sur le drapeau vert. Regarde la couleur affichée au début de la première attente.'),
    result('Phase orange', amber, 'Le feu 1 est orange entre 4 et 6 s.', amberHint),
    result('Phase rouge', stopped, 'Le feu 1 est rouge entre 6 et 10 s.',
      'Observe la fin de la phase orange. Repère ce qui se passe avant et après le passage au rouge.'),
    result('Cycle répété', repeat, 'Le feu 1 est revenu au vert après la phase rouge.',
      stopped ? 'Commence par le critère « Phase rouge ». Puis observe ce qui se passe à la fin de cette phase.'
        : 'Relis la fin de la partie qui se répète. Regarde où se trouve l’instruction qui fait repartir le feu au vert.'),
  ], interruption: test.interruption() };
}

function inspectTraffic(program, { dualCrossing = false } = {}) {
  const test = observe(program, { dualCrossing });
  const greenA = test.phase(0, 4, axisAGreen);
  const amberA = test.phase(4, 6, axisAAmber);
  const transitionA = test.phase(6, 7, red);
  const greenB = test.phase(7, 11, axisBGreen);
  const amberB = test.phase(11, 13, axisBAmber);
  const transitionB = test.phase(13, 14, red);
  const repeatA = roadPhase(test, 14, true);
  const repeatB = roadPhase(test, 21, false);
  const restart = test.restart(28, axisAGreen);
  return { axisA: greenA ?? amberA, axisB: greenB ?? amberB, greenA, greenB, transitionA, transitionB, repeat: repeatA ?? repeatB ?? restart,
    interruption: test.interruption() };
}

function greenAttempt(program, opening, axis, opposite, readings) {
  const transitionStart = Math.max(0, opening - 1);
  let attempt = null;
  const runtime = createRuntime({
    signalReading({ target, elapsed }) {
      if (elapsed >= transitionStart) return readings[opposite.indexOf(target)];
    },
    onSignalAttempt(signal) {
      if (!attempt && signal.elapsed >= transitionStart && signal.color === 'green' && axis.includes(signal.target)) {
        attempt = signal;
      }
    },
  });
  runtime.start(program);
  runtime.tick(opening + 7);
  return attempt;
}

function verifyGreenConditions(program, traffic) {
  const name = 'Conditions avant le vert';
  if (traffic.interruption) return result(name, { interrupted: true });
  if (traffic.greenA || traffic.greenB || traffic.repeat) {
    return { name, passed: false, blocked: true,
      observation: 'Le test des conditions a besoin d’observer l’ouverture des deux axes pendant le cycle normal.',
      hint: 'Teste d’abord l’alternance des feux, puis vérifie les conditions qui autorisent le vert.',
    };
  }

  const openings = [
    { time: 0, axis: firstAxis, opposite: secondAxis },
    { time: 7, axis: secondAxis, opposite: firstAxis },
    { time: 14, axis: firstAxis, opposite: secondAxis },
    { time: 21, axis: secondAxis, opposite: firstAxis },
    { time: 28, axis: firstAxis, opposite: secondAxis },
  ];
  for (const { time, axis, opposite } of openings) {
    for (const readings of unsafeReadings) {
      const attempt = greenAttempt(program, time, axis, opposite, readings);
      if (!attempt) continue;
      const observed = readings.flatMap((color, index) => color === 'red' ? [] :
        [`${lampName(opposite[index])} ${colors[color]}`]).join(' et ');
      return { name, passed: false, blocked: false,
        observation: `Le test signale ${observed}. ${moment(attempt.elapsed)}, ton programme demande le vert pour ${lampName(attempt.target)}.`,
        hint: 'Relis la condition qui autorise le passage au vert. Vérifie sa réponse pour les couleurs indiquées par le test.',
      };
    }
  }
  return result(name, null, 'L’ouverture de chaque axe dépend du rouge des deux feux de l’autre axe.');
}

function verifyFour(program) {
  const test = inspectTraffic(program);
  return { results: [
    result('Alternance des quatre feux', test.axisA ?? test.axisB, 'Les feux de chaque axe passent ensemble au vert, puis à l’orange.',
      'Compare le feu indiqué et le feu de son axe. Regarde quelle couleur chacun prend et à quel moment.'),
    result('Une seconde au rouge', test.transitionA ?? test.transitionB, 'Les quatre feux sont rouges pendant le changement d’axe.',
      'Observe le moment entre l’arrêt d’un axe et le départ de l’autre. Quand les quatre feux sont-ils rouges en même temps ?'),
    verifyGreenConditions(program, test),
    result('Cycle répété', test.repeat, 'Les feux 1 et 2 repassent au vert, puis les feux 3 et 4.',
      'Suis le script à la fin du premier cycle. Repère comment chacun des deux axes repart au cycle suivant.'),
  ], interruption: test.interruption };
}

function verifyCountdown(test, start, signalColors = walk) {
  return Array.from({ length: 7 }, (_, index) => test.phase(start + index, start + index + 1, signalColors, 7 - index))
    .find(Boolean) ?? null;
}

function verifyPedestrians(program) {
  const traffic = inspectTraffic(program);
  const test = observe(program, { calls: [{ time: 1 }] });
  const stillGreen = test.phase(0, 4, axisAGreen);
  const amber = test.phase(4, 6, axisAAmber);
  const stopped = test.phase(6, 7, red);
  const countdown = verifyCountdown(test, 7);
  const returnToRoad = test.phase(14, 18, axisBGreen);
  const amberB = test.phase(18, 20, axisBAmber);
  const stoppedB = test.phase(20, 21, red);
  const repeat = test.phase(21, 25, axisAGreen);
  const nextOrange = test.phase(25, 27, axisAAmber);
  const nextTransition = test.phase(27, 28, red);
  const noSecondCrossing = test.phase(28, 32, axisBGreen);
  const lateCall = observe(program, { calls: [{ time: 8 }] });
  const finishB = lateCall.phase(7, 11, axisBGreen);
  const waitNextA = lateCall.phase(14, 18, axisAGreen);
  const lateCountdown = verifyCountdown(lateCall, 21);
  const afterLate = lateCall.phase(28, 32, axisBGreen);

  const crossing = countdown ?? lateCountdown;
  const alternation = traffic.axisA ?? traffic.transitionA ?? traffic.axisB ?? traffic.transitionB ?? traffic.repeat;
  const wait = stillGreen ?? amber ?? stopped ?? finishB ?? waitNextA;
  const countdownHint = crossing?.lamp ? 'Vérifie quand ton programme tient compte de l’appel. Observe les feux juste après ce moment.'
    : crossing?.expected === 7 ? 'Observe le premier nombre affiché quand les feux piétons passent au vert.'
    : 'Compare deux valeurs de suite sur le minuteur. Repère quand la valeur change par rapport à l’attente d’une seconde.';
  const restart = returnToRoad ?? amberB ?? stoppedB ?? repeat ?? nextOrange ?? nextTransition;
  let restartHint = 'Observe la couleur des feux au moment où le minuteur atteint zéro et suis ce que le programme fait ensuite.';
  if (crossing) restartHint = 'Commence par le critère « Traversée et décompte ». Ensuite, observe les feux quand le minuteur atteint zéro.';
  else if (!restart && noSecondCrossing) restartHint = 'Refais l’essai avec un seul appui. Regarde si le même appel est pris en compte au cycle suivant.';

  return { results: [
    result('Alternance sans appel', alternation,
      'Sans appui sur le bouton, les quatre feux suivent le cycle de l’étape 2.',
      alternation?.lamp && alternation.lamp !== 'pedestrian'
        ? 'Fais un essai sans toucher au bouton. Compare le cycle du feu indiqué à celui de l’étape 2.'
        : 'Fais un essai sans toucher au bouton. Repère les instructions de la traversée qui s’exécutent même sans demande.'),
    result('Attente après l’appel', wait,
      'La circulation se poursuit jusqu’au moment prévu pour la traversée.',
      typeof wait?.observed === 'number' ? 'Repère ce qui déclenche le minuteur. À quel moment les piétons peuvent-ils commencer à traverser ?'
        : 'Repère quand ton programme tient compte de l’appel. Fais un essai en appuyant pendant que les voitures roulent.'),
    result('Traversée et décompte', crossing,
      'Les feux piétons sont verts et le minuteur enlève 1 par seconde.',
      countdownHint),
    result('Reprise de la circulation', restart ?? noSecondCrossing ?? afterLate,
      'À la fin de la traversée, les voitures repartent. Un seul appui donne lieu à une seule traversée.',
      restartHint),
  ], interruption: traffic.interruption ?? test.interruption() ?? lateCall.interruption() };
}

function roadPhase(test, start, first) {
  const moving = test.phase(start, start + 4, first ? axisAGreen : axisBGreen);
  const slowing = test.phase(start + 4, start + 6, first ? axisAAmber : axisBAmber);
  const clearance = test.phase(start + 6, start + 7, red);
  return moving ?? slowing ?? clearance;
}

function inspectCallSequence(program, calls, passages, start = 7) {
  const test = observe(program, { calls, dualCrossing: true });
  let approach = null;
  for (let time = 0; time < start; time += 7) {
    const failure = roadPhase(test, time, time % 14 === 0);
    approach ??= failure;
  }

  let time = start;
  let order = null;
  let cadence = null;
  for (const passage of passages) {
    const signalColors = passage === 'pedestrian' ? walk : walkSecond;
    const opening = test.sample(time + .02, signalColors, null);
    const countdown = verifyCountdown(test, time, signalColors);
    const clearance = test.phase(time + 7, time + 8, red);
    order ??= opening;
    cadence ??= countdown ?? clearance;
    time += 8;
  }

  const resume = roadPhase(test, time, false);
  const nextA = roadPhase(test, time + 7, true);
  const nextB = roadPhase(test, time + 14, false);
  return { approach, order, cadence, resume: resume ?? nextA ?? nextB, interruption: test.interruption() };
}

function verifyDualCrossing(program) {
  const traffic = inspectTraffic(program, { dualCrossing: true });
  const first = 'pedestrian';
  const second = 'pedestrian2';
  const forward = inspectCallSequence(program, [{ time: 1, target: first }, { time: 3, target: second }], [first, second]);
  const reverse = inspectCallSequence(program, [{ time: 1, target: second }, { time: 3, target: first }], [second, first]);
  const duringWalk = inspectCallSequence(program, [{ time: 1, target: first }, { time: 9, target: second }], [first, second]);
  const duringOtherWalk = inspectCallSequence(program, [{ time: 1, target: second }, { time: 9, target: first }], [second, first]);
  const lateSingle = inspectCallSequence(program, [{ time: 8, target: second }], [second], 21);
  const thirdCall = inspectCallSequence(program, [
    { time: 1, target: first }, { time: 3, target: second }, { time: 17, target: first },
  ], [first, second, first]);
  const order = forward.approach ?? reverse.approach ?? forward.order ?? reverse.order;
  const cadence = forward.cadence ?? reverse.cadence;
  const continuity = [duringWalk, duringOtherWalk, lateSingle, thirdCall]
    .map(({ approach, order, cadence, resume }) => approach ?? order ?? cadence ?? resume).find(Boolean)
    ?? forward.resume ?? reverse.resume;
  const cadenceHint = order ? 'Commence par le critère « Ordre des appels ». Puis observe le minuteur et les feux à la fin de chaque traversée.'
    : typeof cadence?.observed === 'number' ? 'Observe la première valeur du minuteur et compare deux valeurs consécutives.'
    : 'Observe les deux passages quand le minuteur atteint zéro et pendant la seconde qui suit.';

  return { results: [
    result('Circulation sans appel', traffic.axisA ?? traffic.transitionA ?? traffic.axisB ?? traffic.transitionB ?? traffic.repeat,
      'Le cycle routier se répète. Les deux passages restent rouges et le minuteur reste à 0.',
      'Fais un essai sans toucher aux boutons. Observe quels changements se produisent en l’absence de demande.'),
    result('Ordre des appels', order, 'Les passages s’ouvrent dans l’ordre des appels, dans les deux sens.',
      'Inverse l’ordre des appuis. Quand les deux demandes attendent, repère l’information qui décide du premier passage.'),
    result('Décompte et séparation', cadence, 'Chaque traversée décompte de 7 à 0 et se termine par 1 s où tous les feux sont rouges.', cadenceHint),
    result('Nouvel appel et reprise', continuity,
      'Un appel reçu pendant une traversée ou pendant la circulation est traité. La circulation reprend quand la file est vide.',
      'Appuie sur le deuxième bouton pendant une traversée. Observe quand le programme regarde à nouveau les appels en attente.'),
  ], interruption: [traffic, forward, reverse, duringWalk, duringOtherWalk, lateSingle, thirdCall]
    .find(test => test.interruption)?.interruption ?? null };
}

export function verifyStage(stage, program) {
  const check = { 1: verifyOne, 2: verifyFour, 3: verifyPedestrians, 4: verifyDualCrossing }[stage];
  let { results, interruption } = check(program);
  if (!program.some(handler => handler.event === 'start' && handler.body.length)) {
    interruption = {
      issue: 'Aucune instruction au démarrage.',
      observation: 'Aucune instruction ne démarre au clic sur le drapeau vert.',
      hint: 'Repère le bloc du drapeau vert dans la catégorie Événements. Vérifie que tes instructions y sont reliées.',
    };
    results = results.map(({ name }) => result(name, { interrupted: true }));
  }
  return { results, issue: interruption?.issue ?? null, interruption, passed: results.filter(item => item.passed).length };
}
