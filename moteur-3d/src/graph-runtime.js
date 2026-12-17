import { NODES, BEHAVIORS } from './nodes.js';

const record = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const exact = (x, ...keys) => record(x) && Object.keys(x).every((key) => keys.includes(key));
const id = (x) => typeof x === 'string' && x.length > 0 && x.length <= 128;
const coordinate = (x) => Number.isFinite(x) && Math.abs(x) <= 10000;
const color = (x) => typeof x === 'string' && /^#[a-f0-9]{6}$/i.test(x);

function validLiteral(port, x) {
  switch (port?.type) {
    case 'vector':
      return exact(x, 'x', 'y', 'z') && [x.x, x.y, x.z].every(Number.isFinite);
    case 'number':
      return Number.isFinite(x);
    case 'color':
      return color(x);
    case 'boolean':
      return typeof x === 'boolean';
    case 'text':
      return typeof x === 'string' && x.length <= 256;
    case 'choice':
      return port.options.some(([option]) => option === x);
    case 'object':
      return id(x);
    default:
      return false;
  }
}

export function validateGraph(graph) {
  if (
    !exact(graph, 'nodes', 'links') ||
    !Array.isArray(graph.nodes) ||
    !Array.isArray(graph.links) ||
    graph.nodes.length > 300 ||
    graph.links.length > 1800
  )
    throw new TypeError('Graphe invalide ou trop grand.');
  const nodes = new Map(),
    connected = new Map();
  for (const n of graph.nodes) {
    if (
      !exact(n, 'id', 'type', 'x', 'y', 'values') ||
      !id(n.id) ||
      nodes.has(n.id) ||
      typeof n.type !== 'string' ||
      !NODES[n.type] ||
      !coordinate(n.x) ||
      !coordinate(n.y) ||
      ('values' in n && !record(n.values))
    )
      throw new TypeError('Bloc de graphe invalide.');
    for (const [key, x] of Object.entries(n.values ?? {})) {
      if (!validLiteral(NODES[n.type].inputs[key], x)) throw new TypeError('Valeur de bloc invalide.');
    }
    nodes.set(n.id, NODES[n.type]);
    connected.set(n.id, new Set());
  }
  for (const link of graph.links) {
    if (!exact(link, 'from', 'out', 'to', 'in') || !id(link.in) || !id(link.out) || link.to === link.from)
      throw new TypeError('Liaison de graphe invalide.');
    const input = nodes.get(link.to)?.inputs[link.in],
      output = nodes.get(link.from)?.outputs[link.out];
    if (!input?.type || input.type !== output?.type || input.type === 'choice')
      throw new TypeError('Prises incompatibles.');
    const exec = input.type === 'exec';
    const used = connected.get(exec ? link.from : link.to);
    const key = (exec ? 'out:' : 'in:') + (exec ? link.out : link.in);
    if (used.has(key)) throw new TypeError('Cette prise est déjà reliée.');
    used.add(key);
  }
  return graph;
}

// Keep numbers finite across arbitrary user-authored combinations and copy
// vectors so no arithmetic node can mutate a live transform by reference.
const finite = (n) => (Number.isFinite(n) ? Math.min(1e9, Math.max(-1e9, n)) : 0);
function normalize(type, x) {
  switch (type) {
    case 'vector':
      return { x: finite(x?.x), y: finite(x?.y), z: finite(x?.z) };
    case 'number':
      return finite(x);
    case 'boolean':
      return Boolean(x);
    case 'color':
      return color(x) ? x : '#000000';
    case 'text':
      return String(x ?? '').slice(0, 256);
    case 'object':
      return x ?? null;
    default:
      return x;
  }
}

// Scratch extension blocks call the same operations as older project files.
// Scratch owns sequencing, loops, waits and branching; the only supported
// terminal operations are victory and defeat.
const studioBlocks = new Map();
for (const [type, def] of Object.entries(NODES)) {
  const { mode, run } = BEHAVIORS[type];
  if (mode === 'flow' && type !== 'win' && type !== 'lose') continue;
  studioBlocks.set('studio_' + type, {
    mode: mode === 'flow' ? 'action' : mode,
    run,
    inputs: Object.entries(def.inputs).filter(([, port]) => port.type !== 'exec'),
    outputs: def.outputs,
    first: Object.keys(def.outputs)[0],
  });
}

export const isStudioHat = (block) => studioBlocks.get(block.type)?.mode === 'event';
export const startsScript = (block) =>
  block.type === 'event_whenflagclicked' || block.type === 'event_whenkeypressed' || isStudioHat(block);

