import { mapBounds, surfaceHeight } from './terrain.js';

const teams = [
  ['blue', 'Bleu', '#0785ff'],
  ['pink', 'Rose', '#ff1878'],
  ['lime', 'Citron', '#93ec0d'],
  ['orange', 'Orange', '#ff6900'],
];
const teamIndex = Object.fromEntries(teams.map(([id], i) => [id, i + 1]));
const colors = [
  [0, 0, 0, 0],
  ...teams.map(([, , hex]) => [
    ...hex
      .slice(1)
      .match(/../g)
      .map((s) => parseInt(s, 16)),
    255,
  ]),
];

function createPaint(map) {
  const { x, z } = mapBounds(map);
  const density = Math.min(32, Math.floor(512 / Math.max(x, z)));
  const width = 2 * x * density,
    height = 2 * z * density,
    size = width * height;
  return {
    x,
    z,
    density,
    width,
    height,
    pixels: new Uint8Array(size * 4),
    owners: new Uint8Array(size),
    counts: [size, 0, 0, 0, 0],
    version: 0,
  };
}

export function paintOwner(paint, point) {
  if (!paint || !point) return 0;
  const x = Math.floor((point.x + paint.x) * paint.density),
    y = Math.floor((point.z + paint.z) * paint.density);
  return x >= 0 && x < paint.width && y >= 0 && y < paint.height ? paint.owners[x + y * paint.width] : 0;
}

