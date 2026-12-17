import './debugger.css';
import { icon } from './icons.js';
import { startsScript } from './graph-runtime.js';
import { createStepper, explainStep, inspectValues } from './debug-step.js';

const $ = (id) => document.getElementById(id);

// Program examples do not have Scratch IDs until the first edit. Match each
// runtime block to the native rendered block by following the same sockets.
function editorBlocks(actor, workspace) {
  const rendered = new WeakMap();
  function pair(data, block) {
    for (; data && block && data.type === block.type; data = data.next?.block, block = block.getNextBlock()) {
      rendered.set(data, block);
      for (const [name, input] of Object.entries(data.inputs ?? {}))
        pair(input.block ?? input.shadow, block.getInputTargetBlock(name));
    }
  }
  const roots = workspace.getTopBlocks(false);
  for (const [i, stack] of actor.script.blocks.blocks.entries()) {
    pair(stack, (stack.id && workspace.getBlockById(stack.id)) || roots[i]);
  }
  return rendered;
}

function reveal(workspace, outline) {
  const block = outline.getBoundingClientRect();
  const grid = $('editor').getBoundingClientRect();
  const zoom = $('editor').querySelector('.blocklyZoom')?.getBoundingClientRect();
  const left = grid.left + workspace.getFlyout().getWidth() + 10;
  const right = zoom && block.bottom >= zoom.top ? zoom.left - 10 : grid.right - 20;
  const dx = Math.min(block.left - left, Math.max(0, block.right - right));
  const dy = Math.min(block.top - grid.top - 10, Math.max(0, block.bottom - grid.bottom + 22));
  if (dx || dy) workspace.scroll(workspace.scrollX - dx, workspace.scrollY - dy);
}

function showValues(values, previous) {
  const entries = [];
  for (const [key, { name, value }] of values) {
    const chip = document.createElement('span');
    const number = document.createElement('b');
    const before = previous?.get(key)?.value;
    const changed = previous && before !== value;
    if (changed) chip.className = 'changed';
    number.textContent = changed && before != null ? before + ' → ' + value : value;
    chip.append(name + ' ', number);
    entries.push(chip);
  }
  const region = $('debug-values');
  region.replaceChildren(...entries);
  region.tabIndex = region.scrollHeight > region.clientHeight ? 0 : -1;
}

