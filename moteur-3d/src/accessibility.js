const $ = (id) => document.getElementById(id);
const readingPreference = 'studio3d:large-print';

function setReadingSize(large) {
  const button = $('lesson-size');
  button.setAttribute('aria-pressed', large);
  button.title = large ? 'Rétablir la taille des consignes' : 'Agrandir les consignes';
  button.textContent = large ? 'A−' : 'A+';
  button.setAttribute('aria-label', button.textContent + ' ' + button.title);
  $('lesson').classList.toggle('large-print', large);
}

export function focusStudio() {
  // A file or confirmation dialog may still be closing when a project loads.
  requestAnimationFrame(() => {
    if (document.body.classList.contains('landing') || document.querySelector('dialog[open]')) return;
    if (!$('lesson').hidden) $('lesson-scroll').focus({ preventScroll: true });
    else $(document.body.dataset.mode === 'scene' ? 'scene-mode' : 'code-mode').focus();
  });
}

export function setMode(mode) {
  document.body.dataset.mode = mode;
  for (const button of $('modes').children) {
    button.setAttribute('aria-pressed', button.id === (mode === 'map' ? 'edit-map' : mode + '-mode'));
  }
}

// A large scene can contain hundreds of objects. Tab visits one row and its
// visibility control. The arrows move to another row without changing the model.
export function setObjectTabStop(row) {
  const list = $('objects');
  const current = list.querySelector('[tabindex="0"]')?.parentElement;
  if (current === row) return;
  if (current) for (const button of current.children) button.tabIndex = -1;
  if (row) for (const button of row.children) button.tabIndex = 0;
}

function navigateObjects(event) {
  const button = event.target.closest('.entry button');
  if (!button || event.altKey || event.ctrlKey || event.metaKey) return;
  const rows = [...$('objects').querySelectorAll('.entry:not([hidden])')];
  const i = rows.indexOf(button.parentElement);
  if (i < 0) return;
  const grid = document.body.dataset.mode === 'code';
  let columns = 1;
  if (grid) {
    const nextLine = rows.findIndex((row) => row.offsetTop > rows[0].offsetTop);
    columns = nextLine < 0 ? rows.length : nextLine;
  }
  const positions = {
    ArrowDown: i + columns,
    ArrowUp: i - columns,
    ArrowLeft: i - 1,
    ArrowRight: i + 1,
    Home: 0,
    End: rows.length - 1,
  };
  if (!Object.hasOwn(positions, event.key)) return;
  event.preventDefault();
  const next = rows[Math.max(0, Math.min(positions[event.key], rows.length - 1))];
  next.children[button.classList.contains('square') ? 1 : 0].focus();
}

function localizeNumberFields() {
  for (const field of document.querySelectorAll('#dimensions input, #player-form input[type="number"]')) {
    field.addEventListener('invalid', () => {
      const kind = field.step === 'any' ? 'un nombre' : 'un nombre entier';
      const min = Number(field.min).toLocaleString('fr-FR');
      const max = Number(field.max).toLocaleString('fr-FR');
      field.setCustomValidity('Saisis ' + kind + ' compris entre ' + min + ' et ' + max + '.');
    });
    field.addEventListener('input', () => field.setCustomValidity(''));
  }
}

export function setupAccessibility() {
  localizeNumberFields();
  try {
    setReadingSize(localStorage.getItem(readingPreference) === 'true');
  } catch {
    setReadingSize(false);
  }
  $('lesson-size').onclick = () => {
    const large = !$('lesson').classList.contains('large-print');
    setReadingSize(large);
    try {
      localStorage.setItem(readingPreference, String(large));
    } catch {
      // Keep the selected size until the next reload.
    }
  };

  $('shortcuts').onclick = (event) => {
    const id = event.target.closest('button')?.dataset.jump;
    if (!id) return;
    if (id === 'canvas' && !$('map-editor').hidden) return $('map-focus').click();
    if (id === 'canvas' && !$('overlay').hidden) return $('resume').focus();
    if (id === 'objects') {
      const current = $('objects').querySelector('.entry:not([hidden]) button[tabindex="0"]');
      return (current ?? $('add-object')).focus();
    }
    $(id).focus();
  };
  $('objects').addEventListener('focusin', (event) => {
    const row = event.target.closest('.entry');
    if (row) setObjectTabStop(row);
  });
  $('objects').addEventListener('keydown', navigateObjects);
}
