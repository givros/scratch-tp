import { beginnerMovementAmount } from './mission-validation.js?v=33.0';

const MOVEMENT_ATTEMPTS = {
  'essayer-bloc': 10,
  'changer-valeur': 30,
};
const INTRO_MISSIONS = new Set(['lancer-scratch', 'premier-script', ...Object.keys(MOVEMENT_ATTEMPTS)]);
const STOP_BUTTON = 'button[class*="stop-all_stop-all-button_"]';

export function trackBeginnerActivity({ vm, container, missionId, onChange }) {
  if (!INTRO_MISSIONS.has(missionId)) return;

  const facts = { started: false, stopped: false, usedBlocks: new Set(), testedFlags: new Set() };
  let observedCube;
  let flagLaunched = false;
  let stopRequested = false;

  function recordMovement(target, previousX, previousY, forced) {
    if (forced || (target.x === previousX && target.y === previousY)) return;
    // Scratch supplies the real thread executing when the sprite emits TARGET_MOVED.
    const thread = vm.runtime.sequencer.activeThread;
    if (thread?.target !== target) return;
    const top = target.blocks.getBlock(thread.topBlock);
    if (!thread.stackClick && flagLaunched && top?.opcode === 'event_whenflagclicked') {
      if (missionId === 'lancer-scratch' && !facts.started) {
        facts.started = true;
        onChange();
      }
      if (missionId === 'premier-script' && thread.peekStack() === top.next &&
        beginnerMovementAmount(target, target.blocks.getBlock(top.next)) === 30 && !facts.testedFlags.has(top.id)) {
        facts.testedFlags.add(top.id);
        onChange();
      }
    }
    const amount = MOVEMENT_ATTEMPTS[missionId];
    if (amount && thread.stackClick && beginnerMovementAmount(target, top) === amount && !facts.usedBlocks.has(top.id)) {
      facts.usedBlocks.add(top.id);
      onChange();
    }
  }

  function recordStop() {
    flagLaunched = false;
    const clickedStop = stopRequested;
    stopRequested = false;
    if (!clickedStop || !facts.started || facts.stopped) return;
    facts.stopped = true;
    onChange();
  }

  function reset() {
    facts.started = false;
    facts.stopped = false;
    facts.usedBlocks.clear();
    facts.testedFlags.clear();
    flagLaunched = false;
    stopRequested = false;
    observedCube?.removeListener('TARGET_MOVED', recordMovement);
    observedCube = vm.runtime.targets.find(target => target.isOriginal && !target.isStage && target.getName() === 'Carré');
    observedCube?.on('TARGET_MOVED', recordMovement);
  }

  vm.on('PROJECT_START', () => { flagLaunched = true; });
  vm.runtime.on('PROJECT_STOP_ALL', recordStop);
  if (missionId === 'lancer-scratch') {
    container.addEventListener('click', event => {
      if (!flagLaunched || !event.target.closest(STOP_BUTTON)) return;
      stopRequested = true;
      // Let the official button's delegated click handler run before clearing the gesture.
      setTimeout(() => { stopRequested = false; }, 0);
    }, true);
  }
  reset();
  return { facts, reset };
}
