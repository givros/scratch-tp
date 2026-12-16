import * as Scratch from 'scratch-blocks';
import { gameBlocks, numbers, normalizeShadowIds, validateScript, validNumber } from './blocks.js';

import { studioBlocks, studioBlock, studioGroups, registerStudioOutputs } from './studio-blocks.js';

function setupBlocks(objects, current, missing) {
  // Scratch dropdown generators are evaluated each time the menu opens.
  // Keep orphaned choices selectable so deleting a target never redirects its actions.
  const objectOptions = () => {
    const choices = [['moi-même', 'self'], ...objects().map((o) => [o.name, o.id])];
    for (const id of missing) choices.push(['objet absent', id]);
    return choices;
  };
  const clipOptions = () => [['aucune', '0'], ...(current()?.clips ?? []).map((clip, i) => [clip.name, String(i + 1)])];
  registerStudioOutputs(Scratch);
  const defs = studioBlocks.map((def) => {
    const options = def.type === 'studio_clipMenu' ? clipOptions : def.type === 'studio_objectMenu' ? objectOptions : null;
    return options ? { ...def, args0: [{ ...def.args0[0], options }] } : def;
  });
  Scratch.defineBlocksWithJsonArray([...gameBlocks, ...defs]);
}

const startScale = 0.8;
const palette = {
  sounds: ['#cf63cf', '#c94fc9', '#bd42bd'],
  event: ['#ffbf00', '#e6ac00', '#cc9900'],
  motion: ['#4c97ff', '#4280d7', '#3373cc'],
  control: ['#ffab19', '#ec9c13', '#cf8b17'],
  sensing: ['#5cb1d6', '#47a8d1', '#2e8eb8'],
  operators: ['#59c059', '#46b946', '#389438'],
  looks: ['#9966ff', '#855cd6', '#774dcb'],
  data: ['#ff8c1a', '#db6e00', '#b85c00'],
  textField: ['#ffffff', '#ffffff', '#d9dfe6'],
};

const chrome = {
  workspace: '#151923',
  toolbox: '#202534',
  flyout: '#1d2230',
  toolboxText: '#dce7f7',
  toolboxSelected: '#363e55',
  toolboxHover: '#abc9ff',
  scrollbar: '#7085a3',
  scrollbarHover: '#9cb1ce',
};

const theme = Scratch.Theme.defineTheme('studio3d', {
  blockStyles: Object.fromEntries(
    Object.entries(palette).map(([name, [colourPrimary, colourSecondary, colourTertiary]]) => [
      name,
      { colourPrimary, colourSecondary, colourTertiary },
    ]),
  ),
  componentStyles: {
    workspaceBackgroundColour: chrome.workspace,
    toolboxBackgroundColour: chrome.toolbox,
    toolboxForegroundColour: chrome.toolboxText,
    flyoutBackgroundColour: chrome.flyout,
    flyoutForegroundColour: chrome.toolboxText,
    flyoutOpacity: 1,
    scrollbarColour: chrome.scrollbar,
    scrollbarOpacity: 0.85,
    insertionMarkerColour: '#c4d8ff',
    insertionMarkerOpacity: 0.4,
    cursorColour: '#abc9ff',
    markerColour: '#abc9ff',
  },
});

function category(name, style, blocks) {
  return {
    kind: 'category',
    name,
    colour: palette[style][0],
    secondaryColour: palette[style][2],
    contents: blocks.map((value) =>
      typeof value === 'string' ? { kind: 'block', type: value } : { kind: 'block', ...value },
    ),
  };
}

