import { forgetPose } from './render-pose.js';
import { footprintsOverlap, specFor } from './catalog.js';
import { supportHeight, tileAt } from './terrain.js';

const radians = Math.PI / 180;
const arc = (v) => Math.atan2(Math.sin(v), Math.cos(v));
const limit = (v, min, max) => Math.max(min, Math.min(max, v));
const approach = (v, goal, step) => v + limit(goal - v, -step, step);
const layouts = {
  arrows: ['left arrow', 'right arrow', 'up arrow', 'down arrow'],
  zqsd: ['q', 'd', 'z', 's'],
  wasd: ['a', 'd', 'w', 's'],
};
const paved = new Set(['asphalt', 'concrete', 'stripe', 'finish', 'boost', 'ice', 'wood', 'path']);
function pose({ x, y, z, yaw }) {
  return { x, y, z, yaw };
}
function car(actor) {
  return (actor.kart ??= {
    spawn: pose(actor),
    speed: 0,
    steer: 0,
    wheel: 0,
    charge: 1,
    turbo: 0,
    heading: actor.yaw * radians,
  });
}

function recover(game, actor) {
  const state = car(actor);
  const position = actor.race?.safe ?? state.spawn;
  Object.assign(actor, position, { velocity: { x: 0, y: 0, z: 0 } });
  game.api.constrain(actor);
  Object.assign(state, { speed: 0, steer: 0, heading: actor.yaw * radians, drifting: false, turbo: 0, braking: false });
  forgetPose(actor);
  if (actor.race) actor.race.previous = pose(actor);
  if (game.camera.target === actor.id && game.camera.mode === 'thirdPerson') game.camera.yaw = actor.yaw + 180;
}

function canTurn(game, actor, yaw) {
  if (!specFor(actor).box) return true;
  const turned = { ...actor, yaw };
  if (supportHeight(game.map, turned) > actor.y + 0.5) return false;
  const top = actor.y + specFor(actor).height * actor.scale;
  return !game.objects.some(
    (other) =>
      other !== actor &&
      other.visible &&
      other.solid &&
      other.y < top - 0.001 &&
      other.y + specFor(other).height * other.scale > actor.y + 0.001 &&
      footprintsOverlap(turned, other) &&
      !footprintsOverlap(actor, other),
  );
}

// The body turns before the velocity vector. Letting those headings diverge
// gives the rear axle a controlled slide without adding a second physics step.
function drive({ game, actor, frame }, config, throttle, steer, drift, boost) {
  const state = car(actor);
  if (state.tick === frame.tick) return;
  state.tick = frame.tick;
  const { dt } = frame;
  const surface = tileAt(game.map, actor.x, actor.z)?.material;
  const outside = surface && !paved.has(surface);
  const ice = surface === 'ice';
  const rough = surface === 'water' || surface === 'lava';
  const grounded = game.api.grounded(actor);
  const pad = grounded && surface === 'boost';
  if (pad && !state.pad) {
    state.turbo = Math.max(state.turbo, 0.78);
    state.charge = 1;
  }
  state.pad = pad;
  if (boost && state.charge >= 1 && grounded && !state.turbo) {
    state.charge = 0;
    state.turbo = 1.15;
  }
  state.turbo = Math.max(0, state.turbo - dt);
  const max = limit(config.speed, 0.1, 60);
  const ceiling = max * (rough ? 0.26 : outside ? 0.5 : state.turbo ? 1.52 : 1);
  state.drifting = grounded && Boolean(drift) && Math.abs(steer) > 0.05 && state.speed > max * 0.32;
  if (state.drifting) state.charge = Math.min(1, state.charge + dt * 0.57);
  state.braking = throttle * state.speed < 0;
  if (grounded) {
    const target = throttle > 0 ? ceiling * throttle : throttle < 0 ? Math.min(ceiling, max * 0.39) * throttle : 0;
    const acceleration = limit(config.acceleration, 0.1, 80);
    let rate = 1;
    if (state.braking) rate = 2.4;
    else if (outside && Math.abs(state.speed) > Math.abs(target)) rate = 1.4;
    else if (!throttle) rate = drift && !state.drifting ? 1.8 : 0.32;
    else if (state.turbo) rate = 2.1;
    else if (state.drifting) rate = 0.65;
    const goal = state.braking ? 0 : target;
    state.speed = approach(state.speed, goal, acceleration * rate * (ice ? 0.65 : 1) * dt);
  }
  state.steer += (steer - state.steer) * (1 - Math.exp(-13 * dt));
  if (Math.abs(state.steer) < 1e-5) state.steer = 0;
  const strength = limit(state.speed / Math.min(5, max * 0.45), -1, 1);
  const rotation = limit(config.steering, 0, 320) * strength * (state.drifting ? 1.28 : 1) * (grounded ? 1 : 0.15);
  const yaw = (actor.yaw - state.steer * rotation * dt) % 360;
  if (actor.yaw !== yaw && canTurn(game, actor, yaw)) {
    actor.yaw = yaw;
    game.api.constrain(actor);
  }
  const grip = !grounded ? 0 : ice ? 2.5 : state.drifting ? 3.75 : outside ? 8 : 13;
  const delta = arc(actor.yaw * radians - state.heading);
  state.heading = actor.yaw * radians - delta * Math.exp(-grip * dt);
  if (!state.speed) return;
  const { x, z } = actor;
  const distance = state.speed * dt;
  game.api.move(actor, Math.sin(state.heading) * distance, Math.cos(state.heading) * distance);
  const moved = Math.hypot(actor.x - x, actor.z - z);
  state.wheel += (Math.sign(distance) * moved) / (0.31 * actor.scale);
  if (moved < Math.abs(distance) * 0.98) {
    state.speed *= moved / Math.abs(distance);
    if (moved < 0.001) state.turbo = 0;
  }
}

