import {addVariable} from './project-tools.js';

const startX = -145;
const ground = -100;
const raisedY = -52;

function startAtLeft(cube, ...actions) {
  cube.top(cube.chain(cube.flag(), cube.go(startX, ground), ...actions));
}

function onKey(cube, key, action, y) {
  cube.top(cube.chain(cube.key(key), action), y);
}

function advanceWithPause(cube, seconds) {
  return cube.chain(cube.moveSteps(20), cube.wait(seconds));
}

function advanceToEdge(cube) {
  return cube.until(cube.touching('_edge_'), advanceWithPause(cube, .12));
}

function testPosition(cube, operator, x) {
  const test = cube.logic(operator);
  cube.attach(test, 'OPERAND1', cube.compare('equals', 'x', x));
  cube.attach(test, 'OPERAND2', cube.compare('equals', 'y', raisedY));
  return test;
}

function finishLogicDiscovery(cube, operator) {
  const x = -60;
  const choice = cube.when(testPosition(cube, operator, x), cube.say('Bravo !', 1));
  startAtLeft(cube);
  onKey(cube, 'space', choice, 178);
  onKey(cube, 'right arrow', cube.setX(x), 420);
  onKey(cube, 'up arrow', cube.setY(raisedY), 548);
}

function messageChoice(cube, test, whenTrue, whenFalse) {
  const choice = cube.whenElse(test);
  cube.attach(choice, 'SUBSTACK', cube.say(whenTrue, 1));
  cube.attach(choice, 'SUBSTACK2', cube.say(whenFalse, 1));
  return choice;
}

function calculateScore(cube, score, formula) {
  const update = cube.setVariable(score, 0);
  cube.attach(update, 'VALUE', formula);
  return update;
}

export const discoveryPrograms = {
  'lancer-scratch'({cube}) {
    const crossing = cube.chain(cube.glide(2, 145, ground), cube.glide(2, startX, ground));
    startAtLeft(cube, cube.forever(crossing));
  },
  'essayer-bloc'({cube}) {
    cube.top(cube.moveSteps(10));
  },
  'changer-valeur'({cube}) {
    cube.top(cube.moveSteps(30));
  },
  'premier-script'({cube}) {
    cube.top(cube.chain(cube.flag(), cube.moveSteps(30)));
  },
  'parler-carre'({cube}) {
    cube.top(cube.say('Salut !', 2));
  },
  'ajouter-bloc'({cube}) {
    startAtLeft(cube, cube.moveSteps(30), cube.say('Bonjour !', 2));
  },
  'marquer-pause'({cube}) {
    startAtLeft(cube, cube.moveSteps(30), cube.wait(1), cube.moveSteps(30));
  },
  'enlever-bloc'({cube}) {
    startAtLeft(cube, cube.moveSteps(30));
  },
  'mini-programme-depart'({cube}) {
    cube.top(cube.chain(cube.flag(), cube.moveSteps(30), cube.wait(1), cube.say('Salut !', 2)));
  },
  'repeter-bloc'({cube}) {
    startAtLeft(cube, cube.repeat(4, advanceWithPause(cube, .25)));
  },
  'decouverte-toujours'({cube}) {
    const reset = cube.when(cube.touching('_edge_'), cube.go(startX, ground));
    const movement = cube.chain(cube.moveSteps(20), cube.wait(.25), reset);
    startAtLeft(cube, cube.forever(movement));
  },
  'decouverte-jusqua'({cube}) {
    startAtLeft(cube, advanceToEdge(cube));
  },
  'mini-programme-bord'({cube}) {
    startAtLeft(cube, advanceToEdge(cube), cube.say('Arrivé !', 1));
  },
  'premier-si'({cube}) {
    const jump = cube.when(cube.compare('equals', 'y', ground), cube.changeY(40));
    startAtLeft(cube);
    onKey(cube, 'space', jump, 178);
    onKey(cube, 'up arrow', cube.go(startX, raisedY), 420);
  },
  'decouverte-si-sinon'({cube}) {
    const choice = messageChoice(cube, cube.compare('equals', 'y', ground), 'Au sol', 'En l’air');
    startAtLeft(cube);
    onKey(cube, 'space', choice, 178);
    onKey(cube, 'up arrow', cube.setY(raisedY), 500);
  },
  'decouverte-et'({cube}) {
    finishLogicDiscovery(cube, 'and');
  },
  'decouverte-ou'({cube}) {
    finishLogicDiscovery(cube, 'or');
  },
  'mini-programme-regle'({cube}) {
    const x = 60;
    const choice = messageChoice(cube, testPosition(cube, 'and', x), 'Bravo !', 'Réessaie !');
    startAtLeft(cube);
    onKey(cube, 'space', choice, 178);
    onKey(cube, 'right arrow', cube.setX(x), 500);
    onKey(cube, 'up arrow', cube.setY(raisedY), 628);
  },
  'creer-variable'(context) {
    addVariable(context, 'Sauts');
  },
  'decouverte-variable'(context) {
    const {cube} = context;
    const jumps = addVariable(context, 'Sauts', 3);
    cube.top(cube.chain(cube.flag(), cube.setVariable(jumps, 0)));
    onKey(cube, 'space', cube.changeVariable(jumps, 1), 178);
  },
  'decouverte-total'(context) {
    const {cube} = context;
    const coins = addVariable(context, 'Pièces', 3);
    const bonus = addVariable(context, 'Bonus', 2);
    const score = addVariable(context, 'Score');
    const sum = cube.arithmetic('add', 0);
    cube.attach(sum, 'NUM1', cube.variable(coins));
    cube.attach(sum, 'NUM2', cube.variable(bonus));
    cube.top(cube.chain(cube.flag(), cube.setVariable(coins, 3), cube.setVariable(bonus, 2), cube.setVariable(score, 0)));
    onKey(cube, 'space', calculateScore(cube, score, sum), 266);
    onKey(cube, 'd', cube.changeVariable(coins, 1), 405);
    onKey(cube, 'b', cube.changeVariable(bonus, 1), 533);
  },
  'decouverte-calcul'(context) {
    const {cube} = context;
    const jumps = addVariable(context, 'Sauts', 3);
    const score = addVariable(context, 'Score');
    const product = cube.arithmetic('multiply', 2);
    cube.attach(product, 'NUM1', cube.variable(jumps));
    cube.top(cube.chain(cube.flag(), cube.setVariable(jumps, 3), cube.setVariable(score, 0)));
    onKey(cube, 'space', calculateScore(cube, score, product), 216);
    onKey(cube, 'd', cube.changeVariable(jumps, 1), 355);
  },
  'mini-programme-score'(context) {
    const {cube} = context;
    const tokens = addVariable(context, 'Jetons');
    const score = addVariable(context, 'Score');
    const product = cube.arithmetic('multiply', 3);
    cube.attach(product, 'NUM1', cube.variable(tokens));
    cube.top(cube.chain(cube.flag(), cube.setVariable(tokens, 0), cube.setVariable(score, 0)));
    onKey(cube, 'space', cube.changeVariable(tokens, 1), 216);
    onKey(cube, 'd', calculateScore(cube, score, product), 344);
  },
};
