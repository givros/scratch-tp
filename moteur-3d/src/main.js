import { gameAudio } from './sounds.js';
import { createHud, summary } from './game-hud.js';
import { kartScript, raceProject } from './race-project.js';
import { runnerScript, runProject } from './run-project.js';
import { paintScript, paintProject } from './paint-project.js';
import './style.css';
import { createEditor } from './editor.js';
import { migrateScripts } from './migrate.js';
import './map.css';
import './player.css';
import './game-tools.css';
import './tutorial.css';
import './studio.css';
import './guided.css';
import './accessibility.css';
import { setupAccessibility, focusStudio, setMode, setObjectTabStop } from './accessibility.js';
import { normalizeSearch, searchTerms } from './search.js';
import { createLibrary, projectName } from './library.js';
import { applySetup } from './lessons/quick-setup.js';
import { createTutorial } from './tutorial.js';
import { gameCourses } from './lessons/game-courses.js';
import { gameExample } from './lessons/game-examples.js';
import { guidedProject } from './lessons/courses.js';
import { openPlayerPanel } from './player-panel.js';
import {
  designatePlayer,
  playerScript,
  playerSettings,
  roles,
  starterScript,
  findBlock,
  jumpControl,
} from './player.js';
import { adventureProject } from './adventure.js';
import pilotUrl from './assets/pilot.glb?url';
import { createMapEditor } from './map-editor.js';
import { prepareGlb, cacheAssets, readFile, restoreProject, pruneAssets, packFile } from './files.js';
import { fitToGround, supportHeight } from './terrain.js';
import { icon, paintIcons } from './icons.js';
import { KINDS } from './catalog.js';
import { starterProject, windmillProject } from './example.js';
import millUrl from './assets/windmill.glb?url';
import { additionalObject, MAX_ASSET_BYTES, MAX_ASSETS_BYTES, MAX_OBJECTS, constrainObject } from './project.js';
import { createScene } from './scene.js';
import { setupPaneSplitter } from './pane-splitter.js';
import { createRuntime } from './runtime.js';
import { createGraphEngine } from './graph-runtime.js';

const $ = (id) => document.getElementById(id);
const renderHud = createHud($('hud'));
const storage = 'studio3d:project:1';
let assets = new Map(),
  mapEditor,
  cacheReady = true,
  cleanup = false;
let tutorial,
  project,
  actor,
  scene,
  scratch,
  game,
  paused = false,
  timer,
  saveTimer;
let notice = '',
  editTime = 0;
const keys = new Set();
const taps = new Set();
function clearKeys() {
  keys.clear();
  taps.clear();
}
const themeButtons = document.querySelectorAll('.theme-toggle');
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).backgroundColor;
  const dark = theme === 'dark';
  for (const button of themeButtons) {
    button.title = dark ? 'Passer en mode clair' : 'Passer en mode sombre';
    button.setAttribute('aria-label', button.title);
    button.innerHTML = icon(dark ? 'sun' : 'moon', 20);
  }
}
applyTheme(document.documentElement.dataset.theme);
for (const button of themeButtons) {
  button.onclick = () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      localStorage.setItem('studio3d:theme', next);
    } catch {
      // Switching themes still works for the current session.
    }
  };
}

