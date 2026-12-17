import sampleUrl from './assets/bells.wav?url';
import './dictionary.css';
import { icon } from './icons.js';
import { createScene } from './scene.js';
import { createRuntime } from './runtime.js';
import { gameAudio } from './sounds.js';
import { summary } from './game-hud.js';
import { matchingBlocks, normalizeSearch } from './search.js';
import { inputLabel } from './keyboard-connections.js';
import { blockTitle, makeExample, demoKeys, describeBlock, wantsModel, exampleSetting } from './block-examples.js';

const template = `
<header>
  <h2 id="dict-title">${icon('book', 22)}Dictionnaire des blocs</h2>
  <button id="dict-close" class="square" aria-label="Fermer le dictionnaire">${icon('close')}</button>
</header>
<div class="dict-grid">
  <div class="dict-index">
    <input id="dict-query" aria-label="Rechercher dans le dictionnaire" placeholder="Chercher un bloc…" type="search" autocomplete="off" autofocus>
    <select id="dict-group" aria-label="Catégorie de blocs"></select>
    <small id="dict-count" role="status"></small>
    <div id="dict-list" aria-label="Résultats de la recherche" role="group"></div>
  </div>
  <section id="dict-detail" aria-labelledby="dict-name">
    <strong id="dict-category"></strong>
    <h3 id="dict-name"></h3>
    <p id="dict-description"></p>
    <div id="dict-example">
      <div id="dict-program" role="region" aria-label="Programme de l’exemple" tabindex="0">
        <div id="dict-workspace" inert></div>
      </div>
      <div id="dict-stage">
        <canvas id="dict-canvas" tabindex="0" aria-label="Scène d’essai en 3D" aria-describedby="dict-tip"></canvas>
        <span id="dict-value"></span>
      </div>
    </div>
    <p id="dict-tip"></p>
    <footer>
      <label id="dict-setting"><span></span><input id="dict-number" type="number" step="any"></label>
      <button id="dict-try" class="primary">${icon('play')}<span>Tester</span></button>
      <button id="dict-add">${icon('plus')}Utiliser ce bloc</button>
    </footer>
    <div role="status" class="sr-only" id="dict-summary"></div>
  </section>
</div>`;

const fmt = (v, game) => {
  if (typeof v === 'boolean') return v ? 'vrai' : 'faux';
  if (typeof v === 'number') return (Number(v.toFixed(2)) || 0).toLocaleString('fr-FR');
  if (v?.name) return v.name;
  if (v && typeof v === 'object') return [v.x, v.y, v.z].map((n) => fmt(n)).join(' · ');
  return game?.objects.find((item) => item.id === v)?.name ?? String(v ?? 'aucun');
};

