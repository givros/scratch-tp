const SPLIT_STORAGE_KEY = 'scratch-3d-studio:code-share';

export function setupPaneSplitter(splitter) {
  const workbench = splitter.parentElement;
  const code = splitter.previousElementSibling;
  const simulator = splitter.nextElementSibling;
  let drag = null;

  try {
    const share = Number(localStorage.getItem(SPLIT_STORAGE_KEY));
    if (share > 0 && share < 1) workbench.style.setProperty('--code-share', share);
  } catch {
    // Keep the default layout when browser storage is unavailable.
  }

  function saveShare() {
    const share = workbench.style.getPropertyValue('--code-share');
    if (!share) return;
    try {
      localStorage.setItem(SPLIT_STORAGE_KEY, share);
    } catch {
      // The splitter still works for the current page.
    }
  }

  function measure() {
    const codeWidth = code.getBoundingClientRect().width;
    const available = codeWidth + simulator.getBoundingClientRect().width;
    const styles = getComputedStyle(workbench);
    const min = parseFloat(styles.getPropertyValue('--code-min'));
    const max = Math.max(min, available - parseFloat(styles.getPropertyValue('--simulator-min')));
    return { codeWidth, available, min, max };
  }

  function setCodeWidth(width, { available, min, max }) {
    const next = Math.min(max, Math.max(min, width));
    workbench.style.setProperty('--code-share', next / available);
  }

  function updateAccessibility() {
    const { codeWidth, available, min, max } = measure();
    if (!codeWidth || codeWidth === available) return;
    const percent = (width) => Math.round((width / available) * 100);
    splitter.setAttribute('aria-valuemin', percent(min));
    splitter.setAttribute('aria-valuemax', percent(max));
    splitter.setAttribute('aria-valuenow', percent(codeWidth));
    splitter.setAttribute('aria-valuetext', `${percent(codeWidth)} %`);
  }

  const resize = new ResizeObserver(updateAccessibility);
  resize.observe(code);
  resize.observe(simulator);
  updateAccessibility();

  splitter.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    splitter.focus({ preventScroll: true });
    splitter.setPointerCapture(event.pointerId);
    drag = { pointerId: event.pointerId, x: event.clientX, ...measure() };
    workbench.dataset.resizing = '';
  });

  splitter.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    setCodeWidth(drag.codeWidth + event.clientX - drag.x, drag);
  });

  function endDrag(event) {
    if (event.pointerId !== drag?.pointerId) return;
    drag = null;
    delete workbench.dataset.resizing;
    saveShare();
  }
  splitter.addEventListener('pointerup', endDrag);
  splitter.addEventListener('pointercancel', endDrag);
  splitter.addEventListener('lostpointercapture', endDrag);

  splitter.addEventListener('keydown', (event) => {
    const { key } = event;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
    event.preventDefault();
    const bounds = measure();
    const widths = {
      ArrowLeft: bounds.codeWidth - 32,
      ArrowRight: bounds.codeWidth + 32,
      Home: bounds.min,
      End: bounds.max,
    };
    setCodeWidth(widths[key], bounds);
    saveShare();
  });
}
