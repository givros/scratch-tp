import {
  createMap,
  resizeMap,
  valley,
  hills,
  track,
  MATERIALS,
  fitToGround,
  supportHeight,
  stroke,
  cellCenter,
  tileIndex,
  brushCells,
  strokeCells,
  rampTarget,
} from './terrain.js';
import { additionalObject } from './project.js';

const $ = (id) => document.getElementById(id);
const pressed = (button, active) => button.setAttribute('aria-pressed', active);
const dragging = (tool) => ['line', 'rectangle', 'ramp'].includes(tool.mode);
const samples = (tool) => !['pick', 'fill', 'rectangle'].includes(tool.mode);
const number = (y) => Number(y.toFixed(2)).toLocaleString('fr-FR');
const help = {
  paint: 'Clique sur une case ou fais glisser le pinceau pour peindre.',
  raise: 'Clique pour monter le sol de 0,5 unité.',
  lower: 'Clique pour abaisser le sol de 0,5 unité.',
  level: 'Choisis une hauteur, puis clique sur les cases à aplanir.',
  line: 'Fais glisser la souris du début à la fin de la ligne.',
  rectangle: 'Fais glisser la souris d’un coin au coin opposé.',
  ramp: 'Relie deux hauteurs en faisant glisser la souris. Sur un sol plat, règle la hauteur d’arrivée.',
  smooth: 'Passe le pinceau sur les marches pour adoucir la pente.',
  pick: 'Clique pour reprendre le matériau et la hauteur d’une case.',
  fill: 'Choisis un matériau et clique dans la zone à remplir.',
};