paintIcons();
setupAccessibility();
setupPaneSplitter($('split'));
function notify(message) {
  clearTimeout(timer);
  $('notification').textContent = message;
  $('notification').hidden = false;
  timer = setTimeout(() => ($('notification').hidden = true), 3500);
}
function store() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    if (!cacheReady) return;
    localStorage.setItem(storage, JSON.stringify(project));
    if (cleanup) {
      cleanup = false;
      pruneAssets([...assets.keys()]).catch(() => {});
    }
  } catch {
    notify('Stockage local indisponible. Enregistre ton projet dans un fichier.');
  }
}
function change() {
  if (game) stop();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(store, 240);
  if (project?.tutorial) queueMicrotask(tutorial.changed);
}
function choose(message, info, action, accept, cancel, keep) {
  const dialog = $('confirm');
  dialog.querySelector('h2').textContent = message;
  dialog.querySelector('p').textContent = info;
  $('accept').textContent = action;
  $('keep-scripts').hidden = !keep;
  $('save-copy').hidden = true;
  dialog.returnValue = '';
  dialog.onclose = () => {
    if (dialog.returnValue === 'accept') accept();
    else if (dialog.returnValue === 'keep') keep?.();
    else cancel?.();
  };
  dialog.showModal();
}
function syncScript() {
  if (!scratch || !actor) return;
  actor.script = scratch.save();
  if ($('scripted').getAttribute('aria-pressed') === 'true') filterObjects();
  dropPrompt();
  change();
  hints();
}
let autoFolded = false;
function wideScript() {
  const columns = actor?.script.blocks?.blocks?.map((stack) => stack.x ?? 0) ?? [];
  return columns.length > 1 && Math.max(...columns) - Math.min(...columns) > 250 && $('editor').clientWidth < 1040;
}
function dropPrompt() {
  $('drop-help').hidden = !actor || !!actor.script.blocks?.blocks?.length || $('step-palette').hidden;
}
function loadScript() {
  dropPrompt();
  if (!actor) closeSearch();
  $('legacy').hidden = !actor?.graph.nodes.length;
  $('editor-shell').hidden = !actor;
  $('no-actor').hidden = !!actor;
  for (const id of ['fold', 'search-blocks', 'templates', 'undo', 'redo', 'fit', 'expand-code'])
    $(id).disabled = !actor;
  if (!actor) return;
  scratch.load(actor.script);
  if (!$('editor').clientWidth) return;
  // Keep the entire width of multi-column programs visible on first load.
  // Category buttons stay available even when the flyout is tucked away.
  const stacks = actor.script.blocks?.blocks ?? [];
  if (document.body.classList.contains('guided-fast')) return requestAnimationFrame(scratch.fit);
  if (!stacks.length) togglePalette(!narrowGuide());
  else if ($('editor').clientWidth < 685 || wideScript()) togglePalette(false);
  else if (autoFolded) togglePalette(true);
  autoFolded = stacks.length > 0 && wideScript();
  requestAnimationFrame(scratch.fit);
}
function addScript(key, index) {
  stop();
  try {
    actor.script = starterScript(actor.script, key, index, scratch.bottom());
    loadScript();
    change();
    hints();
  } catch (error) {
    notify(error.message);
  }
}
let filterTimer;
function filterBlocks(types) {
  $('block-query').placeholder = types ? 'Blocs de cette étape' : 'Rechercher un bloc…';
  const count = scratch.search($('block-query').value, types);
  $('block-total').textContent = count + (count === 1 ? ' bloc' : ' blocs');
}
function closeSearch() {
  if ($('block-search').hidden && $('step-palette').hidden) return;
  const returnFocus = $('block-search').contains(document.activeElement);
  $('step-palette').hidden = true;
  dropPrompt();
  clearTimeout(filterTimer);
  $('block-query').value = '';
  filterBlocks();
  $('block-search').hidden = true;
  $('search-blocks').setAttribute('aria-pressed', false);
  if (returnFocus) $('search-blocks').focus();
}
$('search-blocks').onclick = () => {
  if (!$('block-search').hidden) return closeSearch();
  closeSearch();
  $('block-search').hidden = false;
  $('search-blocks').setAttribute('aria-pressed', true);
  togglePalette(true);
  filterBlocks();
  $('block-query').focus();
};
$('block-query').oninput = () => {
  clearTimeout(filterTimer);
  filterTimer = setTimeout(filterBlocks, 120);
};
$('block-query').onkeydown = (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeSearch();
  }
};
$('clear-search').onclick = closeSearch;
$('all-blocks').onclick = () => {
  closeSearch();
  togglePalette(true);
};
$('fold').onclick = () => {
  const show = $('fold').getAttribute('aria-pressed') !== 'true';
  togglePalette(show);
};
function narrowGuide() {
  return document.body.classList.contains('guided') && $('editor').clientWidth < 548;
}
function togglePalette(show) {
  if (!show) closeSearch();
  if (show) autoFolded = false;
  $('fold').setAttribute('aria-pressed', show);
  if (
    show &&
    !document.body.classList.contains('guided-fast') &&
    ($('editor').clientWidth < 685 || wideScript()) &&
    (actor?.script?.blocks?.blocks?.length || narrowGuide()) &&
    !$('code').classList.contains('expanded')
  )
    expandCode();
  scratch.showPalette(show);
  requestAnimationFrame(scratch.fit);
}
function showCategories(event) {
  if (!event.target.closest('.blocklyToolboxCategoryContainer, .blocklyToolboxCategory')) return;
  if (event.type === 'keydown' && !['ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter', ' '].includes(event.key)) return;
  closeSearch();
  if ($('fold').getAttribute('aria-pressed') === 'false') togglePalette(true);
}
$('editor').addEventListener('pointerdown', showCategories, true);
$('editor').addEventListener('keydown', showCategories, true);
$('templates').onclick = () => {
  stop();
  $('start-player').hidden = $('player-setup').hidden;
  $('game-starters').hidden = !['glb', 'robot', 'kart'].includes(actor.kind);
  $('start-paint').hidden = $('start-run').hidden = actor.kind === 'kart';
  $('start-animation').hidden = !actor.clips?.length;
  $('script-learn').checked = false;
  scriptMode();
  $('starters').showModal();
};
function scriptMode() {
  const learn = $('script-learn').checked;
  $('starters').querySelector('h2').textContent = learn ? 'Apprendre avec ' + actor.name : 'Ajouter un script Scratch';
  $('starters').querySelector('p').textContent = learn
    ? 'Choisis un tutoriel. Tu retrouveras ce modèle sur une nouvelle carte et tu assembleras toi-même les blocs.'
    : 'Choisis une action pour ajouter ses blocs au programme de ' + actor.name + '.';
  $('start-player').lastChild.textContent = learn
    ? 'Marcher, courir et sauter'
    : actor.player
      ? 'Configurer le joueur'
      : 'Définir comme joueur';
}
$('script-learn').onchange = scriptMode;
$('starters').addEventListener(
  'click',
  (event) => {
    const button = event.target.closest('button[id^="start-"]');
    if (!button || !$('script-learn').checked) return;
    event.stopImmediatePropagation();
    if (button.id === 'start-animation' && !actor.clips?.some((c) => c.duration > 0)) {
      $('starters').close();
      return notify('Choisis un modèle GLB contenant une animation de durée non nulle.');
    }
    $('starters').close();
    beginTutorial('s-' + button.id.slice(6), true);
  },
  true,
);
function installControls(build) {
  $('starters').close();
  const next = build(actor);
  scratch.validate(next);
  const old = project.objects.find((o) => o.player && o !== actor);
  const hasBlocks = !!actor.script.blocks?.blocks?.length;
  function apply(keep = false) {
    let controls = next;
    if (keep) {
      controls = structuredClone(actor.script);
      const offset = scratch.bottom() + 40;
      for (const block of next.blocks.blocks) controls.blocks.blocks.push({ ...block, y: block.y + offset });
      try {
        scratch.validate(controls);
      } catch {
        return notify('Il y a trop de blocs sur cet objet pour ajouter ce modèle.');
      }
    }
    designatePlayer(project.objects, actor, actor.facing);
    actor.script = controls;
    fields();
    listObjects(true);
    loadScript();
    hints();
    change();
    notify(actor.name + ' est le joueur. Tu peux modifier ses blocs dans Scratch.');
  }
  if (hasBlocks || old) {
    choose(
      'Changer les commandes de ' + actor.name + ' ?',
      [
        hasBlocks
          ? 'Tu peux ajouter les blocs ou remplacer tous les scripts de cet objet. Si tu conserves deux commandes de déplacement, elles risquent de se gêner.'
          : '',
        old ? old.name + ' perdra son rôle de joueur.' : '',
      ]
        .filter(Boolean)
        .join(' '),
      hasBlocks ? 'Remplacer les scripts' : 'Appliquer',
      apply,
      null,
      hasBlocks ? () => apply(true) : null,
    );
  } else apply();
}
$('start-kart').onclick = () => installControls(() => kartScript());
$('start-paint').onclick = () => installControls(paintScript);
$('start-run').onclick = () => installControls(runnerScript);
for (const [id, key] of [
  ['start-drive', 'drive'],
  ['start-spin', 'spin'],
])
  $(id).onclick = () => {
    $('starters').close();
    addScript(key);
  };
$('discard').onclick = () =>
  choose('Retirer cet ancien programme ?', 'Les scripts Scratch de cet objet seront conservés.', 'Retirer', () => {
    actor.graph = { nodes: [], links: [] };
    $('legacy').hidden = true;
    change();
    hints();
  });
