import { constrain as clampBounds, KINDS, specFor, footprintsOverlap as overlaps } from './catalog.js';
import { mapBounds, supportHeight, tileAt } from './terrain.js';
import { createGraphEngine, startsScript } from './graph-runtime.js';
import { rememberPose } from './render-pose.js';

const HZ = 60;
const GRAVITY = 19.6;
const MAX_STEP = 0.5;
const DEG = Math.PI / 180;
const EPS = 0.001;
const BLOCK_BUDGET = 128;
// A debugger stop inside a conditional is not a Scratch wait. It consumes
// neither simulated time nor one of the script's execution slots.
const INSPECT = Symbol('inspect');
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const numeric = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const enabled = (block) => block && block.enabled !== false && !block.disabledReasons?.length;
const input = (block, name) => block.inputs?.[name]?.block ?? block.inputs?.[name]?.shadow;
const top = (object) => object.y + specFor(object).height * object.scale;
const controls = {
  arrows: ['left arrow', 'right arrow', 'up arrow', 'down arrow'],
  zqsd: ['q', 'd', 'z', 's'],
  wasd: ['a', 'd', 'w', 's'],
};

// Scratch compares numeric text as numbers and other strings without case.
function compare(a, b) {
  const number = (value) => (typeof value === 'string' && !value.trim() ? NaN : Number(value));
  const left = number(a),
    right = number(b);
  if (Number.isFinite(left) && Number.isFinite(right)) return left - right;
  const text = (value) => String(value?.id ?? value).toLowerCase();
  const x = text(a),
    y = text(b);
  return x === y ? 0 : x < y ? -1 : 1;
}

