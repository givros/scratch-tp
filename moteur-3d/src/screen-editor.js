import { pages, widgets, actions, node, drawPage, drawWidgets, mountedScreens } from './game-screens.js';
import { icon } from './icons.js';
import { defaultScreens, readScreens, screenActions, screenKinds } from './screens.js';
import './screen-editor.css';

const positions = ['À gauche', 'À droite', 'En bas à gauche', 'En bas au centre', 'En bas à droite'];
const sample = {
  score: 12,
  inventory: new Map([
    ['Clé', 1],
    ['Cristal', 2],
  ]),
};

export function setupScreens(options) {
  return { ...mountedScreens(options), open: screenDesigner(options) };
}

const editorTemplate = `
  <header>
    <h2 id="ui-heading">${icon('panel', 22)}Interface du jeu</h2>
    <div id="ui-nav" role="group" aria-label="Écran à modifier">
      ${screenKinds.map((key) => `<button data-page="${key}">${icon(pages[key][1])}${pages[key][0]}${icon('check')}</button>`).join('')}
    </div>
    <button class="square" id="ui-close" title="Annuler et fermer" aria-label="Annuler et fermer">${icon('close')}</button>
  </header>
  <div class="ui-body">
    <section class="ui-left" aria-label="Composition de l’écran">
      <div class="ui-activation">
        <label><input id="ui-enabled" type="checkbox"><b></b></label>
        <label>Couleur <input id="ui-color" type="color"></label>
      </div>
      <div id="ui-scene">
        <canvas id="ui-scene-image" aria-hidden="true"></canvas>
        <div id="ui-preview" role="group" aria-label="Aperçu de l’écran"></div>
      </div>
      <div id="ui-add" role="group" aria-label="Ajouter un élément">
        Ajouter
        ${Object.entries(widgets)
          .map(([key, title]) => `<button id="ui-add-${key}" data-add="${key}">${icon('plus', 15)}${title}</button>`)
          .join('')}
      </div>
      <p id="ui-tip"></p>
    </section>
    <section id="ui-props" aria-label="Réglages">
      <div id="ui-copy">
        <label>Titre<input id="ui-title" maxlength="40"></label>
        <label>Sous-titre<input id="ui-caption" placeholder="Facultatif" maxlength="100"></label>
        <label class="ui-check"><input id="ui-score" type="checkbox">Afficher le score</label>
      </div>
      <div id="ui-heading-row"><h3 id="ui-selection"></h3>
        <button id="ui-remove" title="Retirer l’élément" aria-label="Retirer l’élément" class="danger">${icon('trash')}Retirer</button>
      </div>
      <div id="ui-item">
        <label>Texte à afficher<input id="ui-text" maxlength="22"></label>
        <label>Position<select id="ui-position"></select></label>
        <label>Au clic<select id="ui-action"></select></label>
        <label>Nom du signal<input id="ui-signal" maxlength="40" placeholder="départ"></label>
      </div>
      <p id="ui-help"></p>
    </section>
  </div>
  <footer>
    <span id="ui-status" role="status"></span>
    <button id="ui-cancel">Annuler</button>
    <button id="ui-save" class="primary">${icon('check')}Appliquer</button>
  </footer>`;