function toolbox() {
  const group = (category, ...skip) =>
    studioGroups[category].filter((key) => !skip.includes(key)).map((key) => studioBlock(key));
  const sensingKey = { type: 'sensing_keyoptions', fields: { KEY_OPTION: 'space' } };
  return {
    kind: 'categoryToolbox',
    contents: [
      category('Événements', 'event', [
        'event_whenflagclicked',
        'event_whenkeypressed',
        ...group('Événements', 'start', 'key'),
        studioBlock('send'),
      ]),
      category('Joueur', 'motion', [
        studioBlock('playerMove'),
        studioBlock('locomotion'),
        studioBlock('thirdPerson'),
        ...group('Joueur', 'playerMove', 'locomotion', 'thirdPerson'),
      ]),
      category('Course', 'motion', group('Course')),
      category('Parcours', 'motion', group('Parcours')),
      category('Peinture', 'looks', group('Peinture')),
      category('Mouvement', 'motion', [
        numbers('game_drive', { SPEED: 4 }),
        numbers('game_jump', { HEIGHT: 1.8 }),
        numbers('game_move', { STEPS: 1 }),
        numbers('game_turn', { ANGLE: 15 }),
        numbers('game_face', { ANGLE: 90 }),
        numbers('game_change', { VALUE: 1 }),
        numbers('game_goto', { X: 0, Y: 0, Z: 0 }),
        'game_axis',
        ...group('Mouvement 3D', 'forward'),
      ]),
      category('Jeu', 'data', [
        'game_collect',
        numbers('game_scoreset', { VALUE: 0 }),
        numbers('game_scoreadd', { VALUE: 1 }),
        'game_end',
        'game_score',
        ...group('Jeu', 'setScore', 'addScore', 'score', 'win', 'lose'),
      ]),
      category('Interface', 'data', group('Interface')),
      category('Clones', 'control', group('Clones')),
      category('Contrôle', 'control', [
        'control_forever',
        'control_if',
        'control_if_else',
        numbers('control_wait', { DURATION: 1 }),
        numbers('control_repeat', { TIMES: 10 }),
        'control_wait_until',
        'control_repeat_until',
        ...group('Contrôle', 'send', 'win', 'lose'),
      ]),
      category('Capteurs', 'sensing', [
        { type: 'sensing_keypressed', inputs: { KEY_OPTION: { shadow: sensingKey } } },
        'game_ground',
        'game_touch',
        'game_left',
        ...group('Entrées', 'drive'),
      ]),
      category('Apparence', 'looks', ['looks_show', 'looks_hide', numbers('game_setsize', { SIZE: 100 })]),
      category('Animations', 'looks', group('Animations')),
      category('Sons', 'sounds', group('Sons')),
      category('Physique', 'motion', group('Physique', 'jump', 'grounded')),
      category('Objets', 'looks', group('Objets', 'count')),
      category('Terrain', 'sensing', group('Terrain')),
      category('Caméra', 'looks', group('Caméra')),
      category('Variables', 'data', group('Variables')),
      category('Listes', 'data', group('Listes')),
      category('Vecteurs', 'operators', group('Vecteurs')),
      category('Opérateurs', 'operators', [
        ...['equals', 'gt', 'lt'].map((op) => numbers('operator_' + op, { OPERAND1: 0, OPERAND2: 1 })),
        'operator_and',
        'operator_or',
        'operator_not',
        ...['add', 'subtract', 'multiply', 'divide'].map((op) => numbers('operator_' + op, { NUM1: 1, NUM2: 1 })),
        ...group('Logique', 'and', 'or', 'not', 'equal', 'less', 'greater'),
        ...group('Calculs', 'add', 'subtract', 'multiply', 'divide'),
      ]),
    ],
  };
}

