import {movementMissions} from './missions-movement.js';
import {scoringMissions} from './missions-scoring.js';
import {signalMissions} from './missions-signals.js';
import {arcadeMissions} from './missions-arcade.js';

export const extensionGroups = [
  {title: 'Maîtrise les déplacements', entries: movementMissions},
  {title: 'Programme les points et l’énergie', entries: scoringMissions},
  {title: 'Fais communiquer les personnages', entries: signalMissions},
  {title: 'Complète les règles du jeu', entries: arcadeMissions},
];

export const extensionMissions = extensionGroups.flatMap(group => group.entries);
const indexed = new Map(extensionMissions.map(mission => [mission.id, mission]));

export function extensionById(id) {
  return indexed.get(id);
}