export function createRuntime(objects, graphEngine, map = null) {
  const bounds = mapBounds(map);
  const game = {
    objects: structuredClone(objects),
    map,
    score: 0,
    elapsed: 0,
    outcome: null,
    step,
    get interpolation() {
      return game.outcome || game.stepper?.paused ? 1 : remainder;
    },
    get renderTime() {
      return Math.max(0, (tick - 1 + game.interpolation) / HZ);
    },
    activeStacks(id) {
      return scripts
        .filter((script) => script.actor.id === id && (script.iterator || script.lastRun > tick - 12))
        .map((script) => script.index);
    },
    camera: { mode: 'free', target: null, yaw: null, pitch: null, zoom: null },
    light: { intensity: 1, color: '#fff1df', sky: '#61bafa' },
    message: '',
    timeScale: 1,
    variables: new Map(),
    api: { spawn, despawn, move, drive, playerMove, touching, grounded, jump, setGravity, constrain },
  };
  const player = game.objects.find((actor) => actor.player === true);
  let pendingDrive, pendingJump, playerControlled;
  const jumping = new Set();
  const scripts = [];
  const definitions = new WeakMap();
  let tick = 0,
    frame;
  let remainder = 0;
  let keys = new Set();
  const pressed = new Set();
  let cameraYaw = 0;
  let cloneSerial = 0,
    clones = 0,
    removals = false;
  for (const actor of game.objects) register(actor);
  function register(actor) {
    constrain(actor);
    actor.pitch ??= 0;
    actor.roll ??= 0;
    actor.gravity ??= Boolean(KINDS[actor.kind].dynamic);
    actor.velocity = { x: 0, y: 0, z: 0, ...actor.velocity };
    actor.moving = false;
    for (const [index, hat] of (actor.script?.blocks?.blocks ?? []).entries()) {
      if (!enabled(hat)) continue;
      if (hat.type === 'procedures_definition') {
        if (!definitions.has(actor)) definitions.set(actor, new Map());
        definitions.get(actor).set(hat.extraState.name, hat);
      }
      if (startsScript(hat)) {
        scripts.push({ actor, hat, index, iterator: null, wake: 0, lastRun: -Infinity });
      }
    }
  }
  for (const actor of game.objects) actor.airborne = !grounded(actor);
  const tickGraphs = (graphEngine ?? createGraphEngine)(game);
  const studio = tickGraphs?.scratch;

  // Only copy scene properties. Each clone gets independent runtime state
  // and shares the immutable Scratch program with its source.
  function spawn(owner, source, point) {
    if (!source || source.deleted || clones >= 100) return;
    const clone = {
      id: 'clone:' + ++cloneSerial,
      birthTick: tick + 1,
      visible: true,
      x: point.x,
      y: point.y,
      z: point.z,
      graph: { nodes: [], links: [] },
      stats: new Map(source.stats),
    };
    for (const key of [
      'kind',
      'name',
      'color',
      'scale',
      'yaw',
      'pitch',
      'roll',
      'solid',
      'gravity',
      'script',
      'assetId',
      'size',
      'clips',
      'facing',
      'team',
    ])
      if (key in source) clone[key] = source[key];
    clones++;
    register(clone);
    game.objects.push(clone);
    clone.airborne = !grounded(clone);
    tickGraphs?.addObject?.(clone);
    owner.lastClone = clone.id;
  }
  function despawn(actor) {
    if (actor.birthTick == null || actor.deleted) return;
    actor.deleted = true;
    actor.visible = false;
    jumping.delete(actor);
    tickGraphs?.removeObject?.(actor);
    removals = true;
  }
  function cleanup() {
    for (let i = scripts.length - 1; i >= 0; i--) if (scripts[i].actor.deleted) scripts.splice(i, 1);
    for (let i = game.objects.length - 1; i >= 0; i--)
      if (game.objects[i].deleted) {
        game.objects.splice(i, 1);
        clones--;
      }
    removals = false;
  }

  function constrain(actor) {
    clampBounds(actor, bounds);
    actor.y = Math.max(actor.y, supportHeight(map, actor));
    return actor;
  }

  function touching(actor, other, kind = other.kind) {
    return (
      actor !== other &&
      actor.visible &&
      other.visible &&
      other.kind === kind &&
      top(actor) + EPS >= other.y &&
      top(other) + EPS >= actor.y &&
      overlaps(actor, other, EPS)
    );
  }

  function grounded(actor) {
    return (
      actor.velocity.y <= 0 &&
      (actor.y <= supportHeight(map, actor) + EPS ||
        game.objects.some(
          (other) =>
            other !== actor &&
            other.visible &&
            other.solid &&
            Math.abs(actor.y - top(other)) <= EPS &&
            overlaps(actor, other),
        ))
    );
  }

  function setGravity(actor, enabled) {
    actor.gravity = Boolean(enabled);
    jumping.delete(actor);
  }

  function jump(actor, height) {
    if (!grounded(actor) || !(height > 0)) return false;
    // Static objects can also perform a jump without permanently becoming dynamic.
    if (!actor.gravity) jumping.add(actor);
    actor.velocity.y = Math.sqrt(2 * GRAVITY * Math.min(height, 20));
    if (actor === player) actor.jumpDuration = (2 * actor.velocity.y) / GRAVITY;
    return true;
  }

  function advanceVertical(actor) {
    const acceleration = actor.gravity || jumping.has(actor) ? GRAVITY : 0;
    const speed = actor.velocity.y;
    let floor = supportHeight(map, actor);
    if (!acceleration && !speed) {
      actor.y = Math.max(actor.y, floor);
      return;
    }
    let ceiling = 20;
    for (const other of game.objects) {
      if (other === actor || !other.solid || !other.visible || !overlaps(actor, other)) continue;
      if (top(other) <= actor.y + EPS) floor = Math.max(floor, top(other));
      if (other.y >= top(actor) - EPS) ceiling = Math.min(ceiling, actor.y + other.y - top(actor));
    }
    const next = actor.y + (speed - acceleration / (2 * HZ)) / HZ;
    actor.y = clamp(next, floor, ceiling);
    if (next <= floor) jumping.delete(actor);
    actor.velocity.y = next <= floor || next >= ceiling ? 0 : speed - acceleration / HZ;
  }

  function advancePhysics() {
    for (const actor of game.objects) {
      const { velocity } = actor;
      if (!velocity.x && !velocity.z) continue;
      const dx = velocity.x / HZ;
      const dz = velocity.z / HZ;
      const { x, z } = actor;
      move(actor, dx, dz);
      // Only cancel the component normal to the blocking face.
      if (Math.abs(actor.x - x - dx) > 1e-9) velocity.x = 0;
      if (Math.abs(actor.z - z - dz) > 1e-9) velocity.z = 0;
    }
    for (const actor of game.objects) advanceVertical(actor);
    for (const actor of game.objects) actor.airborne = !grounded(actor);
  }

  function move(actor, dx, dz) {
    const origin = { x: actor.x, z: actor.z };
    actor.x += dx;
    actor.z += dz;
    // Clip only the horizontal destination. Sampling its height before
    // sweeping the path would let a long move teleport onto high cliffs.
    clampBounds(actor, bounds);
    const delta = { x: actor.x - origin.x, z: actor.z - origin.z };
    actor.x = origin.x;
    actor.z = origin.z;
    const height = specFor(actor).height * actor.scale;
    const blockedBy = (other, y) => y < top(other) - EPS && y + height > other.y + EPS && overlaps(actor, other);
    const obstacles = game.objects.filter(
      (other) => other !== actor && other.solid && other.visible && !blockedBy(other, actor.y),
    );
    function destinationHeight(maximum) {
      const y = Math.max(actor.y, supportHeight(map, actor));
      if (y > maximum || obstacles.some((other) => blockedBy(other, y))) return null;
      return y;
    }
    // Subdivide long moves to stop at thin obstacles. Resolve each axis
    // separately so diagonal motion slides along a wall instead of sticking.
    const { halfX, halfZ } = specFor(actor);
    const stride = clamp(Math.min(halfX, halfZ) * actor.scale, 0.02, 0.5);
    const count = Math.ceil(Math.max(Math.abs(delta.x), Math.abs(delta.z)) / stride);
    for (let i = 0; i < count; i++) {
      for (const axis of ['x', 'z']) {
        if (!delta[axis]) continue;
        const start = actor[axis];
        const wasGrounded = map && grounded(actor);
        const onSlope = wasGrounded && tileAt(map, actor.x, actor.z)?.corners;
        const maximum = actor.y + (wasGrounded ? MAX_STEP : 0) + EPS;
        actor[axis] = origin[axis] + delta[axis] * ((i + 1) / count);
        const y = destinationHeight(maximum);
        if (y !== null) {
          actor.y = y;
          if (wasGrounded && (onSlope || tileAt(map, actor.x, actor.z)?.corners)) {
            const floor = supportHeight(map, actor);
            if (y > floor && y - floor <= MAX_STEP && !obstacles.some((other) => blockedBy(other, floor)))
              actor.y = floor;
          }
          continue;
        }
        let free = start;
        let freeY = actor.y;
        let blocked = actor[axis];
        while (Math.abs(free - blocked) > EPS / 2) {
          actor[axis] = (free + blocked) / 2;
          const next = destinationHeight(maximum);
          if (next === null) blocked = actor[axis];
          else {
            free = actor[axis];
            freeY = next;
          }
        }
        actor[axis] = free;
        actor.y = freeY;
        delta[axis] = 0;
      }
    }
    actor.moving ||= Math.hypot(actor.x - origin.x, actor.z - origin.z) > EPS;
  }

  function drive(actor, mode, speed) {
    // The dedicated controller takes priority even when an older Scratch
    // script requested movement earlier in this same simulation step.
    if (player) {
      if (actor === player) pendingDrive ??= { mode, speed };
      return;
    }
    legacyDrive(actor, mode, speed);
  }

  function legacyDrive(actor, mode, speed) {
    const [left, right, forward, back] = controls[mode] ?? controls.arrows;
    const x = keys.has(right) - keys.has(left);
    const z = keys.has(back) - keys.has(forward);
    if ((!x && !z) || !speed) return;
    const angle = cameraYaw + Math.atan2(x, z);
    actor.yaw = (angle / DEG + (speed < 0 ? 180 : 0)) % 360;
    if (specFor(actor).box) constrain(actor);
    move(actor, (Math.sin(angle) * speed) / HZ, (Math.cos(angle) * speed) / HZ);
  }

  function playerMove(actor, input) {
    if (actor !== player || playerControlled) return;
    playerControlled = true;
    const layout = controls[input.keys];
    const down = (i) => keys.has(layout[i]) || keys.has(controls.arrows[i]);
    const x = down(1) - down(0),
      z = down(3) - down(2);
    if (!x && !z) return;
    const sprint = keys.has(input.sprint);
    const stride = Math.max(0, sprint ? input.run : input.walk) / HZ;
    if (!stride) return;
    const angle = cameraYaw + Math.atan2(x, z);
    const x0 = actor.x,
      z0 = actor.z;
    move(actor, Math.sin(angle) * stride, Math.cos(angle) * stride);
    const dx = actor.x - x0,
      dz = actor.z - z0;
    if (Math.hypot(dx, dz) < 1e-6) return;
    actor.sprinting = sprint;

    // Turn along actual travel, including sliding beside walls, by the
    // shortest arc. A long imported box must not rotate through a wall.
    const oldYaw = actor.yaw;
    const difference = Math.atan2(dx, dz) - oldYaw * DEG;
    const arc = Math.atan2(Math.sin(difference), Math.cos(difference)) / DEG;
    actor.yaw = (oldYaw + arc * (1 - Math.exp(-22 / HZ))) % 360;
    if (!specFor(actor).box) return;
    const rotated = clampBounds({ ...actor }, bounds);
    if (
      supportHeight(map, rotated) > actor.y + EPS ||
      game.objects.some(
        (o) =>
          o !== actor &&
          o.visible &&
          o.solid &&
          o.y < top(actor) - EPS &&
          top(o) > actor.y + EPS &&
          overlaps(rotated, o),
      )
    ) {
      actor.yaw = oldYaw;
    } else {
      actor.x = rotated.x;
      actor.z = rotated.z;
    }
  }

  // Clones share their source script but run it against their own state.
  function watching(actor) {
    const target = game.stepper?.target;
    return target && (target === actor || (actor.birthTick != null && target.script === actor.script));
  }
  function read(actor, block, scope) {
    const value = evaluate(actor, block, scope);
    if (block && watching(actor)) game.stepper.read(block, value);
    return value;
  }
  function evaluate(actor, block, scope) {
    if (!enabled(block)) return 0;
    const fields = block.fields ?? {};
    const value = (name) => read(actor, input(block, name), scope);
    const num = (name) => numeric(value(name));
    switch (block.type) {
      case 'argument_reporter_string_number':
        return scope?.get(fields.VALUE) ?? 0;
      case 'argument_reporter_boolean':
        return Boolean(scope?.get(fields.VALUE));
      case 'math_number':
      case 'math_positive_number':
      case 'math_integer':
      case 'math_whole_number':
      case 'math_angle':
        return numeric(fields.NUM);
      case 'text':
        return String(fields.TEXT ?? '');
      case 'studio_objectMenu':
        return studio?.resolve(actor, fields.value ?? 'self') ?? null;
      case 'studio_soundMenu':
        return fields.value;
      case 'studio_clipMenu':
        return numeric(fields.value);
      case 'studio_booleanMenu':
        return fields.value === 'true' || fields.value === true;
      case 'sensing_keypressed': {
        const key = input(block, 'KEY_OPTION')?.fields?.KEY_OPTION;
        return key === 'any' ? keys.size > 0 : keys.has(key);
      }
      case 'operator_equals':
        return compare(value('OPERAND1'), value('OPERAND2')) === 0;
      case 'operator_gt':
        return compare(value('OPERAND1'), value('OPERAND2')) > 0;
      case 'operator_lt':
        return compare(value('OPERAND1'), value('OPERAND2')) < 0;
      case 'operator_add':
        return num('NUM1') + num('NUM2');
      case 'operator_subtract':
        return num('NUM1') - num('NUM2');
      case 'operator_multiply':
        return num('NUM1') * num('NUM2');
      case 'operator_divide':
        return numeric(num('NUM1') / num('NUM2'));
      case 'operator_and':
        return value('OPERAND1') && value('OPERAND2');
      case 'operator_or':
        return value('OPERAND1') || value('OPERAND2');
      case 'operator_not':
        return !value('OPERAND');
      case 'game_score':
        return game.score;
      case 'game_axis':
        return Number(actor[fields.AXIS].toFixed(9));
      case 'game_ground':
        return grounded(actor);
      case 'game_touch':
        return game.objects.some((other) => touching(actor, other, fields.KIND));
      case 'game_left':
        return game.objects.filter((other) => other.visible && other.kind === fields.KIND).length;
      default:
        return studio?.invoke(frame, actor, block, 'pure', scope ? (o, b) => read(o, b, scope) : read);
    }
  }

  // A score event can end the game before this frame's next HUD refresh.
  // Track the actual display objects so a replacement or a one-off snapshot stays untouched.
  const liveScores = new WeakSet();
  function* execute(actor, first, trigger, scope, depth = 0) {
    // Each suspended generator keeps its own parameters, including across waits,
    // simultaneous calls from other stacks and recursive calls.
    const localRead = scope ? (o, b) => read(o, b, scope) : read;
    for (let block = first; block && !game.outcome && !game.nextLevel && !actor.deleted; block = block.next?.block) {
      if (!enabled(block)) continue;
      const fields = block.fields ?? {};
      const num = (name) => numeric(localRead(actor, input(block, name)));
      const condition = () => localRead(actor, input(block, 'CONDITION'));
      const body = input(block, 'SUBSTACK');
      switch (block.type) {
        case 'procedures_call': {
          const definition = definitions.get(actor)?.get(block.extraState.name);
          if (!definition || depth >= 32) {
            game.graphWarning = !definition
              ? 'Le bloc « ' + block.extraState.name + ' » n’est pas défini sur cet objet.'
              : 'Trop d’appels imbriqués. Vérifie la condition d’arrêt de « ' + block.extraState.name + ' ».';
            break;
          }
          const args = new Map();
          for (const { id, name, kind } of definition.extraState.args) {
            const argument = input(block, id);
            const value = argument ? localRead(actor, argument) : kind === 's' ? '' : 0;
            args.set(name, kind === 'b' ? Boolean(value) : value);
          }
          if (watching(actor)) game.stepper.hit(actor, block);
          yield 0;
          if (watching(actor)) {
            game.stepper.hit(actor, definition);
            yield INSPECT;
          }
          yield* execute(actor, definition.next?.block, trigger, args, depth + 1);
          continue;
        }
        case 'control_wait': {
          const delay = Math.max(1, Math.round(num('DURATION') * HZ));
          if (watching(actor)) game.stepper.hit(actor, block, { delay: delay / HZ });
          yield delay;
          break;
        }
        case 'control_wait_until':
        case 'control_if':
        case 'control_if_else': {
          const wait = block.type === 'control_wait_until';
          for (;;) {
            const truth = Boolean(condition());
            if (watching(actor)) {
              game.stepper.hit(actor, block, { truth });
              yield INSPECT;
            }
            if (!wait) {
              yield* execute(actor, truth ? body : input(block, 'SUBSTACK2'), trigger, scope, depth);
              break;
            }
            if (truth) break;
            yield 1;
          }
          break;
        }
        case 'control_repeat':
        case 'control_forever':
        case 'control_repeat_until': {
          const until = block.type === 'control_repeat_until';
          const count = block.type === 'control_repeat' ? Math.round(num('TIMES')) : Infinity;
          if (count <= 0 && watching(actor)) {
            game.stepper.hit(actor, block, { iteration: 0, count });
            yield INSPECT;
          }
          for (let i = 0; i < count; i++) {
            const finished = until && Boolean(condition());
            if (watching(actor)) {
              game.stepper.hit(actor, block, until ? { truth: finished } : { iteration: i + 1, count });
              yield INSPECT;
            }
            if (finished) break;
            const start = tick;
            yield* execute(actor, body, trigger, scope, depth);
            if (start === tick && i + 1 < count) yield 1;
          }
          break;
        }
        case 'game_drive':
          drive(actor, fields.KEYS, num('SPEED'));
          break;
        case 'game_jump': {
          const fromKey = ['event_whenkeypressed', 'studio_key', 'studio_playerJump'].includes(trigger);
          if (!fromKey || !player) jump(actor, num('HEIGHT'));
          else if (actor === player) pendingJump ??= num('HEIGHT');
          break;
        }
        case 'game_move': {
          const distance = num('STEPS');
          move(actor, Math.sin(actor.yaw * DEG) * distance, Math.cos(actor.yaw * DEG) * distance);
          break;
        }
        case 'game_turn':
          actor.yaw = (actor.yaw + num('ANGLE')) % 360;
          constrain(actor);
          break;
        case 'game_face':
          actor.yaw = num('ANGLE') % 360;
          constrain(actor);
          break;
        case 'game_change': {
          const amount = num('VALUE');
          if (fields.AXIS === 'x') move(actor, amount, 0);
          if (fields.AXIS === 'z') move(actor, 0, amount);
          if (fields.AXIS === 'y') {
            actor.y = clamp(actor.y + amount, supportHeight(map, actor), 20);
            actor.velocity.y = 0;
          }
          break;
        }
        case 'game_goto':
          Object.assign(actor, { x: num('X'), y: num('Y'), z: num('Z') });
          actor.velocity.y = 0;
          constrain(actor);
          break;
        case 'game_setsize':
          actor.scale = clamp(num('SIZE') / 100, 0.1, 4);
          constrain(actor);
          break;
        case 'looks_show':
          actor.visible = true;
          break;
        case 'looks_hide':
          actor.visible = false;
          break;
        case 'game_scoreadd':
          game.score = numeric(game.score + num('VALUE'));
          break;
        case 'game_scoreset':
          game.score = num('VALUE');
          break;
        case 'game_collect':
          for (const other of game.objects) {
            if (touching(actor, other, fields.KIND)) {
              other.visible = false;
              game.score++;
            }
          }
          break;
        case 'game_end':
          game.outcome = fields.RESULT;
          break;
        default:
          studio?.invoke(frame, actor, block, 'action', localRead);
          if (
            block.type === 'studio_displayValue' &&
            (trigger === 'studio_tick' || trigger === 'studio_playerTick') &&
            input(block, 'value')?.type === 'game_score'
          ) {
            const display = game.hud?.[fields.slot];
            if (display) liveScores.add(display);
          }
      }
      if (watching(actor) && !block.type.startsWith('control_')) game.stepper.hit(actor, block);
      if (game.outcome || game.nextLevel) return;
      yield 0;
    }
  }

  function* runHat(actor, hat, count) {
    for (let i = 0; i < count && !game.outcome; i++) {
      if (watching(actor)) {
        game.stepper.hit(actor, hat);
        yield INSPECT;
      }
      yield* execute(actor, hat.next?.block, hat.type);
    }
  }

  function run(script, resumeAt) {
    const { hat, actor } = script;
    if (actor.deleted || actor.birthTick > tick) return;
    if (resumeAt == null) {
      const key = hat.fields?.KEY_OPTION;
      let triggered;
      if (hat.type === 'event_whenflagclicked') triggered = tick === 0;
      else if (hat.type === 'event_whenkeypressed') triggered = key === 'any' ? pressed.size > 0 : pressed.has(key);
      else triggered = studio?.invoke(frame, actor, hat, 'event', read);
      if (!script.iterator && triggered) script.iterator = runHat(actor, hat, triggered);
      if (!script.iterator || tick < script.wake) return;
      script.lastRun = tick;
    }
    for (let i = resumeAt ?? 0; i < BLOCK_BUDGET; i++) {
      const result = script.iterator.next();
      if (result.value === INSPECT) return i;
      if (result.done) script.iterator = null;
      if (result.value) script.wake = tick + result.value;
      if (game.outcome || game.nextLevel) return;
      if (game.stepper?.paused) return result.value || actor.deleted ? BLOCK_BUDGET : i + 1;
      if (result.done || result.value || actor.deleted) return;
    }
  }

  // A paused frame retains the exact script and remaining budget. Resume
  // without dispatching events twice, sampling inputs again or advancing
  // the clock, other actors, collisions or animation ahead of that script.
  let suspended, queuedClick;
  const queuedKeys = new Set();
  function finishFrame(startX, startZ, pointer, from = 0, resumeAt) {
    // Moving the mouse from a target to the debugger's Next button must not
    // change what a later reporter in that same click handler will read.
    const livePointer = game.pointer;
    if (pointer) game.pointer = pointer;
    for (let i = from; i < scripts.length; i++) {
      const next = run(scripts[i], i === from ? resumeAt : undefined);
      if (next != null) {
        suspended = { startX, startZ, pointer, from: i, resumeAt: next };
        if (pointer) game.pointer = livePointer;
        return;
      }
      if (game.outcome || game.nextLevel) break;
    }
    if (!game.outcome && !game.nextLevel) tickGraphs?.(frame);
    if (removals) cleanup();
    if (pointer) game.pointer = livePointer;
    else if (game.pointer) game.pointer.pressed = false;
    pressed.clear();
    if (!game.outcome) {
      if (pendingJump) jump(player, pendingJump);
      if (pendingDrive && !playerControlled) legacyDrive(player, pendingDrive.mode, pendingDrive.speed);
      advancePhysics();
      const distance = player ? player.runnerStride || Math.hypot(player.x - startX, player.z - startZ) : 0;
      if (player && !player.airborne) player.jumpDuration = 0;
      tickGraphs?.afterPhysics?.(1 / HZ, player, distance);
    }
    if (game.outcome && game.hud) {
      for (const display of Object.values(game.hud)) {
        if (liveScores.has(display)) display.value = game.score;
      }
    }
    game.elapsed = ++tick / HZ;
  }

  function step(seconds, held = new Set(), yaw = 0) {
    if (game.outcome || !Number.isFinite(seconds) || seconds <= 0) return;
    if (game.stepper?.paused) {
      // A brief press while inspecting a block belongs to the next tick.
      for (const key of held) queuedKeys.add(key);
      if (game.pointer?.pressed) {
        queuedClick = { ...game.pointer };
        game.pointer.pressed = false;
      }
      return;
    }
    if (suspended) {
      const { startX, startZ, pointer, from, resumeAt } = suspended;
      suspended = undefined;
      finishFrame(startX, startZ, pointer, from, resumeAt);
      if (suspended || game.outcome) return;
    }
    if (queuedKeys.size) {
      held = new Set([...queuedKeys, ...held]);
      queuedKeys.clear();
    }
    // Keep catch-up bounded when a browser tab has been suspended.
    let remaining = Math.min(seconds, 1) * HZ;
    cameraYaw = yaw;
    // A quick key tap can begin and end between two simulation ticks.
    for (const key of held) if (!keys.has(key)) pressed.add(key);
    keys = new Set(held);
    while (remaining > 0 && !game.outcome && !game.nextLevel) {
      // Re-read the clock rate each tick in case a graph changed it mid-frame.
      const rate = clamp(numeric(game.timeScale), 0, 16);
      if (!rate) break;
      if (remainder + remaining * rate < 1 - 1e-9) {
        remainder += remaining * rate;
        break;
      }
      remaining -= (1 - remainder) / rate;
      remainder = 0;
      const startX = player?.x,
        startZ = player?.z;
      if (player) {
        player.sprinting = false;
        player.runnerStride = 0;
        pendingDrive = null;
        pendingJump = null;
        playerControlled = false;
      }
      for (const actor of game.objects) {
        actor.moving = false;
        rememberPose(actor, game.camera);
      }
      frame = { keys, pressed, cameraYaw, dt: 1 / HZ, tick };
      tickGraphs?.beginFrame?.(frame);
      let pointer = queuedClick;
      queuedClick = undefined;
      if (game.stepper && game.pointer) {
        pointer ??= { ...game.pointer };
        game.pointer.pressed = false;
      }
      finishFrame(startX, startZ, pointer);
      if (suspended) return;
    }
  }

  return game;
}
