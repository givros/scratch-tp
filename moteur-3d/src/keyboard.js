import * as Scratch from 'scratch-blocks';
import { icon } from './icons.js';
import { matchingBlocks } from './search.js';
import { applyExampleSettings, blockLabel, destinations, inputLabel, programRows } from './keyboard-connections.js';
import './keyboard.css';

const template = `
  <header>
    <h2 id="kb-title">${icon('keys', 23)}Blocs au clavier</h2>
    <b id="kb-actor"></b>
    <button id="kb-close" class="square" aria-label="Fermer" title="Fermer (Échap)">${icon('close')}</button>
  </header>
  <div class="kb-layout">
    <div class="kb-picker">
      <div class="kb-modes" role="group" aria-label="Choisir les blocs">
        <button id="kb-add">Ajouter un bloc</button>
        <button id="kb-edit">Mon programme</button>
      </div>
      <input id="kb-query" type="text" role="combobox" aria-controls="kb-list" aria-expanded="true"
        aria-autocomplete="list" aria-describedby="kb-help" aria-label="Rechercher un bloc" autocomplete="off"
        placeholder="Rechercher un bloc…" autofocus>
      <div id="kb-list" role="listbox" aria-label="Blocs disponibles"></div>
      <button id="kb-scope" hidden></button>
    </div>
    <div class="kb-details">
      <div id="kb-preview" aria-hidden="true" inert></div>
      <label id="kb-place">Emplacement<select id="kb-socket" aria-describedby="kb-location"></select></label>
      <p id="kb-location"></p>
      <div id="kb-fields"></div>
    </div>
  </div>
  <footer>
    <p id="kb-help">↑ et ↓ pour choisir • Tab pour passer au réglage suivant • Entrée pour valider</p>
    <button id="kb-delete" hidden>${icon('trash')}Supprimer</button>
    <button id="kb-apply" class="primary">Ajouter</button>
  </footer>`;

function editableFields(block, prefix = '', parentName = '') {
  const result = [];
  for (const input of block.inputList) {
    for (const field of input.fieldRow) {
      if (!field.name || block.type.startsWith('argument_reporter_')) continue;
      const name = parentName || inputLabel(block, field.name);
      result.push({ field, label: prefix + name });
    }
    const child = input.connection?.targetBlock();
    if (child?.isShadow()) {
      const name = inputLabel(block, input.name);
      if (child.type === 'studio_vector') result.push(...editableFields(child, name + ' · '));
      else result.push(...editableFields(child, prefix, name));
    }
  }
  return result;
}

function fieldControl({ field, label }, onEdit) {
  const wrapper = document.createElement('label');
  wrapper.textContent = label;
  const control = document.createElement(field.getOptions ? 'select' : 'input');
  if (field.getOptions) {
    for (const [name, id] of field.getOptions(false)) control.add(new Option(name, id));
  } else if (field.name === 'NUM') {
    control.type = 'number';
    control.step = 'any';
    control.required = true;
  } else control.maxLength = 256;
  const value = field.getValue();
  if (field.getOptions && !Array.from(control.options).some((o) => o.value === value))
    control.add(new Option(
      ({ studio_clipMenu: 'Animation absente', studio_soundMenu: 'Son absent', studio_objectMenu: 'Objet absent' })[field.getSourceBlock().type] ?? 'Choix indisponible',
      value
    ));
  control.value = value;
  control.oninput = () => {
    control.setCustomValidity('');
    if (!control.validity.valid) return;
    field.setValue(control.value);
    if (control.type === 'number' && Number(control.value) !== Number(field.getValue()))
      control.setCustomValidity('Vérifie ce nombre avant de continuer.');
    onEdit(field.name);
  };
  wrapper.append(control);
  return wrapper;
}

const savePreview = (block) => Scratch.serialization.blocks.save(block, { addNextBlocks: false, saveIds: false });

function sample(source) {
  const state = savePreview(source);
  delete state.icons;
  delete state.collapsed;
  // Do not duplicate the whole body of a loop when editing its count.
  if (state.inputs) {
    if (state.inputs.custom_block) delete state.inputs.custom_block.block.inputs;
    delete state.inputs.SUBSTACK;
    delete state.inputs.SUBSTACK2;
  }
  return state;
}

