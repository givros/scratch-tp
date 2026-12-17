import { registerLevels } from './levels.js';
import { registerAI } from './navigation.js';
import { registerScreens } from './screens.js';
import { registerAtmosphere, registerEffects } from './atmosphere.js';
import { registerLists } from './lists.js';
import { registerSounds } from './sounds.js';
import { registerPaint } from './paint.js';
import { registerRunner } from './runner.js';
import { registerRacing } from './racing.js';
import { registerTools, registerInstances } from './play-tools.js';
import { Euler, Quaternion, Vector3 } from 'three';
import { KINDS, specFor } from './catalog.js';
import { MATERIALS, mapBounds, supportHeight, surfaceHeight, tileAt } from './terrain.js';

// Each node's editor pins and evaluator are declared together. Angles exposed
// to the player use degrees. The 3D world has Y up and local forward along +Z.
export const NODES = Object.create(null);
export const BEHAVIORS = Object.create(null);
const DEG = Math.PI / 180;
const zero = { x: 0, y: 0, z: 0 };
const ahead = { ...zero, z: 1 };
const up = { ...zero, y: 1 };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * clamp(t, 0, 1);
const len = ({ x, y, z }) => Math.hypot(x, y, z);
const v = (xyz) => new Vector3().copy(xyz);
const distance = (a, b) => v(a).distanceTo(b);
const orient = ({ x, y, z }) => new Quaternion().setFromEuler(new Euler(x * DEG, y * DEG, z * DEG, 'YXZ'));
const rotation = (o) => ({ x: o.pitch, y: o.yaw, z: o.roll });
const local = (o, vec) => v(vec).applyQuaternion(orient(rotation(o)));
const center = (o) => v(o).addScaledVector(up, (specFor(o).height * o.scale) / 2);
const horizontal = (x, z) => new Vector3(x, 0, z);
const near = (a, b) => Math.abs(a - b) < 1e-8;

function put(game, o, position) {
  Object.assign(o, { x: position.x, y: position.y, z: position.z });
  game.api.constrain(o);
}

function turn(game, o, angles) {
  Object.assign(o, { pitch: angles.x % 360, yaw: angles.y % 360, roll: angles.z % 360 });
  game.api.constrain(o);
}

function translate(game, actor, delta) {
  game.api.move(actor, delta.x, delta.z);
  actor.y += delta.y;
  game.api.constrain(actor);
}

