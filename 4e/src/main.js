import { createEditor } from './editor.js';
import { lampLabels, lessons, passageLabels } from './lessons.js';
import { readProgram } from './program.js';
import { createRuntime } from './runtime.js';
import { createScene } from './scene.js';
import { setupPaneSplitter } from './pane-splitter.js';
import { verifyStage } from './verification.js';
import './style.css';

const get = id => document.getElementById(id);
const STORAGE_KEY = 'intersection-scratch-lab:workspace:v2';
const PREVIOUS_PROGRESS_KEY = 'intersection-scratch-lab:validated-through';
const PROGRESS_KEY = 'intersection-scratch-lab:validated-through:v2';
const COLOR_LABELS = { red: 'Rouge', amber: 'Orange', green: 'Vert' };
const formatTime = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const stageButtons = [...document.querySelectorAll('[data-stage]')];
const finalStage = stageButtons.length;
const editorCommands = ['run-program', 'clear-button', 'import-button', 'export-button', 'verify-button'];
const run = get('run-program');
const stop = get('stop-program');
const call = get('call-button');
const passageButtons = { pedestrian: get('call-passage-1'), pedestrian2: get('call-passage-2') };
const requestQueue = get('request-queue');
const message = get('program-message');
const issue = get('simulation-issue');
const lifecycle = get('simulation-status');
const callStatus = get('call-status');
const counter = get('counter');
const elapsed = get('elapsed');
let runtime;
let validatedThrough = readProgress();
let stage;
let editor;
let scene;
let readouts = [];
let hasRun = false;
let saveTimer;
let workspaceChanged = false;
let loading = false;
let lastPress = -Infinity;

setupPaneSplitter(get('pane-splitter'));