for (const [id, keys] of [
  ['pos', ['x', 'y', 'z']],
  ['rot', ['pitch', 'yaw', 'roll']],
]) {
  keys.forEach((key, i) => {
    const axis = 'XYZ'[i],
      title = (id === 'pos' ? 'Position ' : 'Rotation ') + axis;
    const label = document.createElement('label');
    label.className = 'field';
    label.innerHTML =
      axis +
      '<input type="number" step="' +
      (id === 'pos' ? 0.1 : 5) +
      '" id="' +
      key +
      '" title="' +
      title +
      '" aria-label="' +
      title +
      '">';
    $(id).append(label);
  });
}
function compass(yaw, pitch) {
  const line = (a, b, color, label) => {
    // An axis facing the viewer would put its letter behind the centre dot.
    if (Math.hypot(a, b) < 0.4) return '';
    const x = (a * 24).toFixed(2),
      y = (b * 24).toFixed(2);
    return (
      '<path stroke="' +
      color +
      '" stroke-width="2.4" d="M0 0L' +
      x +
      ' ' +
      y +
      '"/><circle fill="' +
      color +
      '" cx="' +
      x +
      '" cy="' +
      y +
      '" r="8.3"/><text x="' +
      x +
      '" y="' +
      y +
      '" fill="white" text-anchor="middle" dy="3.7" font-size="10" font-weight="bold">' +
      label +
      '</text>'
    );
  };
  $('compass').innerHTML =
    line(-Math.sin(yaw), Math.cos(yaw) * Math.sin(pitch), '#2855c5', 'Z') +
    line(Math.cos(yaw), Math.sin(yaw) * Math.sin(pitch), '#bd2945', 'X') +
    line(0, -Math.cos(pitch), '#00764c', 'Y') +
    '<circle r="3" fill="white" />';
}
try {
  scene = createScene($('canvas'), {
    onSelect: (id) => select(id, true),
    canEdit: () => !document.body.classList.contains('guided-fast'),
    onEdit: (obj, done) => {
      showCoordinates(obj);
      if (done) change();
    },
    onCamera: compass,
  });
} catch (error) {
  console.error(error);
  $('no-webgl').hidden = false;
  $('play').disabled = true;
}
function thumb(o) {
  return assets.get(o.assetId)?.icon ?? scene?.icons[o.kind] ?? './studio.svg';
}
function updateActor() {
  $('player-setup').hidden = !['glb', 'robot', 'kart'].includes(actor?.kind);
  $('player-setup').setAttribute('aria-pressed', !!actor?.player);
  $('player-setup').title = actor?.player ? 'Configurer le joueur' : 'Définir comme joueur';
  $('clips').hidden = !actor?.clips?.length;
  $('clips').querySelector('span').textContent = actor?.clips?.length ?? 0;
  $('avatar').hidden = !actor;
  if (actor) $('avatar').src = thumb(actor);
  $('actor').hidden = !actor;
  $('target').replaceChildren(...project.objects.map((o) => new Option(o.name, o.id)));
  $('target').value = project.selected;
}
function filterObjects() {
  if (!project) return;
  const words = searchTerms($('object-search').value);
  const scripted = $('scripted').getAttribute('aria-pressed') === 'true';
  let matches = 0;
  const rows = $('objects').children;
  for (const [i, obj] of project.objects.entries()) {
    const hasCode = obj.script.blocks?.blocks?.length || obj.graph.nodes.length;
    const name = words.length ? normalizeSearch(obj.name) : '';
    const visible = (!scripted || hasCode) && words.every((word) => name.includes(word));
    rows[i].hidden = !visible;
    if (visible) matches++;
  }
  const list = $('objects');
  setObjectTabStop(list.querySelector('.selected:not([hidden])') ?? list.querySelector('.entry:not([hidden])'));
  const count = words.length || scripted ? matches + ' sur ' + rows.length : String(rows.length);
  if ($('count').textContent !== count) $('count').textContent = count;
  $('no-objects').hidden = !!matches;
  $('no-objects').textContent = rows.length
    ? 'Aucun objet ne correspond à ce filtre.'
    : 'Clique sur « Ajouter » pour choisir un personnage, un véhicule ou un élément du décor.';
}
function resetFilter() {
  $('object-search').value = '';
  $('scripted').setAttribute('aria-pressed', 'false');
}
$('object-search').oninput = filterObjects;
$('scripted').onclick = () => {
  const button = $('scripted');
  button.setAttribute('aria-pressed', button.getAttribute('aria-pressed') !== 'true');
  filterObjects();
};
function listObjects(scroll) {
  updateActor();
  const list = $('objects'),
    offset = list.scrollTop;
  list.replaceChildren();
  for (const o of project.objects) {
    const row = document.createElement('div'),
      target = document.createElement('button'),
      eye = document.createElement('button');
    row.className = 'entry' + (o === actor ? ' selected' : '');
    const label = document.createElement('span'),
      img = document.createElement('img');
    img.src = thumb(o);
    img.alt = '';
    label.textContent = o.name;
    target.append(img, label);
    if (o.player) {
      const mark = document.createElement('i');
      mark.className = 'player-mark';
      mark.title = 'Personnage joueur';
      mark.innerHTML = icon('game', 16);
      target.append(mark);
    }
    target.title = o.name;
    target.setAttribute('aria-pressed', o === actor);
    target.tabIndex = eye.tabIndex = -1;
    target.onclick = () => select(o.id, false);
    target.ondblclick = () => scene?.focus(o);
    eye.className = 'square';
    const showVisibility = () => {
      eye.innerHTML = icon(o.visible ? 'eye' : 'hidden', 16);
      eye.title = (o.visible ? 'Masquer ' : 'Montrer ') + o.name;
      eye.setAttribute('aria-label', eye.title);
    };
    showVisibility();
    eye.onclick = () => {
      o.visible = !o.visible;
      showVisibility();
      change();
    };
    row.append(target, eye);
    list.append(row);
  }
  filterObjects();
  if (scroll && list.querySelector('.selected[hidden]')) {
    resetFilter();
    filterObjects();
  }
  list.scrollTop = offset;
  if (scroll) revealSelection();
}
function revealSelection() {
  $('objects').querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
}
const numbers = ['x', 'y', 'z', 'pitch', 'yaw', 'roll'];
function showCoordinates(o) {
  if (!o) return;
  for (const key of numbers) $(key).value = Math.round(o[key] * 100) / 100;
  $('scale').value = Math.round(o.scale * 100);
}
function fields() {
  document.querySelector('.fields').hidden = !actor;
  $('empty-details').hidden = !!actor;
  for (const id of ['delete', 'focus', 'duplicate']) $(id).disabled = !actor;
  if (actor) {
    $('name').value = actor.name;
    $('color').value = actor.color;
    $('gravity').checked = actor.gravity;
    $('solid').checked = actor.solid;
    showCoordinates(actor);
  }
}
function select(id, scroll = true, force = false) {
  if (!force && actor?.id === id) return;
  project.selected = id;
  actor = project.objects.find((o) => o.id === id);
  if (!actor) {
    if ($('code').classList.contains('expanded')) expandCode();
  }
  // Keep the focused row in place when only the selection changes.
  if (!force && $('objects').childElementCount === project.objects.length) {
    updateActor();
    for (const [i, row] of [...$('objects').children].entries()) {
      const current = project.objects[i] === actor;
      row.classList.toggle('selected', current);
      row.firstElementChild.setAttribute('aria-pressed', current);
      if (current && scroll && row.hidden) resetFilter();
    }
    filterObjects();
    if (scroll) revealSelection();
  } else listObjects(scroll);
  fields();
  loadScript();
  if (!force) {
    tutorial.changed();
    store();
  }
}
function syncMap() {
  const map = project.map;
  $('decor').parentElement.hidden = !!map;
  $('map-summary').hidden = !map;
  $('map-summary').textContent = map ? map.width + ' × ' + map.depth : '';
}
function load(data, models = new Map(), cached = true) {
  stop();
  mapEditor?.close();
  document.body.classList.remove('landing');
  setMode(data.objects.length || data.tutorial ? 'code' : 'scene');
  clearTimeout(saveTimer);
  saveTimer = null;
  cleanup = assets.size > 0;
  scene?.setAssets(models);
  for (const asset of assets.values()) asset.dispose();
  assets = models;
  cacheReady = cached;
  project = data;
  resetFilter();
  migrateScripts(project);
  $('decor').value = data.decor ?? 'island';
  scene?.setMap(project.map);
  scene?.setDecor($('decor').value);
  syncMap();
  $('title').value = data.title;
  $('title').size = Math.max(7, data.title.length);
  if ($('code').classList.contains('expanded')) expandCode();
  if ($('stage').classList.contains('expanded')) expand();
  tutorial.attach(data);
  select(data.selected, true, true);
  resetCamera();
  hints();
  focusStudio();
}
function addObject(kind, source, asset, point) {
  try {
    const obj = additionalObject(project.objects, kind, source, project.map, asset, point);
    change();
    project.objects.push(obj);
    select(obj.id);
    hints();
    if (asset) {
      if (!point) scene.focus(obj);
    }
    return obj;
  } catch (error) {
    notify(error.message);
  }
}
$('player-setup').onclick = $('start-player').onclick = () => {
  stop();
  $('starters').close();
  if (project.tutorial?.fromZero) {
    const current = actor.player;
    const label = current ? 'Retirer le rôle de joueur' : 'Définir comme joueur';
    return choose(
      label + ' ?',
      current
        ? 'Les blocs de ' + actor.name + ' resteront dans son programme.'
        : 'La manette passera à ' +
            actor.name +
            '. La gravité sera activée. Tu assembleras toi-même les commandes dans Scratch.',
      current ? 'Retirer le rôle' : label,
      () => {
        designatePlayer(project.objects, current ? null : actor, actor.facing);
        fields();
        listObjects(true);
        hints();
        change();
      },
    );
  }
  if (
    actor.kind === 'kart' ||
    findBlock(actor.script, 'studio_driveKart') ||
    findBlock(actor.script, 'studio_raceLanes')
  ) {
    if (actor.kind === 'kart' && !findBlock(actor.script, 'studio_driveKart'))
      return installControls(() => kartScript());
    const current = actor.player;
    return choose(
      current ? 'Retirer le rôle de joueur ?' : 'Définir comme joueur ?',
      'Les commandes restent modifiables dans les blocs Scratch de ' + actor.name + '.',
      current ? 'Retirer le rôle' : 'Définir comme joueur',
      () => {
        designatePlayer(project.objects, current ? null : actor, actor.facing);
        fields();
        listObjects(true);
        hints();
        change();
      },
    );
  }
  openPlayerPanel(
    actor,
    project.objects.find((o) => o.player),
    thumb(actor),
    scratch.bottom(),
    (next, facing, controls) => {
      const clearance = actor.y - supportHeight(project.map, actor);
      designatePlayer(project.objects, next, facing);
      if (next) {
        next.script = controls;
        fitToGround(next, project.map, clearance);
        loadScript();
      }
      fields();
      listObjects(true);
      hints();
      change();
      notify(next ? next.name + ' est le personnage joueur.' : 'Rôle retiré. Les blocs sont conservés.');
    },
  );
};
$('target').onchange = (e) => select(e.target.value);
$('focus').onclick = () => scene?.focus(actor);
$('duplicate').onclick = () => addObject(actor.kind, actor);
$('delete').onclick = () => {
  const obj = actor;
  const required = tutorial.needs(obj.id);
  choose(
    'Supprimer « ' + obj.name + ' » ?',
    required
      ? 'Cet objet est nécessaire au tutoriel. Le supprimer quittera le guide et effacera ses scripts.'
      : 'Ses scripts Scratch seront aussi supprimés.',
    'Supprimer',
    () => {
      if (required) tutorial.leave();
      change();
      project.objects = project.objects.filter((o) => o !== obj);
      select(project.objects[0]?.id ?? null);
      hints();
    },
  );
};
const builtins = new Map([
  ['Nova', pilotUrl],
  ['Moulin', millUrl],
]);
const portraits = new Map();
function libraryPortrait(name, url) {
  if (!portraits.has(name))
    portraits.set(
      name,
      sampleBytes(url)
        .then((bytes) => prepareGlb(bytes, name + '.glb', scene))
        .then((model) => {
          const icon = model.icon;
          model.dispose();
          return icon;
        })
        .catch(() => {
          portraits.delete(name);
          return './studio.svg';
        }),
    );
  return portraits.get(name);
}
function models(parent, action) {
  parent.replaceChildren();
  function entry(kind, name, url, asset) {
    const button = document.createElement('button'),
      img = document.createElement('img'),
      label = document.createElement('span');
    img.src = url;
    img.alt = '';
    label.textContent = name;
    button.title = name;
    button.append(img, label);
    button.onclick = () => action(kind, asset, button);
    parent.append(button);
    return button;
  }
  const training = project.tutorial?.fromZero;
  for (const asset of assets.values())
    entry('glb', asset.name + (training && !/\bGLB$/i.test(asset.name) ? ' GLB' : ''), asset.icon, asset);
  if (training)
    for (const [name, url] of builtins) {
      if ([...assets.values()].some((asset) => asset.name === name)) continue;
      const button = entry('glb', name + ' GLB', './studio.svg');
      libraryPortrait(name, url).then((icon) => (button.querySelector('img').src = icon));
      button.onclick = async () => {
        if ($('busy').open) return;
        busy('Chargement du modèle…');
        try {
          const model = await registerModel(await sampleBytes(url), name + '.glb');
          button.onclick = () => action('glb', model, button);
          button.onclick();
          store();
          if (!cacheReady) notify(cacheWarning);
        } catch (error) {
          notify(error.message);
        } finally {
          $('busy').close();
        }
      };
    }
  for (const [kind, spec] of Object.entries(KINDS)) if (kind !== 'glb') entry(kind, spec.label, thumb({ kind }));
}
function unusedModels() {
  const used = new Set(project.objects.map((o) => o.assetId));
  used.add(project.tutorial?.assetId);
  return [...assets.keys()].filter((id) => !used.has(id));
}
$('remove-unused').onclick = () => {
  const unused = unusedModels();
  $('library').close();
  choose(
    'Retirer les modèles inutilisés ?',
    'Ces fichiers GLB seront retirés de la bibliothèque de ce projet. Les objets présents dans la scène seront conservés.',
    'Retirer',
    async () => {
      for (const id of unused) {
        assets.get(id).dispose();
        assets.delete(id);
      }
      project.assets = project.assets.filter((a) => assets.has(a.id));
      cleanup = true;
      if (!cacheReady) cacheReady = await cache(assets);
      store();
    },
  );
};
$('library').onclose = () => $('models').replaceChildren();
$('choose-object').onclick = $('add-object').onclick = () => {
  $('add-player').hidden = !!project.tutorial?.fromZero;
  $('remove-unused').hidden = !unusedModels().length;
  models($('models'), (kind, asset) => {
    $('library').close();
    addObject(kind, null, asset);
  });
  $('library').showModal();
};
$('start-animation').onclick = $('clips').onclick = () => {
  $('starters').close();
  const list = $('clip-list');
  list.replaceChildren();
  actor.clips.forEach(({ name, duration }, i) => {
    const row = document.createElement('button'),
      label = document.createElement('span'),
      time = document.createElement('small');
    label.textContent = i + 1 + ' · ' + name;
    time.textContent = Number(duration.toFixed(2)).toLocaleString('fr') + ' s';
    row.innerHTML = icon('plus');
    row.prepend(label, time);
    row.disabled = !duration;
    row.onclick = () => {
      $('animations').close();
      stop();
      addScript('playAnimation', i + 1);
    };
    list.append(row);
  });
  $('animations').showModal();
};
if (scene) {
  mapEditor = createMapEditor({
    scene,
    change,
    notify,
    models,
    home: resetCamera,
    finish(id, picked) {
      const showProperties = picked && $('lesson').hidden;
      setMode(showProperties ? 'scene' : 'code');
      syncMap();
      select(id, true, true);
      if (showProperties) $('properties').focus();
      else if ($('map-editor').contains(document.activeElement) || document.activeElement === $('canvas'))
        $('edit-map').focus();
      hints();
      change();
    },
  });
  $('edit-map').onclick = () => {
    stop();
    if ($('stage').classList.contains('expanded')) expand();
    if (mapEditor.active) return;
    if ($('code').classList.contains('expanded')) expandCode();
    setMode('map');
    mapEditor.open(project);
    $('map-editor').focus();
  };
} else {
  $('edit-map').disabled = true;
  $('add-player').disabled = true;
  for (const button of document.querySelectorAll('[data-import]')) button.disabled = true;
}
function busy(message) {
  const el = $('busy');
  el.oncancel = (e) => e.preventDefault();
  el.querySelector('h2').textContent = message;
  el.showModal();
}
async function cache(models) {
  try {
    await cacheAssets(models);
    return true;
  } catch {
    return false;
  }
}
const cacheWarning = 'Stockage local indisponible. Enregistre ton projet dans un fichier.';
async function registerModel(bytes, filename) {
  const asset = await prepareGlb(bytes, filename, scene);
  const existing = assets.get(asset.id);
  if (existing) {
    asset.dispose();
    return existing;
  }
  if (asset.bytes + (project.assets ?? []).reduce((sum, a) => sum + a.bytes, 0) > MAX_ASSETS_BYTES) {
    asset.dispose();
    throw new Error('Les modèles dépassent 256 Mo au total.');
  }
  const { id, name } = asset;
  cacheReady = await cache(new Map(assets).set(id, asset));
  assets.set(id, asset);
  (project.assets ??= []).push({ id, name, bytes: asset.bytes });
  return asset;
}
async function sampleBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Le modèle intégré est introuvable.');
  return response.arrayBuffer();
}
async function importGlb(file, point = null, asPlayer = false) {
  if ((!file && !asPlayer) || !scene || $('busy').open) return;
  if (file && !/\.glb$/i.test(file.name)) return notify('Choisis un modèle 3D au format .glb.');
  if (file?.size > MAX_ASSET_BYTES) return notify('Le fichier GLB dépasse 128 Mo.');
  if (project.objects.length >= MAX_OBJECTS) return notify('La scène est limitée à ' + MAX_OBJECTS + ' objets.');
  stop();
  busy(asPlayer ? 'Création du joueur…' : 'Import du modèle 3D…');
  try {
    const asset = asPlayer
      ? await registerModel(await sampleBytes(pilotUrl), 'Nova.glb')
      : await registerModel(await file.arrayBuffer(), file.name);
    mapEditor.close();
    if ($('stage').classList.contains('expanded')) expand();
    const obj = addObject('glb', null, asset, point);
    if (!obj) return;
    if (asPlayer) {
      const controls = playerScript(obj.script, playerSettings(obj));
      designatePlayer(project.objects, obj);
      obj.script = controls;
      select(obj.id, true, true);
      hints();
      store();
    }
    notify(
      !cacheReady
        ? cacheWarning
        : asPlayer
          ? 'Joueur ajouté. Clique sur Jouer pour le contrôler.'
          : 'Modèle ajouté · ' +
            asset.name +
            (obj.clips.length ? ' · ' + obj.clips.length + ' animation' + (obj.clips.length > 1 ? 's' : '') : ''),
    );
  } catch (error) {
    notify(error.message);
  } finally {
    $('busy').close();
  }
}
$('add-player').onclick = () => {
  $('library').close();
  importGlb(null, null, true);
};
for (const button of document.querySelectorAll('[data-import]'))
  button.onclick = () => {
    if ($('library').open) $('library').close();
    $('glb-file').click();
  };
