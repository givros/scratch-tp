import {mountScratchGui} from '../5e/vendor/scratch-gui/host.js';
import {notifyScratchResize} from '../5e/pane-layout.js';
import {createCorrectionProject, exercises} from './model.js?v=57.0';

const shell = document.querySelector('#editor-shell');
const container = document.querySelector('#scratch-gui');
const actorBar = document.querySelector('#actor-bar');
const actorPicker = document.querySelector('#actor');
let vm;
let ready = false;
let loading = false;
let pending;

function tellParent(type, details = {}) {
  window.parent.postMessage({type, ...details}, location.origin);
}

function showActor(id) {
  vm.setEditingTarget(id);
  vm.emitWorkspaceUpdate();
  actorPicker.value = id;
}

function refreshActors(name) {
  const sprites = vm.runtime.targets.filter(target => target.isOriginal && !target.isStage && target.visible);
  actorPicker.replaceChildren(...sprites.map(sprite => new Option(sprite.getName(), sprite.id)));
  actorBar.hidden = sprites.length < 2;
  const actor = sprites.find(sprite => sprite.getName() === name) ?? sprites[0];
  if (actor) showActor(actor.id);
}

async function loadPending() {
  if (!ready || loading) return;
  loading = true;
  while (pending) {
    const {exercise, request} = pending;
    pending = undefined;
    try {
      const blob = await createCorrectionProject(exercise.id);
      vm.stopAll();
      await vm.loadProject(await blob.arrayBuffer());
      if (!pending) {
        const code = container.querySelector('[role="tablist"] > [role="tab"]');
        if (code?.getAttribute('aria-selected') === 'false') code.click();
        refreshActors(exercise.actor ?? 'Carré');
        shell.dataset.state = 'ready';
        tellParent('correction-status', {request});
      }
    } catch (error) {
      console.error(error);
      if (!pending) tellParent('correction-status', {request, error: true});
    }
  }
  loading = false;
}

window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== 'load-correction') return;
  const {id, request} = event.data;
  const exercise = exercises.find(exercise => exercise.id === id);
  if (!exercise) return;
  pending = {exercise, request};
  void loadPending();
});

actorPicker.addEventListener('change', () => showActor(actorPicker.value));

mountScratchGui(container, {
  noBeforeUnloadHandler: true,
  onVmInit(instance) { vm = instance; },
  onProjectLoaded() {
    if (ready) return;
    const renderer = vm.renderer;
    const canvas = renderer.canvas;
    const observer = new ResizeObserver(() => {
      if (!canvas.clientWidth || !canvas.clientHeight) return;
      renderer.resize(canvas.clientWidth, canvas.clientHeight);
      notifyScratchResize(container);
    });
    observer.observe(container);
    observer.observe(canvas);
    ready = true;
    tellParent('scratch-ready');
    void loadPending();
  },
}).catch(error => {
  console.error(error);
  tellParent('scratch-boot-error');
});
