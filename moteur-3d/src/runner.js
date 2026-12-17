import { footprintExtents, footprintsOverlap, specFor } from './catalog.js';
import { mapBounds } from './terrain.js';

export const runnerLabels = {
  raceSpeed: 'courir sur {mode}\nvitesse {speed} maxi {limit}\naccélération {rate}',
  raceLanes: 'changer de voie avec ← →\n{count} voies espacées de {width}\ntransition en {seconds} s',
  raceJump: 'sauter de {height} avec ↑ ou espace',
  raceSlide: 'glisser {seconds} s avec ↓',
  raceScroll: 'faire défiler les objets\n{kind} sur {span} m',
  raceRows: 'rangées tous les {spacing} m\nau sol {barrier}\nen l’air {drone}\nbonus {prize}',
  raceHit: 'quand je heurte\n{barrier} ou {drone}',
  raceDistance: 'distance parcourue',
  raceVelocity: 'vitesse de course',
  raceLane: 'numéro de voie',
  raceSliding: 'en glissade ?',
};

function runner(actor) {
  return (actor.runner ??= { distance: 0, speed: 0, stride: 0, slide: 0, lane: 2, count: 3, width: 3, center: 0 });
}
const laneX = (r, lane) => r.center + (lane - (r.count + 1) / 2) * r.width;

// Rows are authored with ordinary scene objects. Keep the grouping, heights,
// colours and pickup pattern, reusing the same objects as each row passes.
function readRows(game, actor, p) {
  const hazards = game.objects.filter((o) => o !== actor && (o.kind === p.barrier || o.kind === p.drone));
  hazards.sort((a, b) => b.z - a.z);
  const rows = [];
  for (const object of hazards) {
    if (!rows.length || rows.at(-1).z - object.z > 0.25) rows.push({ z: object.z, hazards: [], prizes: [] });
    rows.at(-1).hazards.push(object);
  }
  for (const object of game.objects) {
    if (object === actor || object.kind !== p.prize || hazards.includes(object)) continue;
    const row = rows.find((row) => row.z <= object.z + 1.05) ?? rows.at(-1);
    if (row) row.prizes.push({ object, offset: object.z - row.z });
  }
  return rows;
}

function reshuffle(row, r, state) {
  const choices = [];
  for (let i = 1; i <= r.count; i++) {
    if (Math.abs(i - state.safe) <= 1 && (i !== state.safe || r.count === 1)) choices.push(i);
  }
  const route = choices[Math.floor(Math.random() * choices.length)] ?? 1;
  state.safe = route;
  const lanes = [];
  for (let i = 1; i <= r.count; i++) if (i !== route || r.count === 1) lanes.push(i);
  const hazards = Math.random() < 0.5 ? row.hazards : [...row.hazards].reverse();
  for (const object of hazards) {
    const [lane] = lanes.splice(Math.floor(Math.random() * lanes.length), 1);
    object.visible = lane !== undefined;
    if (object.visible) object.x = laneX(r, lane);
  }
  for (const { object } of row.prizes) {
    object.visible = true;
    object.x = laneX(r, route);
  }
}

// Scratch starts parallel hats in insertion order. If a scenery stack
// runs before its controller, consume the previous step exactly once.
function moving(r, frame, state) {
  if (!r.stride || state.tick === r.tick || r.tick < frame.tick - 1) return false;
  state.tick = r.tick;
  return true;
}