$('glb-file').onchange = (e) => {
  const [file] = e.target.files;
  e.target.value = '';
  importGlb(file);
};
const screen = $('screen');
screen.ondragover = (e) => {
  if (!e.dataTransfer.types.includes('Files')) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  $('drop-zone').hidden = false;
};
screen.ondragleave = (e) => {
  if (!screen.contains(e.relatedTarget)) $('drop-zone').hidden = true;
};
screen.ondrop = (e) => {
  e.preventDefault();
  $('drop-zone').hidden = true;
  importGlb(e.dataTransfer.files[0], scene?.groundPoint(e));
};
for (const key of [...numbers, 'scale', 'gravity', 'solid', 'color', 'name']) {
  const input = $(key);
  input.onchange = () => {
    if (key === 'name') {
      actor.name = input.value.trim() || actor.name;
      listObjects(false);
      loadScript();
    } else if (input.type === 'number') {
      const clearance = actor.y - supportHeight(project.map, actor);
      if (Number.isFinite(input.valueAsNumber))
        actor[key] = key === 'scale' ? input.valueAsNumber / 100 : input.valueAsNumber;
      actor.roll %= 360;
      actor.pitch %= 360;
      if (key === 'y') constrainObject(actor, project.map);
      else fitToGround(actor, project.map, clearance);
    } else actor[key] = input.type === 'checkbox' ? input.checked : input.value;
    change();
    fields();
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter') input.blur();
  };
}
$('title').oninput = (e) => (e.target.size = Math.max(7, e.target.value.length));
$('title').onchange = (e) => {
  project.title = e.target.value.trim() || project.title;
  e.target.value = project.title;
  store();
};
$('title').onkeydown = (e) => {
  if (e.key === 'Enter') e.target.blur();
};
$('title').onfocus = (e) => e.target.select();

