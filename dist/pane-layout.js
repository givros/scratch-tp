const STORAGE_KEY = 'code-saut-pane-layout-v1';
const MIN_STAGE_WIDTH = 280;
const KEY_STEP = 24;
const DRAG_THRESHOLD = 6;
const FLOATING_TRAVEL = 120;
const PANE_SELECTORS = {
  code: '[class^="gui_editor-wrapper_"]',
  stage: '[class^="gui_stage-and-target-wrapper_"]',
};

const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));

export function notifyScratchResize(container) {
  const codeTab = container.querySelector('[role="tablist"] > [role="tab"]');
  const codeVisible = !codeTab || codeTab.getAttribute('aria-selected') === 'true';
  // Scratch refreshes its stage coordinates on either event. Only resize Blockly while Code is visible.
  window.dispatchEvent(new Event(codeVisible ? 'resize' : 'scroll'));
}

function validWindow(box) {
  return box && ['x', 'y', 'width', 'height'].every(key => Number.isFinite(box[key])) &&
    box.width > 0 && box.height > 0;
}

function readPreference() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const floating = saved?.floating;
    return {
      side: saved?.side === 'left' ? 'left' : 'right',
      width: Number.isFinite(saved?.width) && saved.width >= MIN_STAGE_WIDTH ? saved.width : null,
      floating: validWindow(floating?.panes?.code) && validWindow(floating?.panes?.stage) ? {
        front: floating.front === 'stage' ? 'stage' : 'code',
        panes: floating.panes,
      } : null,
    };
  } catch {
    return { side: 'right', width: null, floating: null };
  }
}

function fitWindow(box, body) {
  const width = Math.min(box.width, body.clientWidth);
  const height = Math.min(box.height, body.clientHeight);
  return {
    x: clamp(box.x, 0, body.clientWidth - width),
    y: clamp(box.y, 0, body.clientHeight - height),
    width,
    height,
  };
}

