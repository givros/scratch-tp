import * as Scratch from 'scratch-blocks';
import {COLORS, COUNTER_LIMIT, LAMPS, PASSAGES, readProgram} from './program.js';

const lamp = {type: 'field_dropdown', name: 'AXIS', options: Object.entries(LAMPS).map(([value, label]) => [label, value])};
const passage = {type: 'field_dropdown', name: 'PASSAGE', options: Object.entries(PASSAGES).map(([value, label]) => [label, value])};
const colors = Object.entries(COLORS).map(([value, label]) => [label, value]);
const color = {type: 'field_dropdown', name: 'COLOR', options: colors};
const pedestrianColor = {...color, options: colors.filter(([, value]) => value !== 'amber')};
const seconds = value => ({type: 'field_number', name: 'SECONDS', value, min: 0, max: COUNTER_LIMIT, precision: 1});
const startScale = 0.82;

Scratch.defineBlocksWithJsonArray([
  {
    type: 'junction_when_call',
    message0: 'quand le bouton d’appel est pressé',
    extensions: ['colours_event', 'shape_hat'],
  },
  {
    type: 'junction_set_single',
    message0: 'mettre le feu 1 au %1',
    args0: [color],
    extensions: ['colours_motion', 'shape_statement'],
  },
  {
    type: 'junction_set_signal',
    message0: 'mettre le feu %1 au %2',
    args0: [lamp, color],
    extensions: ['colours_motion', 'shape_statement'],
  },
  {
    type: 'junction_set_pedestrian',
    message0: 'mettre le feu piéton au %1',
    args0: [pedestrianColor],
    extensions: ['colours_motion', 'shape_statement'],
  },
  {
    type: 'junction_set_passage',
    message0: 'mettre le passage %1 au %2',
    args0: [passage, pedestrianColor],
    extensions: ['colours_motion', 'shape_statement'],
  },
  {
    type: 'junction_set_counter',
    message0: 'mettre le temps restant à %1 s',
    args0: [seconds(7)],
    extensions: ['colours_data', 'shape_statement'],
  },
  {
    type: 'junction_change_counter',
    message0: 'ajouter %1 s au temps restant',
    args0: [{type: 'field_number', name: 'DELTA', value: -1, min: -COUNTER_LIMIT, max: COUNTER_LIMIT, precision: 1}],
    extensions: ['colours_data', 'shape_statement'],
  },
  {
    type: 'junction_clear_request',
    message0: 'effacer l’appel piéton',
    extensions: ['colours_sensing', 'shape_statement'],
  },
  {
    type: 'junction_request_pending',
    message0: 'appel piéton en attente ?',
    extensions: ['colours_sensing', 'output_boolean'],
  },
  {
    type: 'junction_passage_pending',
    message0: 'appel du passage %1 en attente ?',
    args0: [passage],
    extensions: ['colours_sensing', 'output_boolean'],
  },
  {
    type: 'junction_first_request',
    message0: 'premier appel pour le passage %1 ?',
    args0: [passage],
    extensions: ['colours_sensing', 'output_boolean'],
  },
  {
    type: 'junction_clear_passage_request',
    message0: 'effacer l’appel du passage %1',
    args0: [passage],
    extensions: ['colours_sensing', 'shape_statement'],
  },
  {
    type: 'junction_counter_equals',
    message0: 'temps restant = %1 s ?',
    args0: [seconds(0)],
    extensions: ['colours_operators', 'output_boolean'],
  },
  {
    type: 'junction_signal_is',
    message0: 'feu %1 au %2 ?',
    args0: [lamp, color],
    extensions: ['colours_sensing', 'output_boolean'],
  },
  {
    type: 'junction_pedestrian_is',
    message0: 'feu piéton au %1 ?',
    args0: [pedestrianColor],
    extensions: ['colours_sensing', 'output_boolean'],
  },
  {
    type: 'junction_passage_is',
    message0: 'feu du passage %1 au %2 ?',
    args0: [passage, pedestrianColor],
    extensions: ['colours_sensing', 'output_boolean'],
  },
]);

const palette = {
  event: ['#ffbf00', '#e6ac00', '#cc9900'],
  motion: ['#4c97ff', '#4280d7', '#3373cc'],
  control: ['#ffab19', '#ec9c13', '#cf8b17'],
  sensing: ['#5cb1d6', '#47a8d1', '#2e8eb8'],
  operators: ['#59c059', '#46b946', '#389438'],
  data: ['#ff8c1a', '#db6e00', '#b85c00'],
  textField: ['#ffffff', '#ffffff', '#d9dfe6'],
};

const chrome = {
  workspace: '#101a2b',
  toolbox: '#182437',
  flyout: '#1b283c',
  toolboxText: '#dce7f7',
  toolboxSelected: '#2d415d',
  toolboxHover: '#abc9ff',
  scrollbar: '#7085a3',
  scrollbarHover: '#9cb1ce',
};