for (const [id, action] of [
  ['undo', 'undo'],
  ['redo', 'undo'],
  ['fit', 'fit'],
]) {
  $(id).onclick = () => {
    scratch?.[action](id === 'redo');
  };
}
function resetCamera() {
  const view =
    project?.tutorial?.guided && !project.tutorial.minimized && project.tutorial.index >= 3 && !mapEditor?.active
      ? tutorial.view()
      : project?.initialView ?? 'home';
  $('view').value = view;
  scene?.setView(view);
}
$('decor').onchange = (e) => {
  project.decor = e.target.value;
  scene?.setDecor(project.decor);
  if (game) $('canvas').focus({ preventScroll: true });
  change();
};
$('view').onchange = (e) => {
  if ($('code').classList.contains('expanded')) expandCode();
  scene?.setView(e.target.value);
  if (game) $('canvas').focus({ preventScroll: true });
};
$('grid').onclick = () => {
  if (scene) $('grid').setAttribute('aria-pressed', (scene.grid.visible = !scene.grid.visible));
};
$('home').onclick = resetCamera;
function expand() {
  const expanded = $('stage').classList.toggle('expanded');
  $('expand').innerHTML = icon(expanded ? 'shrink' : 'expand');
  $('expand').title = expanded ? 'Réduire la scène' : 'Agrandir la scène';
  $('expand').setAttribute('aria-pressed', expanded);
}
$('expand').onclick = expand;
function expandCode() {
  const expanded = $('code').classList.toggle('expanded');
  $('expand-code').setAttribute('aria-pressed', expanded);
  const guided = expanded && !!project.tutorial;
  const viewMenu = $('view').parentElement;
  // Learners may need to set the camera before pressing Play while the
  // Scratch palette fills the window. Keep the same selector in reach.
  if (guided) $('expand-code').before(viewMenu);
  else $('chase-view').after(viewMenu);
  $('expand-code').classList.toggle('square', !guided);
  $('expand-code').innerHTML = icon(expanded ? 'shrink' : 'expand') + (guided ? 'Voir la scène' : '');
  if (
    !expanded &&
    ($('editor').clientWidth < 685 || wideScript()) &&
    (actor?.script?.blocks?.blocks?.length || narrowGuide())
  ) {
    togglePalette(false);
    autoFolded = wideScript();
  }
  $('expand-code').title = guided
    ? 'Voir la scène et les blocs côte à côte'
    : expanded
      ? 'Réduire le programme'
      : 'Agrandir le programme';
  requestAnimationFrame(scratch.fit);
}
$('expand-code').onclick = expandCode;
for (const b of document.querySelectorAll('[data-tool]'))
  b.onclick = () => {
    for (const item of document.querySelectorAll('[data-tool]')) item.setAttribute('aria-pressed', item === b);
    scene?.setTool(b.dataset.tool);
  };

