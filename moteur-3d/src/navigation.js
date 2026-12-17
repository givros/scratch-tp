import { specFor, footprintsOverlap, footprintExtents } from './catalog.js';
import { mapBounds, supportHeight, surfaceHeight } from './terrain.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const playerOf = ({ objects }, actor) => objects.find((o) => o.player && o !== actor && o.visible);
const heading = (a, b) => (Math.atan2(b.x - a.x, b.z - a.z) * 180) / Math.PI;
const eye = (o) => ({ x: o.x, y: o.y + specFor(o).height * o.scale * 0.68, z: o.z });

// Use the ray test shared with the physics blocks, including rotated GLBs.
// Also stop the line of sight where it crosses a raised piece of terrain.
export function sees(game, actor, other, range, angle, raycast) {
  if (!other || distance(actor, other) > range) return false;
  const from = eye(actor),
    to = eye(other);
  const x = to.x - from.x,
    y = to.y - from.y,
    z = to.z - from.z;
  const length = Math.hypot(x, y, z);
  if (
    length > range ||
    (angle < 360 &&
      Math.cos(((heading(actor, other) - actor.yaw) * Math.PI) / 180) < Math.cos((Math.max(0, angle) * Math.PI) / 360))
  )
    return false;
  if (raycast(game, actor, from, { x, y, z }, length, true, other).hit) return false;
  if (game.map)
    for (let d = 0.15; d < length; d += 0.15) {
      const t = d / length;
      if (surfaceHeight(game.map, from.x + x * t, from.z + z * t) > from.y + y * t) return false;
    }
  return true;
}

function insert(heap, node) {
  let i = heap.length;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heap[p].f <= node.f) break;
    heap[i] = heap[p];
    i = p;
  }
  heap[i] = node;
}
function take(heap) {
  const best = heap[0],
    last = heap.pop();
  if (heap.length) {
    let i = 0;
    while (2 * i + 1 < heap.length) {
      let child = 2 * i + 1;
      if (heap[child + 1]?.f < heap[child].f) child++;
      if (last.f <= heap[child].f) break;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = last;
  }
  return best;
}
const directions = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];

// A* on a half-unit grid centred at the actual starting position. A footprint
// (not a point) must clear every obstacle. Final motion still uses game.api.move.
export function planRoute(game, actor, target) {
  const { map } = game,
    bounds = mapBounds(map);
  const obstacles = game.objects.filter((o) => o !== actor && o !== target && o.solid && o.visible);
  const sample = { ...actor };
  const radius = footprintExtents(sample);
  const height = specFor(actor).height * actor.scale;
  function free(x, z) {
    if (Math.abs(x) > bounds.x - radius.x || Math.abs(z) > bounds.z - radius.z) return;
    sample.x = x;
    sample.z = z;
    const floor = supportHeight(map, sample);
    if (
      obstacles.some(
        (o) => o.y < floor + height && o.y + specFor(o).height * o.scale > floor && footprintsOverlap(sample, o, 0.015),
      )
    )
      return;
    return floor;
  }
  function line(a, b) {
    const count = Math.ceil(distance(a, b) / 0.19);
    let floor = a.y;
    for (let i = 1; i <= count; i++) {
      const y = free(a.x + ((b.x - a.x) * i) / count, a.z + ((b.z - a.z) * i) / count);
      if (y === undefined || y > floor + 0.501) return false;
      floor = y;
    }
    return true;
  }
  const end = { x: target.x, z: target.z };
  if (line(actor, end)) return [end];
  const cells = new Map(),
    heap = [];
  function cell(i, j) {
    const key = i + 512 * j;
    if (!cells.has(key)) {
      const x = actor.x + i * 0.5,
        z = actor.z + j * 0.5,
        y = free(x, z);
      cells.set(key, y == null ? null : { x, y, z, i, j, g: Infinity });
    }
    return cells.get(key);
  }
  let best = { i: 0, j: 0, x: actor.x, y: actor.y, z: actor.z, g: 0, f: 0 };
  insert(heap, best);
  let budget = 12000;
  while (heap.length && budget-- > 0) {
    const here = take(heap);
    if (here.closed) continue;
    here.closed = true;
    const gap = distance(here, end);
    if (gap < distance(best, end)) best = here;
    if (gap <= 0.72 && line(here, end)) {
      best = { ...end, parent: here };
      break;
    }
    for (const [di, dj] of directions) {
      const n = cell(here.i + di, here.j + dj);
      if (!n || n.closed || n.y > here.y + 0.501) continue;
      if (di && dj && (!cell(here.i + di, here.j) || !cell(here.i, here.j + dj))) continue;
      const g = here.g + (di && dj ? Math.SQRT1_2 : 0.5);
      if (g >= n.g) continue;
      // Replace the node rather than mutate the priority of a queued element.
      const next = { ...n, parent: here, g, f: g + distance(n, end) * 1.03 };
      if (n.parent) n.closed = true;
      cells.set(n.i + 512 * n.j, next);
      insert(heap, next);
    }
  }
  const path = [];
  while (best.parent) {
    path.push(best);
    best = best.parent;
  }
  path.reverse();
  const result = [];
  let at = actor;
  for (let i = 0; i < path.length; i++) {
    while (i + 1 < path.length && line(at, path[i + 1])) i++;
    at = path[i];
    result.push({ x: at.x, z: at.z });
  }
  return result;
}

