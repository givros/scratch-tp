import { readFile } from './files.js';
import { createRuntime } from './runtime.js';
import { createScene } from './scene.js';
import { levelAt, levelCount, attachLevel } from './levels.js';
import { createHud, summary } from './game-hud.js';
import { mountedScreens } from './game-screens.js';
import { mapped, showControls } from './game-controls.js';
import { icon } from './icons.js';
import { gameAudio } from './sounds.js';
import './standalone.css';

const $ = (id) => document.getElementById(id);
function unpack() {
  const chunks = [];
  for (const tag of document.querySelectorAll('script[type="application/octet-stream"]')) {
    const data = atob(tag.textContent);
    const bytes = new Uint8Array(data.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = data.charCodeAt(i);
    chunks.push(bytes);
    tag.remove();
  }
  return new Blob(chunks);
}

function failure(error) {
  console.error(error);
  $('loading').textContent =
    'Le jeu ne démarre pas. Vérifie que le fichier est entièrement téléchargé et ouvre-le dans un navigateur récent avec WebGL 2 activé.';
  $('loading').hidden = false;
}

async function start() {
  const stage = document.createElement('main');
  stage.id = 'screen';
  stage.innerHTML = `
    <canvas id="canvas" tabindex="0" aria-label="Jeu 3D" aria-describedby="controls"></canvas>
    <div id="score">${icon('trophy', 20)} Score <b>0</b></div>
    <div id="hud"></div>
    <div id="message" role="status" hidden></div>
    <div id="overlay" hidden>
      <section aria-labelledby="heading">
        <p id="subtitle"></p>
        <h1 id="heading"></h1>
        <div id="controls"></div>
        <div id="actions">
          <button id="game-start">${icon('play', 22)}<span></span></button>
          <button id="game-reset">${icon('undo', 20)}Recommencer</button>
        </div>
      </section>
    </div>
    <div id="game-bar">
      <button id="game-pause" hidden aria-label="Pause" title="Pause (Échap)">${icon('pause', 18)}</button>
      <button id="game-sound" hidden>${icon('music', 20)}</button>
      <button id="game-fullscreen" hidden></button>
    </div>`;
  document.body.append(stage);
  const canvas = $('canvas');
  const scene = createScene(canvas, { onCamera() {}, canEdit: () => false, playerOnly: true });
  const { project, assets } = await readFile(unpack(), { renderer: scene.renderer });
  const files = [...assets.values()].filter((a) => a.type === 'audio');
  const renderHud = createHud($('hud'));
  const keys = new Set(),
    taps = new Set();
  const overlay = $('overlay');
  const primary = $('game-start');
  const pause = $('game-pause');
  const sound = $('game-sound');
  const full = $('game-fullscreen');
  let game,
    transition,
    muted = false,
    previousTime = performance.now();
  // Redraw a still menu only when the scene or its viewport changes.
  let dirty = true;
  new ResizeObserver(() => {
    dirty = true;
  }).observe(canvas);
  canvas.addEventListener('webglcontextrestored', () => {
    dirty = true;
  });

  function clearKeys() {
    keys.clear();
    taps.clear();
    if (game?.pointer) game.pointer.down = game.pointer.pressed = false;
  }
  const canAdvance = () => game.levelNumber < levelCount(project);
  const screens = mountedScreens({
    project: () => project,
    canAdvance,
    clearKeys,
    onStart: enableAudio,
    nextLevel: () => changeLevel(game.levelNumber + 1),
    play: () => loadLevel(0),
    stop: () => loadLevel(0, null, true),
  });
  const playing = () => overlay.hidden && !screens.blocked() && !game.outcome;
  function enableAudio() {
    if (!game.audio)
      game.audio = gameAudio(files, (message) => {
        game.message = message;
      });
    game.audio?.mute(muted);
  }
  function syncFocus() {
    const active = playing();
    if (pause.hidden !== !active) pause.hidden = !active;
    const tabIndex = active ? 0 : -1;
    if (canvas.tabIndex !== tabIndex) canvas.tabIndex = tabIndex;
  }
  function show(mode) {
    clearKeys();
    dirty = true;
    stage.dataset.mode = mode;
    overlay.hidden = mode === 'play';
    screens.update(game, !overlay.hidden);
    syncFocus();
    if (overlay.hidden) {
      if (!screens.blocked()) canvas.focus({ preventScroll: true });
      return;
    }
    const intro = mode === 'title',
      paused = mode === 'pause',
      moving = mode === 'transition';
    const number = moving ? transition.number : game.levelNumber;
    const level = 'Niveau ' + number + ' / ' + levelCount(project);
    $('subtitle').textContent = intro
      ? levelCount(project) > 1
        ? level
        : ''
      : moving
        ? level + '  ·  Score ' + game.score
        : summary(game) || 'Score ' + game.score;
    $('heading').textContent = intro
      ? project.title
      : moving
        ? (project.levels?.[number - 1].name ?? project.title)
        : paused
          ? 'En pause'
          : game.outcome === 'win'
            ? 'Victoire !'
            : 'Partie terminée';
    $('controls').hidden = !intro && !paused;
    $('actions').hidden = moving;
    $('game-reset').hidden = !paused;
    $('game-reset').lastChild.textContent = levelCount(project) > 1 ? 'Repartir du niveau 1' : 'Recommencer';
    primary.querySelector('span').textContent = intro ? 'Jouer' : paused ? 'Reprendre' : 'Rejouer';
    if (!moving) primary.focus({ preventScroll: true });
  }
  function launch() {
    const level = levelAt(project, game.levelNumber - 1);
    if (!level.screens?.menu?.enabled) enableAudio();
    screens.start(game, level);
    show('play');
  }
  function loadLevel(index, previous, title = false) {
    game?.audio?.stop();
    screens.stop();
    if (game) scene.endPlay();
    transition = null;
    const level = levelAt(project, index);
    scene.setAssets(assets);
    scene.setMap(level.map);
    scene.setDecor(level.decor ?? 'island');
    scene.setAtmosphere(level.atmosphere);
    scene.grid.visible = false;
    scene.setView(level.initialView ?? 'home');
    game = attachLevel(createRuntime(level.objects, undefined, level.map), project, index, previous);
    scene.startPlay(game);
    showControls($('controls'), game.objects, { standalone: true });
    if (title) show('title');
    else launch();
    previousTime = performance.now();
  }
  function changeLevel(number) {
    game.audio?.stop();
    screens.stop();
    transition = { number, left: 0.85 };
    show('transition');
  }
  function pauseGame() {
    clearKeys();
    if (!playing()) return;
    game.audio?.pause(true);
    show('pause');
  }
  function resume() {
    game.audio?.pause(false);
    show('play');
    previousTime = performance.now();
  }
  pause.onclick = pauseGame;
  primary.onclick = () => {
    if (stage.dataset.mode === 'pause') resume();
    else if (stage.dataset.mode === 'title') launch();
    else loadLevel(0);
  };
  $('game-reset').onclick = () => loadLevel(0);
  function setSound() {
    sound.title = muted ? 'Activer le son' : 'Couper le son';
    sound.setAttribute('aria-label', sound.title);
    sound.classList.toggle('muted', muted);
    game?.audio?.mute(muted);
  }
  sound.onclick = () => {
    muted = !muted;
    setSound();
    if (playing()) canvas.focus();
  };
  setSound();
  sound.hidden = false;
  function screenSize() {
    const large = !!document.fullscreenElement;
    full.title = large ? 'Quitter le plein écran' : 'Plein écran';
    full.setAttribute('aria-label', full.title);
    full.innerHTML = icon(large ? 'shrink' : 'expand', 20);
  }
  full.hidden = !document.fullscreenEnabled;
  screenSize();
  document.addEventListener('fullscreenchange', screenSize);
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      full.hidden = true;
    }
    if (playing()) canvas.focus();
  };
  window.addEventListener('blur', pauseGame);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseGame();
  });
  window.addEventListener('keyup', (e) => keys.delete(mapped(e)));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.repeat) {
      if (screens.dismiss()) return;
      if (stage.dataset.mode === 'pause') resume();
      else pauseGame();
      return;
    }
    if (!playing() || e.ctrlKey || e.metaKey || e.altKey || (e.key === ' ' && e.target.closest('button'))) return;
    const key = mapped(e);
    if (!key) return;
    if (!e.repeat) taps.add(key);
    keys.add(key);
    e.preventDefault();
  });

  function frame(now) {
    const dt = Math.max(0, Math.min(0.1, (now - previousTime) / 1000));
    previousTime = now;
    if (!dirty && !transition && !playing()) {
      syncFocus();
      requestAnimationFrame(frame);
      return;
    }
    if (transition) {
      transition.left -= dt;
      if (transition.left <= 0) loadLevel(transition.number - 1, game);
    } else if (playing()) {
      game.step(dt, taps.size ? new Set([...keys, ...taps]) : keys, scene.playYaw(game));
      if (dt > 0) taps.clear();
      if (game.nextLevel) changeLevel(game.nextLevel);
      else if (game.outcome === 'win' && canAdvance() && !screens.ownsOutcome(game)) changeLevel(game.levelNumber + 1);
      else if (game.outcome) {
        game.audio?.stopMusic();
        if (!screens.ownsOutcome(game)) show('end');
      }
    }
    if (overlay.hidden) screens.update(game);
    syncFocus();
    const label = game.graphWarning || game.message || '';
    if ($('message').textContent !== label) $('message').textContent = label;
    $('message').hidden = !label;
    $('score').hidden = renderHud(game);
    const score = $('score').querySelector('b');
    if (score.textContent !== String(game.score)) score.textContent = game.score;
    scene.render(game.objects, null, game, game.renderTime, playing() ? dt : 0);
    dirty = false;
    requestAnimationFrame(frame);
  }
  loadLevel(0, null, !levelAt(project, 0).screens?.menu?.enabled);
  frame(performance.now());
  $('loading').hidden = true;
}

start().catch(failure);