// All changes are native Scratch operations, grouped into one Undo gesture.
function apply(workspace, preview, source, place, remove) {
  const group = Scratch.Events.getGroup();
  Scratch.Events.setGroup(true);
  try {
    let block = source;
    const bottom = workspace.getBlocksBoundingBox().bottom;
    const y = Math.max(28, bottom + 42);
    if (source) {
      if (remove || !place.keep) {
        source.unplug(true);
        // Detaching a top-level event does not automatically free its tail.
        if (source.getNextBlock()) source.nextConnection.disconnect();
      }
      if (remove) {
        source.dispose(false);
        return;
      }
      const fields = editableFields(preview);
      editableFields(source).forEach(({ field }, i) => field.setValue(fields[i].field.getValue()));
      if (!place.keep && !place.socket) {
        const { x, y: oldY } = source.getRelativeToSurfaceXY();
        source.moveBy(28 - x, y - oldY);
      }
    } else {
      block = Scratch.serialization.blocks.append({ ...savePreview(preview), x: 28, y }, workspace, {
        recordUndo: true,
      });
    }
    if (place.socket) place.socket.connect(block.outputConnection ?? block.previousConnection);
    return block.id;
  } finally {
    Scratch.Events.setGroup(group);
  }
}

export function keyboardEditor({
  workspace,
  catalogue,
  recommended,
  current,
  readOnlyWorkspace,
  beforeKeyboard,
  reveal,
}) {
  const panel = document.getElementById('code');
  const mac = /Mac/i.test(navigator.userAgentData?.platform ?? navigator.platform);
  const combo = (mac ? '⌘' : 'Ctrl') + ' + Entrée';
  const hint = document.createElement('span');
  const shortcutName = document.createElement('kbd');
  shortcutName.textContent = combo;
  if (mac) shortcutName.setAttribute('aria-label', 'Commande + Entrée');
  hint.append('ou utilise ', shortcutName);
  panel.querySelector('#drop-help')?.append(hint);

  const launcher = document.createElement('button');
  launcher.id = 'keyboard-blocks';
  launcher.className = 'square';
  launcher.title = 'Blocs au clavier (' + combo + ')';
  launcher.setAttribute('aria-label', 'Blocs au clavier');
  launcher.setAttribute('aria-keyshortcuts', 'Control+Enter Meta+Enter');
  launcher.setAttribute('aria-haspopup', 'dialog');
  launcher.innerHTML = icon('keys', 19) + '<span>Clavier</span>';
  panel.querySelector('#search-blocks').before(launcher);
  const dialog = document.createElement('dialog');
  dialog.id = 'keyboard-editor';
  dialog.innerHTML = template;
  dialog.setAttribute('aria-labelledby', 'kb-title kb-actor');
  const $ = (name) => dialog.querySelector('#kb-' + name);
  const query = $('query');
  const list = $('list');
  const host = $('preview');
  const place = $('socket');
  const fields = $('fields');
  const details = host.parentElement;
  const status = document.createElement('span');
  status.className = 'sr-only';
  status.setAttribute('role', 'status');
  panel.append(status);
  document.body.append(dialog);

  let cursor, view, preview, entries, rows, results, index, slots;
  let editing = false;
  let guided = false;
  const currentSource = () => results[index]?.source;

  function positionChanged() {
    const slot = slots[place.selectedIndex];
    const loose = slot && !slot.socket && !slot.keep && (preview.outputConnection || preview.previousConnection);
    $('location').textContent = slot?.recursive
      ? 'Ce bloc va se lancer lui-même. Place cet appel dans un « si » pour décider quand il doit s’arrêter.'
      : loose
        ? preview.outputConnection
          ? 'Ce bloc donne une valeur. Glisse-le ensuite dans une case de même forme.'
          : 'Ce bloc restera à part. Accroche-le ensuite sous un événement pour qu’il s’exécute.'
        : '';
    $('location').hidden = !loose && !slot?.recursive;
    $('apply').textContent = editing ? 'Appliquer' : slot?.socket ? 'Emboîter' : 'Ajouter';
    place.title = slot?.label ?? '';
  }
  place.onchange = positionChanged;
  function choices() {
    slots = destinations(rows, preview, currentSource(), workspace.getBlockById(cursor));
    place.replaceChildren(...slots.map((slot, i) => new Option(slot.label, String(i))));
    place.disabled = slots.length === 1;
    positionChanged();
  }
  function frame() {
    preview.render();
    const { width, height } = preview.getHeightWidth();
    // Tall kart controls leave more room for their fields alongside the block.
    const tall = height > 200 && width < 232;
    details.classList.toggle('kb-tall', tall);
    const scale = Math.max(0.7, Math.min(1, (host.clientWidth - 20) / width));
    host.style.height = Math.min(342, Math.max(96, Math.ceil(height * scale + 18))) + 'px';
    Scratch.svgResize(view);
    view.setScale(scale);
    view.translate(
      Math.max(8, (host.clientWidth - width * scale) / 2),
      Math.max(8, (host.clientHeight - height * scale) / 2),
    );
  }
  function select(i) {
    const old = list.children[index];
    if (old) old.setAttribute('aria-selected', 'false');
    index = i;
    const item = results[index];
    const option = list.children[index];
    $('apply').disabled = !item;
    $('delete').hidden = !editing || !item || item.source?.type === 'procedures_definition';
    $('place').hidden = !item;
    host.hidden = !item;
    fields.replaceChildren();
    details.scrollTop = 0;
    details.classList.remove('kb-dense', 'kb-tall');
    view.clear();
    if (!item) {
      query.removeAttribute('aria-activedescendant');
      $('location').textContent =
        editing && !rows.length
          ? 'Ton programme est vide. Choisis « Ajouter un bloc » pour commencer.'
          : guided && !editing
            ? 'Aucun bloc de cette étape ne correspond. Choisis « Voir tous les blocs » pour élargir ta recherche.'
            : editing ? 'Aucun bloc de ton programme ne correspond. Pour en chercher un nouveau, choisis « Ajouter un bloc ».' : 'Aucun bloc trouvé. Essaie un autre mot.';
      $('location').hidden = false;
      return;
    }
    option.setAttribute('aria-selected', 'true');
    query.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
    const data = item.source ? sample(item.source) : structuredClone(item.block);
    preview = Scratch.serialization.blocks.append({ ...data, x: 0, y: 0 }, view);
    if (preview.type === 'procedures_definition') {
      $('place').hidden = $('location').hidden = true;
      $('apply').textContent = 'Modifier la définition';
      frame();
      return;
    }
    if (item.customized) option.lastChild.textContent = blockLabel(preview);
    const nested = item.source?.inputList.some((input) => {
      const child = input.connection?.targetBlock();
      return child && !child.isShadow();
    });
    $('delete').lastChild.textContent = nested ? 'Supprimer avec son contenu' : 'Supprimer';
    const controls = editableFields(preview);
    if (preview.type === 'procedures_call') {
      const prototype = workspace
        .getTopBlocks(false)
        .map((b) => b.getInputTargetBlock('custom_block'))
        .find((b) => b?.getProcCode() === preview.getProcCode());
      for (const control of controls) {
        const id = control.field.getSourceBlock().outputConnection.targetConnection.getParentInput().name;
        control.label = prototype?.getInputTargetBlock(id)?.getFieldValue('VALUE') ?? control.label;
      }
    }
    details.classList.toggle('kb-dense', controls.length > 3);
    frame();
    choices();
    for (const entry of controls) {
      fields.append(
        fieldControl(entry, (key) => {
          frame();
          if (key === 'output') choices();
        }),
      );
    }
  }

  function search(type) {
    const all = editing
      ? rows
      : guided
        ? recommended()
            .map((key) => entries.find((e) => e.type === key))
            .filter(Boolean)
        : entries;
    results = matchingBlocks(all, query.value, editing);
    list.replaceChildren(
      ...results.map((item, i) => {
        const option = document.createElement('div');
        option.id = 'kb-option-' + i;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        const hint = document.createElement('span');
        hint.textContent = editing ? 'Pile ' + item.stack + ' · Bloc ' + item.number : item.category;
        option.append(hint, item.label);
        option.onpointerdown = (event) => event.preventDefault();
        option.onclick = () => {
          select(i);
          query.focus();
        };
        return option;
      }),
    );
    select(
      Math.max(
        0,
        results.findIndex((entry) => (editing ? entry.source.id === cursor : entry.type === type)),
      ),
    );
  }

  function show(mode, type, filter = '') {
    editing = mode;
    $('add').setAttribute('aria-pressed', !editing);
    $('edit').setAttribute('aria-pressed', editing);
    $('scope').hidden = editing || !recommended()?.length;
    $('scope').textContent = guided ? 'Voir tous les blocs' : 'Blocs de cette étape';
    list.setAttribute('aria-label', editing ? 'Mon programme' : guided ? 'Blocs de cette étape' : 'Tous les blocs');
    query.value = filter;
    query.placeholder = editing ? 'Chercher dans mon programme…' : 'Rechercher un bloc…';
    search(type);
    query.focus();
  }
  function open(type, sampleInputs, sampleFields) {
    if (!current() || view || workspace.isDragging()) return;
    beforeKeyboard?.();
    entries = catalogue();
    if (sampleInputs || sampleFields) {
      const chosen = entries.find((entry) => entry.type === type);
      if (chosen) {
        applyExampleSettings(chosen.block, sampleInputs, sampleFields);
        chosen.customized = true;
      }
    }
    rows = programRows(workspace);
    guided = !!recommended()?.length && (!type || recommended().includes(type));
    $('actor').textContent = current().name;
    $('edit').textContent = 'Mon programme (' + rows.length + ')';
    dialog.showModal();
    view = readOnlyWorkspace(host);
    show(false, type);
  }
  function submit(remove = false) {
    if (!results[index] || (!remove && fields.querySelector(':invalid')?.reportValidity() === false)) return;
    if (preview.type === 'procedures_definition') {
      const edit = Scratch.ScratchProcedures.makeEditOption(currentSource());
      dialog.addEventListener('close', () => edit.callback(), { once: true });
      dialog.close();
      return;
    }
    const label = blockLabel(preview);
    const where = remove ? '' : ' · ' + slots[place.selectedIndex].label;
    cursor = apply(workspace, preview, currentSource(), slots[place.selectedIndex], remove);
    dialog.close();
    status.textContent = (remove ? 'Bloc supprimé. ' : editing ? 'Bloc modifié. ' : 'Bloc ajouté. ') + label + where;
    requestAnimationFrame(() => reveal(cursor));
  }
  dialog.onclose = () => {
    view.dispose();
    view = preview = entries = rows = slots = results = null;
    fields.replaceChildren();
    list.replaceChildren();
    host.replaceChildren();
    workspace.markFocused();
    launcher.focus();
  };
  $('close').onclick = () => dialog.close();
  $('add').onclick = () => show(false);
  $('edit').onclick = () => show(true);
  $('scope').onclick = () => {
    guided = !guided;
    show(false, undefined, query.value);
  };
  $('apply').onclick = () => submit();
  $('delete').onclick = () => submit(true);
  query.oninput = () => search();
  query.onkeydown = (event) => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    if (results.length) select(Math.min(results.length - 1, Math.max(0, index + (event.key === 'ArrowDown' ? 1 : -1))));
  };
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    // Cycle the focused menu without opening the OS popup on every arrow.
    // Alt + Down or Space still opens the native menu.
    const control = event.target;
    if (control.tagName === 'SELECT' && !event.altKey && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      const next = control.selectedIndex + (event.key === 'ArrowDown' ? 1 : -1);
      if (next >= 0 && next < control.options.length) {
        control.selectedIndex = next;
        control.dispatchEvent(new Event('input'));
        control.dispatchEvent(new Event('change'));
      }
    }
    if (event.key === 'Enter' && control.matches('select, input') && !event.isComposing) {
      event.preventDefault();
      submit();
    }
  });
  const shortcut = (event) => {
    if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey) || event.altKey || event.isComposing) return;
    if (document.body.dataset.mode !== 'code' || document.body.classList.contains('landing')) return;
    if (document.querySelector('#stage.expanded')) return;
    if (document.querySelector('dialog[open]') || launcher.disabled || !launcher.getClientRects().length) return;
    if (event.target.closest('input, textarea, select, [contenteditable=true]') && !panel.contains(event.target))
      return;
    event.preventDefault();
    event.stopPropagation();
    open();
  };
  document.addEventListener('keydown', shortcut, true);
  launcher.onclick = () => open();
  return {
    open,
    dispose() {
      document.removeEventListener('keydown', shortcut, true);
      launcher.remove();
      hint.remove();
      status.remove();
      view?.dispose();
      dialog.remove();
    },
  };
}