function follow({ game, actor, state, frame }, target, speed) {
  if (!target || !target.visible || target === actor || speed <= 0 || distance(actor, target) < 0.035) return;
  if (target.solid && game.api.touching(actor, target)) return;
  const time = game.elapsed;
  if (
    !state.path ||
    state.goal !== target ||
    time >= state.until ||
    (time >= state.refresh && (distance(state.destination, target) > 0.4 || state.stuck > 4))
  ) {
    state.path = planRoute(game, actor, target);
    state.destination = { x: target.x, z: target.z };
    state.goal = target;
    state.refresh = time + 0.22;
    state.until = time + 1.1;
    state.stuck = 0;
  }
  if (!state.path.length) return;
  const p = state.path[0],
    gap = distance(actor, p);
  if (gap < 0.035) {
    state.path.shift();
    return;
  }
  const t = Math.min(1, (Math.min(speed, 30) * frame.dt) / gap);
  const { x, z } = actor;
  actor.yaw = heading(actor, p);
  game.api.move(actor, (p.x - x) * t, (p.z - z) * t);
  state.stuck = distance(actor, { x, z }) < 0.0001 ? (state.stuck ?? 0) + 1 : 0;
  if (distance(actor, p) < 0.035) state.path.shift();
}

export const aiLabels = {
  seesPlayer: 'joueur en vue à {range} unités\nsur un angle de {angle} ° ?',
  playerNear: 'joueur à moins de {range} unités ?',
  playerDistance: 'distance au joueur',
  chasePlayer: 'poursuivre le joueur à {speed}\nen évitant les obstacles',
  pathTo: 'aller vers {target} à {speed}\nen évitant les obstacles',
  patrol: 'patrouiller de {a} à {b}\nà la vitesse {speed}',
};
export function registerAI({ pure, action, num, bool, obj, raycast }) {
  const range = num('Portée', 8),
    speed = num('Vitesse', 3);
  pure(
    'seesPlayer',
    'Voir le joueur',
    'Ce bloc vérifie si le joueur est dans le champ de vision de cet objet. Avec un angle de 360°, l’objet voit dans toutes les directions. Un mur ou une colline peut cacher le joueur.',
    { range, angle: num('Angle', 120) },
    { value: bool() },
    ({ game, actor }, { range, angle }) => ({ value: sees(game, actor, playerOf(game, actor), range, angle, raycast) }),
  );
  pure(
    'playerNear',
    'Détecter le joueur',
    'Vérifie si le joueur est à moins de la distance choisie, même derrière un mur. Utilise « joueur en vue » si un mur doit le cacher.',
    { range },
    { value: bool() },
    ({ game, actor }, { range }) => {
      const p = playerOf(game, actor);
      return { value: !!p && distance(p, actor) < range };
    },
  );
  pure(
    'playerDistance',
    'Distance au joueur',
    'Mesure la distance au sol entre cet objet et le joueur. Si le joueur est caché ou absent de la scène, la valeur est −1.',
    {},
    { value: num() },
    ({ game, actor }) => {
      const p = playerOf(game, actor);
      return { value: p ? distance(p, actor) : -1 };
    },
  );
  action(
    'chasePlayer',
    'Poursuivre le joueur',
    'Sélectionne un adversaire et place ce bloc sous « à chaque image ». L’adversaire poursuivra le joueur en contournant les obstacles.',
    { speed },
    (ctx, p) => follow(ctx, playerOf(ctx.game, ctx.actor), p.speed),
  );
  action(
    'pathTo',
    'Chercher un chemin',
    'Place ce bloc sous « à chaque image ». Choisis un autre objet comme destination. Le premier objet s’en approche en contournant les obstacles.',
    { target: obj('Destination'), speed },
    (ctx, p) => follow(ctx, p.target, p.speed),
  );
  action(
    'patrol',
    'Patrouiller entre deux objets',
    'Dans le programme du gardien, place ce bloc sous « à chaque image ». Choisis deux objets comme points de départ et d’arrivée. Le gardien fera des allers-retours entre eux.',
    { a: obj('Départ'), b: obj('Arrivée'), speed },
    (ctx, p) => {
      const { state, actor, game } = ctx;
      const target = state.back ? p.b : p.a;
      if (!target || target === actor) return;
      if (distance(actor, target) < 0.12 || game.api.touching(actor, target)) state.back = !state.back;
      follow(ctx, state.back ? p.b : p.a, p.speed);
    },
  );
}
