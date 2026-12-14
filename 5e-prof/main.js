import {createCorrectionProject, exercises, groups} from './model.js?v=57.0';
import {corrections} from './corrections.js';

const search = document.querySelector('#search');
const catalogue = document.querySelector('#exercises');
const noResults = document.querySelector('#no-results');
const frame = document.querySelector('#scratch-frame');
const status = document.querySelector('#scratch-status');
const download = document.querySelector('#download');
const downloadError = document.querySelector('#download-error');
const reset = document.querySelector('#reset');
const expand = document.querySelector('#expand');
const normalise = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const groupsByExercise = new Map(groups.flatMap(group => group.entries.map(entry => [entry.id, group.title])));
const rows = new Map();
const sections = new Map();
let selected;
let frameReady = false;
let requestNumber = 0;

for (const group of groups) {
  const section = document.createElement('section');
  const list = document.createElement('ul');
  const heading = document.createElement('h2');
  heading.textContent = group.title;
  section.append(heading, list);
  sections.set(group.title, section);
  for (const exercise of group.entries) {
    const row = document.createElement('li');
    const link = document.createElement('a');
    const number = document.createElement('span');
    const title = document.createElement('span');
    number.className = 'exercise-number';
    number.textContent = exercise.number ?? '';
    title.textContent = exercise.title;
    link.href = `#${exercise.id}`;
    link.append(number, title);
    row.append(link);
    list.append(row);
    rows.set(exercise.id, {row, link, terms: normalise(`${exercise.label} ${exercise.title} ${exercise.topic} ${group.title}`)});
  }
  catalogue.append(section);
}

function filterCatalogue() {
  const terms = normalise(search.value).trim().split(/\s+/);
  let results = 0;
  for (const group of groups) {
    let count = 0;
    for (const exercise of group.entries) {
      const row = rows.get(exercise.id);
      row.row.hidden = !terms.every(term => row.terms.includes(term));
      if (!row.row.hidden) count++;
    }
    sections.get(group.title).hidden = count === 0;
    results += count;
  }
  noResults.hidden = results > 0;
  catalogue.hidden = results === 0;
}

function requestProgram() {
  status.textContent = 'Chargement du programme Scratch…';
  reset.disabled = true;
  expand.disabled = true;
  requestNumber++;
  if (frameReady) {
    frame.contentWindow.postMessage({type: 'load-correction', id: selected.id, request: requestNumber}, location.origin);
  }
}

function showSelection(scroll = false) {
  const exercise = exercises.find(exercise => `#${exercise.id}` === location.hash) ?? exercises[0];
  if (exercise === selected) return;
  selected = exercise;
  const {explanation, checks} = exercise.correction ?? corrections[exercise.id];
  const groupTitle = groupsByExercise.get(exercise.id);

  document.querySelector('#exercise-label').textContent = groupTitle === exercise.label
    ? exercise.label
    : `${exercise.label} · ${groupTitle}`;
  document.querySelector('#exercise-title').textContent = exercise.title;
  document.querySelector('#explanation').textContent = explanation;
  document.querySelector('#checks').replaceChildren(...checks.map(check => {
    const item = document.createElement('li');
    item.textContent = check;
    return item;
  }));

  for (const [id, {link}] of rows) {
    if (id === exercise.id) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  const current = rows.get(exercise.id);
  if (scroll && !current.row.hidden) current.link.scrollIntoView({block: 'nearest'});
  downloadError.hidden = true;
  download.disabled = false;
  requestProgram();
}

window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
  const message = event.data;
  if (message?.type === 'scratch-ready') {
    frameReady = true;
    requestProgram();
  } else if (message?.type === 'scratch-boot-error') {
    status.textContent = 'Scratch n’a pas pu démarrer. Recharge le programme pour réessayer.';
    reset.disabled = false;
  } else if (message?.type === 'correction-status' && message.request === requestNumber) {
    status.textContent = message.error ? 'Ce programme n’a pas pu s’ouvrir dans Scratch.' : '';
    reset.disabled = false;
    expand.disabled = Boolean(message.error);
  }
});

search.addEventListener('input', filterCatalogue);
window.addEventListener('hashchange', () => showSelection());
reset.addEventListener('click', () => {
  if (frameReady) {
    requestProgram();
  } else {
    requestProgram();
    frame.src = './player.html';
  }
});
expand.addEventListener('click', async () => {
  try {
    await frame.requestFullscreen();
  } catch {
    // The correction remains usable in the page if fullscreen is unavailable.
  }
});

download.addEventListener('click', async () => {
  const exercise = selected;
  download.disabled = true;
  downloadError.hidden = true;
  try {
    const url = URL.createObjectURL(await createCorrectionProject(exercise.id));
    const link = document.createElement('a');
    link.href = url;
    link.download = `5e-corrige-${exercise.id}.sb3`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    console.error(error);
    if (exercise === selected) downloadError.hidden = false;
  } finally {
    if (exercise === selected) download.disabled = false;
  }
});

showSelection(true);
frame.src = './player.html';