function readout(game, demo) {
  const subject = game.objects[0];
  if (game.outcome) return game.outcome === 'win' ? 'Victoire !' : 'Défaite';
  if (game.message) return demo.key === 'goLevel' ? 'Choisis un niveau de 1 à 3 pour cet essai.' : game.message;
  if (game.variables.size) {
    const [key, value] = [...game.variables].at(-1);
    return key.slice(key.indexOf(':') + 1) + ' · ' + fmt(value, game);
  }
  if (demo.category === 'Niveaux') return 'Niveau ' + game.levelNumber + ' · Score ' + game.score;
  if (game.inventoryVisible != null) return game.inventoryVisible ? 'Sac visible' : 'Sac caché';
  if (game.inventory)
    return game.inventory.size ? 'Sac · ' + [...game.inventory].map(([k, n]) => n + ' × ' + k).join(' · ') : 'Sac vide';
  if (demo.key === 'listClear' && !game.lists?.size) return 'Liste vide';
  if (game.lists?.size) {
    const list = game.lists.get('route');
    return list.length ? list.map((o) => fmt(o.value, game)).join(' / ') : 'Liste vide';
  }
  if (subject.stats?.size) return 'Vie · ' + subject.stats.get('vie');
  if (game.hud && Object.keys(game.hud).length) return summary(game);
  if (game.score) return 'Score · ' + game.score;
  if (game.deadline) return 'Temps · ' + Math.max(0, Math.ceil(game.deadline - game.elapsed)) + ' s';
  if (subject.race?.gates.length) return 'Portiques franchis · ' + subject.race.crossings;
  if (demo.output === 'color') return subject.color;
  if (demo.key === 'brake') return 'Vitesse · ' + fmt(Math.abs(subject.velocity.x));
  if (demo.key === 'roam') return 'Direction · ' + fmt(subject.yaw) + '°';
  if (demo.key === 'setScale' || demo.key === 'game_setsize') return 'Taille · ' + fmt(subject.scale * 100) + ' %';
  if (demo.category === 'Clones') return 'Clones · ' + game.objects.filter((o) => o.id.startsWith('clone:')).length;
  if (demo.category === 'Sons') return game.audio ? '' : 'Son indisponible';
  if (subject.animation?.index) {
    const { index, playing, ended } = subject.animation;
    const name = subject.clips[index - 1]?.name;
    return name + (ended ? ' · terminée' : playing ? ' · en cours' : ' · en pause');
  }
  if (demo.key === 'stopAnimation') return 'Animation arrêtée';
  if (!subject.visible) return subject.name + ' est caché';
  if (demo.category === 'Mouvement' || demo.category === 'Physique') {
    if (['game_turn', 'game_face', 'rotate', 'spin', 'setRotation', 'lookAt'].includes(demo.key)) return fmt(subject.yaw) + '°';
    return 'X ' + fmt(subject.x) + '   Y ' + fmt(subject.y) + '   Z ' + fmt(subject.z);
  }
  return '';
}

