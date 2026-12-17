import { savedProjects, updateProjectRecord } from './files.js';
import { readProject } from './project.js';
import { courses, lessonCount } from './lessons/courses.js';

const previousKey = 'studio3d:project:1';
const recoveryKey = 'studio3d:pending:';
const latestKey = 'studio3d:latest';
const warning = 'La sauvegarde automatique a échoué. Clique sur « Enregistrer » pour garder une copie du projet.';

export function describeProject(project, previous = {}) {
  const { tutorial } = project;
  let progress;
  if (tutorial && Object.hasOwn(courses, tutorial.id)) {
    const total = lessonCount(project);
    progress = {
      id: tutorial.id,
      total,
      custom: !!tutorial.kind,
      step: Math.min(total, tutorial.index + 1),
      completed: Math.min(total, tutorial.completed),
      challenges: tutorial.challenges ?? 0,
    };
  }
  return {
    id: previous.id ?? crypto.randomUUID(),
    updated: Date.now(),
    title: project.title,
    raw: JSON.stringify(project),
    preview: previous.preview,
    models: (project.assets ?? []).map((a) => a.id),
    progress,
    earned: progress && progress.completed === progress.total ? progress : previous.earned,
  };
}

export function progressText(p) {
  if (!p) return 'Création libre';
  if (p.completed < p.total) return 'Étape ' + p.step + ' sur ' + p.total;
  return 'Terminé · ' + p.challenges + '/3 défis';
}

export function createShelf(notify) {
  const records = new Map(),
    pending = new Map();
  let active,
    queue = Promise.resolve(),
    failed = false;
  function remember(id) {
    active = id;
    try {
      localStorage.setItem(latestKey, id);
    } catch {
      /* IndexedDB is independent of localStorage. */
    }
  }

  // Writes for the same project must finish in edit order, including a final
  // thumbnail update followed immediately by a switch or a deletion.
  function write(record) {
    const { id } = record;
    records.set(id, record);
    pending.set(id, record);
    queue = queue.then(async () => {
      if (pending.get(id) !== record) return;
      try {
        await updateProjectRecord(id, record);
        if (pending.get(id) === record) pending.delete(id);
        failed = false;
        try {
          localStorage.removeItem(recoveryKey + id);
        } catch {
          /* optional recovery journal */
        }
      } catch {
        if (!failed) notify(warning);
        failed = true;
      }
    });
  }

  function flush() {
    // pagehide cannot await IndexedDB. Only journal the unfinished writes.
    for (const [id, record] of pending) {
      try {
        localStorage.setItem(recoveryKey + id, JSON.stringify({ ...record, preview: undefined }));
      } catch {
        notify(warning);
      }
    }
  }

  async function start() {
    try {
      for (const item of await savedProjects()) records.set(item.id, item);
    } catch {
      failed = true;
      notify(warning);
    }
    let latest;
    try {
      latest = localStorage.getItem(latestKey);
      const old = localStorage.getItem(previousKey);
      if (old) {
        const record = describeProject(readProject(old), { id: 'legacy' });
        if (!records.has(record.id)) write(record);
        await queue;
        if (!failed) localStorage.removeItem(previousKey);
      }
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(recoveryKey)) continue;
        const entry = JSON.parse(localStorage.getItem(key));
        const stored = records.get(entry.id);
        if (!stored || stored.updated <= entry.updated) {
          const restored = describeProject(readProject(entry.raw), { ...entry, preview: stored?.preview });
          write({ ...restored, updated: entry.updated });
        } else localStorage.removeItem(key);
      }
    } catch {
      notify('Une ancienne sauvegarde n’a pas pu être lue. Tes autres projets restent disponibles.');
    }
    return records.get(latest) ?? list()[0];
  }
  function list() {
    return [...records.values()].sort((a, b) => b.updated - a.updated);
  }
  function save(project) {
    const record = describeProject(project, records.get(active));
    remember(record.id);
    write(record);
  }
  function preview(image) {
    const record = records.get(active);
    if (record && image && record.preview !== image) write({ ...record, preview: image });
  }
  async function remove(id) {
    await queue;
    await updateProjectRecord(id, null);
    pending.delete(id);
    records.delete(id);
    if (active === id) active = undefined;
    try {
      localStorage.removeItem(recoveryKey + id);
    } catch {
      /* no localStorage */
    }
  }
  return {
    start,
    list,
    save,
    preview,
    remove,
    flush,
    remember,
    fresh() {
      active = undefined;
    },
    current: () => records.get(active),
    async saved() {
      await queue;
      return !pending.has(active);
    },
  };
}

export function capturePreview(canvas) {
  const snapshot = document.createElement('canvas');
  snapshot.width = 416;
  snapshot.height = 208;
  const scale = Math.max(snapshot.width / canvas.width, snapshot.height / canvas.height);
  const w = canvas.width * scale,
    h = canvas.height * scale;
  snapshot.getContext('2d').drawImage(canvas, (416 - w) / 2, (208 - h) / 2, w, h);
  return snapshot.toDataURL('image/webp', 0.78);
}
