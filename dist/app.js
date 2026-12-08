import {drawStage, initialStage} from './stage.js';
import {bonusMissions, canOpen, canOpenWorkshop, completedCoreCount, editorPath, missionById, missions, nextCoreMission, readProgress} from './course.js?v=37.0';

const route = document.querySelector('#route');
const content = document.querySelector('#content');
const progressHud = document.querySelector('#progress');
let teardown = () => {};

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character]));
}

function missionTile(progress, id) {
  const mission = missionById(id);
  const available = canOpen(progress, mission);
  const completed = progress.completed.has(id);
  const prerequisite = missionById(mission.prerequisite);
  const classes = mission.checkpoint ? 'route-link checkpoint-link' : 'route-link';
  const marker = mission.bonus ? '+' : String(mission.index + 1).padStart(2, '0');
  const label = !available && prerequisite ? `Après la mission ${prerequisite.index + 1}` : mission.topic;
  const inside = `<span class="route-node" aria-hidden="true">${completed ? '✓' : marker}</span>
    <span class="route-label"><strong>${escapeText(mission.title)}</strong><small>${escapeText(label)}</small></span>
    ${available ? '' : '<span class="route-lock" aria-hidden="true"></span>'}`;
  if (!available) {
    const requirement = prerequisite ? `Valide les missions jusqu’à « ${prerequisite.title} » pour ouvrir ce défi` : 'Valide les missions précédentes pour continuer';
    return `<li><button type="button" class="${classes}" data-mission="${id}" title="${escapeText(requirement)}" disabled>${inside}</button></li>`;
  }
  return `<li><a href="${editorPath(id)}" class="${classes}" data-mission="${id}" data-destination="${id}" data-completed="${completed}">${inside}</a></li>`;
}

function updateNavigation(progress) {
  const activeElement = document.activeElement?.dataset?.destination;
  const firstLoop = missionById('repeter-bloc').index;
  const firstVariable = missionById('creer-variable').index;
  const firstProgram = missionById('choisir-touche').index;
  const firstRule = missionById('tester').index;
  const firstCounter = missionById('compter').index;
  const chapterRows = (start, end) => missions.slice(start, end).map(mission => missionTile(progress, mission.id)).join('');
  const challenges = bonusMissions.map(mission => missionTile(progress, mission.id)).join('');
  const count = completedCoreCount(progress);
  const workshopAvailable = canOpenWorkshop(progress);
  const atelierInside = `<span class="route-node atelier-node" aria-hidden="true">${progress.project ? '✓' : '▥'}</span>
    <span class="route-label"><strong>Atelier final</strong><small>${workshopAvailable ? 'Crée ton jeu' : `Après les ${missions.length} missions`}</small></span>
    ${workshopAvailable ? '' : '<span class="route-lock" aria-hidden="true"></span>'}`;
  const atelier = workshopAvailable
    ? `<a class="route-link atelier-link" data-destination="atelier" href="${editorPath()}">${atelierInside}</a>`
    : `<button type="button" class="route-link atelier-link" disabled>${atelierInside}</button>`;
  route.innerHTML = `<h2 class="route-title" id="intro-title">Découverte de Scratch</h2>
    <h3 class="discovery-topic" id="first-clicks-title">Premiers clics</h3>
    <ol class="route-list intro-route-list" aria-labelledby="first-clicks-title">${chapterRows(0, firstLoop)}</ol>
    <h3 class="discovery-topic" id="discovery-loops-title">Boucles et conditions</h3>
    <ol class="route-list intro-route-list" start="${firstLoop + 1}" aria-labelledby="discovery-loops-title">${chapterRows(firstLoop, firstVariable)}</ol>
    <h3 class="discovery-topic" id="discovery-variables-title">Variables et calculs</h3>
    <ol class="route-list intro-route-list" start="${firstVariable + 1}" aria-labelledby="discovery-variables-title">${chapterRows(firstVariable, firstProgram)}</ol>
    <h2 class="route-title" id="motion-title">Anime le carré</h2>
    <ol class="route-list motion-route-list" start="${firstProgram + 1}" aria-labelledby="motion-title">${chapterRows(firstProgram, firstRule)}</ol>
    <h2 class="route-title" id="rules-title">Construis les règles du jeu</h2>
    <ol class="route-list rules-route-list" start="${firstRule + 1}" aria-labelledby="rules-title">${chapterRows(firstRule, firstCounter)}</ol>
    <h2 class="route-title" id="counter-title">Ajoute un compteur et des messages</h2>
    <ol class="route-list counter-route-list" start="${firstCounter + 1}" aria-labelledby="counter-title">${chapterRows(firstCounter)}</ol><div class="atelier-entry">${atelier}</div>
    <section class="bonus-route" id="defis" tabindex="-1" aria-labelledby="bonus-title">
      <h2 class="route-title" id="bonus-title">Défis facultatifs</h2>
      <ul class="route-list bonus-route-list">${challenges}</ul>
    </section>`;

  if (activeElement) route.querySelector(`[data-destination="${activeElement}"]`)?.focus();

  progressHud.innerHTML = `<span class="progress-ticks" aria-hidden="true">${missions.map(mission => `<i class="${progress.completed.has(mission.id) ? 'lit' : ''}"></i>`).join('')}</span>
    <strong>${count}/${missions.length} validées</strong>`;
}