function scratchDispatcher(game, objects, broadcast) {
  const states = new WeakMap();
  function resolve(actor, value) {
    if (value === 'self') return actor;
    if (typeof value === 'string') return objects.get(value) ?? null;
    return value && objects.get(value.id) === value ? value : null;
  }
  function invoke(frame, actor, block, mode, read) {
    const op = studioBlocks.get(block.type);
    if (op?.mode !== mode) return 0;
    const params = {};
    for (const [key, port] of op.inputs) {
      let value;
      if (port.type === 'choice') {
        const selected = block.fields?.[key];
        value = port.options.some(([option]) => option === selected) ? selected : port.default;
      } else {
        const connection = block.inputs?.[key];
        const child = connection?.block ?? connection?.shadow;
        value = child ? read(actor, child) : port.type === 'boolean' ? false : port.default;
      }
      if (port.type === 'object') value = resolve(actor, value);
      if (port.type === 'number') value = Number(value);
      params[key] = normalize(port.type, value);
    }
    // Two objects can share identical scripts but their contact and edge
    // detectors must remain independent.
    if (!states.has(actor)) states.set(actor, new WeakMap());
    const local = states.get(actor);
    if (!local.has(block)) local.set(block, {});
    const result = op.run({ game, actor, frame, state: local.get(block), broadcast }, params);
    if (mode === 'event') return Array.isArray(result) ? result.length : Number(Boolean(result));
    if (mode === 'pure') {
      const key = Object.hasOwn(op.outputs, block.fields?.output) ? block.fields.output : op.first;
      return normalize(op.outputs[key].type, result?.[key]);
    }
  }
  return { invoke, resolve };
}

// Compile links once. Value outputs from actions persist until the next call.
// Pure calculations are re-evaluated for each execution step, including after
// a wait, and shared branches evaluate only once per step.
function compile(game, actor, objects, broadcast) {
  const { nodes, links } = validateGraph(actor.graph);
  const trace = new Map(),
    events = [],
    jobs = new Map(),
    blocks = new Map();
  game.traces.set(actor.id, trace);
  for (const node of nodes) {
    const def = NODES[node.type];
    const { run, mode } = BEHAVIORS[node.type];
    const inputs = new Map();
    for (const [key, port] of Object.entries(def.inputs)) {
      if (port.type === 'exec') continue;
      let value = node.values?.[key] ?? port.default;
      if (port.type === 'object') value = value === 'self' ? actor : objects.get(value);
      inputs.set(key, { value: normalize(port.type, value), type: port.type });
    }
    const block = {
      id: node.id,
      run,
      mode,
      inputs,
      outputs: Object.entries(def.outputs),
      next: new Map(),
      values: {},
      state: {},
    };
    blocks.set(node.id, block);
    if (mode === 'event') events.push(block);
  }
  for (const link of links) {
    const from = blocks.get(link.from),
      to = blocks.get(link.to);
    if (link.in === 'in') from.next.set(link.out, to);
    else Object.assign(to.inputs.get(link.in), { source: from, key: link.out });
  }

  const context = { game, actor, broadcast };
  let budget,
    generation = 0;
  const blocked = Symbol('blocked');
  function evaluate(block) {
    if (block.generation === generation) {
      if (block.reading) throw blocked;
      return;
    }
    if (--budget < 0) throw blocked;
    block.generation = generation;
    block.reading = true;
    const params = {};
    for (const [key, pin] of block.inputs) {
      if (pin.source?.mode === 'pure') evaluate(pin.source);
      params[key] = pin.source ? normalize(pin.type, pin.source.values[pin.key]) : pin.value;
    }
    block.reading = false;
    context.state = block.state;
    context.schedule = (seconds) => {
      if (!jobs.has(block)) jobs.set(block, context.frame.tick + Math.max(1, Math.round(seconds / context.frame.dt)));
    };
    const output = block.run(context, params);
    if (block.mode === 'event') {
      if (!output) return;
      // Multiple objects can enter or leave a trigger in the same step.
      for (const payload of Array.isArray(output) ? output : [output]) {
        if (game.outcome) break;
        store(block, payload);
        execute(block.next.get('out'));
      }
    } else store(block, output);
  }

  function store(block, output) {
    trace.set(block.id, game.elapsed);
    for (const [key, port] of block.outputs) {
      block.values[key] =
        port.type === 'exec'
          ? block.mode === 'event' || block.mode === 'action' || Boolean(output?.[key])
          : normalize(port.type, output?.[key]);
    }
  }

  // A delay schedules at most one continuation per block. Synchronous cycles
  // are interrupted rather than spinning the browser's main thread.
  const path = new Set();
  function execute(block) {
    if (!block || game.outcome) return;
    if (path.has(block)) throw blocked;
    generation++;
    evaluate(block);
    if (block.mode === 'event') return;
    path.add(block);
    for (const [key, pin] of block.outputs) {
      if (pin.type === 'exec' && block.values[key]) execute(block.next.get(key));
    }
    path.delete(block);
  }

  function trigger(block) {
    if (budget <= 0) return;
    try {
      execute(block);
    } catch (error) {
      path.clear();
      if (error !== blocked) throw error;
      game.graphWarning = 'Boucle ou calcul trop long dans le programme de ' + actor.name + '.';
    }
  }

  return (frame) => {
    context.frame = frame;
    budget = 2048;
    for (const [block, wake] of jobs) {
      if (wake > frame.tick) continue;
      jobs.delete(block);
      trigger(block.next.get('out'));
    }
    for (const event of events) trigger(event);
  };
}