export function createEditor(container, { onChange = () => {}, objects = () => [], current = () => null } = {}) {
  const missing = new Set();
  setupBlocks(objects, current, missing);
  for (const [name, colour] of Object.entries(chrome)) container.style.setProperty(`--colour-${name}`, colour);
  Scratch.ScratchMsgs.setLocale('fr');
  const library = toolbox();
  const workspace = Scratch.inject(container, {
    toolbox: library,
    theme,
    media: `${import.meta.env.BASE_URL}scratch-media/`,
    sounds: false,
    trashcan: true,
    comments: true,
    grid: { spacing: 24, length: 2, colour: '#3b4156', snap: false },
    move: { scrollbars: true, drag: true, wheel: false },
    zoom: { controls: true, wheel: false, startScale, minScale: 0.36, maxScale: 1.5, scaleSpeed: 1.15 },
  });
  // Scratch fixes the flyout at 250px. Multi-axis 3D blocks need a little more room.
  const flyout = workspace.getToolbox().getFlyout();
  // Keep the real Scratch flyout for search results too. Index the active
  // locale once, including the names of all available dropdown options.
  const normalize = (value) =>
    value
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  let index,
    filtered = false;
  function search(query, types) {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    if (!index) {
      const labels = new Map(
        flyout
          .getWorkspace()
          .getTopBlocks(false)
          .map((block) => [block.type, block.toString()]),
      );
      const defs = new Map(studioBlocks.map((def) => [def.type, def]));
      index = library.contents.map((category) => ({
        name: category.name,
        entries: category.contents.map((item) => {
          const def = defs.get(item.type);
          const options = def?.args0.flatMap((arg) => arg.options?.map((opt) => opt[0]) ?? []).join(' ');
          return {
            item,
            keywords: normalize([category.name, labels.get(item.type), options, def?.tooltip, def?.message0].join(' ')),
          };
        }),
      }));
    }
    // In a lesson, keep the event above the actions the learner attaches
    // to it, even when the full category lists the actions first.
    const rank = types && new Map([...types].map((type, i) => [type, i]));
    const groups = [];
    let count = 0;
    for (const category of index) {
      const items = category.entries.filter(({ keywords, item }) =>
        types ? types.has(item.type) : words.every((word) => keywords.includes(word)),
      );
      if (!items.length) continue;
      if (rank) items.sort((a, b) => rank.get(a.item.type) - rank.get(b.item.type));
      groups.push({ name: category.name, items: items.map(({ item }) => item) });
      count += items.length;
    }
    if (rank) groups.sort((a, b) => rank.get(a.items[0].type) - rank.get(b.items[0].type));
    const matches = groups.flatMap(({ name, items }) => [{ kind: 'label', text: name }, ...items]);
    if (!words.length && !types) {
      if (filtered) workspace.getToolbox().forceRerender();
      filtered = false;
    } else {
      flyout.show(matches.length ? matches : [{ kind: 'label', text: 'Aucun bloc trouvé' }]);
      flyout.scrollTo(0);
      filtered = true;
    }
    return count;
  }
  let folded = false;
  flyout.getWidth = () => (folded ? 0 : 279);
  function showPalette(show) {
    folded = !show;
    flyout.setVisible(show);
    workspace.resize();
  }
  showPalette(true);
  const resize = () => Scratch.svgResize(workspace);
  let lastWidth = container.clientWidth;
  const observer = new ResizeObserver(() => {
    resize();
    const width = container.clientWidth;
    if (width && Math.abs(width - lastWidth) > 4) {
      lastWidth = width;
      fit();
    }
  });
  observer.observe(container);
  workspace.addChangeListener((event) => {
    if (
      event.isUiEvent ||
      event.type === Scratch.Events.FINISHED_LOADING ||
      event.type === Scratch.Events.BLOCK_FIELD_INTERMEDIATE_CHANGE
    )
      return;
    // Scratch allows incomplete numbers while typing. Keep the last valid
    // value on commit so a typo cannot make a saved project unreadable.
    if (event.type === Scratch.Events.BLOCK_CHANGE && event.name === 'NUM' && !validNumber(event.newValue)) {
      const field = workspace.getBlockById(event.blockId)?.getField('NUM');
      if (field && !validNumber(field.getValue())) {
        Scratch.Events.disable();
        try {
          field.setValue(validNumber(event.oldValue) ? event.oldValue : '0');
        } finally {
          Scratch.Events.enable();
        }
      }
    }
    onChange();
  });

  // Use Scratch’s native stack highlighting. Match the top-level order on load
  // and after editing, including generated scripts that do not yet have IDs.
  const glowing = new Set();
  function highlight(active = []) {
    const stacks = workspace.getTopBlocks(false);
    const next = new Set(active.map((i) => stacks[i]?.id).filter(Boolean));
    for (const id of glowing)
      if (!next.has(id)) {
        if (workspace.getBlockById(id)) Scratch.glowStack(id, false);
        glowing.delete(id);
      }
    for (const id of next)
      if (!glowing.has(id)) {
        Scratch.glowStack(id, true);
        glowing.add(id);
      }
  }
  const save = () => normalizeShadowIds(Scratch.serialization.workspaces.save(workspace));
  function load(state) {
    validateScript(state);
    highlight();
    const ids = new Set(objects().map((o) => o.id));
    missing.clear();
    function checkTargets(block) {
      if (!block) return;
      if (block.type === 'studio_objectMenu' && block.fields.value !== 'self' && !ids.has(block.fields.value))
        missing.add(block.fields.value);
      for (const entry of Object.values(block.inputs ?? {})) {
        checkTargets(entry.shadow);
        checkTargets(entry.block);
      }
      checkTargets(block.next?.block);
    }
    for (const stack of state.blocks?.blocks ?? []) checkTargets(stack);
    const previous = save();
    Scratch.Events.disable();
    try {
      Scratch.serialization.workspaces.load(state, workspace);
      workspace.clearUndo();
    } catch (error) {
      Scratch.serialization.workspaces.load(previous, workspace);
      throw error;
    } finally {
      Scratch.Events.enable();
    }
  }

  function fit() {
    // A pending resize from opening the palette must not move a socket
    // out from under the pointer while a block is being dragged into it.
    if (workspace.isDragging() || flyout.getWorkspace().isDragging()) return;
    resize();
    const { left, top, right, bottom } = workspace.getBlocksBoundingBox();
    const { viewWidth, viewHeight } = workspace.getMetrics();
    const margin = 14;
    // Keep stacks clear of the zoom controls. On a narrow pane the palette
    // can be folded, or the workspace panned without shrinking text to dots.
    const reserve = bottom - top > 340 ? 80 : margin;
    const scale = Math.max(
      0.59,
      Math.min(
        startScale,
        (viewWidth - margin - reserve) / Math.max(1, right - left),
        (viewHeight - 2 * margin) / Math.max(1, bottom - top),
      ),
    );
    workspace.setScale(scale);
    workspace.scroll(margin - left * scale, margin - top * scale);
  }

  // Use Scratch’s read-only renderer with the same menus and theme as the working program.
  function preview(host, stacks) {
    const view = Scratch.inject(host, {
      theme,
      media: `${import.meta.env.BASE_URL}scratch-media/`,
      readOnly: true,
      sounds: false,
      move: { scrollbars: false, drag: false, wheel: false },
      zoom: { startScale: 0.82 },
    });
    let y = 28;
    for (const stack of stacks) {
      const block = Scratch.serialization.blocks.append({ ...structuredClone(stack), x: 18, y }, view);
      block.render();
      y += block.getHeightWidth().height + 36;
    }
    const bounds = view.getBlocksBoundingBox();
    // Fit long examples in the dialog while keeping block labels legible.
    const available = parseFloat(getComputedStyle(host.parentElement).maxHeight);
    view.setScale(Math.max(0.68, Math.min(0.82, (available - 1) / (bounds.bottom + 24))));
    view.scroll(0, 0);
    host.style.width = Math.max(390, Math.ceil((bounds.right + 30) * view.scale)) + 'px';
    host.style.height = Math.ceil((bounds.bottom + 24) * view.scale) + 'px';
    Scratch.svgResize(view);
    return () => {
      view.dispose();
      host.replaceChildren();
      workspace.markFocused();
    };
  }

  return {
    preview,
    save,
    showPalette,
    search,
    highlight,
    bottom: () => workspace.getBlocksBoundingBox().bottom,
    load,
    fit,
    resize,
    validate: validateScript,
    undo: (redo = false) => workspace.undo(redo),
    dispose() {
      observer.disconnect();
      workspace.dispose();
    },
  };
}