const theme = Scratch.Theme.defineTheme('junction', {
  blockStyles: Object.fromEntries(Object.entries(palette).map(([name, [colourPrimary, colourSecondary, colourTertiary]]) => [
    name, {colourPrimary, colourSecondary, colourTertiary},
  ])),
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
    contents: blocks.map(value => typeof value === 'string' ? {kind: 'block', type: value} : value),
  };
}

function withNumber(type, input, value, shadowType = 'math_number') {
  return {kind: 'block', type, inputs: {[input]: {shadow: {type: shadowType, fields: {NUM: value}}}}};
}

function toolboxFor(stage) {
  const signals = [stage === 1 ? 'junction_set_single' : 'junction_set_signal'];
  const controls = [
    withNumber('control_wait', 'DURATION', 1),
    'control_forever',
    withNumber('control_repeat', 'TIMES', 7, 'math_whole_number'),
  ];
  const dualPassage = stage === 4;
  const pedestrian = stage === 3 || dualPassage;
  if (stage === 2 || pedestrian) controls.push('control_if');
  if (pedestrian) {
    signals.push(dualPassage ? 'junction_set_passage' : 'junction_set_pedestrian');
    controls.push('control_repeat_until', 'control_if_else', 'control_wait_until');
  }

  const contents = [
    category('Événements', 'event', ['event_whenflagclicked']),
    category('Feux', 'motion', signals),
    category('Contrôle', 'control', controls),
  ];
  if (pedestrian) {
    const sensors = dualPassage
      ? ['junction_passage_pending', 'junction_first_request', 'junction_clear_passage_request', 'junction_signal_is', 'junction_passage_is']
      : ['junction_request_pending', 'junction_clear_request', 'junction_signal_is', 'junction_pedestrian_is'];
    contents.push(
      category('Minuteur', 'data', [
        {kind: 'block', type: 'junction_set_counter', fields: {SECONDS: 7}},
        {kind: 'block', type: 'junction_change_counter', fields: {DELTA: -1}},
      ]),
      category('Capteurs', 'sensing', sensors),
      category('Opérateurs', 'operators', [
        {kind: 'block', type: 'junction_counter_equals', fields: {SECONDS: 0}},
        'operator_and', 'operator_or', 'operator_not',
      ]),
    );
  } else if (stage === 2) {
    contents.push(
      category('Capteurs', 'sensing', ['junction_signal_is']),
      category('Opérateurs', 'operators', ['operator_and']),
    );
  }
  return {kind: 'categoryToolbox', contents};
}

export function createEditor(container, {
  stage = 1,
  onChange = () => {},
  readOnly = false,
  media = `${import.meta.env?.BASE_URL ?? './'}scratch-media/`,
} = {}) {
  for (const [name, colour] of Object.entries(chrome)) container.style.setProperty(`--colour-${name}`, colour);
  Scratch.ScratchMsgs.setLocale('fr');
  const workspace = Scratch.inject(container, {
    toolbox: readOnly ? undefined : toolboxFor(stage),
    readOnly,
    theme,
    media,
    sounds: false,
    trashcan: !readOnly,
    comments: !readOnly,
    grid: {spacing: 24, length: 2, colour: '#374b68', snap: false},
    move: {scrollbars: true, drag: true, wheel: readOnly},
    zoom: {controls: true, wheel: false, startScale, minScale: 0.36, maxScale: 1.5, scaleSpeed: 1.15},
  });

  const resizeObserver = new ResizeObserver(() => Scratch.svgResize(workspace));
  resizeObserver.observe(container);
  const handleChange = event => {
    if (!event.isUiEvent) onChange();
  };
  workspace.addChangeListener(handleChange);

  let highlighted = null;
  function highlight(id) {
    const next = id ? workspace.getBlockById(id) : null;
    if (next === highlighted) return;
    highlighted?.getSvgRoot()?.removeAttribute('filter');
    next?.getSvgRoot()?.setAttribute('filter', 'url(#blocklyStackGlowFilter)');
    highlighted = next;
  }

  const save = () => Scratch.serialization.workspaces.save(workspace);
  function load(state) {
    readProgram(state);
    const serializers = Scratch.registry.getAllItems(Scratch.registry.Type.SERIALIZER);
    if (Object.keys(state).some(key => !Object.hasOwn(serializers, key.toLowerCase()))) {
      throw new TypeError('Format de programme invalide.');
    }
    const previous = save();
    highlight(null);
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
    onChange();
  }

  return {
    getProgram: () => readProgram(save()),
    save,
    load,
    reset: () => load({}),
    fit() {
      Scratch.svgResize(workspace);
      const {left, top, right} = workspace.getBlocksBoundingBox();
      const {viewWidth} = workspace.getMetrics();
      const margin = 24;
      const width = Math.max(1, right - left);
      const scale = Math.max(0.72, Math.min(startScale, (viewWidth - 2 * margin) / width));
      workspace.setScale(scale);
      workspace.scroll(margin - left * scale, margin - top * scale);
    },
    highlight,
    dispose() {
      resizeObserver.disconnect();
      workspace.removeChangeListener(handleChange);
      workspace.dispose();
    },
  };
}
