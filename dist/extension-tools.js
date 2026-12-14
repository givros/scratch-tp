const slug = name => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function addVariable({states, monitors}, name, value = 0) {
  const stage = states.stage ??= {};
  const variables = stage.variables ??= {};
  const id = `extension-variable-${slug(name)}`;
  variables[id] = [name, value];
  monitors.push({
    id, opcode: 'data_variable', spriteName: null, mode: 'default', params: {VARIABLE: name},
    value, visible: true, x: 7, y: 7 + monitors.length * 28, width: 0, height: 0,
    sliderMin: 0, sliderMax: 100, isDiscrete: true,
  });
  return {id, name};
}

export function addBroadcast({states}, name) {
  const stage = states.stage ??= {};
  const broadcasts = stage.broadcasts ??= {};
  const id = `extension-message-${slug(name)}`;
  broadcasts[id] = name;
  return {id, name};
}

export function addCoordinateMonitor({monitors}, actorName, axis, value) {
  monitors.push({
    id: `${actorName}_${axis}position`, opcode: `motion_${axis}position`, spriteName: actorName,
    mode: 'default', params: {}, value, visible: true, x: 7, y: 7 + monitors.length * 28,
    width: 0, height: 0, sliderMin: 0, sliderMax: 100, isDiscrete: true,
  });
}

export function attachBranches(program, test, yes, no) {
  const branch = program.whenElse(test);
  program.attach(branch, 'SUBSTACK', yes);
  program.attach(branch, 'SUBSTACK2', no);
  return branch;
}
