import { canOpenWorkshop, completeMission, editorPath, missionById, missions, nextCoreMission, readProgress, requiredMissions } from './course.js?v=57.0';
import { trackBeginnerActivity } from './beginner-activity.js?v=57.0';
import { missionBriefs } from './lesson-guides.js?v=37.0';
import { mountMissionHud } from './mission-hud.js';
import { extensionById } from './extension-missions.js';
import { createMissionProject } from './mission-projects.js?v=57.0';
import { inspectWorkshopGoals, validateMission } from './mission-validation.js?v=57.0';
import { mountPaneLayout, notifyScratchResize } from './pane-layout.js';
import { exportScratch } from './scratch.js';
import { mountScratchGui } from './vendor/scratch-gui/host.js';

const OLD_DRAFT_KEY = 'code-saut-workshop-v1';
const DATABASE = 'atelier-scratch-projets';
const STORE = 'projets';
const requestedMission = new URLSearchParams(location.search).get('mission');
const mission = missionById(requestedMission);
const brief = extensionById(requestedMission) ?? missionBriefs[mission?.id ?? 'atelier'];
const progress = readProgress();
const accessAllowed = hasAccess(progress);
const slot = mission ? `mission:${mission.id}` : 'jeu-de-saut';
const ACTORS = { cube: 'Carré', obstacle: 'Obstacle' };
const LEGACY_BLOCKS = new Set([
  'event_whenflagclicked', 'event_whenkeypressed',
  'motion_gotoxy', 'motion_changexby', 'motion_changeyby', 'motion_xposition', 'motion_yposition',
  'control_wait', 'control_repeat', 'control_forever', 'control_if', 'control_repeat_until', 'control_stop',
  'sensing_touchingobject', 'sensing_touchingobjectmenu', 'operator_equals', 'operator_lt', 'operator_gt',
  'looks_say', 'text', 'math_number', 'math_integer', 'math_whole_number', 'math_positive_number', 'math_angle',
]);

const shell = document.querySelector('#editor-shell');
const container = document.querySelector('#scratch-gui');
const paneControls = document.querySelector('#pane-controls');
const loading = document.querySelector('#editor-loading');
const status = document.querySelector('#draft-status');
const back = document.querySelector('#editor-back');
const check = document.querySelector('#mission-check');
const reset = document.querySelector('#mission-reset');
const next = document.querySelector('#mission-next');
const result = document.querySelector('#mission-result');
const spritePicker = document.querySelector('#editor-sprite-picker');
const spriteSelect = document.querySelector('#editor-sprite-select');

let vm;
let started = false;
let ready = false;
let activeDb;
let revision = null;
let saveTask;
let saveTimer;
let dirty = false;
let missionHud;
let goalTimer;
let beginnerActivity;
let departurePrompt;

function hasAccess(currentProgress) {
  if (requestedMission === null) return canOpenWorkshop(currentProgress);
  return Boolean(mission);
}

function returnToCourse() {
  location.replace(requestedMission === null ? './#atelier-verrouille' : './#route');
}

function showMissionResult(message, kind = '') {
  result.dataset.kind = kind;
  delete result.dataset.retry;
  result.textContent = message;
  result.hidden = !message;
}

function showAdvance(currentProgress) {
  if (mission.bonus) {
    next.href = './#defis';
    next.textContent = 'Voir les autres défis';
  } else {
    const workshopReady = mission.index < requiredMissions.length && canOpenWorkshop(currentProgress);
    const following = workshopReady ? null : nextCoreMission(currentProgress, mission.index);
    next.href = editorPath(following?.id);
    if (!following) next.textContent = 'Ouvrir l’atelier final';
    else next.textContent = following.index > mission.index ? 'Mission suivante' : 'Reprendre le parcours';
  }
  next.hidden = false;
}

function showMissionHeader() {
  const title = mission?.title ?? 'Crée ton jeu d’obstacles';
  document.title = `${title} · Atelier Scratch`;
  document.querySelector('#editor-bar').dataset.mode = mission ? 'mission' : 'workshop';
  let marker = 'Atelier final';
  if (mission?.bonus) marker = 'Défi facultatif';
  else if (mission?.intro) marker = `${mission.checkpoint ? 'Mini-programme' : 'Découverte'} · ${mission.index + 1} sur ${missions.filter(item => item.intro).length}`;
  else if (mission) marker = `Mission ${mission.index + 1} sur ${missions.length}`;
  document.querySelector('#mission-number').textContent = marker;
  document.querySelector('#mission-title').textContent = title;
  document.querySelector('#mission-heading').hidden = false;
  document.querySelector('#mission-actions').hidden = !mission;
  document.querySelector('#editor-source').hidden = Boolean(mission);
  if (mission?.intro || mission?.bridge) check.textContent = 'Valider la mission';
  if (mission && progress.completed.has(mission.id)) {
    showAdvance(progress);
    showMissionResult(mission.bonus ? 'Défi déjà validé' : 'Mission déjà validée', 'success');
  }
}

