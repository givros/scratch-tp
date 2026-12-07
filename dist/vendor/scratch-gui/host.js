// Scratch GUI 15.3.0 standalone, pinned to scratch-editor revision
// b4b934aaf6641a539325a971249234f4a50a2f03 (AGPL-3.0-only).
// Package: https://registry.npmjs.org/@scratch/scratch-gui/-/scratch-gui-15.3.0.tgz
// Source: https://github.com/scratchfoundation/scratch-editor/tree/b4b934aaf6641a539325a971249234f4a50a2f03

let pending;

function load() {
  if (globalThis.GUI?.createStandaloneRoot) return Promise.resolve(globalThis.GUI);
  if (!pending) {
    pending = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('./scratch-gui-standalone.js', import.meta.url).href;
      script.onload = () => {
        if (globalThis.GUI?.createStandaloneRoot) resolve(globalThis.GUI);
        else reject(new Error('Scratch ne s’est pas initialisé.'));
      };
      script.onerror = () => {
        script.remove();
        reject(new Error('Impossible de charger l’éditeur Scratch.'));
      };
      document.head.append(script);
    }).catch(error => {
      pending = undefined;
      throw error;
    });
  }
  return pending;
}

export async function mountScratchGui(container, options = {}) {
  const Scratch = await load();
  const state = new Scratch.EditorState({locale: 'fr', showTelemetryModal: false});
  Scratch.setAppElement(container);
  const editor = Scratch.createStandaloneRoot(state, container);
  editor.render({
    projectId: '0',
    canEditTitle: true,
    canSave: false,
    backpackVisible: false,
    isTelemetryEnabled: false,
    ...options,
  });
  return editor;
}