function camera({ actor, game, frame }, { distance, height, pitch }) {
  const cam = game.camera;
  const current = cam.mode === 'thirdPerson' && cam.target === actor.id ? cam.yaw : null;
  const yaw = actor.yaw + 180;
  const speed = Math.abs(actor.kart?.speed ?? 0);
  const behind =
    current == null ? yaw : current + (arc((yaw - current) * radians) * (1 - Math.exp(-11 * frame.dt))) / radians;
  Object.assign(cam, {
    target: actor.id,
    mode: 'thirdPerson',
    yaw: behind % 360,
    distance: limit(distance, 1, 55) + Math.min(1.35, speed * 0.05),
    height: limit(height, 0, 15),
    pitch: limit(pitch, 2, 70),
  });
}

function start({ actor }, { laps }) {
  if (actor.player && actor.race) {
    for (const { target } of actor.race.gates) delete target.raceTarget;
  }
  actor.race = {
    total: limit(Math.floor(laps), 1, 99),
    completed: 0,
    next: 0,
    gates: [],
    crossings: 0,
    previous: pose(actor),
    safe: pose(actor),
    lastLap: 0,
    best: 0,
    elapsed: 0,
    finished: false,
  };
}

function check({ actor, game, frame }) {
  const race = actor.race;
  if (!race?.gates.length || race.finished) return;
  const { previous, gates, next } = race;
  const { target, width } = gates[next];
  race.previous = pose(actor);
  if (race.start == null) {
    if (Math.hypot(previous.x - actor.x, previous.z - actor.z) < 1e-6) return;
    race.start = race.lapStart = game.elapsed;
  }
  const now = game.elapsed + frame.dt;
  race.elapsed = now - race.start;
  // Intersect the swept path with the finite plane of the *next* gate.
  // This rejects reverse crossings, passing beside a gate, and skipped gates.
  const a = target.yaw * radians,
    s = Math.sin(a),
    c = Math.cos(a);
  const signed = (p) => (p.x - target.x) * s + (p.z - target.z) * c;
  const from = signed(previous),
    to = signed(actor);
  if (!(from < 0 && to >= 0)) return;
  const t = -from / (to - from);
  const x = previous.x + (actor.x - previous.x) * t - target.x;
  const z = previous.z + (actor.z - previous.z) * t - target.z;
  const y = previous.y + (actor.y - previous.y) * t - target.y;
  if (Math.abs(x * c - z * s) > width / 2 || y < -1 || y > 4.1 * target.scale) return;
  race.safe = pose(target);
  race.crossings++;
  race.next++;
  if (actor.player) {
    target.raceTarget = false;
    gates[race.next % gates.length].target.raceTarget = true;
  }
  if (race.next < gates.length) return;
  race.next = 0;
  race.completed++;
  const at = now - frame.dt * (1 - t);
  race.lastLap = at - race.lapStart;
  race.best = race.best ? Math.min(race.best, race.lastLap) : race.lastLap;
  race.lapStart = at;
  if (race.completed === race.total) {
    race.elapsed = at - race.start;
    race.finished = true;
    if (actor.player) for (const gate of gates) delete gate.target.raceTarget;
  }
}

