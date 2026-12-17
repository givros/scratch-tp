import { NODES } from './nodes.js';

const names = {
  KEY_OPTION: 'Touche',
  KEYS: 'Commandes',
  KIND: 'Objet',
  RESULT: 'Résultat',
  AXIS: 'Axe',
  SPEED: 'Vitesse',
  HEIGHT: 'Hauteur',
  STEPS: 'Distance',
  ANGLE: 'Angle',
  SIZE: 'Taille (%)',
  VALUE: 'Valeur',
  TIMES: 'Nombre de tours',
  DURATION: 'Durée (s)',
  CONDITION: 'Condition',
  barrier: 'Au sol',
  drone: 'En l’air',
  prize: 'Bonus',
  NUM1: 'Premier nombre',
  NUM2: 'Deuxième nombre',
  OPERAND: 'Condition',
  OPERAND1: 'Première valeur',
  OPERAND2: 'Deuxième valeur',
  output: 'Résultat',
};

// Transfer only editable literals. Scene objects, model clips, nested
// instructions and conditions in an example belong to the preview scene.
export function applyExampleSettings(block, inputs, fields) {
  for (const [name, value] of Object.entries(fields ?? {})) {
    if (block.fields && Object.hasOwn(block.fields, name)) block.fields[name] = value;
  }
  for (const [name, { shadow, block: nested }] of Object.entries(inputs ?? {})) {
    const target = block.inputs?.[name]?.shadow;
    if (nested || !target || !shadow || target.type !== shadow.type) continue;
    if (shadow.type === 'studio_vector') applyExampleSettings(target, shadow.inputs);
    else if (['math_number', 'text', 'studio_booleanMenu', 'studio_soundMenu'].includes(shadow.type))
      Object.assign(target.fields, shadow.fields);
  }
}

export function inputLabel(block, key) {
  if (block.type === 'procedures_call') {
    const source = block.workspace
      .getTopBlocks(false)
      .find((item) => item.getInputTargetBlock('custom_block')?.getProcCode() === block.getProcCode());
    return (
      source?.getInputTargetBlock('custom_block').getInputTargetBlock(key)?.getFieldValue('VALUE') ??
      'Entrée ' + key.slice(3)
    );
  }
  if (block.type.startsWith('studio_select') && (key === 'a' || key === 'b')) return key === 'a' ? 'Alors' : 'Sinon';
  if (block.type === 'studio_cameraAngle' && key === 'pitch') return 'Inclinaison';
  if (block.type === 'studio_pilotKart' && key === 'steering') return 'Virage (°/s)';
  if (block.type === 'studio_pilotKart' && key === 'speed') return 'Vitesse max';
  return names[key] ?? NODES[block.type.slice(7)]?.inputs[key]?.label ?? key.toUpperCase();
}

export function blockLabel(block) {
  if (block.type === 'event_whenflagclicked') return 'quand le drapeau vert est cliqué';
  // A control's action list belongs on separate lines, not in its label.
  const text = [];
  for (const input of block.inputList) {
    for (const field of input.fieldRow) {
      const value = field.getText();
      if (value !== '*' || block.type === 'operator_multiply') text.push(value);
    }
    if (input.connection && !input.name.startsWith('SUBSTACK'))
      text.push(input.connection.targetBlock()?.toString(64) ?? '…');
  }
  return text.join(' ').trim();
}

// Follow the program in reading order, including reporters and both arms
// of a conditional. Default numbers, text and menus belong to their parent.
export function programRows(workspace) {
  const rows = [];
  function visit(block, stack, depth) {
    for (; block; block = block.getNextBlock()) {
      rows.push({ source: block, stack, depth, label: blockLabel(block), number: rows.length + 1 });
      for (const input of block.inputList) {
        const child = input.connection?.targetBlock();
        if (child && !child.isShadow() && child.type !== 'procedures_prototype') visit(child, stack, depth + 1);
      }
    }
  }
  workspace.getTopBlocks(true).forEach((root, index) => visit(root, index + 1, 0));
  return rows;
}

// Only move one block and what it encloses. Its following siblings stay put.
function inside(block, parent) {
  for (let b = block; b; b = b.getSurroundParent()) {
    if (b === parent) return true;
  }
  return false;
}

export function destinations(rows, preview, source, cursor) {
  const result = [];
  const output = preview.outputConnection;
  const previous = preview.previousConnection;
  const current = (source?.outputConnection ?? source?.previousConnection)?.targetConnection;
  const allowed = (socket) => !output || socket.getConnectionChecker().doTypeChecks(socket, output);
  const canStay = !current || allowed(current);
  if (source && canStay) result.push({ label: 'Garder sa place', keep: true });
  if (previous || output) {
    // Prefer a free slot in the most recently edited stack. In a control
    // block offer the inner action before the position after the loop.
    for (const row of rows.slice().reverse()) {
      const { source: target, stack, label, number } = row;
      if (source && inside(target, source)) continue;
      const root = target.getRootBlock();
      const procedure = root.type === 'procedures_definition' ? root.getInputTargetBlock('custom_block') : null;
      // Keep calls to the current definition available for deliberate recursion,
      // but never propose them as the default position for a new call.
      const recursive = preview.type === 'procedures_call' && procedure?.getProcCode?.() === preview.getProcCode();
      if (
        preview.type?.startsWith('argument_reporter_') &&
        !procedure?.inputList.some(({ connection }) => {
          const bubble = connection?.targetBlock();
          return bubble?.type === preview.type && bubble.getFieldValue('VALUE') === preview.getFieldValue('VALUE');
        })
      )
        continue;
      function offer(socket, location) {
        if (!socket || socket === current) return;
        const occupant = socket.targetBlock();
        if (output) {
          if ((occupant && !occupant.isShadow()) || !allowed(socket)) return;
        } else if (occupant && !preview.nextConnection) return;
        const occupied = !output && !!occupant;
        result.push({
          socket,
          recursive,
          priority:
            (recursive ? 10 : 0) + (occupied ? 4 : 0) + (target.getRootBlock() === cursor?.getRootBlock() ? 0 : 1),
          label: 'Pile ' + stack + ', bloc ' + number + ' · ' + location + ' « ' + label + ' »',
        });
      }
      for (const input of target.inputList) {
        if (!input.connection || input.name === 'custom_block') continue;
        if (input.name === 'SUBSTACK' || input.name === 'SUBSTACK2') {
          if (!previous) continue;
          const branch = input.name === 'SUBSTACK2' ? 'sinon' : 'alors';
          offer(input.connection, target.type === 'control_if_else' ? 'Dans la partie « ' + branch + ' » de' : 'Dans');
        } else if (output) offer(input.connection, inputLabel(target, input.name) + ' dans');
      }
      if (previous) offer(target.nextConnection, 'Sous');
    }
  }
  if (!source || current) {
    const label = previous || output ? 'Poser à part sur la grille' : 'Commencer une nouvelle pile';
    result.push({ label, priority: 8 });
  }
  return result.sort((a, b) => (a.priority ?? -1) - (b.priority ?? -1));
}