function advanceRows({ game, actor, state, frame }, p) {
  const r = runner(actor);
  if (!moving(r, frame, state)) return;
  if (!state.rows) {
    state.rows = readRows(game, actor, p);
    const last = state.rows.at(-1)?.prizes[0]?.object;
    state.safe = last ? Math.round((last.x - r.center) / r.width + (r.count + 1) / 2) : r.lane;
  }
  const rows = state.rows;
  if (!rows.length) return;
  const depth = mapBounds(game.map).z;
  const past = Math.min(depth - 0.5, actor.z + 2.5);
  const spacing = Math.max(0.5, Math.min(p.spacing, (depth + past - 0.5) / rows.length));
  let far = rows.at(-1).z + r.stride;
  for (const row of rows) row.z += r.stride;
  // A bounded pass also handles several rows crossing on the same tick.
  for (let i = 0; i < rows.length && rows[0].z > past; i++) {
    const row = rows.shift();
    far = Math.max(-depth + 0.5, far - spacing);
    row.z = far;
    reshuffle(row, r, state);
    rows.push(row);
  }
  for (const row of rows) {
    for (const object of row.hazards) {
      object.z = row.z;
      if (object.z > actor.z + 1.05) object.visible = false;
      game.api.constrain(object);
    }
    for (const { object, offset } of row.prizes) {
      object.z = row.z + offset;
      if (object.z > actor.z + 1.05) object.visible = false;
      game.api.constrain(object);
    }
  }
}

function hit({ game, actor, state }, p) {
  const r = runner(actor);
  // The helmet drops late as the runner bends the knees and leans back.
  const ratio = actor.kind === 'robot' ? 1 - 0.345 * r.slide ** 2 : 1 - 0.414 * r.slide ** 2.5;
  const top = actor.y + specFor(actor).height * actor.scale * ratio;
  const touching =
    actor.visible &&
    game.objects.some(
      (o) =>
        o !== actor &&
        o.visible &&
        (o.kind === p.barrier || o.kind === p.drone) &&
        top > o.y &&
        actor.y < o.y + specFor(o).height * o.scale &&
        footprintsOverlap(actor, o),
    );
  const entered = touching && !state.touching;
  state.touching = touching;
  return entered;
}