const format = (seconds) => {
  const cs = Math.floor(seconds * 100 + 1e-6);
  return (
    Math.floor(cs / 6000) +
    ':' +
    String(Math.floor(cs / 100) % 60).padStart(2, '0') +
    '.' +
    String(cs % 100).padStart(2, '0')
  );
};
const lap = (r) => (r ? Math.min(r.completed + 1, r.total) : 0);

export const racingLabels = {
  driveKart:
    'conduire avec {keys}\nvitesse max {speed}\naccélération {acceleration}\nvirage {steering} °/s\ndéraper {drift}\nturbo {boost}',
  pilotKart:
    'piloter avec les axes\ngaz {throttle} virage {steer}\nvitesse max {speed}\naccélération {acceleration}\nvirage {steering} °/s\ndérapage {drift}\nturbo {boost}',
  kartCamera: 'caméra de poursuite\nrecul {distance} hauteur {height}\ninclinaison {pitch} °',
  resetKart: 'revenir au dernier portique',
  boostKart: 'activer le turbo {seconds} s',
  kartSpeed: 'vitesse en {unit}',
  kartState: '{output} du kart',
  startRace: 'préparer une course\nde {laps} tours',
  addGate: 'ajouter le portique\n{target} largeur {width}',
  checkRace: 'vérifier le passage',
  gatePassed: 'au passage d’un portique',
  lapComplete: 'quand je termine un tour',
  raceFinished: 'quand je finis la course',
  nextGate: 'prochain portique',
  raceTime: 'chronomètre {clock}',
  lap: 'tour actuel',
  lapStatus: 'tour actuel / total',
  raceClock: 'chrono formaté',
  raceState: '{output} de la course',
};