function displayStatus(text, kind = '') {
  status.textContent = text;
  status.dataset.kind = kind;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Le stockage local est occupé.'));
  });
}

async function readDraft() {
  try {
    activeDb = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = activeDb.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).get(slot);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
  } catch {
    activeDb?.close();
    activeDb = undefined;
    return null;
  }
}

function writeDraft(blob) {
  const expected = revision;
  const next = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const tx = activeDb.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const request = store.get(slot);
    let conflict = false;
    request.onsuccess = () => {
      const previous = request.result;
      if ((previous?.revision ?? null) !== expected) {
        conflict = true;
        tx.abort();
        return;
      }
      store.put({ blob, revision: next }, slot);
    };
    tx.oncomplete = () => {
      revision = next;
      resolve();
    };
    tx.onabort = () => reject(conflict ? new Error('conflict') : tx.error);
    tx.onerror = () => reject(tx.error);
  });
}

function archiveDraft(record) {
  return new Promise((resolve, reject) => {
    const tx = activeDb.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record, `${slot}:secours:${crypto.randomUUID()}`);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });
}

function readLegacy() {
  try {
    return JSON.parse(localStorage.getItem(OLD_DRAFT_KEY) || 'null');
  } catch {
    return null;
  }
}

function safeKey(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 160 &&
    !Object.hasOwn(Object.prototype, value) && value !== 'prototype';
}

function legacyXml(raw, actor) {
  if (typeof raw !== 'string' || raw.length > 1_000_000) return null;
  const doc = new DOMParser().parseFromString(raw, 'application/xml');
  if (doc.doctype || doc.documentElement?.localName !== 'xml' || doc.querySelector('parsererror')) return null;
  const top = [...doc.documentElement.children];
  if (!top.length || top.some(node => node.localName !== 'block')) return null;

  const ids = new Set();
  const blocks = [...doc.documentElement.querySelectorAll('block, shadow')];
  if (blocks.length > 500) return null;
  for (const block of blocks) {
    const id = block.getAttribute('id');
    if (!LEGACY_BLOCKS.has(block.getAttribute('type'))) return null;
    if (id !== null) {
      if (!safeKey(id) || ids.has(id)) return null;
      ids.add(id);
    }
  }
  let sequence = 0;
  for (const block of blocks.filter(item => !item.hasAttribute('id'))) {
    let id;
    do { id = `migrated-${actor}-${sequence++}`; } while (ids.has(id));
    block.setAttribute('id', id);
    ids.add(id);
  }
  // The VM's native Blockly event adapter expects the same compact XML shape as drag and drop.
  for (const parent of doc.documentElement.querySelectorAll('block, shadow, value, statement, next, mutation')) {
    for (const item of [...parent.childNodes]) if (item.nodeType === Node.TEXT_NODE && !item.textContent.trim()) item.remove();
  }
  for (const field of doc.documentElement.querySelectorAll('field, value, statement')) {
    if (!safeKey(field.getAttribute('name'))) return null;
  }
  return { top, ids };
}

async function loadFinalProject() {
  const legacy = readLegacy();
  const ast = { cube: [], obstacle: [] };
  const imports = {};
  for (const actor of Object.keys(ACTORS)) {
    if (Array.isArray(legacy?.project?.[actor])) ast[actor] = legacy.project[actor];
    const parsed = legacyXml(legacy?.workspaces?.[actor], actor);
    if (parsed) imports[actor] = parsed;
  }
  const constructorInput = Object.fromEntries(Object.keys(ACTORS).map(actor => [actor, imports[actor] ? [] : ast[actor]]));
  const prepare = async project => vm.loadProject(await (await exportScratch(project)).arrayBuffer());
  await prepare(constructorInput);
  try {
    const targets = vm.runtime.targets.filter(target => !target.isStage && target.isOriginal);
    for (const [actor, { top, ids }] of Object.entries(imports)) {
      const target = targets.find(candidate => candidate.getName() === ACTORS[actor]);
      if (!target) throw new Error('Personnage absent du projet de départ.');
      vm.setEditingTarget(target.id);
      for (const block of top) vm.blockListener({ type: 'create', blockId: block.getAttribute('id'), xml: block });
      if ([...ids].some(id => !target.blocks.getBlock(id))) throw new Error('Blocs d’origine incomplets.');
    }
  } catch {
    // The old record is kept intact. Restore its executable stacks if the native draft is invalid.
    await prepare(ast);
  }
  const cube = vm.runtime.targets.find(target => target.isOriginal && target.getName() === ACTORS.cube);
  if (cube) vm.setEditingTarget(cube.id);
  vm.emitWorkspaceUpdate();
}

