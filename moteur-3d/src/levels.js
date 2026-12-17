// The active scene stays in the original project fields so single-level projects
// and the map editor keep a single source of truth. Other slots store only scene data.
const sceneKeys = ['objects', 'selected', 'decor', 'map', 'initialView', 'screens', 'atmosphere'];
export const levelCount = (project) => project.levels?.length ?? 1;
export const currentIndex = (project) => project.level ?? 0;
export const levelAt = (project, index) => (index === currentIndex(project) ? project : project.levels?.[index]);
export function allScenes(project) {
  return project.levels?.map((_, i) => levelAt(project, i)) ?? [project];
}
function extract(project) {
  return Object.fromEntries(sceneKeys.filter((k) => Object.hasOwn(project, k)).map((k) => [k, project[k]]));
}
function ensure(project) {
  if (!project.levels) {
    project.levels = [{ name: 'Niveau 1' }];
    project.level = 0;
  }
}
export function selectLevel(project, index) {
  const next = project.levels?.[index];
  if (!next || project.level === index) return;
  Object.assign(project.levels[project.level], extract(project));
  for (const k of sceneKeys) delete project[k];
  Object.assign(project, extract(next));
  project.level = index;
  project.levels[index] = { name: next.name };
}
export function addLevel(project, copy = false) {
  ensure(project);
  const names = new Set(project.levels.map((level) => level.name));
  let number = levelCount(project) + 1;
  while (names.has('Niveau ' + number)) number++;
  const name = 'Niveau ' + number;
  const data = copy ? structuredClone(extract(project)) : { objects: [], selected: null, decor: 'studio' };
  project.levels.push({ name, ...data });
  selectLevel(project, project.levels.length - 1);
}
export function moveLevel(project, index, to) {
  if (!project.levels?.[to] || !project.levels[index]) return;
  const items = project.levels;
  const selected = items[project.level];
  items.splice(to, 0, ...items.splice(index, 1));
  project.level = items.indexOf(selected);
}
export function removeLevel(project, index) {
  if (levelCount(project) < 2 || !project.levels[index]) return;
  if (project.level === index) selectLevel(project, index > 0 ? index - 1 : 1);
  project.levels.splice(index, 1);
  if (project.level > index) project.level--;
}
export function renameLevel(project, index, value) {
  ensure(project);
  const name = value.trim().slice(0, 40);
  if (name) project.levels[index].name = name;
}
export function attachLevel(game, project, index, previous) {
  game.levelNumber = index + 1;
  game.levelCount = levelCount(project);
  game.atmosphere = structuredClone(levelAt(project, index).atmosphere);
  if (previous) {
    game.score = previous.score;
    if (previous.inventory) game.inventory = new Map(previous.inventory);
  }
  return game;
}
export function requestLevel(game, number) {
  if (game.nextLevel || game.outcome) return;
  if (!Number.isInteger(number) || number < 1 || number > (game.levelCount ?? 1)) {
    game.message = 'Niveau introuvable. Vérifie le numéro du niveau dans « Atelier » puis « Niveaux ».';
    return;
  }
  game.nextLevel = number;
}
export const levelLabels = {
  nextLevel: 'passer au niveau suivant',
  goLevel: 'aller au niveau {number}',
  levelNumber: 'numéro du niveau',
  levelCount: 'nombre de niveaux',
};
export function registerLevels({ action, pure, num }) {
  action(
    'nextLevel',
    'Passer au niveau suivant',
    'Charge la carte suivante en gardant le score et le sac. Au dernier niveau, tu remportes la partie.',
    {},
    ({ game }) => {
      if ((game.levelNumber ?? 1) >= (game.levelCount ?? 1)) game.outcome = 'win';
      else requestLevel(game, game.levelNumber + 1);
    },
  );
  action(
    'goLevel',
    'Changer de niveau',
    'Ouvre « Atelier » puis « Niveaux » pour trouver le numéro de la carte. Si tu indiques le niveau actuel, les objets reprennent leur place et tu gardes ton score.',
    { number: num('Niveau', 2) },
    ({ game }, { number }) => requestLevel(game, number),
  );
  pure(
    'levelNumber',
    'Numéro du niveau',
    'Le premier niveau porte le numéro 1. Pour accélérer un adversaire à chaque niveau, ajoute ce nombre à sa vitesse de départ.',
    {},
    { value: num() },
    ({ game }) => ({ value: game.levelNumber ?? 1 }),
  );
  pure(
    'levelCount',
    'Nombre de niveaux',
    'Si le numéro du niveau est égal à ce nombre, le joueur se trouve au dernier niveau.',
    {},
    { value: num() },
    ({ game }) => ({ value: game.levelCount ?? 1 }),
  );
}