// Advance imported clips on the same clock as physics. A model can be
// invisible or outside the view without slowing its graph or losing events.
function advanceClip(actor, dt, completed) {
  const clip = actor.animation;
  if (!clip?.playing) return;
  const duration = actor.clips[clip.index - 1].duration;
  clip.time += dt * clip.speed;
  if (clip.time < duration - 1e-9) return;
  if (clip.loop) {
    clip.time = clip.time < duration ? 0 : clip.time % duration;
    return;
  }
  clip.time = duration;
  clip.playing = false;
  clip.ended = true;
  completed.set(actor, clip.index);
}

// Walking and running are synchronized to actual horizontal travel. The
// reference speeds correspond to the supplied character at scale one.
const gaitSpeed = { walk: 2.2, run: 5 };
function locomotion(actor, mapping, distance, dt) {
  const previous = actor.locomotion;
  const speed = distance < 1e-6 ? 0 : distance / dt;
  const state = actor.airborne ? 'jump' : !speed ? 'idle' : actor.sprinting ? 'run' : 'walk';
  const gait = Boolean(gaitSpeed[state]);
  const wasMoving = Boolean(gaitSpeed[previous?.state]);
  const available = (name) => {
    const index = mapping[name];
    return Number.isInteger(index) && actor.clips?.[index - 1]?.duration > 0;
  };
  let source = state;
  if (gait && !available(source)) source = state === 'walk' ? 'run' : 'walk';
  if (state === 'run' && mapping.walk === mapping.run) source = 'walk';
  const index = available(source) ? mapping[source] : 0;
  const duration = actor.clips?.[index - 1]?.duration;
  const phase = gait && wasMoving ? previous.phase : 0;
  const changed = previous?.state !== state || actor.animation?.index !== index;
  const time = previous?.state === state ? previous.time + dt : dt;
  actor.locomotion = {
    state,
    speed,
    time,
    distance: (previous?.distance ?? 0) + (gait ? distance : 0),
    phase: gait
      ? (phase + distance / ((state === 'walk' ? 1.32 : 2.4) * actor.scale)) % 1
      : state === 'jump'
        ? Math.min(1, time / (actor.jumpDuration || 0.86))
        : 0,
  };
  if (changed) {
    actor.animation = {
      index,
      time: index ? phase * duration : 0,
      speed: 1,
      loop: index > 0 && state !== 'jump',
      playing: index > 0,
      ended: false,
    };
  }
  if (gait && index) actor.animation.speed = speed / (gaitSpeed[source] * actor.scale);
  if (state === 'jump' && index && actor.jumpDuration) actor.animation.speed = duration / actor.jumpDuration;
}

export function createGraphEngine(game) {
  game.traces = new Map();
  const objects = new Map(game.objects.map((o) => [o.id, o]));
  const animated = game.objects.filter((o) => o.clips?.length);
  const completed = new Map();
  let signals = new Set(),
    previous = new Set();
  const broadcast = (name) => signals.add(name);
  game.broadcast = broadcast;
  const graphs = game.objects.filter((o) => o.graph?.nodes?.length).map((o) => compile(game, o, objects, broadcast));
  let mapping, preparedFrame;
  function runGraphs(frame) {
    // Older callers run the evaluator directly without an earlier Scratch pass.
    if (frame !== preparedFrame) runGraphs.beginFrame(frame);
    preparedFrame = undefined;
    for (const run of graphs) {
      if (game.outcome) break;
      run(frame);
    }
    completed.clear();
    mapping = frame.locomotion;
  }
  runGraphs.addObject = (actor) => {
    objects.set(actor.id, actor);
    if (actor.clips?.length) animated.push(actor);
  };
  runGraphs.removeObject = (actor) => {
    objects.delete(actor.id);
    const index = animated.indexOf(actor);
    if (index >= 0) animated.splice(index, 1);
    completed.delete(actor);
  };
  runGraphs.scratch = scratchDispatcher(game, objects, broadcast);
  runGraphs.beginFrame = (frame) => {
    // All stacks and legacy programs observe the same input edges, signals
    // from the previous tick and clip completions, regardless of actor order.
    preparedFrame = frame;
    frame.released = new Set([...previous].filter((key) => !frame.keys.has(key)));
    previous = new Set(frame.keys);
    frame.signals = signals;
    frame.completed = completed;
    signals = new Set();
  };
  // Sample once after movement, all event handlers and collision resolution.
  // This includes takeoff and landing even when the jump event runs last.
  runGraphs.afterPhysics = (dt, player, distance) => {
    if (mapping && player) locomotion(player, mapping, distance, dt);
    for (const actor of animated) advanceClip(actor, dt, completed);
    if (mapping && player?.animation?.index) {
      const { time, index } = player.animation;
      player.locomotion.phase = time / player.clips[index - 1].duration;
    }
  };
  return runGraphs;
}