export function createMapEditor({ scene, change, notify, models, home, finish }) {
  let project,
    map,
    prop,
    tabs,
    previous,
    origin,
    travel,
    visited,
    edited = false;
  const undo = [],
    redo = [];
  const brush = { mode: 'paint', material: 'sand', height: 1, size: 1, shape: 'square', turn: 0 };
  const panel = $('map-editor');
  const main = panel.parentElement;
  const canvas = $('canvas');
  let keyboard = false,
    returnTool = $('map-focus'),
    markerFrame,
    cursor = -1;
  const marker = document.createElement('span');
  marker.id = 'map-cursor';
  marker.hidden = true;
  marker.setAttribute('aria-hidden', 'true');
  $('screen').append(marker);
  function refreshControls() {
    $('map-undo').disabled = !undo.length;
    $('map-redo').disabled = !redo.length;
    $('map-summary').textContent = map.width + ' × ' + map.depth;
    $('width').setCustomValidity('');
    $('depth').setCustomValidity('');
    $('width').value = map.width;
    $('depth').value = map.depth;
  }
  // Programs stay attached to their actors. Only record placements and terrain.
  function snapshot() {
    return {
      terrain: structuredClone(map),
      custom: !!project.map,
      selected: project.selected,
      objects: project.objects.map((o) => ({ o, x: o.x, y: o.y, z: o.z, clearance: o.y - supportHeight(map, o) })),
    };
  }
  function refresh(reset) {
    scene.setMap(map, handler);
    refreshControls();
    if (reset) home();
    change();
  }
  function record(before, reset = false) {
    undo.push(before);
    if (undo.length > 48) undo.shift();
    redo.length = 0;
    project.map = map;
    for (const { o, clearance } of before.objects) fitToGround(o, map, clearance);
    refresh(reset);
  }
  function restore(from, to) {
    if (!from.length || previous) return;
    const state = from.pop();
    to.push(snapshot());
    const reset = map.width !== state.terrain.width || map.depth !== state.terrain.depth;
    map = state.terrain;
    if (state.custom) project.map = map;
    else delete project.map;
    project.selected = state.selected;
    project.objects = state.objects.map(({ o, x, y, z }) => Object.assign(o, { x, y, z }));
    if (reset) cursor = tileIndex(map, 0, 0);
    refresh(reset);
    if (keyboard) {
      showCursor(from === undo ? 'Modification annulée.' : 'Modification rétablie.');
    } else hover(-1);
  }
  function hover(index) {
    const info = $('brush-info');
    if (index < 0) {
      scene.mark([]);
      if (panel.contains(document.activeElement) && document.activeElement.matches(':focus-visible')) {
        info.textContent =
          tabs === 'terrain' && dragging(brush)
            ? 'Vise le début du tracé, puis son extrémité. Valide chaque point avec Entrée.'
            : 'Passe sur la carte avec Ctrl + Entrée, puis vise une case avec les flèches.';
        return;
      }
      info.textContent =
        tabs === 'terrain'
          ? (help[brush.mode] ?? 'Survole la carte pour viser une case')
          : prop
            ? 'Clique sur une case pour y poser l’objet.'
            : 'Clique sur un objet pour voir ses propriétés.';
      return;
    }
    const { x, z } = cellCenter(map, index);
    const tile = map.tiles[index];
    if (previous && dragging(brush)) {
      const cells = strokeCells(map, origin, index, brush);
      scene.mark(cells);
      let label = MATERIALS[brush.material].label;
      if (brush.mode === 'ramp') {
        const target = rampTarget(map, origin, index, brush.height);
        label = 'Rampe   ·   ' + number(map.tiles[origin].height) + ' → ' + number(target);
      } else if (brush.mode === 'rectangle') {
        const start = cellCenter(map, origin);
        label += '   ·   ' + (Math.abs(x - start.x) + 1) + ' × ' + (Math.abs(z - start.z) + 1);
      }
      info.textContent = label + '   ·   ' + cells.length + (cells.length > 1 ? ' cases' : ' case');
      return;
    }
    const size = tabs === 'terrain' && samples(brush) ? brush.size : 1;
    scene.mark(brushCells(map, index, size, brush.shape));
    info.textContent =
      MATERIALS[tile.material].label + '   ·   X ' + number(x) + '   Y ' + number(tile.height) + '   Z ' + number(z);
  }
  function move(index) {
    if (previous && tabs === 'terrain') {
      if (!dragging(brush) && stroke(map, travel, index, brush, visited, previous.terrain)) {
        edited = true;
        project.map = map;
        for (const { o, clearance } of previous.objects) fitToGround(o, map, clearance);
        scene.setMap(map, handler);
      }
      travel = index;
    }
    hover(index);
  }
  function end() {
    if (!previous) return;
    if (dragging(brush)) edited = stroke(map, origin, travel, brush, visited);
    if (edited) record(previous);
    previous = null;
    edited = false;
    hover(travel);
  }
  const handler = {
    get needsObject() {
      return tabs === 'props' && !prop;
    },
    get lockPlane() {
      return tabs === 'terrain' && ['raise', 'lower', 'smooth', 'level'].includes(brush.mode);
    },
    hover(index) {
      if (keyboard && (previous || index < 0)) return;
      stopKeyboard();
      hover(index);
    },
    move,
    end,
    begin(index, actor) {
      if (handler.needsObject) {
        if (actor) close(actor.id);
        else
          notify(
            keyboard ? 'Vise un objet avec les flèches puis appuie sur Entrée.' : 'Clique sur un objet de la scène.',
          );
        return;
      }
      if (index < 0) return;
      if (tabs === 'props') {
        try {
          const obj = additionalObject(project.objects, prop.kind, null, map, prop.asset, cellCenter(map, index));
          if (project.objects.some((o) => o.visible && o.x === obj.x && o.z === obj.z && o.y === obj.y))
            return notify('Cette case est déjà occupée.');
          const before = snapshot();
          project.objects.push(obj);
          project.selected = obj.id;
          record(before);
          hover(index);
        } catch (error) {
          notify(error.message);
        }
        return;
      }
      if (brush.mode === 'pick') {
        const tile = map.tiles[index];
        brush.material = tile.material;
        brush.turn = tile.turn ?? 0;
        brush.height = Math.round(tile.height * 2) / 2;
        brush.mode = 'paint';
        tools();
        hover(index);
        return;
      }
      previous = snapshot();
      origin = index;
      travel = -1;
      visited = new Set();
      move(index);
    },
  };
  function tools() {
    for (const el of document.querySelectorAll('[data-brush]')) pressed(el, brush.mode === el.dataset.brush);
    for (const el of document.querySelectorAll('[data-size-option]'))
      pressed(el, brush.size === Number(el.dataset.sizeOption));
    for (const el of $('materials').children) {
      const selected = brush.material === el.dataset.material;
      pressed(el, selected);
      el.firstChild.classList.toggle('quarter-turn', selected && brush.turn % 2 === 1);
      el.firstChild.style.transform = selected ? 'rotate(' + brush.turn * 90 + 'deg)' : '';
    }
    for (const el of $('brush-size').querySelectorAll('[data-shape]')) pressed(el, brush.shape === el.dataset.shape);
    $('turn-brush').hidden = !['boost', 'wood', 'stripe', 'path'].includes(brush.material);
    $('turn-brush').querySelector('span').textContent = brush.turn * 90 + '°';
    $('brush-size').hidden = !samples(brush);
    $('level-option').hidden = !['level', 'ramp'].includes(brush.mode);
    $('level-label').textContent = brush.mode === 'ramp' ? 'Hauteur d’arrivée' : 'Hauteur';
    $('level').value = brush.height;
    $('level-value').value = number(brush.height);
    if (project) hover(-1);
  }
  function activateProp(value) {
    prop = value;
    pressed($('pick-actor'), !value);
    for (const b of $('map-models').children) pressed(b, b === value?.button);
    hover(-1);
  }
  function tab(terrain) {
    tabs = terrain ? 'terrain' : 'props';
    $('terrain-options').hidden = !terrain;
    $('prop-options').hidden = terrain;
    pressed($('terrain-tab'), terrain);
    pressed($('prop-tab'), !terrain);
    if (!terrain) activateProp(prop);
    else tools();
    toolHints();
  }
  function toolHints() {
    if (panel.contains(document.activeElement) && document.activeElement.matches(':focus-visible')) {
      $('hints').innerHTML =
        '<kbd>Tab</kbd> Parcourir les outils<span class="divider"></span><kbd>Entrée</kbd> Choisir' +
        '<span class="divider"></span><kbd>Ctrl + Entrée</kbd> Viser la carte';
      return;
    }
    $('hints').innerHTML =
      '<kbd>Clic gauche</kbd> ' +
      (tabs === 'terrain' ? 'Dessiner' : 'Placer ou sélectionner') +
      '<span class="divider"></span><kbd>Clic droit</kbd> Tourner la vue<span class="divider"></span><kbd>Maj + glisser</kbd> Déplacer la vue<span class="divider"></span>Molette · Zoom';
  }
  // The keyboard uses the same terrain strokes, object placement and undo
  // history as the mouse. A second press finishes a two-point tool.
  function cursorObject() {
    return project.objects.find((o) => o.visible && tileIndex(map, o.x, o.z) === cursor);
  }
  function showCursor(message = '') {
    const { x, z } = cellCenter(map, cursor);
    const info = $('brush-info');
    hover(cursor);
    if (previous) info.textContent += '   ·   X ' + number(x) + '   Z ' + number(z);
    if (tabs === 'props') {
      const object = cursorObject();
      if (object) info.textContent += '   ·   ' + object.name;
    }
    let action;
    if (tabs === 'props') action = prop ? 'Placer ' + prop.button.title : 'Sélectionner';
    else if (dragging(brush)) action = previous ? 'Terminer le tracé' : 'Commencer le tracé';
    else if (brush.mode === 'pick') action = 'Prélever';
    else action = document.querySelector('[data-brush="' + brush.mode + '"]').textContent.trim();
    const hints = $('hints');
    const newAction = $('map-action')?.textContent !== action;
    if (newAction) {
      hints.innerHTML =
        '<kbd>← ↑ ↓ →</kbd> Viser<span class="divider"></span><kbd>Entrée ou Espace</kbd><span id="map-action"></span>' +
        '<span class="divider"></span><kbd>Échap</kbd> ' +
        (previous ? 'Annuler' : 'Outils');
      $('map-action').textContent = action;
    }
    $('map-announcement').textContent = [
      message,
      info.textContent + '.',
      newAction && action + ' avec Entrée ou Espace.',
    ]
      .filter(Boolean)
      .join(' ');
  }
  // Draw above 3D models too, so an occupied cell remains easy to locate.
  function positionMarker() {
    if (!keyboard) return;
    const { x, z } = cellCenter(map, cursor);
    const point = scene.projectCell(x, z);
    if (point) {
      const transform = 'translate(' + Math.round(point[0]) + 'px, ' + Math.round(point[1]) + 'px)';
      if (marker.style.transform !== transform) {
        marker.style.transform = transform;
        $('brush-info').classList.toggle('flip', point[1] < 84);
      }
    }
    markerFrame = requestAnimationFrame(positionMarker);
  }
  function startKeyboard() {
    if (!project || previous || keyboard) return;
    keyboard = true;
    $('view').value = 'top';
    scene.setView('top');
    if (cursor < 0 || !map.tiles[cursor]) cursor = tileIndex(map, 0, 0);
    marker.hidden = false;
    positionMarker();
    showCursor('Utilise les flèches pour viser une case.');
  }
  function stopKeyboard() {
    if (!keyboard) return;
    keyboard = false;
    cancelAnimationFrame(markerFrame);
    previous = null;
    marker.hidden = true;
    marker.style.transform = '';
    $('map-announcement').textContent = '';
    $('brush-info').classList.remove('flip');
    toolHints();
    hover(-1);
  }
  function aim() {
    canvas.focus({ preventScroll: true });
    startKeyboard();
  }
  $('map-focus').onclick = aim;
  $('map-focus').setAttribute('aria-keyshortcuts', 'Control+Enter Meta+Enter');
  panel.addEventListener('focusin', () => {
    toolHints();
    hover(-1);
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.altKey) return;
    event.preventDefault();
    aim();
  });
  canvas.addEventListener('focus', (event) => {
    returnTool = panel.contains(event.relatedTarget) ? event.relatedTarget : $('map-focus');
    if (canvas.matches(':focus-visible')) startKeyboard();
  });
  canvas.addEventListener('blur', stopKeyboard);
  canvas.addEventListener('pointerdown', stopKeyboard, true);
  canvas.addEventListener('keydown', (event) => {
    if (!project || event.metaKey || event.ctrlKey || event.altKey) return;
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const delta = arrows[event.key];
    if (!delta && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    startKeyboard();
    if (!keyboard) return;
    if (delta) {
      const { x, z } = cellCenter(map, cursor);
      const next = tileIndex(map, x + delta[0], z + delta[1]);
      if (next < 0) return showCursor('Bord de la carte.');
      cursor = next;
      if (previous) travel = cursor;
    } else {
      if (event.repeat) return;
      if (previous && brush.mode === 'ramp' && cursor === origin)
        return notify('Déplace la cible pour choisir l’autre bout de la rampe.');
      if (!previous) {
        handler.begin(cursor, handler.needsObject ? cursorObject() : null);
        if (!project) return;
        if (!dragging(brush)) end();
      } else end();
    }
    showCursor();
  });
  for (const [key, value] of Object.entries(MATERIALS)) {
    const el = document.createElement('button'),
      img = document.createElement('img');
    img.src = scene.swatches[key];
    img.alt = '';
    el.append(img, value.label);
    el.dataset.material = key;
    el.onclick = () => {
      if (brush.material !== key) brush.turn = 0;
      brush.material = key;
      if (!['line', 'rectangle', 'fill'].includes(brush.mode)) brush.mode = 'paint';
      tools();
    };
    $('materials').append(el);
  }
  for (const b of document.querySelectorAll('[data-brush]'))
    b.onclick = () => {
      brush.mode = b.dataset.brush;
      tools();
    };
  for (const b of document.querySelectorAll('[data-size-option]'))
    b.onclick = () => {
      brush.size = Number(b.dataset.sizeOption);
      tools();
    };
  for (const b of $('brush-size').querySelectorAll('[data-shape]'))
    b.onclick = () => {
      brush.shape = b.dataset.shape;
      tools();
    };
  $('turn-brush').onclick = () => {
    brush.turn = (brush.turn + 1) % 4;
    tools();
  };
  $('level').oninput = (e) => {
    brush.height = e.target.valueAsNumber;
    tools();
  };
  $('pick-actor').onclick = () => activateProp(null);
  $('prop-tab').onclick = () => tab(false);
  $('terrain-tab').onclick = () => tab(true);
  $('map-undo').onclick = () => restore(undo, redo);
  $('map-redo').onclick = () => restore(redo, undo);
  $('dimensions').onsubmit = (e) => {
    e.preventDefault();
    const w = $('width').valueAsNumber,
      d = $('depth').valueAsNumber;
    if (map.width === w && map.depth === d) return;
    const before = snapshot();
    map = resizeMap(map, w, d);
    cursor = -1;
    record(before, true);
  };
  function generate(build) {
    const before = snapshot();
    map = build(map.width, map.depth);
    record(before, true);
  }
  $('map-flat').onclick = () => generate(createMap);
  $('map-valley').onclick = () => generate(valley);
  $('map-hills').onclick = () => generate(hills);
  $('map-track').onclick = () => generate(track);
  $('map-done').onclick = () => close();
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || (!keyboard && !(previous && dragging(brush)))) return;
      e.stopPropagation();
      e.preventDefault();
      if (previous) {
        previous = null;
        if (keyboard) showCursor('Tracé annulé.');
        else hover(-1);
      } else (returnTool.disabled ? $('map-focus') : returnTool).focus();
    },
    true,
  );
  document.addEventListener('keydown', (e) => {
    if (!project || document.querySelector('dialog[open]') || e.target.matches('input,select')) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) restore(redo, undo);
      else restore(undo, redo);
    }
  });
  const avoidCursor = (e) => {
    if (keyboard) return;
    const rect = $('canvas').getBoundingClientRect();
    $('brush-info').classList.toggle('flip', e.clientX - rect.left < 330 && e.clientY - rect.top < 82);
  };
  let initialGrid;
  function open(data) {
    $('canvas').addEventListener('pointermove', avoidCursor);
    $('brush-info').classList.remove('flip');
    $('map-scroll').scrollTop = 0;
    project = data;
    map = project.map ?? createMap();
    cursor = -1;
    prop = null;
    initialGrid = scene.grid.visible;
    main.classList.add('edit-map');
    $('map-editor').hidden = $('map-summary').hidden = $('brush-info').hidden = false;
    scene.setMap(map, handler);
    $('grid').setAttribute('aria-pressed', (scene.grid.visible = true));
    models($('map-models'), (kind, asset, button) => activateProp({ kind, asset, button }));
    refreshControls();
    tab(true);
    home();
  }
  function close(id) {
    if (!project) return;
    stopKeyboard();
    end();
    $('canvas').removeEventListener('pointermove', avoidCursor);
    main.classList.remove('edit-map');
    $('map-editor').hidden = $('brush-info').hidden = true;
    $('grid').setAttribute('aria-pressed', (scene.grid.visible = initialGrid));
    scene.setMap(project.map);
    undo.length = redo.length = 0;
    const selected = id ?? project.selected;
    project = prop = map = null;
    $('map-models').replaceChildren();
    home();
    finish(selected, !!id);
  }
  return {
    open,
    close,
    get active() {
      return !!project;
    },
  };
}
