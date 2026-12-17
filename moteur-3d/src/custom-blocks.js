import * as Scratch from 'scratch-blocks';
import { validBlockName } from './blocks.js';
import { normalizeSearch } from './search.js';
import { icon } from './icons.js';
import './custom-blocks.css';

// The native string/number reporter applies the two output extensions in
// order. Blockly keeps only the last check, so restore both accepted types.
const initArgument = Scratch.Blocks.argument_reporter_string_number.init;
Scratch.Blocks.argument_reporter_string_number.init = function () {
  initArgument.call(this);
  this.outputConnection.setCheck(['String', 'Number']);
};

// The release's native call mutator requests getShadowDom(true) even for an
// empty hexagon (no connected block). Blockly can only serialize a connected
// shadow in that mode. Limit this guard to the sockets of custom calls.
const initCall = Scratch.Blocks.procedures_call.init;
Scratch.Blocks.procedures_call.init = function () {
  initCall.call(this);
  const mutate = this.domToMutation;
  this.domToMutation = (element) => {
    mutate(element);
    for (const { connection } of this.inputList) {
      if (!connection) continue;
      const shadow = connection.getShadowDom.bind(connection);
      connection.getShadowDom = (full) => shadow(full && connection.isConnected());
    }
  };
};

const title = 'Mes blocs';
const button = { kind: 'button', text: 'Créer un bloc', callbackkey: 'NEW_CUSTOM' };
export const customCategory = {
  kind: 'category',
  name: title,
  colour: '#ff6680',
  secondaryColour: '#ff4d6a',
  contents: [button],
};

const reporter = ({ name, kind }) => ({
  type: kind === 'b' ? 'argument_reporter_boolean' : 'argument_reporter_string_number',
  fields: { VALUE: name },
});

// Scratch's own call and definition blocks use an XML mutation. Project files
// instead contain a checked signature, with no executable markup. The fixed
// prototype and its argument bubbles are rebuilt by scratch-blocks on load.
function signature(element) {
  const [name, ...kinds] = element.getAttribute('proccode').split(' %');
  const ids = JSON.parse(element.getAttribute('argumentids'));
  const names = JSON.parse(element.getAttribute('argumentnames'));
  return { name, args: kinds.map((kind, i) => ({ kind, id: ids[i], ...(names ? { name: names[i] } : {}) })) };
}

function mutation({ name, args }, generate = false) {
  const el = document.createElement('mutation');
  el.setAttribute('proccode', name + args.map((arg) => ' %' + arg.kind).join(''));
  el.setAttribute('argumentids', JSON.stringify(args.map((arg) => arg.id)));
  el.setAttribute('argumentnames', JSON.stringify(args.map((arg) => arg.name ?? '')));
  el.setAttribute(
    'argumentdefaults',
    JSON.stringify(args.map((arg) => (arg.kind === 'b' ? false : arg.kind === 'n' ? 1 : ''))),
  );
  el.setAttribute('warp', 'false');
  if (generate) el.setAttribute('generateshadows', 'true');
  return el;
}

function header(info) {
  return {
    custom_block: { block: { type: 'procedures_prototype', extraState: Scratch.Xml.domToText(mutation(info)) } },
  };
}

function call(info) {
  const inputs = {};
  for (const { id, kind } of info.args) {
    if (kind === 'b') continue;
    inputs[id] = {
      shadow: kind === 'n' ? { type: 'math_number', fields: { NUM: 1 } } : { type: 'text', fields: { TEXT: '' } },
    };
  }
  return { type: 'procedures_call', extraState: Scratch.Xml.domToText(mutation(info)), inputs };
}

function convert(state, toNative) {
  const stack = state.blocks?.blocks?.slice() ?? [];
  while (stack.length) {
    const block = stack.pop();
    if (block.type === 'procedures_definition') {
      if (toNative) {
        block.inputs = header(block.extraState);
        delete block.extraState;
      } else {
        block.extraState = signature(Scratch.utils.xml.textToDom(block.inputs.custom_block.block.extraState));
        delete block.inputs;
      }
    } else if (block.type === 'procedures_call') {
      block.extraState = toNative
        ? Scratch.Xml.domToText(mutation(block.extraState))
        : signature(Scratch.utils.xml.textToDom(block.extraState));
    }
    if (block.next?.block) stack.push(block.next.block);
    for (const input of Object.values(block.inputs ?? {})) if (input.block) stack.push(input.block);
  }
  return state;
}
export const saveProcedures = (state) => convert(state, false);
export const loadProcedures = (state) => convert(structuredClone(state), true);

