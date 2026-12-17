import * as Scratch from 'scratch-blocks';
import './scratch-theme.css';
import { normalizeSearch, searchTerms } from './search.js';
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
    const options =
      def.type === 'studio_clipMenu' ? clipOptions : def.type === 'studio_objectMenu' ? objectOptions : null;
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

// CSS variables let both native workspaces change theme without reloading
// the blocks, resetting the zoom or losing the undo history.
const theme = Scratch.Theme.defineTheme('studio3d', {
  blockStyles: Object.fromEntries(
    Object.entries(palette).map(([name, [colourPrimary, colourSecondary, colourTertiary]]) => [
      name,
      { colourPrimary, colourSecondary, colourTertiary },
    ]),
  ),
  componentStyles: {
    workspaceBackgroundColour: 'var(--colour-workspace)',
    toolboxBackgroundColour: 'var(--colour-toolbox)',
    toolboxForegroundColour: 'var(--colour-toolboxText)',
    flyoutBackgroundColour: 'var(--colour-flyout)',
    flyoutForegroundColour: 'var(--colour-toolboxText)',
    flyoutOpacity: 1,
    scrollbarColour: 'var(--colour-scrollbar)',
    scrollbarOpacity: 0.85,
    insertionMarkerColour: '#c4d8ff',
    insertionMarkerOpacity: 0.4,
    cursorColour: 'var(--colour-toolboxHover)',
    markerColour: 'var(--colour-toolboxHover)',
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

// Scratch supplies the SVG zoom controls and handles pointer input.
function enableKeyboard(workspace) {
  const svg = workspace.getParentSvg();
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', 'Programme Scratch');
  const grid = workspace.getFocusableElement();
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-description', 'Utilise les flèches pour déplacer la vue.');
  const pan = { ArrowRight: [-60, 0], ArrowLeft: [60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] };
  grid.addEventListener('keydown', (event) => {
    if (event.target !== grid || event.ctrlKey || event.metaKey || event.altKey || !Object.hasOwn(pan, event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const [dx, dy] = pan[event.key];
    workspace.scroll(workspace.scrollX + dx, workspace.scrollY + dy);
  });

  const zoomIn = svg.querySelector('.blocklyZoomIn');
  const zoomOut = svg.querySelector('.blocklyZoomOut');
  const reset = svg.querySelector('.blocklyZoomReset');
  // Match tab order to the vertical order of the native controls.
  zoomOut.before(zoomIn);
  const buttons = [
    [zoomIn, 'Agrandir les blocs', () => workspace.zoomCenter(1)],
    [zoomOut, 'Réduire les blocs', () => workspace.zoomCenter(-1)],
    [reset, 'Rétablir la taille des blocs et recentrer', () => {
      workspace.setScale(startScale);
      workspace.scrollCenter();
    }],
  ];
  for (const [node, label, action] of buttons) {
    node.setAttribute('role', 'button');
    node.setAttribute('tabindex', '0');
    node.setAttribute('aria-label', label);
    const title = document.createElementNS(svg.namespaceURI, 'title');
    title.textContent = label;
    node.prepend(title);
    // Assistive technology may send a click without a preceding pointerdown.
    node.addEventListener('click', (event) => {
      if (!event.detail) action();
    });
    node.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      action();
    });
  }

  const toolbox = workspace.getToolbox();
  const palette = toolbox.getFlyout().getWorkspace().getParentSvg();
  palette.setAttribute('role', 'group');
  palette.setAttribute('aria-label', 'Blocs disponibles');
  const rail = toolbox.getFocusableElement();
  rail.querySelector('[role="tree"]').setAttribute('aria-label', 'Catégories de blocs');
  // Scratch moves the selection with the arrows but leaves keyboard focus
  // behind. Follow the selected category, even at the bottom of the list.
  rail.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const items = toolbox.getToolboxItems();
    let item;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') item = toolbox.getSelectedItem();
    else if (event.key === 'Home') item = items[0];
    else if (event.key === 'End') item = items.at(-1);
    else if (event.key === 'Enter' || event.key === ' ')
      item = items.find((category) => category.getFocusableElement() === event.target);
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    if (item !== toolbox.getSelectedItem()) toolbox.setSelectedItem(item);
    Scratch.getFocusManager().focusNode(item);
    item.getFocusableElement().scrollIntoView({ block: 'nearest' });
  });
}

export function createEditor(container, { onChange = () => {}, objects = () => [], current = () => null } = {}) {
  const missing = new Set();
  setupBlocks(objects, current, missing);
  Scratch.ScratchMsgs.setLocale('fr');
  const library = toolbox();
  const workspace = Scratch.inject(container, {
    toolbox: library,
    theme,
    media: `${import.meta.env.BASE_URL}scratch-media/`,
    sounds: false,
    trashcan: true,
    comments: true,
    grid: { spacing: 24, length: 2, colour: 'var(--scratch-grid)', snap: false },
    move: { scrollbars: true, drag: true, wheel: false },
    zoom: { controls: true, wheel: false, startScale, minScale: 0.36, maxScale: 1.5, scaleSpeed: 1.15 },
  });
  enableKeyboard(workspace);
  // Scratch fixes the flyout at 250px. Multi-axis 3D blocks need a little more room.
  const flyout = workspace.getToolbox().getFlyout();
  // Keep the real Scratch flyout for search results too. Index the active
  // locale once, including the names of all available dropdown options.
  let index,
    filtered = false;
  // The guided palette is a filtered native flyout. Reclaim the category rail
  // while it is showing so the grid stays wide enough for a second stack.
  const rail = workspace.getToolbox();
  const railWidth = rail.getWidth.bind(rail);
  let guidedPalette = false;
  rail.getWidth = () => (guidedPalette ? 0 : railWidth());
  function search(query, types) {
    const guided = !!types && document.body.classList.contains('guided-fast');
    if (guided !== guidedPalette) {
      guidedPalette = guided;
      container.classList.toggle('guided-palette', guided);
      workspace.resize();
    }
    const words = searchTerms(query);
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
            keywords: normalizeSearch([category.name, labels.get(item.type), options, def?.tooltip, def?.message0].join(' ')),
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
  // A reporter can grow past the edge of the grid when it replaces a short
  // value. Pan only as far as needed to expose the new block and its menus.
  function revealConnection(id) {
    if (!guidedPalette || workspace.isDragging() || flyout.getWorkspace().isDragging()) return;
    const block = workspace.getBlockById(id);
    if (!block?.getParent()) return;
    const rect = block.getSvgRoot().getBoundingClientRect();
    const stack = block.getRootBlock().getSvgRoot().getBoundingClientRect();
    const grid = container.getBoundingClientRect();
    const controls = container.querySelector('.blocklyZoom')?.getBoundingClientRect();
    const edge = controls && stack.bottom >= controls.top - 8 ? controls.left - 10 : grid.right - 20;
    const left = grid.left + flyout.getWidth() + 12;
    const row = stack.width <= edge - left ? stack : rect;
    const dx = Math.max(0, Math.min(row.right - edge, row.left - left));
    const dy = Math.max(0, Math.min(rect.bottom - grid.bottom + 24, rect.top - grid.top - 12));
    if (dx || dy) workspace.scroll(workspace.scrollX - dx, workspace.scrollY - dy);
  }
  workspace.addChangeListener((event) => {
    if (guidedPalette && event.type === Scratch.Events.BLOCK_MOVE && event.newParentId)
      requestAnimationFrame(() => revealConnection(event.blockId));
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

  // A new block can extend an existing stack into the one underneath.
  // Leave the horizontal layout alone, and move only overlapping stacks.
  function separateStacks() {
    if (workspace.isDragging() || flyout.getWorkspace().isDragging()) return false;
    const stacks = workspace
      .getTopBlocks(false)
      .map((block) => ({ block, ...block.getBoundingRectangle() }))
      .sort((a, b) => a.top - b.top || a.left - b.left);
    const placed = [];
    let moved = false;
    Scratch.Events.disable();
    try {
      for (const rect of stacks) {
        const original = rect.top;
        for (const other of placed) {
          if (other.right <= rect.left || other.left >= rect.right || other.bottom <= rect.top) continue;
          const dy = other.bottom + 32 - rect.top;
          rect.top += dy;
          rect.bottom += dy;
        }
        if (rect.top !== original) {
          rect.block.moveBy(0, rect.top - original);
          moved = true;
        }
        placed.push(rect);
      }
    } finally {
      Scratch.Events.enable();
    }
    if (moved) fit();
    return moved;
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
    view.getParentSvg().setAttribute('role', 'group');
    view.getFocusableElement().setAttribute('role', 'group');
    view.getFocusableElement().setAttribute('aria-label', 'Modèle du programme');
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
    separateStacks,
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