export function registerRacing({ action, pure, event, num, bool, text, obj, choice, key, keys, target }) {
  const tuning = { speed: num('Vitesse', 15), acceleration: num('Accélération', 11), steering: num('Virage', 96) };
  action(
    'driveKart',
    'Conduire',
    'Place ce bloc sous « à chaque image du joueur ». Utilise les flèches ou les touches choisies pour piloter le kart. Dérape dans les virages pour recharger le turbo.',
    {
      keys: { ...keys, default: 'zqsd' },
      ...tuning,
      drift: { ...key, label: 'Dérapage' },
      boost: { ...key, label: 'Turbo', default: 'shift' },
    },
    (ctx, p) => {
      const down = (i) => ctx.frame.keys.has(layouts[p.keys][i]) || ctx.frame.keys.has(layouts.arrows[i]);
      drive(ctx, p, down(2) - down(3), down(1) - down(0), ctx.frame.keys.has(p.drift), ctx.frame.pressed.has(p.boost));
    },
  );
  action(
    'pilotKart',
    'Piloter par axes',
    'Pour piloter un kart sans clavier, règle les gaz de −1 à 1. Pour le virage, choisis −1 pour tourner à gauche, 0 pour aller tout droit ou 1 pour tourner à droite.',
    {
      throttle: num('Gaz', 1),
      steer: num('Virage'),
      ...tuning,
      drift: bool('Dérapage'),
      boost: bool('Turbo'),
    },
    (ctx, p) => drive(ctx, p, limit(p.throttle, -1, 1), limit(p.steer, -1, 1), p.drift, p.boost),
  );
  action(
    'kartCamera',
    'Caméra de poursuite',
    'Accroche ce bloc juste sous « conduire ». À chaque image, la caméra se replace derrière le kart, même dans les virages.',
    { distance: num('Recul', 5.7), height: num('Hauteur', 1.55), pitch: num('Inclinaison', 17) },
    camera,
  );
  action(
    'resetKart',
    'Revenir sur la piste',
    'Replace le véhicule au dernier portique validé ou au départ.',
    {},
    ({ actor, game }) => recover(game, actor),
  );
  action(
    'boostKart',
    'Turbo',
    'Augmente la vitesse maximale pendant la durée choisie.',
    { seconds: num('Durée', 1) },
    ({ actor }, p) => {
      car(actor).turbo = limit(p.seconds, 0, 15);
    },
  );
  pure(
    'kartSpeed',
    'Vitesse du kart',
    'Donne la vitesse réelle du kart en km/h ou en m/s. Glisse ce bloc dans « afficher » pour voir la vitesse pendant la course.',
    {
      unit: choice('Unité', [
        ['kmh', 'km/h'],
        ['mps', 'm/s'],
      ]),
    },
    { value: num() },
    ({ actor }, p) => ({ value: Math.round(Math.abs(actor.kart?.speed ?? 0) * (p.unit === 'kmh' ? 3.6 : 1)) }),
  );
  pure(
    'kartState',
    'État du kart',
    'Mesure le turbo, le dérapage ou la marche arrière.',
    {},
    {
      charge: num('Charge (%)'),
      boost: bool('Turbo actif'),
      drifting: bool('Dérapage'),
      speed: num('Vitesse signée'),
      steer: num('Braquage'),
    },
    ({ actor }) => {
      const k = actor.kart;
      return {
        charge: Math.floor((k?.charge ?? 1) * 100),
        boost: k?.turbo > 0,
        drifting: k?.drifting,
        speed: k?.speed,
        steer: k?.steer,
      };
    },
  );
  action(
    'startRace',
    'Préparer la course',
    'Au départ, choisis le nombre de tours avant d’ajouter les portiques. Le chronomètre revient à zéro et démarre dès que le kart bouge.',
    { laps: num('Tours', 2) },
    start,
  );
  action(
    'addGate',
    'Ajouter un portique',
    'Après « préparer une course », ajoute les portiques dans l’ordre où le kart doit les traverser. Le dernier marque la fin du tour.',
    { target, width: num('Largeur', 8) },
    ({ actor }, p) => {
      const race = actor.race;
      if (race && p.target && p.target !== actor && race.gates.length < 256) {
        race.gates.push({ target: p.target, width: limit(p.width, 0.1, 100) });
        if (actor.player) p.target.raceTarget = race.gates[race.next].target === p.target;
      }
    },
  );
  action(
    'checkRace',
    'Valider le passage',
    'Place ce bloc après « conduire » pour vérifier le passage à chaque image. Seul le prochain portique franchi dans le bon sens compte.',
    {},
    check,
  );
  for (const [type, label, description, read] of [
    ['gatePassed', 'Portique franchi', 'Cette pile démarre à chaque portique franchi dans le bon sens et dans l’ordre prévu.', (race) => race.crossings],
    ['lapComplete', 'Tour terminé', 'Cette pile démarre quand le kart franchit le dernier portique du tour. Elle se déclenche aussi au dernier tour.', (race) => race.completed],
    ['raceFinished', 'Course terminée', 'Cette pile démarre une seule fois, à la fin du dernier tour. Ajoute un bloc de victoire pour terminer la partie.', (race) => Number(race.finished)],
  ]) {
    event(type, label, description, {}, ({ actor, state }) => {
      const race = actor.race;
      if (!race) return false;
      const n = read(race),
        changed = n > (state.race === race ? state.count : 0);
      state.race = race;
      state.count = n;
      return changed;
    });
  }
  pure(
    'nextGate',
    'Prochain portique',
    'Désigne le prochain portique à franchir. Une fois la course terminée, il ne reste plus de cible.',
    {},
    { value: obj() },
    ({ actor }) => ({ value: actor.race?.finished ? null : actor.race?.gates[actor.race.next]?.target }),
  );
  pure(
    'raceTime',
    'Temps de course',
    'Choisis dans le menu ce que tu veux mesurer en secondes, par exemple la durée du dernier tour ou le meilleur temps.',
    {
      clock: choice('Temps', [
        ['elapsed', 'course'],
        ['lastLap', 'dernier tour'],
        ['best', 'meilleur tour'],
      ]),
    },
    { value: num() },
    ({ actor }, p) => ({ value: actor.race?.[p.clock] }),
  );
  pure('lap', 'Tour actuel', 'Le premier tour porte le numéro 1.', {}, { value: num() }, ({ actor }) => ({
    value: lap(actor.race),
  }));
  pure(
    'lapStatus',
    'Compteur de tours',
    'Glisse ce bloc dans « afficher » pour indiquer le tour en cours et le nombre total de tours. Par exemple, « 2 / 3 » signifie que le deuxième tour a commencé.',
    {},
    { value: text() },
    ({ actor }) => ({ value: lap(actor.race) + ' / ' + (actor.race?.total ?? 0) }),
  );
  pure(
    'raceClock',
    'Chronomètre',
    'Affiche les minutes, les secondes et les centièmes.',
    {},
    { value: text() },
    ({ actor }) => ({ value: format(actor.race?.elapsed ?? 0) }),
  );
  pure(
    'raceState',
    'Progression',
    'Lit le nombre de tours, les passages et la prochaine étape.',
    {},
    {
      finished: bool('Fin'),
      total: num('Tours'),
      next: num('Étape'),
      count: num('Portiques'),
      completed: num('Tours finis'),
    },
    ({ actor }) => {
      const r = actor.race;
      return {
        finished: r?.finished,
        total: r?.total,
        next: r?.gates.length && !r.finished ? r.next + 1 : 0,
        count: r?.gates.length,
        completed: r?.completed,
      };
    },
  );
}