function hints() {
  const driver = project.objects
    .map((o) => findBlock(o.script, 'game_drive') ?? findBlock(o.script, 'studio_drive'))
    .find(Boolean);
  const controls = { arrows: '← ↑ ↓ →', zqsd: 'Z Q S D', wasd: 'W A S D' };
  const jump = project?.objects.some((o) =>
    o.script.blocks?.blocks?.some(
      (b) =>
        b.type === 'event_whenkeypressed' && b.fields?.KEY_OPTION === 'space' && b.next?.block?.type === 'game_jump',
    ),
  );
  const commands = [];
  const player = project?.objects.find((o) => o.player);
  const move = player && findBlock(player.script, 'studio_playerMove');
  const kart = player && findBlock(player.script, 'studio_driveKart');
  const runner = player && findBlock(player.script, 'studio_raceLanes');
  const paint = player && findBlock(player.script, 'studio_paintPointer');
  $('hints').classList.toggle('player-input', !!(move || kart || runner));
  const labels = {
    shift: 'Maj',
    space: 'Espace',
    'up arrow': '↑',
    'down arrow': '↓',
    'left arrow': '←',
    'right arrow': '→',
  };
  const label = (key) => labels[key] ?? key.toUpperCase();
  if (kart || runner || paint) {
    const jump = jumpControl(player.script);
    const items = kart
      ? [
          '<kbd>↑ ↓ ← →</kbd> Piloter',
          '<kbd>' + label(kart.fields?.drift ?? 'space') + '</kbd> Déraper',
          '<kbd>' + label(kart.fields?.boost ?? 'shift') + '</kbd> Turbo',
          findBlock(player.script, 'studio_resetKart') && '<kbd>R</kbd> Retour',
        ]
      : runner
        ? [
            '<kbd>← →</kbd> Voie',
            findBlock(player.script, 'studio_raceJump') && '<kbd>↑</kbd> Sauter',
            findBlock(player.script, 'studio_raceSlide') && '<kbd>↓</kbd> Glisser',
          ]
        : [
            move && '<kbd>' + controls[move.fields?.keys ?? 'zqsd'] + '</kbd> Bouger',
            '<kbd>Clic' + (findBlock(player.script, 'studio_paintForward') ? ' / F' : '') + '</kbd> Peindre',
            'Clic droit · Orbite',
            jump && '<kbd>' + label(jump.key) + '</kbd> Sauter',
          ];
    $('hints').innerHTML = items.filter(Boolean).join('<span class="divider"></span>');
    return;
  }
  if (move) {
    const leap = jumpControl(player.script);
    commands.push('<kbd>' + controls[move.fields?.keys ?? 'zqsd'] + '</kbd> Marcher');
    commands.push('<kbd>' + label(move.fields?.sprint ?? 'shift') + '</kbd> Courir');
    if (leap) commands.push('<kbd>' + label(leap.key) + '</kbd> Sauter');
    commands.push(icon('mouse', 15) + ' Orbite');
    $('hints').innerHTML = commands.join('<span class="divider"></span>');
    return;
  }
  if (driver)
    commands.push('<kbd>' + controls[driver.fields?.KEYS ?? driver.fields?.keys ?? 'arrows'] + '</kbd> Déplacer');
  if (jump) commands.push('<kbd>Espace</kbd> Sauter');
  const click = player && findBlock(player.script, 'studio_clicked');
  if (click) {
    const action = findBlock(player.script, 'studio_placeOnTerrain') ? 'Téléporter' : 'Viser';
    commands.push('<kbd>Clic gauche</kbd> ' + action);
  }
  const ball = project.objects.find((o) => o.kind === 'football');
  if (ball && player && findBlock(player.script, 'studio_setVelocity')) {
    if (findBlock(player.script, 'studio_playerJump')?.fields?.key === 'space') commands.push('<kbd>Espace</kbd> Tirer');
    if (findBlock(ball.script, 'event_whenkeypressed')?.fields?.KEY_OPTION === 'r') commands.push('<kbd>R</kbd> Replacer');
  }
  if (!game || !click) commands.push(icon('mouse', 15) + ' Orbite');
  if (!game && commands.length < 4) commands.push('Molette · Zoom');
  $('hints').innerHTML = commands.join('<span class="divider"></span>');
}