const template = `
<header><h2 id="my-heading">Mes blocs</h2><strong id="my-actor"></strong>
<button id="my-close" type="button" class="square" title="Fermer" aria-label="Fermer">${icon('close')}</button></header>
<form novalidate>
  <div id="my-content">
  <div id="my-existing"><label for="my-picker">Choisir un bloc</label><select id="my-picker"></select></div>
  <label for="my-name">Nom du bloc</label>
  <input id="my-name" maxlength="48" autocomplete="off" placeholder="Par exemple, Faire un bond" aria-describedby="my-error" required>
  <div id="my-example"><div id="my-preview" inert></div></div>
  <p id="my-help"></p>
  <div id="my-params"></div>
  <button type="button" id="my-add">${icon('plus')}Ajouter une entrée</button>
  </div>
  <div id="my-error" role="alert"></div>
  <footer>
    <button id="my-delete" class="danger" type="button">${icon('trash')} Supprimer</button>
    <button id="my-use" type="button">${icon('plus')} Utiliser ce bloc</button>
    <button id="my-save" type="submit" class="primary">Créer le bloc</button>
  </footer>
</form>`;

const ident = (info) => 'call:' + info.name;
const clean = (value) => value.trim().replace(/\s+/g, ' ');

export function customBlocks({ workspace, current, beforeKeyboard, preview, refresh, place, insert }) {
  const toolbox = workspace.getToolbox();
  const category = toolbox.getCategoryByName(title);
  const dialog = document.createElement('dialog');
  dialog.id = 'my-blocks';
  dialog.setAttribute('aria-labelledby', 'my-heading my-actor');
  dialog.innerHTML = template;
  document.body.append(dialog);
  const $ = (name) => dialog.querySelector('#my-' + name);
  const picker = $('picker'),
    list = $('params'),
    name = $('name');
  let active,
    items = [],
    editing,
    dispose,
    last = '',
    timer;
  const definitions = () =>
    workspace
      .getTopBlocks(false)
      .filter((b) => b.type === 'procedures_definition')
      .map((root) => ({ root, prototype: root.getInputTargetBlock('custom_block') }))
      .filter(({ prototype }) => prototype)
      .map(({ root, prototype }) => ({ root, info: signature(prototype.mutationToDom()) }));
  function entries() {
    const params = new Map(),
      calls = [];
    for (const { info } of definitions()) {
      const label = info.name + ' ' + info.args.map((arg) => '(' + arg.name + ')').join(' ');
      calls.push({
        type: ident(info),
        category: title,
        label: label.trim(),
        keywords: normalizeSearch(title + ' ' + label),
        block: call(info),
      });
      for (const arg of info.args) {
        const type = 'param:' + arg.kind + ':' + arg.name;
        if (!params.has(type))
          params.set(type, {
            type,
            category: 'Entrée de ' + info.name,
            label: arg.name,
            keywords: normalizeSearch('entrée ' + arg.name),
            block: reporter(arg),
          });
      }
    }
    return [...calls, ...params.values()];
  }
  function update() {
    const defs = definitions();
    const key = JSON.stringify(defs.map(({ info }) => info));
    if (last === key) return;
    const initial = !last;
    last = key;
    if (initial && !defs.length) return;
    const controls = [button];
    if (defs.length) controls.push({ kind: 'button', text: 'Modifier mes blocs', callbackkey: 'EDIT_CUSTOM' });
    category.updateFlyoutContents([...controls, ...defs.map(({ info }) => ({ kind: 'block', ...call(info) }))]);
    refresh();
  }
  function input() {
    return {
      name: clean(name.value),
      args: Array.from(list.children, (row) => ({
        kind: row.querySelector('select').value,
        id: row.dataset.id,
        name: clean(row.querySelector('input').value),
      })),
    };
  }
  function updatePreview() {
    dispose?.();
    const data = input();
    if (!validBlockName(data.name)) data.name = 'Faire un bond';
    for (const arg of data.args) if (!validBlockName(arg.name)) arg.name = 'valeur';
    dispose = preview($('preview'), [{ type: 'procedures_definition', inputs: header(data) }]);
    $('add').disabled = data.args.length >= 8;
    const step = active ? 'Clique sur « Enregistrer ».' : 'Nomme ton bloc et clique sur « Créer le bloc ».';
    $('help').textContent = data.args.length
      ? step +
        ' Dans la zone de code, glisse l’entrée rose de « définir » dans une action placée en dessous. Tu pourras changer sa valeur à chaque utilisation.'
      : step +
        ' Accroche les actions sous « définir » puis retrouve ton bloc dans « Mes blocs ». Une entrée permet de faire varier une valeur.';
  }
  function reset() {
    dialog.querySelector('[aria-invalid="true"]')?.removeAttribute('aria-invalid');
    $('error').textContent = '';
    $('delete').textContent = 'Supprimer';
    $('delete').removeAttribute('data-confirm');
  }
  function changed() {
    reset();
    clearTimeout(timer);
    timer = setTimeout(updatePreview, 90);
  }
  function add(arg) {
    const row = document.createElement('div');
    row.dataset.id = arg.id;
    row.innerHTML = `
      <input maxlength="24" autocomplete="off" aria-label="Nom de l’entrée" aria-describedby="my-error" required placeholder="Par exemple, hauteur">
      <select aria-label="Type de l’entrée">
        <option value="n">Nombre</option>
        <option value="s">Texte</option>
        <option value="b">Vrai ou faux</option>
      </select>
      <button type="button" class="square" title="Retirer cette entrée" aria-label="Retirer cette entrée">${icon('minus')}</button>`;
    const field = row.querySelector('input');
    field.value = arg.name;
    row.querySelector('select').value = arg.kind;
    row.querySelector('button').onclick = () => {
      row.remove();
      reset();
      updatePreview();
      $('add').focus();
    };
    list.append(row);
    return field;
  }
  $('add').onclick = () => {
    if (list.childElementCount >= 8) return;
    let n = 1;
    while (list.querySelector('[data-id=arg' + n + ']') || active?.info.args.some((arg) => arg.id === 'arg' + n)) n++;
    const field = add({ name: '', kind: 'n', id: 'arg' + n });
    reset();
    updatePreview();
    field.focus();
    $('content').scrollTop = $('content').scrollHeight;
  };
  function choose(index) {
    reset();
    active = items[index];
    picker.value = String(index);
    name.value = active?.info.name ?? '';
    list.replaceChildren();
    for (const arg of active?.info.args ?? []) add(arg);
    $('save').textContent = active ? 'Enregistrer' : 'Créer le bloc';
    $('use').hidden = $('delete').hidden = !active;
    updatePreview();
    name.focus();
    name.select();
    $('content').scrollTop = 0;
  }
  function open(index, callback) {
    if (!current() || workspace.isDragging() || dialog.open) return;
    beforeKeyboard?.();
    items = definitions();
    editing = callback;
    $('existing').hidden = !items.length || !!callback;
    $('actor').textContent = current().name;
    picker.replaceChildren(
      new Option('+ Créer un bloc', '-1'),
      ...items.map(({ info }, i) => new Option(info.name, String(i))),
    );
    dialog.showModal();
    choose(index ?? (items.length ? 0 : -1));
  }
  function fail(text, field) {
    $('error').textContent = text;
    if (field) {
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      field.select();
    }
  }
  function reveal(root) {
    dialog.close();
    update();
    place(root.id, category);
  }
  function save(use) {
    reset();
    const info = input();
    if (!info.name) return fail('Donne un nom à ton bloc, par exemple « Faire un bond ».', name);
    if (!validBlockName(info.name)) return fail('Choisis un nom de bloc sans le signe %.', name);
    if (items.some((item) => item !== active && normalizeSearch(item.info.name) === normalizeSearch(info.name)))
      return fail('Un bloc porte déjà ce nom. Choisis-en un autre.', name);
    const used = new Set();
    for (const [index, arg] of info.args.entries()) {
      const field = list.children[index].querySelector('input');
      if (!arg.name) return fail('Donne un nom à cette entrée, par exemple « Hauteur ».', field);
      if (!validBlockName(arg.name)) return fail('Choisis un nom sans le signe % pour cette entrée.', field);
      const key = normalizeSearch(arg.name);
      if (used.has(key))
        return fail('Deux entrées portent le même nom. Choisis un nom différent pour celle-ci.', field);
      used.add(key);
    }
    if (!active) {
      const root = Scratch.serialization.blocks.append(
        {
          type: 'procedures_definition',
          inputs: header(info),
          x: 28,
          y: Math.max(28, workspace.getBlocksBoundingBox().bottom + 54),
        },
        workspace,
        { recordUndo: true },
      );
      reveal(root);
      return;
    }
    const { root } = active;
    const previous = active.info.args;
    const body = root.getNextBlock()?.getDescendants(false) ?? [];
    for (const arg of previous) {
      const updated = info.args.find((item) => item.id === arg.id);
      if (updated?.kind === arg.kind) continue;
      if (body.some((item) => item.type.startsWith('argument_reporter_') && item.getFieldValue('VALUE') === arg.name))
        return fail('Retire d’abord « ' + arg.name + ' » des actions sous « définir ».');
      if (updated) {
        const proto = root.getInputTargetBlock('custom_block');
        if (Scratch.getCallers(proto.getProcCode(), workspace, root, true).length)
          return fail(
            'Pour changer le type de « ' +
              arg.name +
              ' », retire d’abord ce bloc des piles où tu l’utilises. Garde sa définition.',
          );
      }
    }
    if (JSON.stringify(info) !== JSON.stringify(active.info)) {
      if (!editing) {
        // Use the official Scratch editor callback so all callers and
        // parameter bubbles follow the rename as one undoable operation.
        Scratch.ScratchProcedures.makeEditOption(root).callback();
      }
      editing(mutation(info, true));
    }
    reveal(root);
    if (use) requestAnimationFrame(() => insert(ident(info)));
  }
  $('delete').onclick = () => {
    const proto = active.root.getInputTargetBlock('custom_block');
    if (Scratch.getCallers(proto.getProcCode(), workspace, active.root, false).length)
      return fail(
        'Retire d’abord ce bloc des autres piles où tu l’utilises. Garde le bloc « définir » et les actions placées dessous.',
      );
    if (!$('delete').hasAttribute('data-confirm')) {
      $('delete').textContent = 'Confirmer la suppression';
      $('delete').dataset.confirm = '';
      return fail('Tu vas supprimer le bloc « définir » et toutes les actions placées dessous.');
    }
    active.root.checkAndDelete();
    dialog.close();
  };
  dialog.querySelector('form').onsubmit = (event) => {
    event.preventDefault();
    save(false);
  };
  $('use').onclick = () => save(true);
  picker.onchange = () => choose(Number(picker.value));
  name.oninput = list.oninput = changed;
  $('close').onclick = () => dialog.close();
  dialog.onclose = () => {
    clearTimeout(timer);
    dispose?.();
    dispose = editing = active = null;
    items = [];
  };
  workspace.registerButtonCallback('NEW_CUSTOM', () => open(-1));
  workspace.registerButtonCallback('EDIT_CUSTOM', () => open());
  Scratch.ScratchProcedures.externalProcedureDefCallback = (element, callback) => {
    if (dialog.open) {
      editing = callback;
      return;
    }
    const index = definitions().findIndex(({ info }) => info.name === signature(element).name);
    open(index, callback);
  };
  return {
    open,
    update,
    entries,
    dispose() {
      clearTimeout(timer);
      dispose?.();
      dialog.remove();
      Scratch.ScratchProcedures.externalProcedureDefCallback = undefined;
    },
  };
}
