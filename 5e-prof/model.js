import {missions, bonusMissions, createProgram, getMissionProjectOptions} from '../5e/mission-projects.js?v=37.0';
import {packScratchProject} from '../5e/scratch.js';
import {discoveryPrograms} from './discovery-programs.js';
import {gamePrograms} from './game-programs.js';

const numberedMissions = missions.map((mission, index) => ({...mission, label: `Mission ${index + 1}`, number: index + 1}));
const workshop = {id: 'atelier', title: 'Crée ton jeu de saut', topic: 'Atelier final', label: 'Atelier final'};

export const groups = [
  {title: 'Découverte', entries: numberedMissions.filter(mission => mission.intro)},
  {title: 'Construction du jeu', entries: numberedMissions.filter(mission => !mission.intro)},
  {title: 'Défis', entries: bonusMissions.map((challenge, index) => ({...challenge, label: `Défi ${index + 1}`, number: index + 1}))},
  {title: 'Atelier final', entries: [workshop]},
];

export const exercises = groups.flatMap(group => group.entries);
const programs = {...discoveryPrograms, ...gamePrograms};

export function createCorrectionProject(id) {
  if (!Object.hasOwn(programs, id)) throw new RangeError(`Corrigé inconnu : ${id}`);

  const options = id === workshop.id
    ? {states: {}, monitors: [], cubeFlash: false, includeObstacle: true}
    : getMissionProjectOptions(id);
  const cube = createProgram(`${id}-corrige-carre`);
  const obstacle = createProgram(`${id}-corrige-obstacle`);
  programs[id]({cube, obstacle, states: options.states, monitors: options.monitors});
  return packScratchProject({blocks: {cube: cube.blocks, obstacle: obstacle.blocks}, ...options});
}