// Ray against the same finite cylinders and yaw-oriented boxes as movement.
// Clip the parametric interval against the caps and horizontal cross-section.
function intersection(origin, direction, o, maxDistance) {
  const size = specFor(o),
    radius = size.radius * o.scale,
    halfX = size.halfX * o.scale,
    halfZ = size.halfZ * o.scale,
    height = size.height * o.scale;
  const yaw = o.yaw * DEG;
  const p = v(origin).sub(o).applyAxisAngle(up, -yaw);
  const d = v(direction).applyAxisAngle(up, -yaw);
  let entry = 0,
    exit = maxDistance;
  function slab(axis, min, max) {
    if (Math.abs(d[axis]) < 1e-8) return p[axis] >= min && p[axis] <= max;
    const a = (min - p[axis]) / d[axis],
      b = (max - p[axis]) / d[axis];
    entry = Math.max(entry, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    return entry <= exit;
  }
  if (!slab('y', 0, height)) return null;
  if (size.box) {
    if (!slab('x', -halfX, halfX) || !slab('z', -halfZ, halfZ)) return null;
  } else {
    const a = d.x ** 2 + d.z ** 2;
    const b = p.x * d.x + p.z * d.z;
    const c = p.x ** 2 + p.z ** 2 - radius ** 2;
    const discriminant = b * b - a * c;
    if (a < 1e-12) {
      if (c > 0) return null;
    } else {
      if (discriminant < 0) return null;
      entry = Math.max(entry, (-b - Math.sqrt(discriminant)) / a);
      exit = Math.min(exit, (-b + Math.sqrt(discriminant)) / a);
      if (entry > exit) return null;
    }
  }
  const hit = p.addScaledVector(d, entry);
  let normal;
  if (near(hit.y, height)) normal = v(up);
  else if (near(hit.y, 0)) normal = v(up).negate();
  else if (!size.box) normal = horizontal(hit.x, hit.z).normalize();
  else if (near(Math.abs(hit.x), halfX)) normal = horizontal(Math.sign(hit.x), 0);
  else normal = horizontal(0, Math.sign(hit.z));
  return { distance: entry, normal: normal.applyAxisAngle(up, yaw) };
}

function raycast(game, actor, origin, direction, range, solidsOnly, ignore) {
  const dir = v(direction).normalize();
  let hit = { hit: false, object: null, distance: Math.max(0, range), normal: zero };
  if (range > 0 && dir.lengthSq()) {
    for (const other of game.objects) {
      if (!other.visible || other === actor || other === ignore || (solidsOnly && !other.solid)) continue;
      const result = intersection(origin, dir, other, hit.distance);
      if (result) hit = { ...result, object: other, hit: true };
    }
  }
  hit.point = v(origin).addScaledVector(dir, hit.distance);
  return hit;
}

const pin = (type, label, initial) => ({ type, label, default: initial });
const num = (label = 'Valeur', value = 0) => pin('number', label, value);
const bool = (label = 'Résultat', value = false) => pin('boolean', label, value);
const vec = (label = 'Vecteur', value = zero) => pin('vector', label, value);
const obj = (label = 'Objet') => pin('object', label, 'self');
const text = (label = 'Texte', value = '') => pin('text', label, value);
const color = (label = 'Couleur', value = '#ff8238') => pin('color', label, value);
const exec = (label = '') => ({ type: 'exec', label });
const choice = (label, options, value = options[0][0]) => ({ type: 'choice', label, options, default: value });
const keys = choice('Touches', [
  ['arrows', 'Flèches'],
  ['zqsd', 'ZQSD'],
  ['wasd', 'WASD'],
]);
const key = choice('Touche', [
  ['space', 'Espace'],
  ['shift', 'Maj'],
  ['up arrow', 'Haut'],
  ['down arrow', 'Bas'],
  ['left arrow', 'Gauche'],
  ['right arrow', 'Droite'],
  ...Array.from('abcdefghijklmnopqrstuvwxyz0123456789', (k) => [k, k.toUpperCase()]),
]);
const kind = choice(
  'Type',
  Object.entries(KINDS).map(([id, k]) => [id, k.label]),
  'crystal',
);
const target = obj('Cible');
const speed = num('Vitesse', 5);
const angle = num('Angle (°)', 90);
const value = num();
const result = num('Résultat');
const variable = text('Nom', 'points');
const signal = text('Signal', 'départ');
const touching = (game, actor, kind) => game.objects.filter((o) => game.api.touching(actor, o, kind));
const remaining = (game, kind) => game.objects.filter((o) => o.visible && o.kind === kind).length;

let category;
function define(mode, id, title, description, inputs, outputs, run) {
  const ports = {};
  for (const [k, p] of Object.entries(outputs)) ports[k] = { label: p.label, type: p.type };
  NODES[id] = { title, category, description, inputs, outputs: ports };
  BEHAVIORS[id] = { mode, run };
}
function event(id, title, description, inputs, run, outputs = {}) {
  define('event', id, title, description, inputs, { out: exec(), ...outputs }, run);
}
function action(id, title, description, inputs, run, outputs = {}) {
  define('action', id, title, description, { in: exec(), ...inputs }, { out: exec(), ...outputs }, run);
}
function flow(id, title, description, inputs, outputs, run) {
  define('flow', id, title, description, { in: exec(), ...inputs }, outputs, run);
}
function pure(id, title, description, inputs, outputs, run) {
  define('pure', id, title, description, inputs, outputs, run);
}
function getter(id, title, description, output, read) {
  pure(id, title, description, { target }, { value: output }, (_, { target: o }) => ({ value: o && read(o) }));
}
function change(id, title, description, inputs, run) {
  action(id, title, description, { target, ...inputs }, (ctx, data) => {
    if (data.target) run(data.target, data, ctx);
  });
}

category = 'Événements';
event('start', 'Au démarrage', 'Une seule fois au lancement du jeu.', {}, ({ frame }) => frame.tick === 0);
event(
  'tick',
  'À chaque image',
  'À chaque pas de simulation. Delta donne sa durée en secondes.',
  {},
  ({ frame }) => ({ dt: frame.dt }),
  { dt: num('Delta') },
);
event('key', 'Touche pressée', 'Une fois par appui sur la touche.', { key }, ({ frame }, p) =>
  frame.pressed.has(p.key),
);
event('released', 'Touche relâchée', 'La pile démarre quand tu relâches la touche choisie. Par exemple, arrête un moteur quand tu relâches la flèche du haut.', { key }, ({ frame }, p) =>
  frame.released.has(p.key),
);
event(
  'timer',
  'À intervalles réguliers',
  'Le premier signal arrive après la durée indiquée.',
  { seconds: num('Secondes', 1) },
  ({ frame }, p) => frame.tick > 0 && frame.tick % Math.max(1, Math.round(p.seconds / frame.dt)) === 0,
);
for (const [id, title, tip] of [
  ['contact', 'Au contact', 'Quand cet objet touche un nouvel objet de ce type.'],
  ['exit', 'Fin de contact', 'Cette pile démarre dès que les deux objets se séparent. Tu peux alors effacer un message affiché pendant le contact.'],
]) {
  event(
    id,
    title,
    tip,
    { kind },
    ({ game, actor, state }, p) => {
      const current = new Set(touching(game, actor, p.kind)),
        previous = state.contacts ?? new Set();
      state.contacts = current;
      const [set, excluded] = id === 'contact' ? [current, previous] : [previous, current];
      const changed = [];
      for (const other of set) {
        if (!excluded.has(other)) changed.push({ other });
      }
      return changed;
    },
    { other: obj('Autre') },
  );
}
event('landed', 'À l’atterrissage', 'Quand l’objet retouche le sol ou une plateforme après un saut ou une chute, il exécute les blocs placés en dessous.', {}, ({ actor, game, state }) => {
  const grounded = game.api.grounded(actor),
    landed = state.inAir && grounded;
  state.inAir = !grounded;
  return landed;
});
event(
  'scoreChanged',
  'Score modifié',
  'Quand la valeur du score change.',
  {},
  ({ game, state }) => {
    const delta = game.score - (state.previous ?? 0);
    state.previous = game.score;
    return delta !== 0 && { delta };
  },
  { delta: num('Écart') },
);
event('receive', 'Signal reçu', 'Réagit à un signal envoyé par un script.', { signal }, ({ frame }, p) =>
  frame.signals.has(p.signal),
);

category = 'Contrôle';
flow(
  'branch',
  'Condition',
  'Choisit une sortie selon la valeur du test.',
  { test: bool('Test') },
  { yes: exec('Vrai'), no: exec('Faux') },
  (_, p) => ({ yes: p.test, no: !p.test }),
);
flow(
  'sequence',
  'Séquence',
  'Exécute A puis B à chaque passage, sans attendre les délais.',
  {},
  { a: exec('A'), b: exec('B') },
  () => ({ a: true, b: true }),
);
flow(
  'alternate',
  'Alterner',
  'Alterne entre A et B à chaque passage.',
  {},
  { a: exec('A'), b: exec('B') },
  ({ state }) => {
    state.a = !state.a;
    return { a: state.a, b: !state.a };
  },
);
flow('once', 'Une seule fois', 'Ne laisse passer que le premier signal du jeu.', {}, { out: exec() }, ({ state }) => {
  const out = !state.done;
  state.done = true;
  return { out };
});
flow(
  'limit',
  'Limiter les passages',
  'Laisse passer les N premiers signaux et compte les passages.',
  { max: num('Maximum', 3) },
  { out: exec(), count: num('Nombre') },
  ({ state }, p) => {
    state.count ??= 0;
    const out = state.count < Math.floor(p.max);
    if (out) state.count++;
    return { out, count: state.count };
  },
);
flow(
  'delay',
  'Attendre',
  'Continue après un délai. Les appels pendant l’attente sont ignorés.',
  { seconds: num('Secondes', 1) },
  { out: exec() },
  ({ schedule }, p) => {
    schedule(p.seconds);
  },
);
flow(
  'cooldown',
  'Temps de recharge',
  'Bloque les nouveaux signaux pendant ce délai après chaque passage.',
  { seconds: num('Secondes', 1) },
  { out: exec() },
  ({ frame, state }, p) => {
    if (frame.tick < state.next) return;
    state.next = frame.tick + Math.max(1, Math.round(p.seconds / frame.dt));
    return { out: true };
  },
);
action(
  'send',
  'Envoyer un signal',
  'Déclenche les événements du même nom au prochain pas.',
  { signal },
  ({ broadcast }, p) => broadcast(p.signal),
);
for (const [id, title, type] of [
  ['Number', 'un nombre', num],
  ['Vector', 'un vecteur', vec],
  ['Object', 'un objet', obj],
  ['Color', 'une couleur', color],
]) {
  pure(
    'select' + id,
    'Choisir ' + title,
    'Glisse une condition dans la première case. Si elle est vraie, le bloc donne la valeur placée après « alors ». Sinon, il donne celle qui suit « sinon ».',
    { test: bool('Test'), a: type('A'), b: type('B') },
    { value: type('Choix') },
    (_, p) => ({ value: p.test ? p.a : p.b }),
  );
}

category = 'Entrées';
pure(
  'held',
  'Touche enfoncée',
  'Vrai tant que la touche reste enfoncée.',
  { key },
  { down: bool('Active') },
  ({ frame }, p) => ({ down: frame.keys.has(p.key) }),
);
pure(
  'axis',
  'Axe clavier',
  'La première touche donne −1 et la seconde donne 1. Le résultat vaut 0 si tu appuies sur les deux touches ou si tu les relâches.',
  {
    negative: { ...key, label: 'Touche (−1)', default: 'left arrow' },
    positive: { ...key, label: 'Touche (+1)', default: 'right arrow' },
  },
  { value },
  ({ frame }, p) => ({ value: frame.keys.has(p.positive) - frame.keys.has(p.negative) }),
);
pure(
  'inputVector',
  'Direction clavier',
  'Donne la direction choisie au clavier sur le sol, en tenant compte de la caméra. Sans touche enfoncée, les trois nombres valent zéro.',
  { keys },
  { direction: vec('Direction') },
  ({ frame }, p) => {
    const [l, r, f, b] = {
      arrows: ['left arrow', 'right arrow', 'up arrow', 'down arrow'],
      zqsd: ['q', 'd', 'z', 's'],
      wasd: ['a', 'd', 'w', 's'],
    }[p.keys];
    const dir = horizontal(frame.keys.has(r) - frame.keys.has(l), frame.keys.has(b) - frame.keys.has(f));
    return { direction: dir.normalize().applyAxisAngle(up, frame.cameraYaw) };
  },
);
action(
  'drive',
  'Déplacement 3D',
  'À relier à chaque image pour déplacer cet objet selon la caméra, en unités par seconde.',
  { keys, speed },
  ({ game, actor }, p) => game.api.drive(actor, p.keys, p.speed),
);

category = 'Joueur';
event(
  'playerStart',
  'Départ du joueur',
  'Une seule fois au lancement, sur le personnage choisi comme joueur.',
  {},
  ({ actor, frame }) => actor.player === true && frame.tick === 0,
);
event(
  'playerTick',
  'À chaque image du joueur',
  'Répète les actions de cette pile à chaque image, uniquement pour le personnage choisi comme joueur.',
  {},
  ({ actor }) => actor.player === true,
);
event(
  'playerJump',
  'Touche de saut',
  'Le joueur déclenche cette pile en appuyant sur la touche choisie. Pour le faire sauter, ajoute le bloc « sauter » en dessous.',
  { key },
  ({ actor, frame }, p) => actor.player === true && frame.pressed.has(p.key),
);
action(
  'playerMove',
  'Déplacer le joueur',
  'Sous « à chaque image du joueur », choisis les touches et les vitesses de marche et de course. Pour courir, maintiens aussi la touche de course.',
  {
    keys: { ...keys, default: 'zqsd' },
    walk: num('Marche', 2.2),
    run: num('Course', 5),
    sprint: { ...key, label: 'Courir', default: 'shift' },
  },
  ({ game, actor }, p) => game.api.playerMove(actor, p),
);
action(
  'locomotion',
  'Animer le joueur',
  'Place ce bloc sous « déplacer le joueur ». Choisis les animations du modèle GLB pour le repos, la marche, la course et le saut.',
  { idle: num('Repos'), walk: num('Marche'), run: num('Course'), jump: num('Saut') },
  ({ actor, frame }, p) => {
    if (actor.player === true) frame.locomotion = p;
  },
);
action(
  'thirdPerson',
  'Caméra à la troisième personne',
  'Accroche ce bloc sous « au départ du joueur » pour le suivre de dos. La distance règle le recul de la caméra et l’angle règle son inclinaison.',
  { distance: num('Distance', 5.5), height: num('Hauteur', 1.25), pitch: num('Angle', 15) },
  ({ game, actor }, p) => {
    Object.assign(game.camera, {
      mode: 'thirdPerson',
      target: actor.id,
      distance: clamp(p.distance, 0.1, 100),
      height: clamp(p.height, 0, 20),
      pitch: clamp(p.pitch, -85, 85),
    });
  },
);
pure(
  'player',
  'Joueur actif',
  'Désigne le personnage que tu contrôles. Place ce bloc dans la case « Cible » d’un autre bloc pour agir sur le joueur.',
  {},
  { value: obj('Joueur') },
  ({ game }) => ({
    value: game.objects.find((o) => o.player === true),
  }),
);
getter('isPlayer', 'Est le joueur', 'Vrai si la cible est le joueur actif.', bool(), (o) => o.player === true);
pure(
  'isRunning',
  'Le joueur court',
  'Vrai quand le joueur avance au sol avec la touche de course.',
  {},
  { value: bool() },
  ({ game }) => {
    const player = game.objects.find((o) => o.player === true);
    return { value: player?.sprinting && game.api.grounded(player) };
  },
);

category = 'Mouvement 3D';
getter('position', 'Position', 'Donne la position de la cible sur les trois axes. X indique sa position de gauche à droite, Y sa hauteur et Z sa profondeur sur la carte.', vec('Position'), (o) => o);
getter('rotation', 'Rotation', 'Donne les angles de la cible autour des trois axes, en degrés. Par exemple, l’angle autour de Y indique sa direction sur le sol.', vec('Angles'), rotation);
getter('scale', 'Échelle', 'Compare la taille de l’objet à celle du modèle de départ. Le résultat vaut 1 pour la taille normale et 2 pour une taille double.', num('Échelle'), (o) => o.scale);
action(
  'setPosition',
  'Téléporter',
  'Place cet objet aux coordonnées données, sans modifier sa vitesse.',
  { position: vec('Position') },
  ({ game, actor }, p) => put(game, actor, p.position),
);
change(
  'place',
  'Placer un objet',
  'Place la cible aux coordonnées indiquées.',
  { position: vec('Position') },
  (o, p, { game }) => put(game, o, p.position),
);
action(
  'move',
  'Déplacer',
  'Déplace l’objet le long des axes de la carte, quelle que soit sa direction. Sur le sol, il s’arrête contre les obstacles solides.',
  { delta: vec('Écart', ahead) },
  ({ game, actor }, p) => translate(game, actor, p.delta),
);
action(
  'moveLocal',
  'Déplacer localement',
  'Le déplacement dépend de l’orientation de l’objet. Par exemple, avec X et Y à 0 et Z à 1, il avance d’une unité dans sa propre direction.',
  { delta: vec('Écart', ahead) },
  ({ game, actor }, p) => translate(game, actor, local(actor, p.delta)),
);
action(
  'forward',
  'Avancer',
  'L’objet avance dans la direction où il regarde. Un pas correspond à la largeur d’une case. Une valeur négative le fait reculer.',
  { distance: num('Distance', 1) },
  ({ game, actor }, p) => translate(game, actor, local(actor, ahead).multiplyScalar(p.distance)),
);
action(
  'toward',
  'Aller vers un point',
  'À chaque image, avance vers un point sans le dépasser.',
  { point: vec('Point'), speed },
  ({ game, actor, frame }, p) => {
    const delta = v(p.point).sub(actor);
    translate(game, actor, delta.clampLength(0, Math.max(0, p.speed * frame.dt)));
  },
);
change(
  'setRotation',
  'Régler la rotation',
  'Oriente la cible en degrés autour des axes X, Y, Z.',
  { angles: vec('Angles') },
  (o, p, { game }) => turn(game, o, p.angles),
);
action(
  'rotate',
  'Tourner',
  'Ajoute des angles X, Y, Z en degrés.',
  { angles: vec('Angles', { x: 0, y: 15, z: 0 }) },
  ({ game, actor }, p) => turn(game, actor, v(rotation(actor)).add(p.angles)),
);
action(
  'spin',
  'Faire pivoter',
  'À chaque image, tourne autour de l’axe vertical en degrés par seconde.',
  { speed: num('° par s', 90) },
  ({ game, actor, frame }, p) => turn(game, actor, { ...rotation(actor), y: actor.yaw + p.speed * frame.dt }),
);
action(
  'lookAt',
  'Regarder un point',
  'Tourne l’objet pour que son avant pointe vers la position choisie. Utilise ce bloc à chaque image pour suivre une cible en mouvement.',
  { point: vec('Point') },
  ({ game, actor }, p) => {
    const d = v(p.point).sub(actor);
    if (d.lengthSq())
      turn(game, actor, { x: -Math.atan2(d.y, Math.hypot(d.x, d.z)) / DEG, y: Math.atan2(d.x, d.z) / DEG, z: 0 });
  },
);
action(
  'orbit',
  'Tourner autour',
  'Déplace l’objet autour du point choisi. Avec un axe vertical et un angle de 90°, il parcourt un quart de cercle.',
  { pivot: vec('Centre'), axis: vec('Axe', up), angle },
  ({ game, actor }, p) => {
    if (len(p.axis))
      put(
        game,
        actor,
        v(actor)
          .sub(p.pivot)
          .applyAxisAngle(v(p.axis).normalize(), p.angle * DEG)
          .add(p.pivot),
      );
  },
);
change(
  'setScale',
  'Régler l’échelle',
  'Choisis la taille de la cible. Une échelle de 0,5 réduit sa taille de moitié et une échelle de 2 la double. Les valeurs vont de 0,1 à 4.',
  { scale: num('Échelle', 1) },
  (o, p, { game }) => {
    o.scale = p.scale;
    game.api.constrain(o);
  },
);
for (const [id, title, axis] of [
  ['front', 'Avant', ahead],
  ['right', 'Droite', { ...zero, x: 1 }],
  ['up', 'Haut', up],
]) {
  getter(id, title + ' de l’objet', 'Donne la direction de cet axe une fois l’objet tourné. Le résultat est une flèche de longueur 1, décrite par ses valeurs X, Y et Z.', vec('Direction'), (o) =>
    local(o, axis),
  );
}
pure(
  'worldPoint',
  'Local vers monde',
  'Donne la position sur la carte d’un point lié à l’objet. Par exemple, trouve la position du nez d’un kart après un virage.',
  { target, point: vec('Local') },
  { value: vec('Monde') },
  (_, p) => ({
    value: p.target && local(p.target, p.point).multiplyScalar(p.target.scale).add(p.target),
  }),
);
pure(
  'localPoint',
  'Monde vers local',
  'Indique où se situe un point de la carte par rapport à la cible. Un Z positif signifie que le point est devant elle.',
  { target, point: vec('Monde') },
  { value: vec('Local') },
  (_, p) => ({
    value:
      p.target &&
      v(p.point)
        .sub(p.target)
        .applyQuaternion(orient(rotation(p.target)).invert())
        .divideScalar(p.target.scale),
  }),
);

category = 'Physique';
action(
  'jump',
  'Sauter',
  'Saute si cet objet est au sol ou posé sur une plateforme.',
  { height: num('Hauteur', 2) },
  ({ game, actor }, p) => game.api.jump(actor, p.height),
);
pure(
  'grounded',
  'Au sol',
  'Vrai si cet objet repose sur un support.',
  {},
  { value: bool('Au sol') },
  ({ game, actor }) => ({
    value: game.api.grounded(actor),
  }),
);
pure(
  'touching',
  'Contact par type',
  'Teste le contact avec au moins un objet visible du type choisi.',
  { kind },
  { hit: bool('Contact'), other: obj('Autre') },
  ({ game, actor }, p) => {
    const [other] = touching(game, actor, p.kind);
    return { hit: Boolean(other), other };
  },
);
pure(
  'overlap',
  'Touche la cible',
  'Teste le contact entre cet objet et la cible.',
  { target },
  { hit: bool('Contact') },
  ({ game, actor }, p) => ({ hit: p.target && game.api.touching(actor, p.target) }),
);
getter(
  'velocity',
  'Vitesse physique',
  'Donne la vitesse sur chaque axe, en unités par seconde. Pendant un saut, Y est positif à la montée et négatif à la descente.',
  vec('Vitesse'),
  (o) => o.velocity,
);
change(
  'setVelocity',
  'Fixer la vitesse',
  'Donne une vitesse à la cible sur les trois axes. Par exemple, règle Y sur 5 pour lancer une balle vers le haut.',
  { velocity: vec('Vitesse', ahead) },
  (o, p) => {
    o.velocity = { ...p.velocity };
  },
);
action(
  'impulse',
  'Donner une impulsion',
  'Donne une poussée à l’objet en plus de sa vitesse actuelle. Augmente la valeur de Y pour l’envoyer plus haut.',
  { impulse: vec('Impulsion', { x: 0, y: 7, z: 0 }) },
  ({ actor }, p) => {
    actor.velocity = v(actor.velocity).add(p.impulse);
  },
);
action(
  'accelerate',
  'Accélérer',
  'Teste ce bloc sous « à chaque image ». Avec X à 3, un objet immobile atteint une vitesse de 3 unités par seconde sur cet axe en une seconde.',
  { acceleration: vec('Accélération', ahead) },
  ({ actor, frame }, p) => {
    actor.velocity = v(actor.velocity).addScaledVector(p.acceleration, frame.dt);
  },
);
action(
  'brake',
  'Freiner',
  'Sous « à chaque image », ce bloc ralentit l’objet jusqu’à l’arrêt. Plus le freinage est fort, plus vite il s’arrête.',
  { force: num('Freinage', 4) },
  ({ actor, frame }, p) => {
    actor.velocity = v(actor.velocity).setLength(Math.max(0, len(actor.velocity) - Math.max(0, p.force) * frame.dt));
  },
);
change('stop', 'Immobiliser', 'Annule la vitesse physique de la cible.', {}, (o) => {
  o.velocity = { ...zero };
});
change(
  'gravity',
  'Régler la gravité',
  'Active la gravité pour que l’objet retombe après un saut. Désactive-la pour qu’il puisse rester en l’air.',
  { enabled: bool('Active', true) },
  (o, p, { game }) => game.api.setGravity(o, p.enabled),
);
change(
  'solid',
  'Régler les collisions',
  'Un objet solide bloque les déplacements et peut servir de support.',
  { enabled: bool('Solide', true) },
  (o, p) => {
    o.solid = p.enabled;
  },
);
pure(
  'raycast',
  'Lancer un rayon',
  'Envoie un rayon invisible depuis le point choisi. Le menu permet de savoir ce qu’il touche en premier ou de mesurer la distance jusqu’à cet obstacle.',
  {
    origin: vec('Départ'),
    direction: vec('Direction', ahead),
    range: num('Portée', 10),
    solids: bool('Solides seuls', true),
  },
  { hit: bool('Touché'), object: obj(), distance: num('Distance'), point: vec('Point'), normal: vec('Normale') },
  ({ game, actor }, p) => raycast(game, actor, p.origin, p.direction, p.range, p.solids),
);
pure(
  'lineOfSight',
  'Ligne de vue',
  'Le résultat est vrai si le chemin entre le centre des deux objets est dégagé. Un mur solide visible peut bloquer la vue.',
  { target },
  { value: bool('Dégagée') },
  ({ game, actor }, p) => {
    if (!p.target?.visible || p.target === actor) return { value: false };
    const start = center(actor),
      delta = center(p.target).sub(start);
    return { value: !raycast(game, actor, start, delta, len(delta), true, p.target).hit };
  },
);

category = 'Objets';
pure(
  'self',
  'Cet objet',
  'Désigne l’objet qui exécute le programme. Dans un clone, ce bloc désigne la copie elle-même.',
  {},
  { value: obj() },
  ({ actor }) => ({
    value: actor,
  }),
);
pure(
  'nearest',
  'Objet le plus proche',
  'Cherche l’objet visible le plus proche du type choisi. Le menu permet de savoir si le jeu en a trouvé un, de le désigner ou de lire sa distance.',
  { kind },
  { found: bool('Trouvé'), object: obj(), distance: num('Distance') },
  ({ actor, game }, p) => {
    let best = null,
      d = Infinity;
    for (const o of game.objects) {
      if (o === actor || !o.visible || o.kind !== p.kind) continue;
      const next = distance(actor, o);
      if (next < d) {
        d = next;
        best = o;
      }
    }
    return { found: Boolean(best), object: best, distance: best ? d : 0 };
  },
);
pure(
  'count',
  'Compter les objets',
  'Nombre d’objets visibles du type choisi.',
  { kind },
  { count: num('Nombre') },
  ({ game }, p) => ({ count: remaining(game, p.kind) }),
);
getter('name', 'Nom de l’objet', 'Nom de la cible dans la scène.', text('Nom'), (o) => o.name);
getter('visible', 'Est visible', 'Teste si la cible est affichée.', bool('Visible'), (o) => o.visible);
getter('objectColor', 'Couleur de l’objet', 'Lit la couleur principale de la cible.', color(), (o) => o.color);
change('setColor', 'Changer la couleur', 'Modifie la couleur principale de la cible.', { color: color() }, (o, p) => {
  o.color = p.color;
});
change('hide', 'Masquer', 'Cache la cible et désactive ses collisions.', {}, (o) => {
  o.visible = false;
});
change('show', 'Montrer', 'Affiche la cible dans la scène.', {}, (o) => {
  o.visible = true;
});
pure(
  'objectDistance',
  'Distance à la cible',
  'Mesure en ligne droite la distance jusqu’à la cible, en tenant compte de la différence de hauteur.',
  { target },
  { value: num('Distance') },
  ({ actor }, p) => ({ value: p.target && distance(actor, p.target) }),
);
pure(
  'directionTo',
  'Direction de la cible',
  'Donne la direction à suivre pour atteindre la cible. Multiplie ces trois nombres par une vitesse pour avancer vers elle.',
  { target },
  { value: vec('Direction') },
  ({ actor }, p) => ({ value: p.target && v(p.target).sub(actor).normalize() }),
);

category = 'Terrain';
const material = choice(
  'Matériau',
  Object.entries(MATERIALS).map(([id, m]) => [id, m.label]),
  'lava',
);
const materialName = (tile) => (tile ? MATERIALS[tile.material].label : '');
function touchesMaterial(map, o, type) {
  if (!o?.visible) return false;
  const tile = tileAt(map, o.x, o.z);
  return tile?.material === type && Math.abs(o.y - (tile.corners ? supportHeight(map, o) : tile.height)) < 0.001;
}

function settle(game, o) {
  o.y = 0;
  o.velocity.y = 0;
  game.api.constrain(o);
}

pure(
  'terrainAt',
  'Lire une case',
  'Choisis une case avec X et Z, puis sélectionne dans le menu ce que tu veux connaître, par exemple la hauteur du terrain ou son matériau.',
  { point: vec('Point') },
  { height: num('Hauteur'), material: text('Matériau'), point: vec('Surface'), exists: bool('Sur la carte') },
  ({ game }, { point }) => {
    const tile = tileAt(game.map, point.x, point.z);
    return {
      height: surfaceHeight(game.map, point.x, point.z),
      material: materialName(tile),
      point: tile && { x: point.x, y: surfaceHeight(game.map, point.x, point.z), z: point.z },
      exists: !!tile,
    };
  },
);
pure(
  'terrainUnder',
  'Sous l’objet',
  'Choisis dans le menu le matériau sous la cible, la hauteur du terrain ou la distance entre la cible et le sol.',
  { target },
  { material: text('Matériau'), height: num('Hauteur'), clearance: num('Écart au sol') },
  ({ game }, { target: o }) => {
    if (!o) return;
    const height = supportHeight(game.map, o);
    return { material: materialName(tileAt(game.map, o.x, o.z)), height, clearance: o.y - height };
  },
);
pure(
  'onMaterial',
  'Touche un matériau',
  'Vrai si le centre de la base de cet objet touche le matériau choisi.',
  { material },
  { value: bool('Contact') },
  ({ actor, game }, p) => ({ value: touchesMaterial(game.map, actor, p.material) }),
);
event(
  'enterMaterial',
  'Arrivée sur un matériau',
  'Au premier contact avec ce matériau, puis à chaque retour sur celui-ci.',
  { material },
  ({ actor, game, state }, p) => {
    const wasTouching = state.touching;
    state.touching = touchesMaterial(game.map, actor, p.material);
    return state.touching && !wasTouching;
  },
);
change(
  'ground',
  'Poser au sol',
  'Pose la cible sur le terrain sous sa base et annule sa vitesse verticale.',
  {},
  (o, p, { game }) => settle(game, o),
);
change(
  'placeOnTerrain',
  'Placer sur la carte',
  'Place la cible sur le terrain aux coordonnées X et Z du point, dans les limites de la carte.',
  { point: vec('Point') },
  (o, p, { game }) => {
    o.x = p.point.x;
    o.z = p.point.z;
    settle(game, o);
  },
);
pure(
  'mapSize',
  'Dimensions de la carte',
  'Choisis la largeur de la carte sur X ou sa profondeur sur Z. Le centre de la carte se trouve en X = 0 et Z = 0.',
  {},
  { width: num('Largeur'), depth: num('Profondeur') },
  ({ game }) => {
    const bounds = mapBounds(game.map);
    return { width: bounds.x * 2, depth: bounds.z * 2 };
  },
);

category = 'Animations';
const clipIndex = num('N°', 1);
const clipAt = (o, index) => (Number.isInteger(index) && index >= 1 ? o?.clips?.[index - 1] : undefined);
const rest = (speed = 1) => ({ index: 0, time: 0, speed, loop: false, playing: false, ended: false });
action(
  'playAnimation',
  'Jouer une animation',
  'Choisis une animation du modèle GLB. Active « en boucle » pour la répéter. Relancer la même animation pendant sa lecture ne la fait pas repartir du début.',
  { target, index: clipIndex, loop: bool('En boucle', true) },
  (_, { target: o, index, loop }) => {
    if (!(clipAt(o, index)?.duration > 0)) return { success: false };
    if (o.animation?.playing && o.animation.index === index) {
      o.animation.loop = loop;
    } else {
      o.animation = { ...rest(o.animation?.speed), index, loop, playing: true };
    }
    return { success: true };
  },
  { success: bool('Lancée') },
);
change(
  'stopAnimation',
  'Arrêter l’animation',
  'Arrête la lecture et remet le modèle GLB dans sa pose initiale.',
  {},
  (o) => {
    if (o.animation) o.animation = rest(o.animation.speed);
  },
);
change('pauseAnimation', 'Suspendre l’animation', 'Met en pause le modèle GLB et garde sa pose actuelle.', {}, (o) => {
  if (o.animation) o.animation.playing = false;
});
change('resumeAnimation', 'Reprendre l’animation', 'Reprend la lecture de l’animation GLB suspendue.', {}, (o) => {
  if (o.animation?.index && !o.animation.ended) o.animation.playing = true;
});
change(
  'setAnimationSpeed',
  'Vitesse d’animation',
  'Règle la vitesse de lecture du modèle GLB de 0,01 à 8. La vitesse normale vaut 1.',
  { speed: num('Facteur', 1) },
  (o, p) => {
    if (!o.clips?.length) return;
    o.animation ??= rest();
    o.animation.speed = clamp(p.speed, 0.01, 8);
  },
);
change(
  'seekAnimation',
  'Aller à un instant',
  'Place l’animation GLB à un instant précis en secondes, même en pause.',
  { time: num('Secondes') },
  (o, p) => {
    const clip = clipAt(o, o.animation?.index);
    if (!clip?.duration) return;
    o.animation.time = clamp(p.time, 0, clip.duration);
    if (o.animation.time < clip.duration) o.animation.ended = false;
  },
);
event(
  'animationEnded',
  'Fin d’animation',
  'Se déclenche à la fin d’une animation GLB sans boucle.',
  { target },
  ({ frame }, p) => {
    const index = frame.completed.get(p.target);
    return index && { index };
  },
  { index: clipIndex },
);
pure(
  'animationState',
  'État de lecture',
  'Lit l’état de l’animation GLB. Le numéro 0 indique la pose initiale.',
  { target },
  {
    index: clipIndex,
    time: num('Secondes'),
    playing: bool('En cours'),
    paused: bool('En pause'),
    ended: bool('Terminée'),
    speed: num('Vitesse'),
  },
  (_, p) => {
    const state = p.target?.animation ?? rest();
    return { ...state, paused: state.index > 0 && !state.playing && !state.ended };
  },
);
pure(
  'animationInfo',
  'Animations du modèle',
  'Choisis dans le menu l’information qui t’intéresse, par exemple la durée en secondes ou le nom de l’animation sélectionnée.',
  { target, index: clipIndex },
  { count: num('Nombre'), duration: num('Durée'), name: text('Nom'), exists: bool('Disponible') },
  (_, p) => {
    const clip = clipAt(p.target, p.index);
    return { count: p.target?.clips?.length, duration: clip?.duration, name: clip?.name, exists: clip?.duration > 0 };
  },
);

category = 'Caméra';
change('follow', 'Suivre un objet', 'Centre la caméra sur la cible pendant sa course.', {}, (o, p, { game }) =>
  Object.assign(game.camera, { mode: 'follow', target: o.id }),
);
action('freeCamera', 'Libérer la caméra', 'Arrête le suivi et rétablit les réglages libres.', {}, ({ game }) =>
  Object.assign(game.camera, { mode: 'free', target: null, yaw: null, pitch: null, zoom: null }),
);
action(
  'cameraAngle',
  'Orienter la caméra',
  'La direction fait tourner la caméra autour de la scène. Augmente l’inclinaison pour voir davantage le sol depuis le dessus.',
  { yaw: num('Direction', 25), pitch: num('Élévation', 35) },
  ({ game }, p) => {
    game.camera.yaw = p.yaw % 360;
    game.camera.pitch = clamp(p.pitch, 5, 89);
  },
);
action(
  'zoom',
  'Zoom de la caméra',
  'Rapproche ou éloigne la vue. Choisis 1 pour la vue normale ou 2 pour voir les objets deux fois plus grands. Le zoom varie de 0,4 à 3.',
  { zoom: num('Facteur', 1.5) },
  ({ game }, p) => {
    game.camera.zoom = clamp(p.zoom, 0.4, 3);
  },
);
pure(
  'cameraYaw',
  'Direction de la caméra',
  'Angle horizontal courant de la caméra en degrés.',
  {},
  { value: num('Angle') },
  ({ frame }) => ({ value: frame.cameraYaw / DEG }),
);
action(
  'sun',
  'Éclairer la scène',
  'Règle la couleur et l’intensité du soleil.',
  { color: color('Soleil', '#fff1df'), intensity: num('Intensité', 1) },
  ({ game }, p) => {
    game.light.color = p.color;
    game.light.intensity = clamp(p.intensity, 0, 5);
  },
);
action('sky', 'Couleur du ciel', 'Change la teinte du ciel.', { color: color('Ciel', '#61bafa') }, ({ game }, p) => {
  game.light.sky = p.color;
});

category = 'Jeu';
action(
  'collect',
  'Ramasser',
  'Cache chaque objet touché de ce type et ajoute les points indiqués pour chacun.',
  { kind, points: num('Points', 1) },
  ({ actor, game }, p) => {
    const items = touching(game, actor, p.kind);
    for (const other of items) other.visible = false;
    game.score += items.length * p.points;
    return { count: items.length, empty: remaining(game, p.kind) === 0 };
  },
  { count: num('Pris'), empty: bool('Plus aucun') },
);
pure(
  'score',
  'Lire le score',
  'Score partagé par tous les objets et programmes Scratch.',
  {},
  { value: num('Score') },
  ({ game }) => ({ value: game.score }),
);
action('setScore', 'Fixer le score', 'Remplace le score actuel.', { value: num('Score') }, ({ game }, p) => {
  game.score = p.value;
});
action(
  'addScore',
  'Ajouter au score',
  'Ajoute des points ou en retire avec une valeur négative.',
  { value: num('Points', 1) },
  ({ game }, p) => {
    game.score += p.value;
  },
);
pure('time', 'Temps écoulé', 'Temps de jeu écoulé en secondes.', {}, { value: num('Secondes') }, ({ game }) => ({
  value: game.elapsed,
}));
action(
  'timeScale',
  'Vitesse du jeu',
  'Règle la vitesse de toute la partie. Essaie 0,5 pour un ralenti, 1 pour la vitesse normale ou 2 pour jouer deux fois plus vite.',
  { factor: num('Facteur', 1) },
  ({ game }, p) => {
    game.timeScale = clamp(p.factor, 0.1, 3);
  },
);
action(
  'message',
  'Afficher un message',
  'Affiche un texte dans la vue du jeu. Un texte vide le retire.',
  { message: text('Texte', 'Bravo !') },
  ({ game }, p) => {
    game.message = p.message;
  },
);
flow('win', 'Victoire', 'Termine le jeu par une victoire.', {}, {}, ({ game }) => {
  game.outcome = 'win';
});
flow('lose', 'Défaite', 'Termine le jeu par une défaite.', {}, {}, ({ game }) => {
  game.outcome = 'lose';
});

category = 'Variables';
// A name refers to one value per type, shared by every graph in the game.
function write(game, key, data) {
  if (game.variables.size < 512 || game.variables.has(key)) game.variables.set(key, data);
}
for (const [id, label, port] of [
  ['Number', 'un nombre', num()],
  ['Vector', 'un vecteur', vec()],
  ['Boolean',  'une valeur vraie ou fausse', bool('Valeur')],
  ['Text', 'un texte', text()],
  ['Object', 'un objet', obj()],
]) {
  const variableKey = (p) => id + ':' + p.name;
  action(
    'set' + id,
    'Mémoriser ' + label,
    'Choisis un nom pour cette variable. Tous les objets du niveau pourront lire ou modifier sa valeur en utilisant le même nom et le même type.',
    { name: variable, value: port },
    ({ game }, p) => write(game, variableKey(p), p.value),
  );
  pure(
    'get' + id,
    'Lire ' + label,
    'Indique le nom de la variable pour retrouver la valeur enregistrée. Glisse ce bloc dans la case où tu veux utiliser cette valeur.',
    { name: variable },
    { value: port },
    ({ game }, p) => ({ value: game.variables.get(variableKey(p)) }),
  );
}
action(
  'increment',
  'Ajouter à une variable',
  'Ajoute un nombre à la valeur déjà mémorisée. Si la variable n’existe pas encore, elle part de zéro. Un nombre négatif la diminue.',
  { name: variable, delta: num('Écart', 1) },
  ({ game }, p) => {
    const key = 'Number:' + p.name;
    const value = (game.variables.get(key) ?? 0) + p.delta;
    write(game, key, value);
    return { value };
  },
  { value },
);
pure(
  'join',
  'Assembler du texte',
  'Place le second texte à la suite du premier. Pour séparer deux mots, termine le premier par un espace.',
  { a: text('A', 'Score '), b: text('B') },
  { value: text() },
  (_, p) => ({ value: p.a + p.b }),
);
pure(
  'asText',
  'Nombre en texte',
  'Convertit un nombre en texte avec le nombre de décimales choisi.',
  { value, digits: num('Décimales') },
  { value: text() },
  (_, p) => ({ value: p.value.toFixed(clamp(Math.round(p.digits), 0, 6)).replace('.', ',') }),
);

category = 'Vecteurs';
const xyz = { x: num('X'), y: num('Y'), z: num('Z') };
const pair = { a: vec('A'), b: vec('B', ahead) };
const vector = vec();
const ratio = num('Part', 0.5);
pure('vector', 'Créer un vecteur', 'Réunit trois nombres en un vecteur 3D.', xyz, { value: vector }, (_, p) => ({
  value: p,
}));
pure('split', 'Décomposer un vecteur', 'Sépare les composantes X, Y, Z.', { vector }, xyz, (_, p) => p.vector);
pure(
  'vectorAdd',
  'Addition de vecteurs',
  'Additionne les vecteurs composante par composante.',
  pair,
  { value: vector },
  (_, p) => ({ value: v(p.a).add(p.b) }),
);
pure(
  'vectorSubtract',
  'Soustraction de vecteurs',
  'Soustrait le vecteur B au vecteur A.',
  pair,
  { value: vector },
  (_, p) => ({ value: v(p.a).sub(p.b) }),
);
pure(
  'vectorScale',
  'Multiplier un vecteur',
  'Multiplie les trois composantes par un même facteur.',
  { vector, factor: num('Facteur', 2) },
  { value: vector },
  (_, p) => ({ value: v(p.vector).multiplyScalar(p.factor) }),
);
pure(
  'normalize',
  'Normaliser',
  'Garde la direction avec une longueur de 1. Le vecteur nul reste nul.',
  { vector },
  { value: vector },
  (_, p) => ({ value: v(p.vector).normalize() }),
);
pure('length', 'Longueur', 'Mesure la longueur de la flèche décrite par X, Y et Z. Avec X = 3, Y = 4 et Z = 0, la longueur vaut 5.', { vector }, { value: num('Longueur') }, (_, p) => ({
  value: len(p.vector),
}));
pure(
  'distance',
  'Distance 3D',
  'Distance en ligne droite entre deux points.',
  pair,
  { value: num('Distance') },
  (_, p) => ({
    value: distance(p.a, p.b),
  }),
);
pure('direction', 'De A vers B', 'Donne la direction à suivre pour aller de A à B. La flèche mesure une unité, sauf si les deux points sont confondus.', pair, { value: vector }, (_, p) => ({
  value: v(p.b).sub(p.a).normalize(),
}));
pure('dot', 'Produit scalaire', 'Compare deux directions. Un résultat positif indique un angle inférieur à 90°, un résultat négatif indique un angle supérieur à 90°.', pair, { value: result }, (_, p) => ({
  value: v(p.a).dot(p.b),
}));
pure(
  'cross',
  'Produit vectoriel',
  'Donne un vecteur perpendiculaire au plan formé par A et B.',
  pair,
  { value: vector },
  (_, p) => ({ value: v(p.a).cross(p.b) }),
);
pure(
  'angle',
  'Angle entre vecteurs',
  'Angle en degrés entre deux directions non nulles.',
  pair,
  { value: num('Angle') },
  (_, p) => ({ value: len(p.a) && len(p.b) ? v(p.a).angleTo(v(p.b)) / DEG : 0 }),
);
pure(
  'vectorLerp',
  'Interpoler en 3D',
  'Choisis un point sur le trajet de A à B. Avec 0 tu restes en A, avec 0,5 tu es à mi-chemin et avec 1 tu arrives en B.',
  { ...pair, ratio },
  { value: vector },
  (_, p) => ({ value: v(p.a).lerp(p.b, clamp(p.ratio, 0, 1)) }),
);
pure(
  'rotateVector',
  'Pivoter un vecteur',
  'Fait tourner un vecteur autour de l’axe donné en degrés.',
  { vector, axis: vec('Axe', up), angle },
  { value: vector },
  (_, p) => ({ value: len(p.axis) ? v(p.vector).applyAxisAngle(v(p.axis).normalize(), p.angle * DEG) : p.vector }),
);
pure(
  'project',
  'Projeter sur un axe',
  'Garde seulement la partie du déplacement qui suit l’axe choisi. Avec un axe vertical, seule la hauteur change.',
  { vector, axis: vec('Axe', up) },
  { value: vector },
  (_, p) => ({ value: v(p.vector).projectOnVector(v(p.axis)) }),
);
pure(
  'projectPlane',
  'Projeter sur un plan',
  'Garde la partie du déplacement parallèle à une surface. Avec une normale verticale, le déplacement reste horizontal.',
  { vector, normal: vec('Normale', up) },
  { value: vector },
  (_, p) => ({ value: v(p.vector).projectOnPlane(v(p.normal)) }),
);
pure(
  'reflect',
  'Réfléchir une direction',
  'Calcule la direction après un rebond. La normale est la flèche perpendiculaire à la surface touchée. Pour un sol plat, elle pointe vers le haut.',
  { vector, normal: vec('Normale', up) },
  { value: vector },
  (_, p) => ({ value: v(p.vector).reflect(v(p.normal).normalize()) }),
);
pure(
  'randomDirection',
  'Direction aléatoire',
  'Choisit au hasard une direction dans l’espace. La flèche obtenue mesure une unité.',
  {},
  { value: vector },
  () => ({ value: new Vector3().randomDirection() }),
);

category = 'Calculs';
const numbers = { a: num('A'), b: num('B', 1) };
const bounds = { min: num('Min'), max: num('Max', 10) };
for (const [id, label, description, evaluate] of [
  ['add', 'Addition', 'Calcule A + B.', (a, b) => a + b],
  ['subtract', 'Soustraction', 'Calcule A − B.', (a, b) => a - b],
  ['multiply', 'Multiplication', 'Calcule A × B.', (a, b) => a * b],
  ['divide', 'Division', 'Calcule A ÷ B, ou zéro si B vaut zéro.', (a, b) => (b === 0 ? 0 : a / b)],
  [
    'modulo',
    'Modulo',
    'Donne le reste de la division de A par B. Par exemple, 5 divisé par 2 donne 2 et il reste 1.',
    (a, b) => (b === 0 ? 0 : ((a % b) + b) % b),
  ],
  ['pow', 'Puissance', 'Calcule A à la puissance B. Par exemple, 5 à la puissance 2 donne 5 × 5, soit 25.', Math.pow],
  ['min', 'Minimum', 'Renvoie le plus petit des deux nombres.', Math.min],
  ['max', 'Maximum', 'Renvoie le plus grand des deux nombres.', Math.max],
  ['atan2', 'Cap horizontal', 'Angle en degrés depuis Z vers X avec A = X et B = Z.', (a, b) => Math.atan2(a, b) / DEG],
]) {
  pure(id, label, description, numbers, { value: result }, (_, p) => ({ value: evaluate(p.a, p.b) }));
}
for (const [id, label, description, evaluate] of [
  ['abs', 'Valeur absolue', 'Donne la distance à zéro. Les nombres −3 et 3 sont tous les deux à trois unités de zéro.', Math.abs],
  ['sqrt', 'Racine carrée', 'Cherche le nombre positif ou nul qui, multiplié par lui-même, donne la valeur demandée. Pour 25, le résultat est 5.', Math.sqrt],
  ['sign', 'Signe', 'Le résultat vaut −1 pour un nombre négatif, 0 pour zéro et 1 pour un nombre positif.', Math.sign],
  ['round', 'Arrondir', 'Donne l’entier le plus proche.', Math.round],
  ['floor', 'Entier inférieur', 'Arrondit vers le bas.', Math.floor],
  ['ceil', 'Entier supérieur', 'Arrondit vers le haut.', Math.ceil],
  ['sin', 'Sinus', 'Sinus d’un angle en degrés.', (x) => Math.sin(x * DEG)],
  ['cos', 'Cosinus', 'Cosinus d’un angle en degrés.', (x) => Math.cos(x * DEG)],
  ['tan', 'Tangente', 'Tangente d’un angle en degrés.', (x) => Math.tan(x * DEG)],
  ['degrees', 'Radians en degrés', 'Convertit un angle en degrés.', (x) => x / DEG],
  ['radians', 'Degrés en radians', 'Convertit un angle en radians.', (x) => x * DEG],
]) {
  pure(id, label, description, { value }, { value: result }, (_, p) => ({ value: evaluate(p.value) }));
}
pure(
  'constant',
  'Nombre',
  'Partage une même valeur entre plusieurs entrées.',
  { value },
  { value: result },
  (_, p) => p,
);
pure('clamp', 'Borner', 'Limite un nombre entre un minimum et un maximum. Par exemple, garde les points de vie entre 0 et 100.', { value, ...bounds }, { value: result }, (_, p) => ({
  value: clamp(p.value, Math.min(p.min, p.max), Math.max(p.min, p.max)),
}));
pure('random', 'Nombre aléatoire', 'Tire un nombre décimal entre deux bornes.', bounds, { value: result }, (_, p) => ({
  value: mix(p.min, p.max, Math.random()),
}));
pure(
  'randomInt',
  'Entier aléatoire',
  'Tire un entier entre deux bornes arrondies, incluses.',
  bounds,
  { value: result },
  (_, p) => {
    const a = Math.round(Math.min(p.min, p.max)),
      b = Math.round(Math.max(p.min, p.max));
    return { value: a + Math.floor(Math.random() * (b - a + 1)) };
  },
);
pure(
  'lerp',
  'Interpoler',
  'Choisis une valeur entre A et B. La part 0 donne A, la part 1 donne B et la part 0,5 donne leur moyenne.',
  { ...numbers, ratio },
  { value: result },
  (_, p) => ({ value: mix(p.a, p.b, p.ratio) }),
);
pure(
  'map',
  'Changer d’intervalle',
  'Convertit une valeur entre Min et Max en une valeur entre A et B.',
  { value, ...bounds, ...numbers },
  { value: result },
  (_, p) => ({ value: p.min === p.max ? p.a : mix(p.a, p.b, (p.value - p.min) / (p.max - p.min)) }),
);
pure(
  'wave',
  'Oscillation',
  'Fait varier une valeur entre Min et Max selon une période en secondes.',
  { ...bounds, seconds: num('Période', 2) },
  { value: result },
  ({ game }, p) => ({
    value: mix(p.min, p.max, 0.5 - 0.5 * Math.cos((2 * Math.PI * game.elapsed) / Math.max(0.01, p.seconds))),
  }),
);
const channels = { r: num('Rouge', 255), g: num('Vert', 120), b: num('Bleu') };
const rgb = (values) =>
  '#' +
  values
    .map((n) =>
      Math.round(clamp(n, 0, 255))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
const channel = (str, i) => parseInt(str.slice(i, i + 2), 16);
pure('rgb', 'Créer une couleur', 'Combine rouge, vert et bleu de 0 à 255.', channels, { value: color() }, (_, p) => ({
  value: rgb([p.r, p.g, p.b]),
}));
pure(
  'splitColor',
  'Décomposer une couleur',
  'Sépare les composantes rouge, verte et bleue de 0 à 255.',
  { color: color() },
  channels,
  (_, p) => ({ r: channel(p.color, 1), g: channel(p.color, 3), b: channel(p.color, 5) }),
);
pure(
  'mixColor',
  'Mélanger deux couleurs',
  'Mélange les deux couleurs. Mets 0 pour garder A, 1 pour choisir B ou 0,5 pour obtenir autant de A que de B.',
  { a: color('A'), b: color('B', '#6a57ff'), ratio },
  { value: color() },
  (_, p) => ({ value: rgb([1, 3, 5].map((i) => mix(channel(p.a, i), channel(p.b, i), p.ratio))) }),
);

category = 'Logique';
for (const [id, title, description, compare] of [
  ['equal', 'Égal', 'Teste A = B avec une faible tolérance aux erreurs d’arrondi.', near],
  ['less', 'Inférieur', 'Teste A < B.', (a, b) => a < b],
  ['greater', 'Supérieur', 'Teste A > B.', (a, b) => a > b],
  ['atLeast', 'Au moins', 'Le résultat est vrai si A est plus grand que B ou égal à B. Par exemple, 5 points suffisent pour atteindre un objectif de 5.', (a, b) => a >= b],
  ['atMost', 'Au plus', 'Le résultat est vrai si A est plus petit que B ou égal à B. Par exemple, le joueur peut encore acheter un objet qui coûte autant que sa réserve de pièces.', (a, b) => a <= b],
]) {
  pure(id, title, description, numbers, { value: bool() }, (_, p) => ({ value: compare(p.a, p.b) }));
}
const tests = { a: bool('A'), b: bool('B') };
pure('and', 'ET', 'Vrai si les deux conditions sont vraies.', tests, { value: bool() }, (_, p) => ({
  value: p.a && p.b,
}));
pure('or', 'OU', 'Vrai si au moins une condition est vraie.', tests, { value: bool() }, (_, p) => ({
  value: p.a || p.b,
}));
pure('xor', 'OU exclusif', 'Vrai si une seule condition est vraie.', tests, { value: bool() }, (_, p) => ({
  value: p.a !== p.b,
}));
pure('not', 'NON', 'Inverse la valeur du test.', { test: bool('Test') }, { value: bool() }, (_, p) => ({
  value: !p.test,
}));
pure(
  'between',
  'Dans l’intervalle',
  'Vrai si le nombre est compris entre Min et Max, bornes incluses.',
  { value, ...bounds },
  { value: bool() },
  (_, p) => ({ value: p.value >= p.min && p.value <= p.max }),
);
pure(
  'sameObject',
  'Même objet',
  'Le résultat est vrai si les deux cases désignent exactement le même objet. Deux caisses identiques restent deux objets différents.',
  { a: obj('A'), b: obj('B') },
  { value: bool() },
  (_, p) => ({ value: p.a != null && p.a === p.b }),
);
pure(
  'sameText',
  'Même texte',
  'Compare deux textes en tenant compte des majuscules.',
  { a: text('A'), b: text('B') },
  { value: bool() },
  (_, p) => ({ value: p.a === p.b }),
);

const api = {
  action,
  pure,
  event,
  getter,
  change,
  num,
  choice,
  vec,
  bool,
  text,
  obj,
  color,
  key,
  keys,
  target,
  kind,
  clamp,
};
category = 'Interface';
registerTools(api);
registerScreens(api);
category = 'Clones';
registerInstances(api);
category = 'Course';
registerRacing(api);
category = 'Parcours';
registerRunner(api);
category = 'Peinture';
registerPaint(api);
category = 'Listes';
registerLists(api);
category = 'Sons';
registerSounds(api);

category = 'Niveaux';
registerLevels(api);
category = 'Intelligence';
registerAI({ ...api, raycast });
category = 'Ambiance';
registerAtmosphere(api);
category = 'Effets';
registerEffects(api);
