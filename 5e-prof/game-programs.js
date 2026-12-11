import {addVariable} from './project-tools.js';

const ground = -100;
const cubeX = -145;
const obstacleX = 225;
const obstacleY = -102;
const departure = {id: 'signal-depart', name: 'Départ'};

function fromFlag(program, ...blocks) {
  program.top(program.chain(program.flag(), ...blocks));
}

function onKey(program, key, y, ...blocks) {
  program.top(program.chain(program.key(key), ...blocks), y);
}

function atCubeStart(cube) {
  return cube.go(cubeX, ground);
}

function atObstacleStart(obstacle) {
  return obstacle.go(obstacleX, obstacleY);
}

function jumpBlocks(cube, stepDelay) {
  const rise = cube.repeat(8, cube.chain(cube.changeY(8), cube.wait(stepDelay)));
  const fall = cube.repeat(8, cube.chain(cube.changeY(-8), cube.wait(stepDelay)));
  return [rise, cube.wait(.35), fall];
}

function addGroundedJump(cube, y, counter) {
  const jump = jumpBlocks(cube, .03);
  if (counter) jump.unshift(cube.changeVariable(counter, 1));
  const grounded = cube.when(cube.compare('equals', 'y', ground), cube.chain(...jump));
  onKey(cube, 'space', y, grounded);
}

function crossing(obstacle, speed = obstacle.changeX(-6)) {
  const stride = obstacle.chain(speed, obstacle.wait(.03));
  return obstacle.until(obstacle.compare('lt', 'x', -230), stride);
}

function scrolling(obstacle, speed) {
  return obstacle.forever(obstacle.chain(crossing(obstacle, speed), atObstacleStart(obstacle)));
}

function addScrollingObstacle(obstacle) {
  fromFlag(obstacle, atObstacleStart(obstacle), scrolling(obstacle));
}

function watchCollision(cube, ...consequences) {
  const onContact = cube.when(cube.touching('Obstacle'), cube.chain(...consequences));
  return cube.forever(onContact);
}

export const gamePrograms = {
  'choisir-touche'({cube}) {
    fromFlag(cube, atCubeStart(cube));
    onKey(cube, 'right arrow', 196, cube.moveSteps(30));
  },
  declencher({cube}) {
    fromFlag(cube, atCubeStart(cube));
    onKey(cube, 'space', 196, cube.changeY(40));
  },
  positionner({cube}) {
    fromFlag(cube, cube.go(60, -40));
  },
  ordonner({cube}) {
    fromFlag(cube, atCubeStart(cube), cube.changeY(40), cube.wait(.5));
  },
  costumes({cube}) {
    fromFlag(cube, cube.useCostume('Carré'));
    onKey(cube, 'space', 196, cube.useCostume('Carré éclairé'), cube.wait(.4), cube.useCostume('Carré'));
  },
  sauter({cube}) {
    fromFlag(cube, atCubeStart(cube), ...jumpBlocks(cube, .09));
  },
  tester({cube}) {
    fromFlag(cube, atCubeStart(cube));
    const jump = cube.chain(cube.changeY(48), cube.wait(.25), cube.changeY(-48));
    onKey(cube, 'space', 196, cube.when(cube.compare('equals', 'y', ground), jump));
    onKey(cube, 'up arrow', 532, cube.go(cubeX, -52));
  },
  defiler({obstacle}) {
    fromFlag(obstacle, atObstacleStart(obstacle), crossing(obstacle), atObstacleStart(obstacle));
  },
  recommencer({obstacle}) {
    addScrollingObstacle(obstacle);
  },
  deboguer({cube, obstacle}) {
    fromFlag(cube, atCubeStart(cube), cube.wait(.1), watchCollision(cube, cube.stop()));
    addGroundedJump(cube, 450);
    addScrollingObstacle(obstacle);
  },
  compter({cube, states, monitors}) {
    const jumps = addVariable({states, monitors}, 'Sauts');
    fromFlag(cube, atCubeStart(cube), cube.setVariable(jumps, 0));
    addGroundedJump(cube, 245, jumps);
  },
  'premier-message'({cube, obstacle}) {
    fromFlag(cube, atCubeStart(cube));
    onKey(cube, 'd', 196, cube.send(departure));
    fromFlag(obstacle, atObstacleStart(obstacle));
    obstacle.top(obstacle.chain(obstacle.receive(departure), obstacle.changeX(-60)), 196);
  },
  signal({cube, obstacle}) {
    fromFlag(cube, atCubeStart(cube));
    onKey(cube, 'd', 196, cube.send(departure));
    fromFlag(obstacle, atObstacleStart(obstacle));
    obstacle.top(obstacle.chain(obstacle.receive(departure), scrolling(obstacle)), 196);
  },
  vies({cube, obstacle, states, monitors}) {
    const lives = addVariable({states, monitors}, 'Vies', 3);
    const gameOver = cube.when(cube.compareVariable('equals', lives, 0), cube.stop());
    const waitForExit = cube.waitUntil(cube.not(cube.touching('Obstacle')));
    fromFlag(cube, atCubeStart(cube), cube.setVariable(lives, 3), cube.wait(.1),
      watchCollision(cube, cube.changeVariable(lives, -1), gameOver, waitForExit));
    addGroundedJump(cube, 690);
    addScrollingObstacle(obstacle);
  },
  'double-commande'({cube}) {
    fromFlag(cube, atCubeStart(cube));
    onKey(cube, 'space', 196, cube.changeY(40));
    onKey(cube, 'up arrow', 342, cube.changeY(40));
  },
  message({cube, obstacle}) {
    fromFlag(cube, atCubeStart(cube), cube.wait(.1),
      watchCollision(cube, cube.say('Partie terminée !', 2), cube.stop()));
    addGroundedJump(cube, 500);
    addScrollingObstacle(obstacle);
  },
  vitesse({obstacle, states, monitors}) {
    const speed = addVariable({states, monitors}, 'Vitesse', -4);
    const stride = obstacle.changeX(-4);
    obstacle.attach(stride, 'DX', obstacle.variable(speed));
    fromFlag(obstacle, obstacle.setVariable(speed, -4), atObstacleStart(obstacle), scrolling(obstacle, stride));
    onKey(obstacle, '1', 550, obstacle.setVariable(speed, -4));
    onKey(obstacle, '2', 710, obstacle.setVariable(speed, -8));
  },
  atelier({cube, obstacle, states, monitors}) {
    const jumps = addVariable({states, monitors}, 'Sauts');
    fromFlag(cube, atCubeStart(cube), cube.setVariable(jumps, 0), cube.wait(.1), watchCollision(cube, cube.stop()));
    addGroundedJump(cube, 500, jumps);
    addScrollingObstacle(obstacle);
  },
};
