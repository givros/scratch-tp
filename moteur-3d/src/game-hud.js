const slots = ['one', 'two', 'three'];
function formatted(value) {
  return typeof value === 'number' ? String(Math.round(value * 100) / 100).replace('.', ',') : String(value);
}

export function summary(game) {
  return slots
    .map((id) => game.hud?.[id])
    .filter(Boolean)
    .map(({ label, value }) => label + ' ' + formatted(value))
    .join('  ·  ');
}

export function createHud(root) {
  const elements = slots.map(() => {
    const chip = document.createElement('div'),
      label = document.createElement('span'),
      value = document.createElement('b'),
      meter = document.createElement('i');
    chip.append(label, value, meter);
    chip.hidden = true;
    root.append(chip);
    return { chip, label, value, meter };
  });
  return function render(game) {
    let count = 0;
    for (const [index, id] of slots.entries()) {
      const data = game?.hud?.[id],
        { chip, label, value, meter } = elements[index];
      chip.hidden = !data;
      if (!data) continue;
      count++;
      const content = formatted(data.value);
      if (label.textContent !== data.label) label.textContent = data.label;
      if (value.textContent !== content) value.textContent = content;
      meter.hidden = data.ratio == null;
      if (!meter.hidden) {
        meter.style.background = data.tint;
        meter.style.width = data.ratio * 100 + '%';
      }
    }
    root.hidden = !count;
    return count > 0;
  };
}