export function mountPaneLayout(container, overlay, canvas) {
  const frame = overlay.parentElement;
  const grips = {
    code: overlay.querySelector('#code-pane-grip'),
    stage: overlay.querySelector('#stage-pane-grip'),
  };
  const divider = overlay.querySelector('#pane-divider');
  const reset = document.querySelector('#pane-reset');
  const preference = readPreference();
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const paneNodes = {};
  let body;
  let geometry;
  let gesture;
  let frameRequest = 0;
  let lastLayout = '';

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(preference)); } catch {
      // The layout remains usable without access to browser storage.
    }
  }

  function applyWidth(width) {
    if (width === null) container.style.removeProperty('--stage-preferred-width');
    else container.style.setProperty('--stage-preferred-width', `${width}px`);
  }

  function commitWidth(width, originalWidth = canvas.clientWidth) {
    applyWidth(width);
    const measured = canvas.clientWidth;
    if (width === null || measured !== originalWidth) {
      preference.width = width === null ? null : Math.max(MIN_STAGE_WIDTH, measured);
      persist();
    }
    applyWidth(preference.width);
    schedule();
  }

  function position(element, x, y) {
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;
  }

  function updateNativePanes() {
    for (const [pane, selector] of Object.entries(PANE_SELECTORS)) {
      const current = container.querySelector(selector);
      if (current === paneNodes[pane]) continue;
      if (paneNodes[pane]) observer.unobserve(paneNodes[pane]);
      if (current) observer.observe(current);
      paneNodes[pane] = current;
    }
    const currentBody = paneNodes.code?.parentElement;
    if (currentBody === body) return;
    if (body) observer.unobserve(body);
    body = currentBody;
    if (body) observer.observe(body);
  }

  function updateFloatingWindows(floating) {
    if (!floating) {
      delete container.dataset.layout;
      delete container.dataset.frontPane;
      return;
    }
    for (const [pane, node] of Object.entries(paneNodes)) {
      for (const [property, value] of Object.entries(fitWindow(floating.panes[pane], body))) {
        const name = `--pane-${property}`;
        const size = `${value}px`;
        if (node.style.getPropertyValue(name) !== size) node.style.setProperty(name, size);
      }
    }
    container.dataset.frontPane = floating.front;
    container.dataset.layout = 'floating';
  }

  function refresh() {
    frameRequest = 0;
    updateNativePanes();
    const normal = frame.clientWidth >= 1024 && paneNodes.code && paneNodes.stage?.contains(canvas) &&
      canvas.clientWidth > 0 && !canvas.closest('[class*="stage_full-screen_"]');
    const floating = normal ? preference.floating : null;
    updateFloatingWindows(floating);
    overlay.hidden = !normal;
    if (reset) reset.hidden = !floating;
    geometry = undefined;
    if (!normal) return;

    const canResize = !floating && !!getComputedStyle(paneNodes.stage).getPropertyValue('--stage-auto-width').trim();
    divider.hidden = !canResize;
    const origin = frame.getBoundingClientRect();
    const code = paneNodes.code.getBoundingClientRect();
    const stage = paneNodes.stage.getBoundingClientRect();
    const x = origin.left + frame.clientLeft;
    const y = origin.top + frame.clientTop;
    geometry = { code, stage, canResize };

    position(grips.code, code.right - 25 - x, code.top + 8 - y);
    position(grips.stage, (stage.left + stage.right) / 2 - x, stage.top + 8 - y);

    for (const [pane, grip] of Object.entries(grips)) {
      let covered = false;
      if (floating && floating.front !== pane) {
        const front = geometry[floating.front];
        const bounds = grip.getBoundingClientRect();
        covered = bounds.left < front.right && bounds.right > front.left &&
          bounds.top < front.bottom && bounds.bottom > front.top;
      }
      grip.toggleAttribute('data-covered', covered);
    }

    if (canResize) {
      const left = preference.side === 'left';
      const top = Math.max(code.top, stage.top) + 4;
      const height = Math.max(0, Math.min(code.bottom, stage.bottom) - top - 4);
      position(divider, (left ? stage.right - 4 : stage.left + 4) - x, top - y);
      divider.style.height = `${height}px`;
      divider.setAttribute('aria-valuemin', MIN_STAGE_WIDTH);
      divider.setAttribute('aria-valuemax', frame.clientWidth);
      divider.setAttribute('aria-valuenow', canvas.clientWidth);
      divider.setAttribute('aria-valuetext', `Scène de ${canvas.clientWidth} pixels de large`);
    }

    // Scratch and Blockly both cache the position of their workspace and need a resize event after a move.
    const layout = [code.left, code.top, code.width, code.height, stage.left, stage.top, stage.width, stage.height].join(',');
    if (layout !== lastLayout) {
      lastLayout = layout;
      notifyScratchResize(container);
    }
  }

  function schedule() {
    if (!frameRequest) frameRequest = requestAnimationFrame(refresh);
  }

  function openFloating(front) {
    if (preference.floating) return;
    const origin = body.getBoundingClientRect();
    const preferredHeight = Math.max(260, body.clientHeight - FLOATING_TRAVEL);
    const panes = {};
    for (const pane of Object.keys(grips)) {
      const bounds = geometry[pane];
      panes[pane] = fitWindow({
        x: Math.round(bounds.left - origin.left),
        y: Math.round(bounds.top - origin.top),
        width: Math.round(bounds.width),
        height: Math.min(Math.round(bounds.height), preferredHeight),
      }, body);
    }
    preference.floating = { front, panes };
  }

  function bringForward(pane) {
    if (!container.dataset.layout || !preference.floating || preference.floating.front === pane) return;
    preference.floating.front = pane;
    container.dataset.frontPane = pane;
    persist();
    schedule();
  }

  function moveWindow(pane, x, y) {
    const box = preference.floating.panes[pane];
    const fitted = fitWindow({ ...box, x, y }, body);
    box.x = fitted.x;
    box.y = fitted.y;
    schedule();
  }

  function begin(event, pane) {
    if (event.button !== 0 || gesture || !geometry) return;
    if (pane === 'divider' && !geometry.canResize) return;
    event.preventDefault();
    const source = event.currentTarget;
    source.focus({ preventScroll: true });
    if (pane !== 'divider') bringForward(pane);
    source.setPointerCapture(event.pointerId);
    gesture = {
      id: event.pointerId, source, pane, x: event.clientX, y: event.clientY,
      initialWidth: canvas.clientWidth, wasFloating: !!preference.floating, origin: null,
    };
  }

  function dividerDirection() {
    return preference.side === 'left' ? 1 : -1;
  }

  function widthFrom(delta) {
    return clamp(gesture.initialWidth + dividerDirection() * delta, MIN_STAGE_WIDTH, frame.clientWidth);
  }

  function move(event) {
    if (gesture?.id !== event.pointerId || !geometry) return;
    const { pane, origin, x, y } = gesture;
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    if (!origin && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    overlay.dataset.dragging = pane;
    if (pane === 'divider') {
      gesture.origin = { x, y };
      applyWidth(widthFrom(dx));
      return;
    }
    if (!origin) {
      openFloating(pane);
      gesture.origin = fitWindow(preference.floating.panes[pane], body);
    }
    moveWindow(pane, gesture.origin.x + dx, gesture.origin.y + dy);
  }

  function finish(event, cancelled = false) {
    if (gesture?.id !== event.pointerId) return;
    const { pane, source, id, initialWidth, wasFloating, origin } = gesture;
    if (pane === 'divider') {
      if (cancelled || !geometry?.canResize) applyWidth(preference.width);
      else if (origin) commitWidth(widthFrom(event.clientX - gesture.x), initialWidth);
    } else if (origin) {
      if (cancelled) {
        if (wasFloating) {
          const box = preference.floating.panes[pane];
          box.x = origin.x;
          box.y = origin.y;
        } else preference.floating = null;
        schedule();
      } else {
        move(event);
        persist();
      }
    }
    gesture = undefined;
    delete overlay.dataset.dragging;
    if (source.hasPointerCapture(id)) source.releasePointerCapture(id);
  }

  function onGripKey(event, pane) {
    if (!geometry || gesture) return;
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!Object.hasOwn(directions, event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    openFloating(pane);
    bringForward(pane);
    const box = fitWindow(preference.floating.panes[pane], body);
    const [dx, dy] = directions[event.key];
    const step = event.shiftKey ? KEY_STEP * 2 : KEY_STEP;
    moveWindow(pane, box.x + dx * step, box.y + dy * step);
    persist();
  }

  function onDividerKey(event) {
    if (!geometry?.canResize || gesture) return;
    const current = canvas.clientWidth;
    const delta = event.shiftKey ? KEY_STEP * 2 : KEY_STEP;
    const widths = {
      ArrowLeft: current - dividerDirection() * delta,
      ArrowRight: current + dividerDirection() * delta,
      Home: MIN_STAGE_WIDTH,
      End: null,
    };
    if (!Object.hasOwn(widths, event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const width = widths[event.key];
    commitWidth(width === null ? null : Math.max(MIN_STAGE_WIDTH, width));
  }

  function onPaneInteraction(event) {
    const pane = Object.keys(PANE_SELECTORS).find(key => paneNodes[key]?.contains(event.target));
    if (pane) bringForward(pane);
  }

  for (const [pane, control] of Object.entries({ ...grips, divider })) {
    control.addEventListener('pointerdown', event => begin(event, pane), options);
    control.addEventListener('pointermove', move, options);
    control.addEventListener('pointerup', finish, options);
    for (const type of ['pointercancel', 'lostpointercapture']) {
      control.addEventListener(type, event => finish(event, true), options);
    }
    if (pane !== 'divider') {
      control.addEventListener('focus', () => bringForward(pane), options);
      control.addEventListener('keydown', event => onGripKey(event, pane), options);
    }
  }
  divider.addEventListener('keydown', onDividerKey, options);
  divider.addEventListener('dblclick', () => {
    if (geometry?.canResize) commitWidth(null);
  }, options);
  reset?.addEventListener('click', () => {
    if (gesture) return;
    preference.floating = null;
    preference.side = 'right';
    preference.width = null;
    container.dataset.stageSide = preference.side;
    applyWidth(null);
    persist();
    schedule();
  }, options);
  container.addEventListener('pointerdown', onPaneInteraction, { ...options, capture: true });
  container.addEventListener('focusin', onPaneInteraction, options);
  window.addEventListener('resize', schedule, options);

  container.dataset.stageSide = preference.side;
  applyWidth(preference.width);
  const observer = new ResizeObserver(schedule);
  observer.observe(frame);
  observer.observe(canvas);
  refresh();

  return () => {
    listeners.abort();
    observer.disconnect();
    cancelAnimationFrame(frameRequest);
  };
}
