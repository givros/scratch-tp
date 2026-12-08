export function mountMissionHud(hud, objective, mission, openActor) {
  const goals = hud.querySelector('#mission-goals');
  const help = hud.querySelector('#mission-goal-help');
  const hint = hud.querySelector('#mission-goal-hint');
  const shortcut = hud.querySelector('#mission-goal-actor');
  const status = hud.querySelector('#mission-goal-status');
  let selected = null;
  let actor = null;

  function showHelp(button, goal) {
    selected?.setAttribute('aria-expanded', 'false');
    selected = button === selected ? null : button;
    if (selected) {
      selected.setAttribute('aria-expanded', 'true');
      hint.textContent = goal.help;
      actor = goal.actor ?? null;
      shortcut.hidden = !actor;
      if (actor) shortcut.textContent = `Ouvrir le code · ${actor}`;
    }
    help.hidden = !selected;
  }

  function goalButton(goal, tracked = true) {
    const button = document.createElement('button');
    const mark = document.createElement('span');
    const label = document.createElement('span');
    const signal = document.createElement('span');
    const icon = document.createElement('span');
    button.type = 'button';
    button.className = tracked ? 'mission-goal' : 'mission-help-button';
    button.setAttribute('aria-controls', help.id);
    button.setAttribute('aria-expanded', 'false');
    mark.className = 'mission-goal-mark';
    mark.setAttribute('aria-hidden', 'true');
    label.textContent = goal.label;
    signal.className = 'visually-hidden';
    icon.className = 'mission-goal-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '?';
    if (tracked) {
      button.dataset.state = 'pending';
      signal.textContent = ', à réaliser';
      button.append(mark, label, signal);
    } else button.append(label);
    button.append(icon);
    button.addEventListener('click', () => showHelp(button, goal));
    goals.append(button);
    return { button, mark, signal };
  }

  hud.querySelector('#mission-objective').textContent = objective;
  const controls = mission.goals.map(goal => goalButton(goal));
  for (const extra of mission.extras ?? []) goalButton(extra, false);

  shortcut.addEventListener('click', () => openActor(actor));
  hud.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !selected) return;
    event.preventDefault();
    const active = selected;
    showHelp(active);
    active.focus();
  });
  hud.hidden = false;

  return {
    update(checks = []) {
      for (const [index, { button, mark, signal }] of controls.entries()) {
        const complete = checks[index] === true;
        const state = complete ? 'complete' : 'pending';
        if (button.dataset.state === state) continue;
        button.dataset.state = state;
        signal.textContent = complete ? ', atteint' : ', à réaliser';
        mark.textContent = complete ? '✓' : '';
      }
      const count = controls.filter(({ button }) => button.dataset.state === 'complete').length;
      const summary = `${count} objectif${count > 1 ? 's' : ''} sur ${controls.length} atteint${count > 1 ? 's' : ''}.`;
      if (status.textContent !== summary) status.textContent = summary;
    },
  };
}