export function setupDictionary({ scratch, current, pauseGame, loadModel, suggested }) {
  const byId = (id) => document.getElementById(id);
  const dialog = document.createElement('dialog');
  dialog.id = 'block-dictionary';
  dialog.setAttribute('aria-labelledby', 'dict-title');
  dialog.innerHTML = template;
  document.body.append(dialog);
  const $ = (name) => byId('dict-' + name);
  const query = $('query'),
    group = $('group'),
    list = $('list'),
    canvas = $('canvas');
  let renderer, library, selected, demo, game, dispose, animation, model, number;
  let generation = 0;
  const clear = () => {
    generation++;
    cancelAnimationFrame(animation);
    game?.audio?.stop();
    game = null;
    dispose?.();
    dispose = null;
    renderer?.endPlay();
  };
  function renderCode() {
    dispose?.();
    const host = $('workspace');
    const program = $('program');
    host.style.zoom = '';
    dispose = scratch.preview(host, demo.stacks, demo);
    $('example').style.setProperty('--program-width', host.style.width);
    // Keep long conditions readable, with scrolling for the widest scripts.
    if (program.scrollWidth > program.clientWidth)
      host.style.zoom = Math.max(0.88, (program.clientWidth - 1) / program.scrollWidth);
    program.scrollTo(0, 0);
  }
  function draw(dt) {
    renderer.render(game?.objects ?? demo.objects, null, game, game?.renderTime ?? 0, dt);
  }
  async function select(entry, button) {
    clear();
    selected = entry;
    demo = null;
    list.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', false);
    for (const row of list.children) row.tabIndex = row === button ? 0 : -1;
    button.setAttribute('aria-pressed', true);
    $('detail').hidden = false;
    $('category').textContent = entry.category;
    $('name').textContent = blockTitle(entry.type);
    $('description').textContent = describeBlock(entry.type);
    $('setting').hidden = true;
    $('try').disabled = true;
    $('try').querySelector('span').textContent = 'Tester';
    $('tip').textContent = '';
    $('summary').textContent = '';
    $('value').style.removeProperty('border-image');
    $('value').textContent = 'Préparation…';
    $('detail').scrollTop = 0;
    const token = generation;
    try {
      renderer ??= createScene(canvas, { onCamera() {}, canEdit: () => false, preview: true });
      const asset = wantsModel(entry) ? await (model ??= loadModel(renderer)) : null;
      if (token !== generation) return;
      demo = makeExample(entry, asset);
      renderer.setAssets(asset ? new Map([[asset.id, asset]]) : new Map());
      renderer.setMap(demo.map);
      renderer.grid.visible = false;
      renderer.setView('home');
      renderCode();
      draw(0);
      const adjustable = exampleSetting(demo);
      number = adjustable?.[1].shadow.fields;
      if (number) {
        $('setting').hidden = false;
        $('setting').querySelector('span').textContent = inputLabel(demo.block, adjustable[0]);
        $('number').value = number.NUM;
      }
      $('value').textContent = '';
      $('tip').textContent =
        demo.tip ||
        (number
          ? 'Clique sur « Tester ». Change ensuite la valeur et clique sur « Rejouer » pour comparer.'
          : 'Clique sur « Tester » pour voir ce que fait le programme dans la scène de droite.');
      $('try').disabled = false;
    } catch (error) {
      if (token !== generation) return;
      if (wantsModel(entry)) model = null;
      $('value').textContent = '';
      $('tip').textContent = 'L’exemple n’a pas pu être chargé. Sélectionne à nouveau le bloc pour réessayer.';
      console.error(error);
    }
  }

  function run() {
    if (!demo || $('try').disabled) return;
    if (number && !$('number').reportValidity()) return;
    game?.audio?.stop();
    cancelAnimationFrame(animation);
    renderer.endPlay();
    renderer.setView('home');
    game = createRuntime(demo.objects, undefined, demo.map);
    if (demo.category === 'Sons') game.audio = gameAudio([{ url: new URL(sampleUrl, document.baseURI).href }]);
    if (demo.category === 'Niveaux') {
      game.levelNumber = 1;
      game.levelCount = 3;
    }
    renderer.setMap(demo.map);
    renderer.startPlay(game);
    $('try').querySelector('span').textContent = 'Rejouer';
    if (demo.controls === 'pointer') canvas.focus();
    let last = performance.now(),
      elapsed = 0;
    const frame = (now) => {
      const dt = Math.min(0.06, Math.max(0, (now - last) / 1000));
      elapsed += dt;
      last = now;
      game.step(dt, demoKeys(demo, elapsed), renderer.playYaw(game));
      if (game.nextLevel) {
        const { score, nextLevel } = game;
        renderer.endPlay();
        const map = structuredClone(demo.map);
        for (const tile of map.tiles)
          tile.material = tile.material === 'grass' ? (nextLevel === 3 ? 'rock' : 'snow') : 'wood';
        const objects = structuredClone(demo.objects);
        objects[0].script = {};
        objects[0].x = 0;
        game = createRuntime(objects, undefined, map);
        Object.assign(game, { score, levelNumber: nextLevel, levelCount: 3 });
        renderer.setMap(map);
        renderer.startPlay(game);
      }
      draw(dt);
      const value = readout(game, demo);
      if ($('value').textContent !== value) {
        $('value').textContent = value;
        const gauge = demo.key === 'displayBar' && game.hud?.one;
        if (gauge) {
          $('value').style.borderImage =
            'linear-gradient(to right,' + gauge.tint + ' ' + gauge.ratio * 100 + '%, #617390 0) 0 0 100% / 0 0 5px';
        }
      }
      if (elapsed < (demo.controls === 'pointer' ? 12 : 4.5) && !game.outcome) {
        animation = requestAnimationFrame(frame);
      } else {
        game.audio?.stop();
        $('summary').textContent = 'Essai terminé. ' + value;
        $('value').textContent = value || 'Essai terminé';
        renderer.endPlay();
      }
    };
    animation = requestAnimationFrame(frame);
  }
  canvas.onkeydown = (e) => {
    if (e.key !== ' ' || !game?.pointer) return;
    e.preventDefault();
    game.pointer.point = { x: 0, y: 0, z: 0 };
    game.pointer.pressed = game.pointer.down = true;
  };
  canvas.onkeyup = () => {
    if (game?.pointer) game.pointer.down = false;
  };
  $('number').required = true;
  $('number').onchange = () => {
    if (!number || !$('number').checkValidity()) return;
    number.NUM = $('number').valueAsNumber;
    renderCode();
  };
  $('number').onkeydown = (e) => {
    if (e.key === 'Enter') {
      $('number').onchange();
      run();
    }
  };
  $('try').onclick = run;
  $('close').onclick = () => dialog.close();
  $('add').onclick = () => {
    if (!$('setting').hidden && !$('number').reportValidity()) return;
    dialog.close('add');
  };
  dialog.onclose = () => {
    clear();
    if (dialog.returnValue === 'add' && selected)
      scratch.keyboard(selected.type, demo?.block.inputs, demo?.block.fields);
  };
  function search() {
    const category = group.value ? library.filter((item) => group.value === item.category) : library;
    const entries = matchingBlocks(category, query.value);
    list.replaceChildren();
    $('count').textContent = entries.length
      ? entries.length + (entries.length === 1 ? ' bloc' : ' blocs')
      : group.value ? 'Aucun résultat dans cette catégorie. Essaie « Toutes les catégories ».' : 'Aucun bloc trouvé. Essaie un autre mot.';
    for (const entry of entries) {
      const row = document.createElement('button');
      row.textContent =
        entry.type.startsWith('operator_') || entry.type.startsWith('control_') || entry.type.startsWith('studio_select')
          ? entry.title
          : entry.label;
      row.dataset.type = entry.type;
      row.setAttribute('aria-pressed', 'false');
      row.onclick = () => select(entry, row);
      list.append(row);
    }
    const first = query.value.trim() ? 0 : entries.findIndex((entry) => entry.type === selected?.type);
    const index = Math.max(0, first);
    if (entries.length) {
      select(entries[index], list.children[index]);
      const row = list.children[index];
      list.scrollTop = row.offsetTop - list.offsetTop - list.clientHeight / 3;
    } else {
      clear();
      $('detail').hidden = true;
    }
  }
  function browse(e) {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const from = list.querySelector('[aria-pressed=true]');
    if (!from) return;
    e.preventDefault();
    const row = (e.key === 'ArrowDown' ? from.nextElementSibling : from.previousElementSibling) ?? from;
    row.focus();
    row.click();
  }
  query.onkeydown = list.onkeydown = browse;
  query.oninput = group.onchange = search;
  function open(type, category) {
    pauseGame();
    if (!library) {
      library = scratch.catalogue().map((entry) => ({
        ...entry,
        label:
          entry.type === 'studio_timer'
            ? 'toutes les … s'
            : ['studio_pathTo', 'studio_patrol'].includes(entry.type)
              ? blockTitle(entry.type)
              : entry.label,
        title: blockTitle(entry.type),
        keywords: entry.keywords + ' ' + normalizeSearch(describeBlock(entry.type)),
      }));
      group.replaceChildren(new Option('Toutes les catégories', ''));
      for (const name of new Set(library.map((item) => item.category))) group.add(new Option(name, name));
    }
    $('add').hidden = !current();
    query.value = type ? '' : byId('block-query').value;
    group.value = category ?? '';
    const target = type ?? suggested()?.[0] ?? 'game_jump';
    selected = library.find((entry) => entry.type === target);
    dialog.returnValue = '';
    dialog.showModal();
    search();
    query.focus();
  }
  byId('dictionary').onclick = () => open();
  byId('help-dictionary').onclick = () => {
    byId('help').close();
    open();
  };
  return { open };
}