export function createDebugger({ getGame, getActor, getEditor, play, stop, notify }) {
  const toggle = document.createElement('button');
  toggle.id = 'debug';
  toggle.title = 'Exécuter le programme bloc par bloc';
  toggle.setAttribute('aria-label', 'Pas à pas');
  toggle.setAttribute('aria-pressed', 'false');
  toggle.setAttribute('aria-controls', 'debug-panel');
  toggle.innerHTML =
    '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"><path d="M4 4v16l11-8zM20 3v18"/></svg><span>Pas à pas</span>';
  $('pause').before(toggle);
  const panel = document.createElement('section');
  panel.id = 'debug-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Exécution pas à pas');
  panel.innerHTML = `
    <div>
      <h2 id="debug-title"></h2>
      <button id="debug-next" class="primary">Bloc suivant ${icon('arrow')}</button>
      <button id="debug-close" class="square" title="Quitter le pas à pas et continuer à jouer" aria-label="Quitter le pas à pas">${icon('close')}</button>
    </div>
    <p id="debug-info" role="status" aria-atomic="true"></p>
    <div id="debug-values" role="region" aria-label="Variables et position de l’objet"></div>`;
  $('code').append(panel);
  const next = $('debug-next');
  const info = $('debug-info');
  const playLabel = $('play').querySelector('span');
  let session, rendered, current, previous, marked, paused;
  let refreshAfter = 0;

  function clearMark() {
    marked?.classList.remove('debug-current');
    marked = null;
  }

  function close() {
    if (!session) return;
    clearMark();
    session.stepper = null;
    session = current = previous = rendered = null;
    panel.hidden = true;
    toggle.setAttribute('aria-pressed', 'false');
    if (getGame() && !paused) playLabel.textContent = 'Rejouer';
    if (panel.contains(document.activeElement)) toggle.focus({ preventScroll: true });
  }
  function resume() {
    if (!session || paused) return false;
    const playing = !session.outcome;
    close();
    if (playing) $('canvas').focus({ preventScroll: true });
    return playing;
  }
  function sync(game, isPaused) {
    paused = isPaused;
    if (!session) return;
    if (game !== session) return close();
    if (game.outcome && current === null) current = undefined;
    if (!game.outcome && !paused) playLabel.textContent = 'Continuer';
    next.setAttribute('aria-disabled', String(paused || !game.stepper.paused || !!game.outcome));
  }
  function select(actor) {
    toggle.disabled = !actor;
    if (session) stop();
  }

  function idleMessage(game, actor) {
    if (game.outcome) return 'Partie terminée. Clique sur « Rejouer » pour recommencer.';
    const hats = actor.script.blocks.blocks.filter(startsScript);
    if (
      hats.every((hat) => ['studio_playerStart', 'studio_playerTick', 'studio_playerJump'].includes(hat.type)) &&
      !actor.player
    )
      return 'Ces blocs ne fonctionnent que sur le joueur. Arrête la partie, ouvre « Scène », sélectionne cet objet et clique sur « Joueur ».';
    if (
      game.elapsed > 0 &&
      hats.every((hat) => ['event_whenflagclicked', 'studio_start', 'studio_playerStart'].includes(hat.type)) &&
      !game.activeStacks(actor.id).length
    )
      return 'Ce programme est terminé. Clique sur « Stop », puis sur « Pas à pas » pour le revoir.';
    if (hats.every((hat) => ['event_whenkeypressed', 'studio_key', 'studio_playerJump', 'studio_released'].includes(hat.type)))
      return 'Appuie sur la touche indiquée sur le bloc jaune, puis relâche-la. Le jeu fera une pause quand la pile démarrera.';
    if (hats.every((hat) => hat.type === 'studio_clicked'))
      return 'Clique dans la scène 3D pour lancer la pile. Le jeu fera une pause sur le bloc jaune.';
    return 'Joue dans la scène. Le jeu fera une pause au prochain bloc de cet objet.';
  }

  function update(game) {
    if (!session || game !== session) return false;
    const trace = game.stepper;
    const hit = trace.paused ? trace.current : null;
    // In between events, keep variables live without rebuilding the list
    // every frame. During a pause the snapshot stays exactly as it was.
    if (hit && current === hit) return true;
    if (!hit && !game.outcome && performance.now() < refreshAfter) return true;
    if (game.outcome && current === hit) return true;
    current = hit;
    clearMark();
    const actor = hit?.actor ?? trace.target;
    $('debug-title').textContent = 'Pas à pas · ' + (actor.birthTick ? 'Clone de ' : '') + actor.name;
    if (hit) {
      const block = rendered.get(hit.block);
      marked = block?.getSvgRoot();
      marked?.classList.add('debug-current');
      const path = marked?.querySelector(':scope > .blocklyPath');
      if (path) reveal(getEditor().workspace, path);
      info.textContent = explainStep(hit, (source) => rendered.get(source)?.toString() || 'Bloc exécuté');
      if (document.activeElement === $('canvas') && !game.outcome) next.focus({ preventScroll: true });
    } else {
      const message = idleMessage(game, actor);
      if (info.textContent !== message) info.textContent = message;
      refreshAfter = performance.now() + 250;
      if (document.activeElement === next && !paused && !game.outcome) $('canvas').focus({ preventScroll: true });
    }
    info.tabIndex = info.scrollHeight > info.clientHeight ? 0 : -1;
    const values = inspectValues(game, actor);
    showValues(values, previous);
    previous = values;
    sync(game, paused);
    return true;
  }

  toggle.onclick = () => {
    if (session) return close();
    const actor = getActor();
    if (!actor?.script.blocks?.blocks?.some(startsScript)) {
      return notify('Pour démarrer, ajoute un événement jaune au-dessus de tes actions ou choisis un objet qui en possède déjà un.');
    }
    if ($('stage').classList.contains('expanded')) $('expand').click();
    if (!getGame() || getGame().outcome || paused) play();
    const game = getGame();
    if (!game || game.outcome || paused) return;
    const live = game.objects.find((o) => o.id === actor.id);
    if (!live) return;
    const editor = getEditor();
    editor.highlight();
    rendered = editorBlocks(live, editor.workspace);
    game.stepper = createStepper(live);
    session = game;
    panel.hidden = false;
    toggle.setAttribute('aria-pressed', 'true');
    refreshAfter = 0;
    current = undefined;
    update(game);
    $('canvas').focus({ preventScroll: true });
  };
  $('debug-close').onclick = () => {
    close();
    toggle.focus({ preventScroll: true });
  };
  next.onclick = () => {
    if (!session || session.outcome || paused || !session.stepper.paused) return;
    session.stepper.paused = false;
    next.setAttribute('aria-disabled', 'true');
    // Keep focus on Next through a stack. Give controls back to the game
    // only if the next block waits for an input event.
    refreshAfter = performance.now() + 180;
  };
  return { sync, select, update, resume };
}
