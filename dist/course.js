import { missions, bonusMissions, requiredMissions } from './mission-projects.js?v=57.0';

const progressKey = 'atelier-scratch:progress-v1';
const indexedMissions = new Map([
  ...missions.map((mission, index) => [mission.id, { ...mission, index }]),
  ...bonusMissions.map(mission => [mission.id, { ...mission, bonus: true }]),
]);

export { missions, bonusMissions, requiredMissions };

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

export function canOpenWorkshop(progress) {
  return requiredMissions.every(mission => progress.completed.has(mission.id));
}

export function completedCoreCount(progress) {
  return missions.filter(mission => progress.completed.has(mission.id)).length;
}

export function nextCoreMission(progress, afterIndex) {
  const incomplete = mission => !progress.completed.has(mission.id);
  const next = missions.find((mission, index) => index > afterIndex && incomplete(mission)) ?? missions.find(incomplete);
  return next ? missionById(next.id) : null;
}

export function completeMission(id) {
  if (!indexedMissions.has(id)) return false;
  const progress = readProgress();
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
