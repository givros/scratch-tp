import { missions, bonusMissions } from './mission-projects.js?v=37.0';

const progressKey = 'atelier-scratch:progress-v1';
const indexedMissions = new Map([
  ...missions.map((mission, index) => [mission.id, { ...mission, index }]),
  ...bonusMissions.map(mission => [mission.id, { ...mission, bonus: true }]),
]);

export { missions, bonusMissions };

export function missionById(id) {
  return indexedMissions.get(id);
}

export function editorPath(missionId) {
  return missionId ? `./editor.html?mission=${encodeURIComponent(missionId)}` : './editor.html';
}

function storedProgress(storage) {
  try {
    return JSON.parse(window[storage].getItem(progressKey) || 'null');
  } catch {
    return null;
  }
}

export function readProgress() {
  const completed = new Set();
  let project = false;
  for (const storage of ['localStorage', 'sessionStorage']) {
    const saved = storedProgress(storage);
    if (Array.isArray(saved?.completed)) {
      for (const id of saved.completed) {
        if (indexedMissions.has(id)) completed.add(id);
      }
    }
    project ||= saved?.project === true;
  }
  return { completed, project };
}

export function canOpen(progress, mission) {
  const requiredCount = mission.bonus ? indexedMissions.get(mission.prerequisite).index + 1 : mission.index;
  return missions.slice(0, requiredCount).every(item => progress.completed.has(item.id));
}

export function canOpenWorkshop(progress) {
  return missions.every(mission => progress.completed.has(mission.id));
}

export function completedCoreCount(progress) {
  return missions.filter(mission => progress.completed.has(mission.id)).length;
}

export function nextCoreMission(progress) {
  const next = missions.find(mission => !progress.completed.has(mission.id));
  return next ? missionById(next.id) : null;
}

export function completeMission(id) {
  const progress = readProgress();
  const mission = missionById(id);
  if (!mission || !canOpen(progress, mission)) return false;
  progress.completed.add(id);
  const value = JSON.stringify({ completed: [...progress.completed], project: progress.project });
  for (const storage of ['localStorage', 'sessionStorage']) {
    try {
      window[storage].setItem(progressKey, value);
      return true;
    } catch {
      // When persistent storage is unavailable, try keeping progress in the current tab.
    }
  }
  return false;
}