function selectMissionActor() {
  const name = mission.actor ?? ACTORS.cube;
  const sprite = vm.runtime.targets.find(target => target.isOriginal && target.getName() === name);
  if (sprite) vm.setEditingTarget(sprite.id);
  vm.emitWorkspaceUpdate();
}

function refreshSpritePicker() {
  const sprites = vm.runtime.targets
    .filter(target => target.isOriginal && !target.isStage)
    .map(target => ({ id: target.id, name: target.getName() }));
  const options = [...spriteSelect.options];
  if (options.length !== sprites.length || sprites.some(({ id, name }, index) => (
    options[index].value !== id || options[index].text !== name
  ))) {
    spriteSelect.replaceChildren(...sprites.map(({ id, name }) => new Option(name, id)));
  }
  spritePicker.hidden = Boolean(mission?.intro) || sprites.length < 2;
  const selected = vm.editingTarget?.id ?? '';
  if (spriteSelect.value !== selected) spriteSelect.value = selected;
}

function openActorCode(name) {
  if (!ready) return;
  const target = vm.runtime.targets.find(actor => actor.isOriginal && !actor.isStage && actor.getName() === name);
  if (!target) return;
  const codeTab = container.querySelector('[role="tablist"] > [role="tab"]');
  if (codeTab?.getAttribute('aria-selected') === 'false') codeTab.click();
  vm.setEditingTarget(target.id);
}

function observeStageSize() {
  const renderer = vm.renderer;
  if (!renderer) return;
  const canvas = renderer.canvas;
  const observer = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    renderer.resize(clientWidth, clientHeight);
    // Scratch caches the canvas position as well as its dimensions.
    notifyScratchResize(container);
  });
  observer.observe(container);
  observer.observe(canvas);
  return canvas;
}

async function loadStarter() {
  if (!mission) return loadFinalProject();
  const project = await createMissionProject(mission.id);
  await vm.loadProject(await project.arrayBuffer());
}

function unavailable() {
  displayStatus('Enregistrement local indisponible. Télécharge ton projet depuis Fichier.', 'error');
}

async function save() {
  if (!ready || !activeDb || !dirty) return;
  if (saveTask) return saveTask;
  saveTask = (async () => {
    while (dirty) {
      dirty = false;
      try {
        await writeDraft(await vm.saveProjectSb3());
      } catch (error) {
        if (error?.message === 'conflict') {
          activeDb.close();
          activeDb = undefined;
          displayStatus('Une autre fenêtre a enregistré un projet. Télécharge ton travail avant de quitter.', 'error');
        } else {
          unavailable();
        }
        return;
      }
    }
    displayStatus('Brouillon enregistré dans ce navigateur', 'success');
  })().finally(() => { saveTask = undefined; });
  return saveTask;
}