const keyNames = {
  Shift: 'shift',
  ArrowLeft: 'left arrow',
  ArrowRight: 'right arrow',
  ArrowUp: 'up arrow',
  ArrowDown: 'down arrow',
  ' ': 'space',
};
const mapped = (e) => keyNames[e.key] ?? (e.key.length === 1 ? e.key.toLowerCase() : '');
function paintGame() {
  const focusPlayControls = ['canvas', 'pause', 'quick-pause'].includes(document.activeElement?.id);
  $('transform').hidden = !!game;
  $('compass').toggleAttribute('hidden', !!game);
  const customHud = renderHud(game);
  $('score').hidden = !game || customHud;
  $('pause').disabled = !game || !!game.outcome;
  $('quick-pause').hidden = $('pause').disabled || paused;
  $('pause').innerHTML = icon(paused ? 'play' : 'pause');
  $('pause').title = paused ? 'Reprendre' : 'Pause';
  $('stop').disabled = !game;
  $('play').querySelector('span').textContent = !game ? 'Jouer' : paused ? 'Reprendre' : 'Rejouer';
  $('overlay').hidden = !game || (!paused && !game.outcome);
  if (!$('overlay').hidden) {
    $('overlay').querySelector('h2').textContent = paused
      ? 'En pause'
      : game.outcome === 'win'
        ? 'Victoire !'
        : 'Partie terminée';
    $('overlay').querySelector('p').textContent =
      summary(game) || 'Score ' + game.score + '  ·  ' + game.elapsed.toFixed(1).replace('.', ',') + ' s';
    $('resume').textContent = paused ? 'Reprendre' : 'Rejouer';
    if (focusPlayControls) $('resume').focus();
  }
  if (!game) {
    scratch.highlight();
    scene?.endPlay();
    $('view').parentElement.hidden = false;
    $('player-state').hidden = $('chase-view').hidden = true;
    $('message').hidden = true;
    fields();
  }
  hints();
}
function play() {
  mapEditor?.close();
  if (paused) return pause();
  if (!scene) return;
  if ($('code').classList.contains('expanded')) expandCode();
  if (!project.objects.length) return notify('Ajoute un objet à la scène avant de jouer.');
  clearKeys();
  try {
    game?.audio?.stop();
    game = createRuntime(project.objects, createGraphEngine, project.map);
    if (game.objects.some((o) => findBlock(o.script, 'studio_soundEffect') || findBlock(o.script, 'studio_playTone')))
      game.audio = gameAudio();
    scene.startPlay(game);
    tutorial.gameState(true);
    paintGame();
    $('canvas').focus({ preventScroll: true });
  } catch (error) {
    notify(error.message);
  }
}
function pause() {
  if (!game || game.outcome) return;
  clearKeys();
  if (game.pointer) game.pointer.down = game.pointer.pressed = false;
  if (!paused) game.audio?.stop();
  paused = !paused;
  paintGame();
  if (!paused) $('canvas').focus({ preventScroll: true });
}
function stop() {
  if (!game) return;
  const restore = $('screen').contains(document.activeElement) || document.activeElement === $('stop');
  game.audio?.stop();
  game = null;
  tutorial.gameState(false);
  paused = false;
  clearKeys();
  paintGame();
  if (restore) {
    if ($('stage').classList.contains('expanded')) $('expand').focus();
    else ($('lesson').hidden ? $('play') : $('lesson-next')).focus({ preventScroll: true });
  }
}
$('pause').onclick = $('quick-pause').onclick = pause;
$('play').onclick = $('resume').onclick = play;
$('finish').onclick = $('stop').onclick = stop;
document.addEventListener(
  'keydown',
  (e) => {
    if (
      document.body.classList.contains('landing') ||
      document.querySelector('dialog[open]') ||
      e.target.matches('input,select,textarea,[contenteditable=true]') ||
      e.target.closest('.blocklyDropDownDiv, .blocklyWidgetDiv')
    )
      return;
    if (e.key === 'Escape') {
      if (mapEditor?.active) mapEditor.close();
      else if (game) stop();
      else if ($('stage').classList.contains('expanded')) expand();
      else if ($('code').classList.contains('expanded')) expandCode();
      return;
    }
    if (!game && actor && e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey && !mapEditor?.active) {
      scratch.fit();
      return;
    }
    if (e.target.closest('#lesson, #editor, #objects, #shortcuts, [role="separator"]')) return;
    if (!game || paused || game.outcome || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ' ' && e.target.closest('button, summary')) return;
    const key = mapped(e);
    if (!key) return;
    if (!e.repeat) taps.add(key);
    keys.add(key);
    e.preventDefault();
    e.stopImmediatePropagation();
  },
  true,
);
window.addEventListener('keyup', (e) => keys.delete(mapped(e)));
window.addEventListener('blur', () => {
  clearKeys();
  if (game && !paused) pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game && !paused) pause();
});
document.addEventListener('focusin', (e) => {
  if (e.target !== $('canvas')) clearKeys();
});
$('guide').onclick = () => $('help').showModal();
for (const btn of ['guide', 'open', 'add-object'])
  $(btn).addEventListener(
    'click',
    () => {
      if (game && !paused) pause();
    },
    true,
  );

async function sample(url, name, build) {
  const model = await prepareGlb(await sampleBytes(url), name + '.glb', scene);
  const models = new Map([[model.id, model]]);
  return { project: build(model), assets: models, cached: await cache(models) };
}
async function openSample(url, name, build) {
  busy('Ouverture du projet…');
  try {
    const data = await sample(url, name, build);
    load(data.project, data.assets, data.cached);
    store();
    if (!data.cached) notify(cacheWarning);
  } catch (error) {
    notify(error.message);
  } finally {
    $('busy').close();
  }
}
function workMode(mode) {
  stop();
  mapEditor?.close();
  if ($('stage').classList.contains('expanded')) expand();
  if ($('code').classList.contains('expanded')) expandCode();
  setMode(mode);
  resetFilter();
  filterObjects();
  requestAnimationFrame(revealSelection);
  if (mode === 'code' && actor) requestAnimationFrame(scratch.fit);
}
$('code-mode').onclick = () => workMode('code');
$('scene-mode').onclick = () => workMode('scene');

function replaceProject(label, action, cancel) {
  if (!project || (!project.tutorial && !project.map && !project.objects.length)) return action();
  choose(
    label,
    'Le nouveau projet remplacera « ' +
      project.title +
      ' » dans ce navigateur. Tu peux télécharger une copie avant de continuer.',
    'Continuer',
    action,
    cancel,
  );
  $('save-copy').hidden = false;
}
function emptyProject() {
  replaceProject('Créer un nouveau projet ?', () => {
    load({ version: 1, title: 'Mon jeu 3D', decor: 'studio', objects: [], selected: null });
    store();
  });
}
function openExample(id) {
  replaceProject('Ouvrir cet exemple ?', async () => {
    if (Object.hasOwn(gameCourses, id)) {
      try {
        load(await gameExample(id));
        store();
      } catch (error) {
        notify(error.message);
      }
      return;
    }
    if (id === 'mill') return openSample(millUrl, 'Moulin', windmillProject);
    const build = { adventure: adventureProject, run: runProject, paint: paintProject }[id];
    if (build) return openSample(pilotUrl, 'Nova', build);
    load(id === 'race' ? raceProject() : starterProject());
    store();
  });
}
const library = createLibrary({
  begin: beginTutorial,
  empty: emptyProject,
  example: openExample,
  resume() {
    document.body.classList.remove('landing');
    if (project?.tutorial?.minimized) $('resume-guide').click();
    focusStudio();
    if (actor) requestAnimationFrame(scratch.fit);
  },
});
function showLibrary() {
  stop();
  mapEditor?.close();
  if ($('stage').classList.contains('expanded')) expand();
  if ($('code').classList.contains('expanded')) expandCode();
  library.show(project);
}