function put(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function say(value, tone = 'normal') {
  put(message, value);
  message.dataset.tone = tone;
}

function readProgress() {
  try {
    const current = localStorage.getItem(PROGRESS_KEY);
    const saved = Number(current ?? localStorage.getItem(PREVIOUS_PROGRESS_KEY));
    if (!Number.isInteger(saved) || saved < 0 || saved > finalStage) return 0;
    // The previous verification did not include the new criterion in stage 2.
    return current === null ? Math.min(saved, 1) : saved;
  } catch {
    return 0;
  }
}

function showProgress() {
  const pending = validatedThrough + 1;
  for (const button of stageButtons) {
    const step = Number(button.dataset.stage);
    button.disabled = step > pending;
    button.title = button.disabled ? `Valide d’abord l’étape ${step - 1}.` : '';
  }
  const status = validatedThrough === finalStage ? 'Toutes les étapes sont validées.'
    : pending === finalStage ? `Valide l’étape ${pending} pour terminer le parcours.`
    : `Valide l’étape ${pending} pour débloquer l’étape ${pending + 1}.`;
  put(get('step-progress'), status);
}

function recordValidation() {
  validatedThrough = Math.max(stage, validatedThrough, readProgress());
  try {
    localStorage.setItem(PROGRESS_KEY, String(validatedThrough));
  } catch {
    // The following step is still available for the current session.
  }
  showProgress();
}

function capture() {
  if (!editor || !workspaceChanged) return;
  try {
    localStorage.setItem(`${STORAGE_KEY}:${stage}`, JSON.stringify(editor.save()));
    workspaceChanged = false;
  } catch {
    // Program export still works when local storage is unavailable.
  }
}

function savedWorkspace(fromStage) {
  try {
    return JSON.parse(localStorage.getItem(`${STORAGE_KEY}:${fromStage}`));
  } catch {
    return null;
  }
}

function paint(state) {
  const requestActive = performance.now() - lastPress < 420 || state.requested;
  const status = state.issue ? ['Conflit', 'issue'] : state.running ? ['En cours', 'running'] : hasRun ? ['Arrêté', 'ready'] : ['Prêt', 'ready'];
  put(lifecycle, status[0]);
  lifecycle.dataset.state = status[1];
  put(counter, String(state.counter));
  put(elapsed, `${formatTime.format(state.elapsed)} s`);
  stop.disabled = !state.running;
  call.disabled = !state.running;
  call.dataset.requested = String(requestActive);
  callStatus.dataset.active = call.dataset.requested;
  put(callStatus, requestActive ? 'Appel reçu' : 'En attente');
  if (stage === 4) {
    const waiting = state.requests;
    for (const [passage, button] of Object.entries(passageButtons)) {
      button.disabled = !state.running;
      button.dataset.requested = String(waiting.includes(passage));
    }
    put(requestQueue, waiting.length ? `En attente · ${waiting.map(passage => passageLabels[passage]).join(' → ')}` : 'Aucun appel en attente');
  }
  issue.hidden = !state.issue;
  if (state.issue) put(issue, state.issue);
  for (const { lamp, value, label } of readouts) {
    const color = state.signals[lamp];
    if (value.dataset.color === color) continue;
    value.dataset.color = color;
    put(label, COLOR_LABELS[color]);
  }
  editor?.highlight(state.activeBlockId);
}

let previousFrame = performance.now();
function frame(now) {
  const seconds = Math.min(0.10, Math.max(0, (now - previousFrame) / 1000));
  previousFrame = now;
  const state = runtime.tick(seconds);
  paint(state);
  scene?.update(state, seconds);
  requestAnimationFrame(frame);
}

function resetSimulation() {
  hasRun = false;
  lastPress = -Infinity;
  paint(runtime.reset());
}

function onEdit() {
  if (loading || !editor) return;
  workspaceChanged = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(capture, 200);
  if (runtime.getState().running) {
    paint(runtime.stop());
    say('Programme modifié. Clique sur Lancer pour le tester.');
  }
}

function buildReadouts(lamps) {
  readouts = lamps.map(lamp => {
    const item = document.createElement('div');
    item.className = 'signal-readout';
    item.dataset.signal = lamp;
    const name = document.createElement('dt');
    name.textContent = stage === 4 && passageLabels[lamp] ? passageLabels[lamp] : lampLabels[lamp];
    const value = document.createElement('dd');
    const dot = document.createElement('i');
    dot.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    value.append(dot, label);
    item.append(name, value);
    return { lamp, item, value, label };
  });
  const list = get('signal-readouts');
  list.dataset.dual = String(stage === 4);
  list.replaceChildren(...readouts.map(({ item }) => item));
}

function showLesson() {
  const lesson = lessons[stage];
  for (const button of stageButtons) {
    if (Number(button.dataset.stage) === stage) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  }
  put(get('assignment'), lesson.assignment);
  put(get('instructions-title'), `Étape ${stage} · ${lesson.title}`);
  get('instructions-list').replaceChildren(...lesson.instructions.map(text => {
    const item = document.createElement('li');
    item.textContent = text;
    return item;
  }));
  const test = stage === 4 ? 'Pour tester ton programme, clique d’abord sur « Appel passage 2 », puis sur « Appel passage 1 », pendant que les feux 1 et 2 sont au vert. Le passage 2 doit s’ouvrir en premier, puis le passage 1. Inverse les appuis pour vérifier l’autre ordre.'
    : stage === 3 ? 'Clique sur Lancer, puis sur Appel piéton. Clique sur Vérifier pour tester les deux situations, avec et sans appel.'
    : 'Clique sur Lancer pour observer les feux, puis sur Vérifier pour tester ton programme.';
  put(get('instructions-test'), test);
  get('pedestrian-controls').hidden = stage < 3;
  get('single-call-controls').hidden = stage !== 3;
  get('dual-call-controls').hidden = stage !== 4;
  const sceneLabel = {
    1: 'Un feu routier en trois dimensions',
    2: 'Carrefour en trois dimensions avec quatre feux routiers numérotés',
    3: 'Carrefour en trois dimensions avec quatre feux routiers numérotés et un passage piéton',
    4: 'Carrefour en trois dimensions avec quatre feux routiers et deux passages piétons numérotés',
  };
  get('intersection-scene').setAttribute('aria-label', sceneLabel[stage]);
  buildReadouts(lesson.lamps);
}

function beginStage(next, { imported } = {}) {
  if (!Object.hasOwn(lessons, next)) return;
  if (next > validatedThrough + 1) {
    say(`Valide d’abord l’étape ${validatedThrough + 1} pour accéder à l’étape ${next}.`, 'error');
    return;
  }
  clearTimeout(saveTimer);
  capture();
  const saved = savedWorkspace(next);
  editor?.dispose();
  scene?.dispose();
  editor = null;
  scene = null;
  workspaceChanged = false;
  stage = next;
  runtime = createRuntime({ dualCrossing: stage === 4 });
  showLesson();
  resetSimulation();
  say('Construis ton programme, puis clique sur Lancer pour l’essayer.');

  loading = true;
  try {
    editor = createEditor(get('editor'), { stage, onChange: onEdit });
    try {
      editor.load(imported ?? saved ?? {});
      if (imported) {
        workspaceChanged = true;
        capture();
        say('Programme ouvert.');
      }
    } catch (error) {
      try {
        editor.load(saved ?? {});
      } catch {
        editor.reset();
      }
      say(imported ? error.message : 'Le brouillon enregistré n’a pas pu être ouvert.', 'error');
    }
    editor.fit();
    get('editor-error').hidden = true;
  } catch (error) {
    editor?.dispose();
    editor = null;
    get('editor-error').hidden = false;
    put(get('editor-error'), 'L’éditeur Scratch n’a pas pu démarrer. Recharge la page.');
    console.error(error);
  } finally {
    loading = false;
  }
  for (const id of editorCommands) get(id).disabled = !editor;

  try {
    scene = createScene(get('intersection-scene'), { stage });
    get('scene-error').hidden = true;
  } catch (error) {
    get('scene-error').hidden = false;
    console.error(error);
  }
}

for (const button of stageButtons) {
  button.addEventListener('click', () => {
    const next = Number(button.dataset.stage);
    if (next !== stage) beginStage(next);
  });
}

run.addEventListener('click', () => {
  try {
    const program = editor.getProgram();
    if (!program.some(handler => handler.body.length)) {
      say('Relie des instructions au bloc du drapeau vert.', 'error');
      return;
    }
    hasRun = true;
    lastPress = -Infinity;
    const state = runtime.start(program);
    paint(state);
    const started = stage === 4 ? 'Le programme est lancé. Utilise les deux boutons d’appel pour tester la file d’attente.'
      : stage === 3 ? 'Le programme est lancé. Utilise Appel piéton pour tester la traversée.'
      : 'Le programme est lancé. Observe les changements de couleur.';
    say(state.issue ?? started, state.issue ? 'error' : 'normal');
  } catch (error) {
    say(error.message, 'error');
  }
});

stop.addEventListener('click', () => {
  paint(runtime.stop());
  say('Programme arrêté.');
});

get('reset-simulation').addEventListener('click', () => {
  resetSimulation();
  say('Simulation remise à zéro.');
});

function sendCall() {
  if (stage !== 3 || !runtime.getState().running) return;
  lastPress = performance.now();
  paint(runtime.pressCall());
}
call.addEventListener('click', sendCall);
for (const [passage, button] of Object.entries(passageButtons)) {
  button.addEventListener('click', () => {
    if (stage === 4 && runtime.getState().running) paint(runtime.pressCall(passage));
  });
}
document.addEventListener('keydown', event => {
  if (stage !== 3 || event.code !== 'Space' || event.repeat || event.defaultPrevented || !runtime.getState().running) return;
  if (document.querySelector('dialog[open]')) return;
  if (event.target instanceof HTMLElement && event.target.closest(
    'input, textarea, select, button, [contenteditable], .blocklyWidgetDiv, .blocklyDropDownDiv',
  )) return;
  event.preventDefault();
  sendCall();
});

function clearProgram() {
  get('clear-dialog').close();
  loading = true;
  try {
    editor.reset();
    resetSimulation();
    editor.fit();
    workspaceChanged = true;
    capture();
    say('Programme effacé. Construis ton nouveau programme.');
  } catch (error) {
    say(error.message, 'error');
  } finally {
    loading = false;
  }
}

get('instructions-button').addEventListener('click', () => get('instructions-dialog').showModal());
get('clear-button').addEventListener('click', () => get('clear-dialog').showModal());
get('clear-program').addEventListener('click', clearProgram);

const importFile = get('import-file');
get('import-button').addEventListener('click', () => importFile.click());
importFile.addEventListener('change', async () => {
  const [file] = importFile.files;
  if (!file) return;
  importFile.value = '';
  try {
    if (file.size > 2_000_000) throw Error('Le fichier dépasse la taille maximale.');
    const saved = JSON.parse(await file.text());
    if (saved?.format !== 'intersection-scratch-lab' || saved.version !== 2 ||
      !Number.isInteger(saved.stage) || !Object.hasOwn(lessons, saved.stage) || !saved.workspace) {
      throw Error('Choisis un fichier enregistré depuis cet atelier Carrefour.');
    }
    readProgram(saved.workspace);
    beginStage(saved.stage, { imported: saved.workspace });
  } catch (error) {
    say(error instanceof SyntaxError ? 'Ce fichier de programme est illisible.' : error.message, 'error');
  }
});

get('export-button').addEventListener('click', () => {
  const saved = { format: 'intersection-scratch-lab', version: 2, stage, workspace: editor.save() };
  const href = URL.createObjectURL(new Blob([JSON.stringify(saved, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = href;
  link.download = `carrefour-etape-${stage}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
  say('Programme enregistré dans un fichier.');
});

function verificationFeedback(observation, hint) {
  const feedback = document.createElement('div');
  const observed = document.createElement('p');
  const clue = document.createElement('p');
  const label = document.createElement('strong');
  feedback.className = 'verification-feedback';
  observed.textContent = observation;
  clue.className = 'verification-hint';
  label.textContent = 'Indice';
  clue.append(label, ` ${hint}`);
  feedback.append(observed, clue);
  return feedback;
}

function verificationRow({ name, detail, passed, blocked, observation, hint }) {
  const li = document.createElement('li');
  const header = document.createElement('div');
  const title = document.createElement('strong');
  const status = document.createElement('span');
  header.className = 'verification-row';
  title.textContent = name;
  status.dataset.passed = String(passed);
  status.dataset.blocked = String(blocked);
  status.textContent = passed ? 'Réussi' : blocked ? 'Non vérifié' : 'À revoir';
  header.append(title, status);
  li.append(header);
  if (observation) li.append(verificationFeedback(observation, hint));
  if (passed) {
    const description = document.createElement('small');
    description.textContent = detail;
    li.append(description);
  }
  return li;
}

function showVerification(summary, results, problem, canContinue) {
  const heading = get('verification-title');
  const notice = get('verification-problem');
  const list = get('verification-list');
  const dialog = get('verification-dialog');
  put(heading, `Étape ${stage} · ${lessons[stage].title}`);
  put(get('verification-summary'), summary);
  notice.replaceChildren(...(problem ? [verificationFeedback(problem.observation, problem.hint)] : []));
  notice.hidden = !problem;
  list.replaceChildren(...results.map(verificationRow));
  list.hidden = results.length === 0;
  get('next-stage').hidden = !canContinue;
  dialog.showModal();
  heading.focus();
  dialog.scrollTop = 0;
}

get('verify-button').addEventListener('click', () => {
  try {
    const { passed, results, interruption } = verifyStage(stage, editor.getProgram());
    const validated = !interruption && passed === results.length;
    if (validated) recordValidation();
    showVerification(`${passed} sur ${results.length} vérifications réussies.`, results, interruption,
      validated && stage < finalStage);
  } catch (error) {
    showVerification('Le programme n’a pas pu être vérifié.', [], {
      observation: error.message,
      hint: 'Repars du drapeau vert et relis les réglages des blocs qui y sont reliés.',
    }, false);
  }
});

get('next-stage').addEventListener('click', () => {
  get('verification-dialog').close();
  beginStage(stage + 1);
});

window.addEventListener('pagehide', capture);
window.addEventListener('storage', ({ key }) => {
  if (key !== PROGRESS_KEY) return;
  validatedThrough = Math.max(validatedThrough, readProgress());
  showProgress();
});
showProgress();
beginStage(1);
requestAnimationFrame(frame);