function screenDesigner({ project, scene, change, canAdvance }) {
  const dialog = node('dialog');
  dialog.id = 'screen-editor';
  dialog.innerHTML = editorTemplate;
  dialog.setAttribute('aria-labelledby', 'ui-heading');
  document.body.append(dialog);
  const $ = (id) => dialog.querySelector('#ui-' + id);
  const tabs = [...dialog.querySelectorAll('[data-page]')];
  const preview = $('preview');
  const label = (id) => $(id).closest('label');
  let draft, kind, page, entries, index;
  const hud = () => kind === 'hud';

  function sync() {
    $('enabled').checked = page.enabled;
    for (const tab of tabs) {
      const key = tab.dataset.page;
      tab.setAttribute('aria-pressed', key === kind);
      tab.lastElementChild.style.visibility = draft[key].enabled ? '' : 'hidden';
      tab.setAttribute('aria-label', pages[key][0] + (draft[key].enabled ? ', écran activé' : ', écran désactivé'));
    }
    $('status').textContent = !page.enabled
      ? 'Pour activer cet écran, coche la case au-dessus de l’aperçu ou modifie un élément.'
      : (hud() && entries.some((e) => ['inventory', 'score'].includes(e.kind))) || page.score
        ? 'Les nombres de l’aperçu sont des exemples.'
        : '';
  }
  function select(index) {
    for (const el of preview.querySelectorAll('[data-entry]')) {
      el.setAttribute('aria-pressed', Number(el.dataset.entry) === index);
    }
  }
  function render() {
    const pick = (_, i) => {
      index = i;
      select(index);
      props();
    };
    if (hud()) drawWidgets(preview, page, sample, pick, true);
    else {
      const title = page.title.trim() || $('title').placeholder;
      drawPage(preview, { ...page, title }, sample, pick, true);
    }
    select(index);
    for (const button of $('add').querySelectorAll('[data-add]')) {
      const key = button.dataset.add;
      button.hidden = !hud() && key !== 'button';
      button.disabled =
        entries.length >= (hud() ? 5 : 3) ||
        (['score', 'inventory'].includes(key) && entries.some((e) => e.kind === key));
    }
  }
  function enable() {
    page.enabled = true;
    sync();
    render();
  }
  function help() {
    const item = entries[index];
    let text = '';
    if (!item) text = 'Sous l’aperçu, choisis un élément à afficher pendant la partie.';
    else if (item.kind === 'inventory') {
      text =
        'Dans « Interface », utilise « ajouter 1 Clé à l’inventaire ». Quand le joueur clique sur la clé dans son sac, le jeu envoie le signal « Clé ».';
    } else if (item.kind === 'score')
      text =
        'Ce compteur affiche le score de la partie. Utilise les blocs de la catégorie « Jeu » pour ajouter des points.';
    else if (item.kind === 'text') text = 'Choisis par exemple une consigne courte ou un rappel des touches.';
    else if (item.action === 'signal') {
      text =
        (kind === 'menu' ? 'Le bouton lance le jeu. ' : '') +
        'Dans « Événements », place « quand je reçois ' +
        (item.signal.trim() || 'départ') +
        ' ». Accroche tes actions sous ce bloc.';
    } else if (item.action === 'menu')
      text =
        'Ce bouton met le jeu en pause. Pour continuer au même endroit, clique sur « Reprendre » ou appuie sur la touche Échap.';
    else if (item.action === 'exit')
      text =
        'Ce bouton arrête la partie. Dans le studio, tu retrouves ton projet. Dans le jeu exporté, le joueur revient à l’écran de départ.';
    else if (item.action === 'next') {
      if (canAdvance?.())
        text = 'Ce bouton ouvre le niveau suivant. Le joueur garde ses points et les objets de son sac.';
      else if (entries.some((entry) => entry.action === 'restart'))
        text = 'Au dernier niveau, ce bouton disparaît. Le bouton pour rejouer reste disponible.';
      else text = 'Au dernier niveau, ce bouton devient « Rejouer ».';
    }
    if (!hud()) $('tip').textContent = text || pages[kind][2];
    $('help').textContent = text;
    $('help').hidden = !hud() || !text;
  }
  function props() {
    const item = entries[index];
    const isButton = !hud() || item?.kind === 'button';
    $('item').hidden = !item;
    $('selection').textContent = item ? (isButton ? 'Bouton' : widgets[item.kind]) : 'Pendant le jeu';
    $('remove').hidden = !item || (!hud() && entries.length === 1);
    $('remove').disabled = kind === 'menu' && !entries.some((e) => e !== item && e.action !== 'exit');
    help();
    if (!item) return;
    $('text').value = item.text;
    $('signal').value = item.signal;
    label('signal').hidden = !isButton || item.action !== 'signal';
    label('action').hidden = !isButton;
    label('position').hidden = !hud() && entries.length === 1;
    const locations = hud() ? positions : entries.map((_, i) => 'Bouton ' + (i + 1));
    $('position').replaceChildren(...locations.map((text, i) => new Option(text, i)));
    $('position').value = hud() ? item.slot : index;
    const available = screenActions[kind].filter(
      (action) => action !== 'exit' || kind !== 'menu' || entries.some((e) => e !== item && e.action !== 'exit'),
    );
    $('action').replaceChildren(...available.map((key) => new Option(actions[key][0], key)));
    $('action').value = item.action;
    label('text').firstChild.textContent = isButton ? 'Texte du bouton' : 'Texte à afficher';
  }
  function show(key) {
    kind = key;
    index = 0;
    page = draft[kind];
    entries = hud() ? page.widgets : page.buttons;
    $('color').value = page.color;
    $('copy').hidden = hud();
    $('tip').textContent = pages[key][2];
    $('enabled').nextElementSibling.textContent = {
      menu: 'Afficher au démarrage',
      hud: 'Afficher pendant la partie',
      win: 'Afficher en cas de victoire',
      lose: 'Afficher en cas de défaite',
    }[key];
    if (!hud()) {
      $('title').placeholder = defaultScreens()[key].title;
      $('title').value = page.title;
      $('caption').value = page.caption;
      $('score').checked = page.score;
    }
    sync();
    render();
    props();
    $('props').scrollTop = 0;
  }
  function move(slot) {
    const item = entries[index];
    if (hud()) {
      const other = entries.find((e) => e.slot === slot);
      if (other) other.slot = item.slot;
      item.slot = slot;
    } else {
      entries.splice(index, 1);
      entries.splice(slot, 0, item);
      index = slot;
    }
    enable();
    props();
  }
  for (const tab of tabs) tab.onclick = () => show(tab.dataset.page);
  $('enabled').onchange = () => {
    page.enabled = $('enabled').checked;
    sync();
  };
  $('score').onchange = () => {
    page.score = $('score').checked;
    enable();
  };
  for (const id of ['color', 'title', 'caption', 'text', 'signal']) {
    $(id).oninput = () => {
      const target = id === 'text' || id === 'signal' ? entries[index] : page;
      target[id] = $(id).value;
      enable();
      if (id === 'signal') help();
    };
  }
  // Like the block editor, allow direct keyboard selection on systems
  // where a native arrow press otherwise opens a separate popup.
  dialog.addEventListener('keydown', (event) => {
    const field = event.target;
    if (field.tagName !== 'SELECT' || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = {
      ArrowUp: field.selectedIndex - 1,
      ArrowDown: field.selectedIndex + 1,
      Home: 0,
      End: field.length - 1,
    }[event.key];
    if (!Number.isInteger(target)) return;
    event.preventDefault();
    if (target >= 0 && target < field.length && target !== field.selectedIndex) {
      field.selectedIndex = target;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  $('position').onchange = () => move(Number($('position').value));
  $('action').onchange = () => {
    const item = entries[index];
    const action = $('action').value;
    if (item.text === actions[item.action][1]) item.text = actions[action][1];
    item.action = action;
    enable();
    props();
  };
  for (const button of $('add').querySelectorAll('[data-add]')) {
    button.onclick = () => {
      const key = button.dataset.add;
      const alternate = { menu: 'signal', hud: 'signal', win: 'next', lose: 'restart' };
      const offerExit = !hud() && !entries.some((entry) => entry.action === 'exit');
      const action = offerExit ? 'exit' : alternate[kind];
      const text = hud() && key !== 'button' ? (key === 'inventory' ? 'Sac' : widgets[key]) : actions[action][1];
      const entry = { text, action, signal: hud() ? 'action' : 'départ' };
      if (hud()) {
        entry.kind = key;
        entry.slot = [4, 2, 1, 0, 3].find((slot) => !entries.some((other) => other.slot === slot));
      }
      entries.push(entry);
      index = entries.length - 1;
      enable();
      props();
      $('text').focus();
      $('text').select();
    };
  }
  $('remove').onclick = () => {
    entries.splice(index, 1);
    index = Math.max(0, index - 1);
    enable();
    props();
    if (!entries.length) $('add-button').focus();
  };
  // Pointer and keyboard edits share the same collision-free slot swap.
  preview.onpointerdown = (event) => {
    const button = event.target.closest('[data-entry]');
    if (!hud() || !button || event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    const cell = button.parentElement;
    const destination = (e) => {
      const next = document.elementFromPoint(e.clientX, e.clientY)?.closest('#ui-preview [data-slot]');
      return next && next !== cell ? next : null;
    };
    let hover;
    button.onpointermove = (e) => {
      hover?.classList.remove('play-drop');
      hover = destination(e);
      hover?.classList.add('play-drop');
    };
    button.onlostpointercapture = () => {
      hover?.classList.remove('play-drop');
      button.onpointermove = button.onpointerup = null;
    };
    button.onpointerup = (e) => {
      const next = destination(e);
      if (!next) return;
      index = Number(button.dataset.entry);
      move(Number(next.dataset.slot));
      preview.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
    };
  };
  $('cancel').onclick = $('close').onclick = () => dialog.close();
  $('save').onclick = () => {
    try {
      project().screens = readScreens(draft);
      change();
      dialog.close();
    } catch (error) {
      $('status').textContent = error.message;
    }
  };
  return () => {
    draft = readScreens(project().screens) ?? defaultScreens();
    if (!project().screens) draft.menu.title = project().title.slice(0, 40);
    if (!project().screens && canAdvance?.()) {
      draft.win.buttons[0] = { text: 'Continuer', action: 'next', signal: 'départ' };
    }
    const view = scene?.();
    const snapshot = $('scene-image');
    if (view?.renderer) {
      const canvas = view.renderer.domElement;
      snapshot.width = canvas.width;
      snapshot.height = canvas.height;
      view.render(project().objects, null, null, 0, 0);
      snapshot.getContext('2d').drawImage(canvas, 0, 0);
    }
    show(screenKinds.find((key) => draft[key].enabled) ?? 'menu');
    dialog.showModal();
  };
}