export function registerRunner({ action, pure, event, num, choice, bool, kind, clamp }) {
  const hazards = { barrier: { ...kind, default: 'hurdle' }, drone: { ...kind, default: 'scanner' } };
  action(
    'raceSpeed',
    'Course automatique',
    'Sous « à chaque image du joueur », choisis « la carte » pour avancer. Pour une piste infinie, le joueur reste sur place et tu ajoutes les blocs de défilement.',
    {
      mode: choice('Mode', [
        ['world', 'la carte'],
        ['track', 'une piste infinie'],
      ]),
      speed: num('Vitesse', 6),
      limit: num('Maximum', 12),
      rate: num('Accélération', 0.15),
    },
    ({ game, actor, frame }, p) => {
      const r = runner(actor);
      if (r.tick === frame.tick) return;
      r.tick = frame.tick;
      r.speed = clamp(p.speed + p.rate * (r.time ?? 0), 0, clamp(p.limit, 0, 40));
      r.time = (r.time ?? 0) + frame.dt;
      actor.yaw = 180;
      const dz = r.speed * frame.dt;
      if (p.mode === 'world') {
        const z = actor.z;
        game.api.move(actor, 0, -dz);
        r.stride = Math.max(0, z - actor.z);
        r.speed = r.stride / frame.dt;
      } else {
        r.stride = dz;
        actor.runnerStride = dz;
      }
      actor.moving = actor.sprinting = r.stride > 0;
      r.distance += r.stride;
    },
  );
  action(
    'raceLanes',
    'Changer de voie',
    'Place ce bloc sous « à chaque image du joueur ». Appuie une fois sur ← ou → pour changer de voie. Tu peux aussi utiliser Q ou D.',
    {
      count: num('Voies', 3),
      width: num('Écart', 3),
      seconds: num('Durée', 0.24),
    },
    ({ game, actor, frame }, p) => {
      const r = runner(actor);
      if (r.laneTick === frame.tick) return;
      const count = clamp(Math.round(p.count), 1, 12),
        width = clamp(p.width, 0.25, 20);
      if (r.laneTick === undefined || r.count !== count || r.width !== width) {
        r.count = count;
        r.width = width;
        r.lane = Math.ceil(r.count / 2);
        r.center = actor.x - (r.lane - (r.count + 1) / 2) * width;
      }
      r.laneTick = frame.tick;
      const left = frame.pressed.has('left arrow') || frame.pressed.has('q') || frame.pressed.has('a');
      const right = frame.pressed.has('right arrow') || frame.pressed.has('d');
      r.lane = clamp(r.lane + Number(right) - Number(left), 1, r.count);
      const step = (r.width * frame.dt) / clamp(p.seconds, frame.dt, 5);
      const dx = clamp(laneX(r, r.lane) - actor.x, -step, step);
      if (Math.abs(dx) > 1e-8) game.api.move(actor, dx, 0);
    },
  );
  action(
    'raceJump',
    'Saut de course',
    'Place ce bloc sous « à chaque image du joueur ». Appuie sur ↑, Z ou Espace pour sauter. Relâche la touche avant de sauter à nouveau.',
    { height: num('Hauteur', 1.8) },
    ({ game, actor, frame }, p) => {
      if (frame.pressed.has('up arrow') || frame.pressed.has('space') || frame.pressed.has('z') || frame.pressed.has('w')) {
        const r = runner(actor);
        if (game.api.jump(actor, p.height)) r.slide = r.remaining = 0;
      }
    },
  );
  action(
    'raceSlide',
    'Glissade',
    'Sous « à chaque image du joueur », ce bloc permet de glisser avec ↓ ou S. Glisse sous les drones et saute par-dessus les barrières.',
    { seconds: num('Durée', 0.75) },
    ({ game, actor, frame }, p) => {
      const r = runner(actor);
      if (r.slideTick === frame.tick) return;
      r.slideTick = frame.tick;
      if ((frame.pressed.has('down arrow') || frame.pressed.has('s')) && game.api.grounded(actor))
        r.remaining = clamp(p.seconds, 0, 10);
      if (!game.api.grounded(actor)) r.remaining = 0;
      r.remaining = Math.max(0, (r.remaining ?? 0) - frame.dt);
      r.slide = clamp(r.slide + ((r.remaining > 0 ? 1 : -1) * frame.dt) / 0.1, 0, 1);
    },
  );
  action(
    'raceScroll',
    'Défilement du décor',
    'Place ce bloc après la course sur piste infinie. Le décor défile vers le joueur. Les objets passés derrière lui réapparaissent au loin.',
    {
      kind: { ...kind, default: 'skyRail' },
      span: num('Longueur', 72),
    },
    ({ actor, frame, game, state }, p) => {
      const r = runner(actor);
      if (!moving(r, frame, state)) return;
      const depth = mapBounds(game.map).z;
      for (const o of game.objects) {
        if (o.kind !== p.kind || o === actor) continue;
        const span = Math.min(Math.max(1, p.span), 2 * (depth - footprintExtents(o).z));
        if (span <= 0) continue;
        o.z += r.stride;
        if (o.z >= span / 2) o.z -= span * Math.floor(o.z / span + 0.5);
        game.api.constrain(o);
      }
    },
  );
  action(
    'raceRows',
    'Rangées infinies',
    'Place les obstacles sur une même ligne et les bonus avant cette ligne. À chaque image, fais-les défiler. À partir de deux voies, une voie reste libre.',
    {
      ...hazards,
      prize: { ...kind, default: 'coin' },
      spacing: num('Écart', 12),
    },
    advanceRows,
  );
  event(
    'raceHit',
    'Choc de course',
    'Cette pile démarre à chaque choc avec un obstacle du type choisi. Décoche « Solide » pour que les obstacles mobiles puissent atteindre le joueur.',
    hazards,
    hit,
  );
  for (const [id, title, info, output, read] of [
    ['raceDistance', 'Distance parcourue', 'Distance parcourue depuis le départ, en mètres.', num(), (r) => r.distance],
    ['raceVelocity', 'Vitesse de course', 'Vitesse automatique en mètres par seconde.', num(), (r) => r.speed],
    ['raceLane', 'Numéro de voie', 'Donne le numéro de la voie que le joueur rejoint. La voie la plus à gauche porte le numéro 1.', num(), (r) => r.lane],
    ['raceSliding', 'En glissade', 'Vrai quand le personnage est baissé.', bool(), (r) => r.slide >= 0.5],
  ])
    pure(id, title, info, {}, { value: output }, ({ actor }) => ({ value: read(runner(actor)) }));
}