function renderHome(progress, blocked) {
  const next = nextCoreMission(progress);
  const destination = editorPath(next?.id);
  const action = next ? (completedCoreCount(progress) ? 'Reprendre le parcours' : 'Commencer le parcours') : 'Ouvrir mon atelier';
  content.innerHTML = `<section class="home-board" aria-labelledby="home-title">
    <div class="home-copy">
      <p class="eyebrow">Ton premier jeu Scratch</p>
      <h1 id="home-title">Code ton jeu<br><em>d’obstacles.</em></h1>
      ${blocked
        ? '<p class="intro-text" role="status">Valide les missions dans l’ordre pour continuer.</p>'
        : '<p class="intro-text">Découvre Scratch avec des missions courtes. Lance un projet, assemble tes premiers blocs, puis programme ton jeu d’obstacles.</p>'}
      <a class="btn primary home-action" href="${destination}">${action}</a>
    </div>
    <div class="preview-console">
      <div class="preview-top"><span class="preview-light" aria-hidden="true"></span><strong>Aperçu jouable</strong><span id="preview-score" class="preview-score">0/3 obstacles</span></div>
      <div class="preview-screen game-frame"><canvas id="demo" width="960" height="720" role="img" aria-label="Aperçu du jeu avec un carré et un obstacle"></canvas></div>
      <div class="preview-controls">
        <button type="button" id="preview-action" class="btn preview-action">Jouer</button>
        <p><kbd>Espace</kbd> pour sauter</p>
        <span class="visually-hidden" id="preview-status" aria-live="polite"></span>
      </div>
    </div>
  </section>`;
  return mountPreview();
}

function mountPreview() {
  const canvas = content.querySelector('#demo');
  const action = content.querySelector('#preview-action');
  const scoreboard = content.querySelector('#preview-score');
  const status = content.querySelector('#preview-status');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const makeState = () => ({...initialStage, cube: {...initialStage.cube}, obstacle: {x: 142, y: -102}, guideObstacles: [], spin: 0});
  let state = makeState();
  let frame = 0;
  let previous = 0;
  let velocity = 0;
  let passed = 0;
  let counted = false;

  function updateScore() {
    scoreboard.textContent = `${passed}/3 obstacles`;
  }

  function finish(hit) {
    state.running = false;
    state.hit = hit;
    state.message = hit ? 'Obstacle touché' : '3 obstacles franchis !';
    action.textContent = 'Rejouer';
    status.textContent = state.message;
    drawStage(canvas, state);
  }

  function run(now) {
    if (!state.running) return;
    const step = previous ? Math.min((now - previous) / 1000, .04) : 0;
    previous = now;
    state.time += step;
    state.obstacle.x -= 166 * step;
    if (state.cube.y > -100 || velocity > 0) {
      velocity -= 720 * step;
      state.cube.y += velocity * step;
      if (!reducedMotion) state.spin += 2.9 * step;
      if (state.cube.y <= -100) {
        state.cube.y = -100;
        velocity = 0;
        state.spin = 0;
      }
    }
    if (Math.abs(state.obstacle.x - state.cube.x) < 23 && state.cube.y < -76) {
      finish(true);
      return;
    }
    if (!counted && state.obstacle.x < state.cube.x - 34) {
      counted = true;
      passed++;
      updateScore();
      if (passed === 3) {
        finish(false);
        return;
      }
    }
    if (state.obstacle.x < -260) {
      state.obstacle.x = 205 + (passed % 2) * 28;
      counted = false;
    }
    drawStage(canvas, state);
    frame = requestAnimationFrame(run);
  }

  function playOrJump() {
    if (!state.running) {
      state = makeState();
      state.running = true;
      counted = false;
      passed = 0;
      velocity = 0;
      previous = 0;
      action.textContent = 'Sauter';
      status.textContent = 'Aperçu en cours';
      updateScore();
      frame = requestAnimationFrame(run);
    } else if (state.cube.y === -100) velocity = 290;
  }

  function keydown(event) {
    if (event.code !== 'Space' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest('button,a,input,select,textarea,[contenteditable]')) return;
    event.preventDefault();
    playOrJump();
  }

  action.addEventListener('click', playOrJump);
  document.addEventListener('keydown', keydown);
  drawStage(canvas, state);
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener('keydown', keydown);
  };
}

function navigate(focusContent = false) {
  const progress = readProgress();
  const view = location.hash.slice(1) || 'accueil';
  const mission = view.startsWith('mission/') ? missionById(view.slice(8)) : null;
  const workshop = view === 'atelier';
  teardown?.();
  if ((mission && canOpen(progress, mission)) || (workshop && canOpenWorkshop(progress))) {
    location.replace(editorPath(mission?.id));
    return;
  }
  const blocked = view === 'mission-verrouillee' || workshop || view.startsWith('mission/');
  if (view !== 'accueil' && view !== 'defis') history.replaceState(null, '', '#accueil');
  updateNavigation(progress);
  teardown = renderHome(progress, blocked);
  if (view === 'defis') {
    const challenges = document.querySelector('#defis');
    challenges.focus({preventScroll: true});
    challenges.scrollIntoView();
  } else if (focusContent) {
    content.focus({preventScroll: true});
    window.scrollTo({top: 0});
  }
}

window.addEventListener('hashchange', () => navigate(true));
window.addEventListener('pageshow', event => {
  if (event.persisted) navigate();
});
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  content.focus();
});
navigate();
