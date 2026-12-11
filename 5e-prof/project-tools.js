export function addVariable({states, monitors}, name, value = 0) {
  const stage = states.stage ??= {};
  const variables = stage.variables ??= {};
  const existing = Object.keys(variables).find(id => variables[id][0] === name);
  const slug = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const id = existing ?? `teacher-${slug}`;
  variables[id] = [name, value];

  const monitor = monitors.find(monitor => monitor.id === id);
  if (monitor) {
    Object.assign(monitor, {value, visible: true});
  } else {
    const row = monitors.filter(monitor => monitor.opcode === 'data_variable').length;
    monitors.push({
      id, opcode: 'data_variable', spriteName: null, mode: 'default', params: {VARIABLE: name},
      value, visible: true, x: 7, y: 7 + row * 26, width: 0, height: 0,
      sliderMin: 0, sliderMax: 100, isDiscrete: true,
    });
  }
  return {id, name};
}
