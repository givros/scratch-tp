function storedStep(key, maximum) {
  try {
    const saved = Number(localStorage.getItem(key));
    if (Number.isInteger(saved) && saved >= 0 && saved < maximum) return saved;
  } catch {
    // The guide still works for the current page if browser storage is unavailable.
  }
  return 0;
}

export function mountLessonGuide(guide, lessonId, steps, objective) {
  const key = `atelier-scratch:guide-v1:${lessonId}`;
  const toggle = guide.querySelector('#guide-toggle');
  const counter = guide.querySelector('#guide-counter');
  const navigation = guide.querySelector('#guide-step-buttons');
  const previous = guide.querySelector('#guide-previous');
  const next = guide.querySelector('#guide-next');
  const content = guide.querySelector('#guide-content');
  const summary = guide.querySelector('#guide-objective');
  const title = guide.querySelector('#guide-step-title');
  const instruction = guide.querySelector('#guide-instruction');
  const hint = guide.querySelector('#guide-hint');
  const hintText = guide.querySelector('#guide-hint-text');
  let step = storedStep(key, steps.length);
  let expanded = true;

  function showStep() {
    const current = steps[step];
    counter.textContent = `Étape ${step + 1} sur ${steps.length}`;
    title.textContent = current.title;
    instruction.textContent = current.instruction;
    hint.hidden = !current.hint;
    hint.open = false;
    hintText.textContent = current.hint ?? '';
    previous.disabled = step === 0;
    next.disabled = step === steps.length - 1;
  }

  function changeStep(index) {
    step = index;
    showStep();
    try { localStorage.setItem(key, String(step)); } catch {
      // The selected step remains active for the current page.
    }
  }

  toggle.addEventListener('click', () => {
    expanded = !expanded;
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.title = expanded ? 'Replier le guide' : 'Afficher le guide';
    navigation.hidden = !expanded;
    content.hidden = !expanded;
    summary.hidden = expanded;
  });
  previous.addEventListener('click', () => changeStep(step - 1));
  next.addEventListener('click', () => changeStep(step + 1));
  summary.textContent = objective;
  showStep();
  guide.hidden = false;
  return { restart: () => changeStep(0) };
}
