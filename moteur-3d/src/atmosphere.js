export const weatherNames = {
  clear: 'Dégagé',
  cloudy: 'Nuages',
  rain: 'Pluie',
  snow: 'Neige',
};
export const effectNames = {
  explosion: 'Explosion',
  particles: 'Particules',
  smoke: 'Fumée',
  trail: 'Traînée',
};

export const effectDefaults = {
  explosion: { color: '#ff6918', size: 100, duration: 0.9, density: 100 },
  particles: { color: '#ffcc21', size: 100, duration: 1.4, density: 100 },
  smoke: { color: '#8b90ac', size: 100, duration: 2, density: 100 },
  trail: { color: '#514dff', size: 100, duration: 0.7, density: 100 },
};

function checked(ok, value) {
  if (!ok) throw new TypeError('Les réglages du ciel ou des effets sont invalides.');
  return value;
}

function record(value = {}) {
  return checked(value !== null && typeof value === 'object' && !Array.isArray(value), value);
}
function range(value, min, max, fallback) {
  if (value === undefined) return fallback;
  return checked(Number.isFinite(value) && value >= min && value <= max, value);
}
function color(value, fallback) {
  if (value === undefined) return fallback;
  return checked(typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value), value);
}

// Each level owns a small, fixed library. Runtime emissions and clock anchors
// never enter saved data, even when reloading a project from another version.
export function readAtmosphere(value) {
  if (value == null) return;
  const settings = record(value);
  const items = record(settings.effects);
  const effects = {};
  for (const [key, defaults] of Object.entries(effectDefaults)) {
    const item = record(items[key]);
    effects[key] = {
      color: color(item.color, defaults.color),
      size: range(item.size, 20, 250, defaults.size),
      duration: range(item.duration, 0.2, 5, defaults.duration),
      density: range(item.density, 10, 200, defaults.density),
    };
  }
  const weather = settings.weather ?? 'clear';
  return {
    hour: range(settings.hour, 0, 24, 12),
    cycle: settings.cycle === 0 ? 0 : range(settings.cycle, 5, 600, 0),
    weather: checked(typeof weather === 'string' && Object.hasOwn(weatherNames, weather), weather),
    fog: range(settings.fog, 0, 100, 0),
    light: range(settings.light, 0, 200, 100),
    lamps: range(settings.lamps, 0, 200, 100),
    tint: color(settings.tint, '#ffffff'),
    effects,
  };
}

export function hourAt(settings, seconds) {
  const offset = settings?.cycle ? (24 * Math.max(0, seconds - (settings.start ?? 0))) / settings.cycle : 0;
  return ((settings?.hour ?? 12) + offset) % 24;
}

export const atmosphereLabels = {
  clockHour: 'régler l’heure à {hour} h',
  cycleDay: 'faire durer une journée {seconds} s',
  readHour: 'heure de la journée',
  setWeather: 'choisir la météo {weather}',
  setFog: 'régler le brouillard à {density} %%',
  visualEffect: 'déclencher {effect} une fois',
  loopEffect: 'activer {effect} en continu',
  stopEffect: 'arrêter mon effet continu',
};

export function registerAtmosphere({ action, pure, num, choice, clamp }) {
  action(
    'clockHour',
    'Régler l’heure',
    'Choisis l’heure dans le jeu. Le soleil se lève à 6 h et se couche à 18 h. Si tu as activé le cycle, il repart de cette heure.',
    { hour: num('Heure', 22) },
    ({ game }, { hour }) => {
      Object.assign((game.atmosphere ??= {}), { hour: ((hour % 24) + 24) % 24, start: game.elapsed });
    },
  );
  action(
    'cycleDay',
    'Cycle jour et nuit',
    'Indique combien de secondes durent 24 h dans le jeu. Choisis une durée entre 5 et 600 secondes ou mets 0 pour garder une heure fixe.',
    { seconds: num('Durée du cycle', 12) },
    ({ game }, { seconds }) => {
      const hour = hourAt(game.atmosphere, game.elapsed);
      Object.assign((game.atmosphere ??= {}), {
        hour,
        start: game.elapsed,
        cycle: seconds <= 0 ? 0 : clamp(seconds, 5, 600),
      });
    },
  );
  pure(
    'readHour',
    'Lire l’heure',
    'Donne l’heure dans le jeu, entre 0 et 24. Par exemple, 18,5 correspond à 18 h 30.',
    {},
    { value: num('Heure') },
    ({ game }) => ({ value: hourAt(game.atmosphere, game.elapsed) }),
  );
  action(
    'setWeather',
    'Changer la météo',
    'Choisis la météo du niveau. Par exemple, fais tomber la neige quand le joueur atteint un sommet.',
    { weather: choice('Météo', Object.entries(weatherNames), 'snow') },
    ({ game }, { weather }) => {
      (game.atmosphere ??= {}).weather = weather;
    },
  );
  action(
    'setFog',
    'Modifier le brouillard',
    'Plus la valeur est élevée, moins on voit les objets au loin. Remets 0 pour éclaircir la vue.',
    { density: num('Brouillard', 70) },
    ({ game }, { density }) => {
      (game.atmosphere ??= {}).fog = clamp(density, 0, 100);
    },
  );
}

export function registerEffects({ action, choice }) {
  const options = Object.entries(effectNames);
  action(
    'visualEffect',
    'Déclencher un effet',
    'Déclenche une fois l’effet sur cet objet. Pour régler sa couleur, sa taille et sa durée, ouvre « Atelier » puis « Effets ».',
    { effect: choice('Effet', options) },
    ({ game, actor }, { effect }) => {
      const queue = (game.bursts ??= []);
      if (queue.length < 96) queue.push({ effect, id: actor.id, x: actor.x, y: actor.y, z: actor.z });
    },
  );
  action(
    'loopEffect',
    'Effet en continu',
    'L’effet suit cet objet, par exemple une traînée derrière un kart. Un nouvel effet continu remplace le précédent.',
    { effect: choice('Effet', options, 'trail') },
    ({ actor }, { effect }) => {
      actor.loopEffect = effect;
    },
  );
  action(
    'stopEffect',
    'Arrêter un effet',
    'Cet objet cesse de produire des particules. Celles déjà présentes disparaissent à la fin de leur durée de vie.',
    {},
    ({ actor }) => {
      delete actor.loopEffect;
    },
  );
}