export function stamp(game, team, point, size) {
  if (!point || !(size > 0)) return;
  const p = (game.paint ??= createPaint(game.map));
  const id = teamIndex[team] ?? 1;
  const x = (point.x + p.x) * p.density,
    y = (point.z + p.z) * p.density;
  const r = Math.min(size, 10) * p.density;
  const phase = x * 0.132 + y * 0.165;
  // Rasterize the same organic footprint for rendering, sensors and scoring.
  // Distance waves along the edge leave a dense centre and a ragged rim.
  let dirty = false;
  function blot(cx, cy, radius, wavy) {
    const limit = radius * 1.17;
    const minX = Math.max(0, Math.floor(cx - limit)),
      maxX = Math.min(p.width, Math.ceil(cx + limit));
    const minY = Math.max(0, Math.floor(cy - limit)),
      maxY = Math.min(p.height, Math.ceil(cy + limit));
    for (let j = minY; j < maxY; j++)
      for (let i = minX; i < maxX; i++) {
        const index = i + j * p.width,
          old = p.owners[index];
        if (old === id) continue;
        const dx = (i + 0.5 - cx) / radius,
          dy = (j + 0.5 - cy) / radius,
          d = dx * dx + dy * dy;
        if (d > 1.36) continue;
        if (wavy && d > 0.68) {
          const a = Math.atan2(dy, dx);
          if (d > 1 + 0.16 * Math.sin(7 * a + phase) + 0.1 * Math.sin(4 * a - phase) + 0.061 * Math.cos(17 * a)) continue;
        } else if (d > 1) continue;
        p.counts[old]--;
        p.counts[id]++;
        p.owners[index] = id;
        p.pixels.set(colors[id], 4 * index);
        dirty = true;
      }
  }
  blot(x, y, r, true);
  for (let n = 0; n < 12; n++) {
    const a = phase + 2.4 * n,
      length = r * (1.02 + (0.36 * (n % 4)) / 3);
    blot(x + Math.cos(a) * length, y + Math.sin(a) * length, r * (0.045 + 0.026 * (n % 5)), false);
  }
  if (dirty) {
    p.version++;
    p.splash = {
      x: point.x,
      y: surfaceHeight(game.map, point.x, point.z),
      z: point.z,
      time: game.elapsed,
      color: teams[id - 1][2],
      radius: r / p.density,
    };
  }
}
export const paintLabels = {
  setTeam: 'choisir mon équipe {team}',
  paintHere: 'peindre ici rayon {radius}',
  paintForward: 'peindre à {range} m devant moi\nrayon {radius}',
  paintAt: 'peindre en {point}\nrayon {radius}',
  paintPointer: 'peindre à la souris\nportée {range} rayon {radius}',
  coverage: 'part du sol {team} en %%',
  myCoverage: 'ma part du sol en %%',
  paintUnder: 'sur du {team} ?',
  myPaint: 'sur ma couleur ?',
  paintColor: 'couleur en {point}',
  enterPaint: 'quand je passe sur du {team}',
  clearPaint: 'nettoyer toute la carte',
};
export function registerPaint({ action, pure, event, num, vec, choice, text, bool }) {
  const team = choice(
    'Équipe',
    teams.map(([id, label]) => [id, label]),
  );
  const radius = num('Rayon', 1),
    point = vec('Position');
  const cover = (game, id) =>
    game.paint ? Math.round((1000 * game.paint.counts[teamIndex[id] ?? 1]) / game.paint.owners.length) / 10 : 0;
  action(
    'setTeam',
    'Choisir une couleur',
    'Choisis l’équipe de cet objet. La prochaine fois qu’il peindra le sol, il utilisera la couleur de son équipe.',
    { team },
    ({ actor }, p) => {
      actor.team = p.team;
    },
  );
  action(
    'paintHere',
    'Peindre le sol',
    'Peint un disque sous l’objet. Plus le rayon est grand, plus le disque est large. Répète ce bloc en avançant pour tracer une ligne.',
    { radius },
    ({ game, actor }, p) => stamp(game, actor.team, actor, p.radius),
  );
  action(
    'paintForward',
    'Peindre devant',
    'Peint le sol devant l’objet. La portée indique à quelle distance peindre et le rayon indique la taille de la tache.',
    { range: num('Portée', 3), radius },
    ({ actor, game }, p) => {
      const a = (actor.yaw * Math.PI) / 180;
      stamp(game, actor.team, { x: actor.x + Math.sin(a) * p.range, z: actor.z + Math.cos(a) * p.range }, p.radius);
    },
  );
  action(
    'paintAt',
    'Peindre une position',
    'Peint un disque sur la carte à l’endroit indiqué par X et Z. Le rayon règle la taille de la tache.',
    { point, radius },
    ({ game, actor }, p) => stamp(game, actor.team, p.point, p.radius),
  );
  action(
    'paintPointer',
    'Peindre à la souris',
    'Sous « à chaque image », ce bloc peint le terrain sous la souris tant que tu maintiens le bouton gauche enfoncé. La portée limite la distance de tir.',
    { range: num('Portée', 6), radius },
    ({ game, actor }, p) => {
      const hit = game.pointer?.point;
      if (!hit || !(game.pointer.down || game.pointer.pressed) || p.range < 0) return;
      const dx = hit.x - actor.x,
        dz = hit.z - actor.z;
      const k = Math.min(1, p.range / (Math.hypot(dx, dz) || 1));
      stamp(game, actor.team, { x: actor.x + dx * k, z: actor.z + dz * k }, p.radius);
    },
  );
  pure(
    'coverage',
    'Part du terrain',
    'Pourcentage du sol recouvert par cette équipe, arrondi à un dixième.',
    { team },
    { value: num() },
    ({ game }, p) => ({ value: cover(game, p.team) }),
  );
  pure('myCoverage', 'Ma part du terrain', 'Donne le pourcentage du terrain couvert par la couleur de ton équipe. Par exemple, 50 signifie que ton équipe a peint la moitié de la carte.', {}, { value: num() }, ({ game, actor }) => ({
    value: cover(game, actor.team),
  }));
  const owned = (game, actor, id) => paintOwner(game.paint, actor) === (teamIndex[id] ?? 1);
  pure(
    'paintUnder',
    'Tester une couleur',
    'Le résultat est vrai quand l’objet se trouve sur la peinture de l’équipe choisie.',
    { team },
    { value: bool() },
    ({ actor, game }, p) => ({ value: owned(game, actor, p.team) }),
  );
  pure(
    'myPaint',
    'Tester ma couleur',
    'La couleur sous mes pieds appartient-elle à mon équipe ?',
    {},
    { value: bool() },
    ({ actor, game }) => ({ value: owned(game, actor, actor.team) }),
  );
  pure(
    'paintColor',
    'Couleur du sol',
    'Nom de la couleur du terrain à cet endroit, ou vide si le sol est intact.',
    { point },
    { value: text() },
    ({ game }, p) => ({ value: teams[paintOwner(game.paint, p.point) - 1]?.[1] ?? '' }),
  );
  event(
    'enterPaint',
    'Entrée en zone peinte',
    'La pile démarre quand l’objet arrive sur la couleur choisie. Il doit quitter cette couleur puis y revenir pour relancer la pile.',
    { team },
    ({ game, actor, state }, p) => {
      const was = state.on;
      state.on = owned(game, actor, p.team);
      return !was && state.on;
    },
  );
  action(
    'clearPaint',
    'Nettoyer la carte',
    'Efface toutes les empreintes des équipes et remet les pourcentages à zéro.',
    {},
    ({ game }) => {
      game.paint = null;
    },
  );
}
