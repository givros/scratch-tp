// The clock advances to each wait deadline so animation frame timing cannot
// change the length of a programmed phase.
const TICKS_PER_SECOND = 1_000_000;
const FRAME_TICKS = 20_000;
const BLOCKS_PER_TURN = 128;
const WAKEUPS_PER_TICK = 5000;
const INITIAL_SIGNALS = { a1: 'red', a2: 'red', b1: 'red', b2: 'red', pedestrian: 'red' };
const VEHICLE_COLORS = new Set(['red', 'amber', 'green']);
const PEDESTRIAN_COLORS = new Set(['red', 'green']);

export function createRuntime({ onUpdate, signalReading, onSignalAttempt, dualCrossing = false } = {}) {
  const crossings = dualCrossing ? ['pedestrian', 'pedestrian2'] : ['pedestrian'];
  const initialSignals = dualCrossing ? { ...INITIAL_SIGNALS, pedestrian2: 'red' } : INITIAL_SIGNALS;
  let running = false;
  let clock = 0;
  let remainder = 0;
  let signals = { ...initialSignals };
  let counter = 0;
  let requests = [];
  let activeBlockId = null;
  let issue = null;
  let conflict = null;
  let program = [];
  let scripts = [];
  let lastPublished;

  function getState() {
    return {
      running, elapsed: clock / TICKS_PER_SECOND, signals: { ...signals },
      counter, requested: requests.includes('pedestrian'), activeBlockId, issue, conflict,
      ...(dualCrossing ? { requests: [...requests] } : {}),
    };
  }

  function publish() {
    const state = getState();
    if (onUpdate && (
      !lastPublished ||
      ['running', 'elapsed', 'counter', 'requested', 'activeBlockId', 'issue'].some(
        (key) => lastPublished[key] !== state[key],
      ) ||
      (dualCrossing && (
        lastPublished.requests.length !== requests.length ||
        lastPublished.requests.some((target, index) => target !== requests[index])
      )) ||
      Object.keys(signals).some((key) => lastPublished.signals[key] !== state.signals[key])
    )) {
      lastPublished = getState();
      onUpdate(state);
    }
    return state;
  }

  function restore() {
    running = false;
    clock = 0;
    remainder = 0;
    signals = { ...initialSignals };
    counter = 0;
    requests = [];
    activeBlockId = null;
    issue = null;
    conflict = null;
    program = [];
    scripts = [];
  }

  function fail(message, signalConflict = null) {
    running = false;
    scripts = [];
    signals = { ...initialSignals };
    issue = message;
    conflict = signalConflict;
  }

  function conflictError(message, target, blocker, signals) {
    return new Error(message, {
      cause: { target, color: signals[target], blocker, blockerColor: signals[blocker] },
    });
  }

  function changeSignal(target, color) {
    const crossingTarget = crossings.includes(target);
    if (!Object.hasOwn(signals, target) ||
        !(crossingTarget ? PEDESTRIAN_COLORS : VEHICLE_COLORS).has(color)) {
      throw new Error('Choisis une couleur valide pour ce feu.');
    }

    onSignalAttempt?.({ target, color, elapsed: clock / TICKS_PER_SECOND });
    const next = { ...signals, [target]: color };
    const openA = ['a1', 'a2'].find(lamp => next[lamp] !== 'red');
    const openB = ['b1', 'b2'].find(lamp => next[lamp] !== 'red');
    const openCrossing = crossings.find(lamp => next[lamp] === 'green');
    if (next.pedestrian === 'green' && next.pedestrian2 === 'green') {
      const blocker = target === 'pedestrian' ? 'pedestrian2' : 'pedestrian';
      throw conflictError('Conflit de feux : les deux traversées piétonnes ne peuvent pas être ouvertes ensemble.', target, blocker, next);
    }
    if (openCrossing && (openA || openB)) {
      const message = crossingTarget
        ? 'Conflit de feux : mets les quatre feux des voitures au rouge avant d’autoriser la traversée.'
        : 'Conflit de feux : mets le feu piéton au rouge avant d’ouvrir un axe.';
      const blocker = crossingTarget ? openA ?? openB : openCrossing;
      throw conflictError(message, target, blocker, next);
    }
    if (openA && openB) {
      const blocker = target.startsWith('a') ? openB : openA;
      const message = `Conflit de feux : mets les deux feux de l’axe ${blocker[0].toUpperCase()} au rouge avant d’ouvrir l’autre axe.`;
      throw conflictError(message, target, blocker, next);
    }
    signals = next;
  }

  function setCounter(value) {
    if (!Number.isSafeInteger(value)) throw new Error('Le compte à rebours doit utiliser des nombres entiers.');
    counter = value;
  }

  function evaluate(condition) {
    switch (condition?.type) {
      case 'requestPending': return requests.includes(condition.target ?? 'pedestrian');
      case 'firstRequest': return requests.length > 0 && requests[0] === condition.target;
      case 'counterEquals': return counter === condition.value;
      case 'signalIs': {
        const { target, color } = condition;
        if (!Object.hasOwn(signals, target)) return false;
        const actual = signals[target];
        return (signalReading?.({ target, actual, elapsed: clock / TICKS_PER_SECOND }) ?? actual) === color;
      }
      case 'and': return evaluate(condition.left) && evaluate(condition.right);
      case 'or': return evaluate(condition.left) || evaluate(condition.right);
      case 'not': return !evaluate(condition.condition);
      default: return false;
    }
  }

  const nextFrame = () => ({ at: clock + FRAME_TICKS });

  function* execute(body, script) {
    for (const statement of body) {
      script.blockId = statement.id ?? script.blockId;
      activeBlockId = script.blockId;

      switch (statement.type) {
        case 'setSignal':
          changeSignal(statement.target, statement.color);
          break;
        case 'setCounter':
          setCounter(statement.value);
          break;
        case 'changeCounter':
          setCounter(counter + statement.value);
          break;
        case 'clearRequest': {
          const index = requests.indexOf(statement.target ?? 'pedestrian');
          if (index !== -1) requests.splice(index, 1);
          break;
        }
        case 'wait': {
          const { seconds } = statement;
          if (!Number.isFinite(seconds) || seconds < 0) throw new Error('La durée d’attente doit être positive ou nulle.');
          yield seconds === 0 ? nextFrame() : { at: clock + Math.max(1, Math.round(seconds * TICKS_PER_SECOND)) };
          break;
        }
        case 'waitUntil':
          if (!evaluate(statement.condition)) yield { condition: statement.condition };
          break;
        case 'if':
          yield* execute((evaluate(statement.condition) ? statement.body : statement.elseBody) ?? [], script);
          break;
        case 'repeat': {
          const count = Number.isSafeInteger(statement.count) ? Math.max(statement.count, 0) : 0;
          for (let i = 0; i < count; i += 1) {
            const startedAt = clock;
            yield* execute(statement.body ?? [], script);
            if (i + 1 < count && startedAt === clock) yield nextFrame();
          }
          break;
        }
        case 'repeatUntil':
        case 'forever':
          while (statement.type === 'forever' || !evaluate(statement.condition)) {
            const startedAt = clock;
            yield* execute(statement.body ?? [], script);
            if (startedAt === clock &&
                (statement.type === 'forever' || !evaluate(statement.condition))) yield nextFrame();
          }
          break;
        default:
          throw new Error('Le programme contient un bloc que la simulation ne peut pas exécuter.');
      }

      // Immediate blocks count against the execution budget even when they
      // do not suspend the script.
      yield null;
    }
  }

  function isReady(script) {
    if (!script.sleep) return true;
    if ('at' in script.sleep) return script.sleep.at <= clock;
    return evaluate(script.sleep.condition);
  }

  function runScript(script) {
    script.sleep = null;
    for (let step = 0; step < BLOCKS_PER_TURN; step += 1) {
      const { done, value } = script.iterator.next();
      if (done) return false;
      if (value) {
        script.sleep = value;
        return true;
      }
    }
    script.sleep = nextFrame();
    return true;
  }

  function settle() {
    try {
      let script = scripts.find(isReady);
      while (script) {
        if (!runScript(script)) scripts.splice(scripts.indexOf(script), 1);
        script = scripts.find(isReady);
      }
      activeBlockId = scripts.find((candidate) => candidate.blockId === activeBlockId)?.blockId ??
        scripts.at(-1)?.blockId ?? null;
    } catch (error) {
      fail(error instanceof Error ? error.message : 'La simulation a été interrompue.', error?.cause);
    }
  }

  function schedule(event) {
    for (const handler of program) {
      if (handler.event !== event) continue;
      const script = { event, blockId: handler.id ?? null, sleep: null };
      script.iterator = execute(handler.body ?? [], script);
      scripts.push(script);
    }
  }

  function start(nextProgram) {
    restore();
    if (!Array.isArray(nextProgram) || nextProgram.some((handler) => !handler || typeof handler !== 'object')) {
      fail('Le programme est illisible.');
      return publish();
    }
    program = nextProgram;
    running = true;
    schedule('start');
    settle();
    return publish();
  }

  function stop() {
    running = false;
    scripts = [];
    activeBlockId = null;
    return publish();
  }

  function reset() {
    restore();
    return publish();
  }

  function pressCall(target = 'pedestrian') {
    if (!running || !crossings.includes(target)) return getState();
    const pending = requests.includes(target);
    if (dualCrossing ? pending || signals[target] === 'green' : scripts.some(script => script.event === 'call')) {
      return getState();
    }
    if (!pending) requests.push(target);
    if (!dualCrossing) schedule('call');
    settle();
    return publish();
  }

  function nextWake() {
    return scripts.reduce((soonest, script) => Math.min(soonest, script.sleep?.at ?? Infinity), Infinity);
  }

  function tick(deltaSeconds) {
    if (!running || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return getState();
    const ticks = deltaSeconds * TICKS_PER_SECOND + remainder;
    const rounded = Math.round(ticks);
    const target = clock + rounded;
    if (!Number.isSafeInteger(target)) return getState();
    remainder = ticks - rounded;
    let wake = nextWake();
    let wakeups = 0;
    while (running && wake <= target) {
      if (++wakeups > WAKEUPS_PER_TICK) {
        fail('La boucle exécute trop de tours. Ajoute une attente dans la boucle.');
        return publish();
      }
      clock = Math.max(clock, wake);
      settle();
      publish();
      wake = nextWake();
    }

    if (running) clock = target;
    return publish();
  }

  return { start, stop, reset, pressCall, tick, getState };
}