$('open').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  busy('Lecture du projet…');
  try {
    const { project: data, assets: models } = await readFile(file, scene);
    $('busy').close();
    replaceProject(
      'Ouvrir « ' + data.title + ' » ?',
      async () => {
        busy('Ouverture du projet…');
        const cached = await cache(models);
        load(data, models, cached);
        store();
        $('busy').close();
        if (!cached) notify(cacheWarning);
      },
      () => {
        for (const asset of models.values()) asset.dispose();
      },
    );
  } catch (error) {
    $('busy').close();
    notify(error.message);
  }
};
$('save-copy').onclick = $('save').onclick = () => {
  try {
    const file = packFile(project, assets);
    const link = document.createElement('a');
    link.download = project.title.replace(/[^\p{L}\p{N}_ -]/gu, '_') + (assets.size ? '.studio3d' : '.json');
    link.href = URL.createObjectURL(file);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3000);
    if ($('confirm').open)
      $('confirm').querySelector('p').textContent =
        'Téléchargement de « ' + link.download + ' » lancé. Clique sur « Continuer » pour ouvrir le nouveau projet.';
    else notify(assets.size ? 'Projet enregistré avec les modèles GLB.' : 'Projet enregistré dans un fichier JSON.');
  } catch (error) {
    if ($('confirm').open) $('confirm').querySelector('p').textContent = error.message;
    else notify(error.message);
  }
};
window.addEventListener('pagehide', () => {
  if (saveTimer) store();
});
function beginTutorial(id, useSelection = false) {
  if (useSelection && actor) {
    const subject = actor;
    return replaceProject('Apprendre avec « ' + subject.name + ' » dans une scène vide ?', async () => {
      busy('Préparation du tutoriel…');
      const models = new Map();
      try {
        const original = assets.get(subject.assetId);
        const model = original ? await prepareGlb(original.data, original.name + '.glb', scene) : null;
        if (model) models.set(model.id, model);
        const data = guidedProject(id, subject, model);
        const topic = {
          's-spin': 'Rotation',
          's-animation': 'Animation',
          's-drive': 'Slalom',
          's-player': 'Déplacement',
          's-kart': 'Pilotage',
          's-paint': 'Peinture',
          's-run': 'Parcours',
        };
        data.title = (topic[id] + ' · ' + subject.name).slice(0, 50);
        load(data, models, !model || (await cache(models)));
        store();
        if (!cacheReady) notify(cacheWarning);
      } catch (error) {
        if (models !== assets) for (const model of models.values()) model.dispose();
        notify(error.message);
      } finally {
        $('busy').close();
      }
    });
  }
  replaceProject('Commencer « ' + projectName(id) + ' » ?', () => {
    const data = guidedProject(id);
    data.title = projectName(id);
    load(data);
    store();
  });
}

async function buildStep(index, value) {
  stop();
  busy('Préparation de la scène…');
  try {
    await applySetup(
      project,
      index,
      async (kind) => {
        if (kind === 'custom') {
          const model = assets.get(project.tutorial.assetId);
          if (!model) throw new Error('Ce modèle est absent du projet. Ouvre la copie qui contient son fichier GLB.');
          return model;
        }
        const pilot = kind === 'pilot';
        return registerModel(await sampleBytes(pilot ? pilotUrl : millUrl), pilot ? 'Nova.glb' : 'Moulin.glb');
      },
      value,
    );
    scene?.setMap(project.map);
    syncMap();
    select(project.selected, true, true);
    resetCamera();
    hints();
    if (!cacheReady) notify(cacheWarning);
  } finally {
    $('busy').close();
  }
}

async function init() {
  scratch = createEditor($('editor'), {
    onChange: syncScript,
    objects: () => project?.objects ?? [],
    current: () => actor,
  });

  tutorial = createTutorial({
    choose,
    showLibrary,
    buildStep,
    resetCamera,
    separateStacks() {
      if (actor && scratch.separateStacks()) {
        actor.script = scratch.save();
        store();
      }
    },
    focus: (obj) => scene?.focus(obj),
    portrait: (kind, id) => thumb({ kind, assetId: id }),
    codeMode: () => workMode('code'),
    asset: (id) => assets.get(id),
    mapOpen: () => !!mapEditor?.active,
    openMap(phase) {
      if (!mapEditor) return;
      $('edit-map').click();
      $('view').value = 'top';
      scene.setView('top');
      if (phase !== 'Terrain') $('prop-tab').click();
    },
    refreshCode() {
      if (actor) loadScript();
    },
    select,
    stop,
    play,
    store,
    thumb,
    closeSearch,
    notify,
    preview: scratch.preview,
    closeMap() {
      mapEditor?.close();
      if ($('stage').classList.contains('expanded')) expand();
    },
    showBlocks(types) {
      if ($('step-palette').hidden) closeSearch();
      if (!types) return togglePalette(false);
      const guided = !!project.tutorial?.guided;
      const keepView = guided && !$('step-palette').hidden && $('fold').getAttribute('aria-pressed') === 'true';
      $('step-palette').hidden = !guided;
      $('block-search').hidden = guided;
      $('search-blocks').setAttribute('aria-pressed', !guided);
      dropPrompt();
      // The full category rail and flyout occupy 354 px.
      if (!project.tutorial?.guided && $('editor').clientWidth < 1040 && !$('code').classList.contains('expanded'))
        expandCode();
      // A new list of blocks needs no recentering. Keep the stack the user just panned into view.
      if (!keepView) togglePalette(true);
      filterBlocks(types);
    },
    copy(from, to) {
      to.script = structuredClone(from.script);
      loadScript();
      change();
      hints();
    },
  });
  let restored;
  try {
    const raw = localStorage.getItem(storage);
    if (raw) {
      busy('Ouverture du projet…');
      restored = await restoreProject(raw, scene);
    }
  } catch {
    notify('Impossible de reprendre le dernier projet. Tu peux ouvrir une copie enregistrée.');
  }
  $('busy').close();
  if (restored) load(restored.project, restored.assets, restored.cached);
  showLibrary();
  if (!cacheReady) notify(cacheWarning);
  requestAnimationFrame(frame);
}
let last = performance.now(),
  prevUI = 0;
function frame(now) {
  // The expanded Scratch editor completely covers the 3D view.
  if (
    !project ||
    document.body.classList.contains('landing') ||
    (!game && ($('code').classList.contains('expanded') || now - last < 1000 / 40))
  ) {
    requestAnimationFrame(frame);
    return;
  }
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  if (!game) editTime += dt;
  else if (!game.outcome && !paused) {
    game.step(dt, taps.size ? new Set([...keys, ...taps]) : keys, scene.playYaw(game));
    tutorial.tick(game);
    if (dt > 0) taps.clear();
    if (game.outcome) paintGame();
  }
  if (game && now - prevUI > 55) {
    scratch.highlight(game.activeStacks(project.selected));
    const label = game.graphWarning || game.message || '';
    $('message').hidden = !label;
    if (label !== notice) {
      notice = label;
      $('message').textContent = label;
    }
    const state = game.objects.find((o) => o.player)?.locomotion?.state;
    const customHud = renderHud(game);
    $('score').hidden = customHud;
    $('player-state').hidden = !state || customHud;
    if (state) $('player-state').querySelector('span').textContent = roles[state];
    const third = game.camera.mode === 'thirdPerson';
    $('chase-view').hidden = !third;
    $('view').parentElement.hidden = third;
    const score = $('score').querySelector('b');
    if (score.textContent !== String(game.score)) score.textContent = String(game.score);
    if (!document.activeElement?.closest('.fields'))
      showCoordinates(game.objects.find((o) => o.id === project.selected));
    prevUI = now;
  }
  scene?.render(game?.objects ?? project.objects, project.selected, game, game?.renderTime ?? editTime, dt);
  if (project.tutorial?.fromZero) tutorial.showPins(scene);
  requestAnimationFrame(frame);
}
init();