function changed() {
  if (!activeDb) return;
  dirty = true;
  displayStatus('Enregistrement du brouillon…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 450);
}

function showGoals(checks = []) {
  missionHud.update(checks);
  if (result.dataset.retry && checks.length && checks.every(Boolean)) showMissionResult('');
  if (mission?.intro || mission?.bridge) {
    const pending = brief.goals.find((_, index) => !checks[index]);
    container.dataset.beginnerCue = pending?.cue ?? '';
  }
}

async function updateGoals() {
  if (!ready) return;
  try {
    const checks = mission ? (await validateMission(vm, mission.id, beginnerActivity?.facts)).goals : inspectWorkshopGoals(vm);
    showGoals(checks);
  } catch {
    showGoals();
  }
}

function onProjectChanged() {
  changed();
  clearTimeout(goalTimer);
  goalTimer = setTimeout(updateGoals, 180);
}

function flush() {
  clearTimeout(saveTimer);
  return saveTask ?? save();
}

const reading = accessAllowed ? readDraft() : Promise.resolve(null);

async function initialise() {
  if (started || !vm) return;
  started = true;
  try {
    const record = await reading;
    revision = record?.revision ?? null;
    let restored = false;
    if (record?.blob instanceof Blob) {
      try {
        await vm.loadProject(await record.blob.arrayBuffer());
        restored = true;
      } catch {
        // Keep a separate copy before a new project can overwrite the active slot.
        try { await archiveDraft(record); }
        catch { activeDb?.close(); activeDb = undefined; }
        await loadStarter();
      }
    } else {
      await loadStarter();
    }
    if (mission) {
      selectMissionActor();
      check.disabled = false;
      reset.disabled = false;
    }
    ready = true;
    container.inert = false;
    shell.dataset.state = 'ready';
    loading.hidden = true;
    vm.on('PROJECT_CHANGED', onProjectChanged);
    vm.on('targetsUpdate', refreshSpritePicker);
    refreshSpritePicker();
    const canvas = observeStageSize();
    if (canvas) mountPaneLayout(container, paneControls, canvas);
    if (mission?.intro) {
      beginnerActivity = trackBeginnerActivity({ vm, container, missionId: mission.id, onChange: () => void updateGoals() });
    }
    void updateGoals();
    if (activeDb) {
      if (restored) displayStatus('Brouillon enregistré dans ce navigateur', 'success');
      else changed();
    } else unavailable();
  } catch {
    shell.dataset.state = 'error';
    loading.textContent = 'Le projet Scratch n’a pas pu être ouvert. Recharge la page.';
    displayStatus('Projet indisponible', 'error');
  }
}

async function leaveEditor(event) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.currentTarget;
  if (link === back && !dirty && !saveTask && status.dataset.kind !== 'success') return;
  event.preventDefault();
  if (link.getAttribute('aria-disabled') === 'true') return;
  link.setAttribute('aria-disabled', 'true');
  await flush();
  if (!dirty && status.dataset.kind === 'success') {
    // Scratch keeps its own changed flag after the local draft has been saved.
    departurePrompt = window.onbeforeunload;
    window.onbeforeunload = null;
  } else {
    link.removeAttribute('aria-disabled');
  }
  location.assign(link.href);
}

back.addEventListener('click', leaveEditor);
next.addEventListener('click', leaveEditor);
spriteSelect.addEventListener('change', () => vm.setEditingTarget(spriteSelect.value));
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  if (!hasAccess(readProgress())) {
    returnToCourse();
    return;
  }
  if (departurePrompt && !window.onbeforeunload) window.onbeforeunload = departurePrompt;
  departurePrompt = undefined;
  back.removeAttribute('aria-disabled');
  next.removeAttribute('aria-disabled');
});

check.addEventListener('click', async () => {
  if (!mission) return;
  check.disabled = true;
  reset.disabled = true;
  showMissionResult('Vérification de la mission…');
  try {
    const outcome = await validateMission(vm, mission.id, beginnerActivity?.facts);
    showGoals(outcome.goals);
    if (outcome.passed && !completeMission(mission.id)) {
      showMissionResult('Mission réussie, mais la validation n’a pas pu être enregistrée.', 'error');
      return;
    }
    showMissionResult(outcome.message, outcome.passed ? 'success' : 'error');
    if (outcome.passed) showAdvance(readProgress());
    else result.dataset.retry = 'true';
  } catch {
    showMissionResult('Vérification indisponible. Réessaie ou recharge la page.', 'error');
  } finally {
    check.disabled = false;
    reset.disabled = false;
  }
});

reset.addEventListener('click', async () => {
  if (!window.confirm('Recharger le projet de départ de cette mission et effacer tes changements ?')) return;
  check.disabled = true;
  reset.disabled = true;
  container.inert = true;
  spriteSelect.disabled = true;
  try {
    await loadStarter();
    beginnerActivity?.reset();
    selectMissionActor();
    refreshSpritePicker();
    changed();
    void updateGoals();
    showMissionResult('Projet de départ rechargé.');
  } catch {
    showMissionResult('Le projet de départ n’a pas pu être rechargé.', 'error');
  } finally {
    container.inert = false;
    spriteSelect.disabled = false;
    check.disabled = false;
    reset.disabled = false;
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void flush();
});

if (!accessAllowed) {
  returnToCourse();
} else {
  showMissionHeader();
  const objective = mission?.subtitle ?? 'Programme un jeu où le carré saute et évite l’obstacle.';
  missionHud = mountMissionHud(document.querySelector('#mission-hud'), objective, brief, openActorCode);
  try {
    await mountScratchGui(container, {
      projectTitle: mission?.title ?? 'Mon jeu de saut',
      onVmInit(instance) { vm = instance; },
      onProjectLoaded() { void initialise(); },
    });
  } catch {
    shell.dataset.state = 'error';
    loading.textContent = 'L’éditeur Scratch n’a pas pu se charger. Recharge la page.';
    displayStatus('Éditeur indisponible', 'error');
  }
}
