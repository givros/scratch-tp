// The same data drives the visual editor, the play surface and saved level files.
export const screenKinds = ['menu', 'hud', 'win', 'lose'];
export const screenActions = {
  menu: ['start', 'signal', 'exit'],
  hud: ['signal', 'menu', 'restart', 'exit'],
  win: ['restart', 'next', 'exit'],
  lose: ['restart', 'exit'],
};

const control = (text, action, signal = 'départ') => ({ text, action, signal });
export function defaultScreens() {
  const end = (title, color) => ({
    enabled: false,
    title,
    caption: '',
    color,
    score: true,
    buttons: [control('Rejouer', 'restart'), control('Quitter', 'exit')],
  });
  return {
    menu: {
      enabled: false,
      title: 'Mon aventure',
      caption: '',
      color: '#7650ed',
      score: false,
      buttons: [control('Jouer', 'start')],
    },
    hud: {
      enabled: false,
      color: '#7650ed',
      widgets: [{ slot: 2, kind: 'inventory', ...control('Sac', 'signal') }],
    },
    win: end('Victoire !', '#00875f'),
    lose: end('Partie terminée', '#be3b61'),
  };
}

// A signal from the opening menu can grant items or initialise the level.
// Resuming must never run those actions a second time.
export function pauseScreen({ menu, hud }) {
  const buttons = [control('Reprendre', 'start')];
  const exit = menu.enabled && menu.buttons.find((button) => button.action === 'exit');
  if (exit) buttons.push(exit);
  return {
    title: 'Partie en pause',
    color: menu.enabled ? menu.color : hud.color,
    score: menu.enabled && menu.score,
    buttons,
  };
}

function check(condition) {
  if (!condition) throw new TypeError('Écran de jeu invalide. Vérifie ses textes, ses boutons et leurs emplacements.');
}
function label(value, length, fallback) {
  check(typeof value === 'string' && value.length <= length && !/[\x00-\x1f\x7f]/.test(value));
  return value.trim() || fallback;
}
function readButton(button, kind) {
  check(button && screenActions[kind].includes(button.action));
  return control(label(button.text, 22, 'Action'), button.action, label(button.signal, 40, 'départ'));
}

export function readScreens(value) {
  if (value == null) return;
  check(typeof value === 'object' && !Array.isArray(value));
  const result = defaultScreens();
  for (const kind of screenKinds) {
    if (!Object.hasOwn(value, kind)) continue;
    const source = value[kind],
      target = result[kind];
    check(source && typeof source.enabled === 'boolean');
    check(typeof source.color === 'string' && /^#[\da-f]{6}$/i.test(source.color));
    target.enabled = source.enabled;
    target.color = source.color;
    if (kind === 'hud') {
      check(Array.isArray(source.widgets) && source.widgets.length <= 5);
      const used = new Set();
      target.widgets = source.widgets.map((widget) => {
        check(widget && ['inventory', 'score', 'text', 'button'].includes(widget.kind));
        const { slot, kind: type } = widget;
        check(Number.isInteger(slot) && slot >= 0 && slot < 5 && !used.has(slot));
        used.add(slot);
        if (type === 'inventory' || type === 'score') {
          check(!used.has(type));
          used.add(type);
        }
        return { slot, kind: type, ...readButton(widget, kind) };
      });
    } else {
      target.title = label(source.title, 40, target.title);
      target.caption = label(source.caption, 100, '');
      check(typeof source.score === 'boolean');
      target.score = source.score;
      check(Array.isArray(source.buttons) && source.buttons.length >= 1 && source.buttons.length <= 3);
      target.buttons = source.buttons.map((button) => readButton(button, kind));
      if (kind === 'menu') check(target.buttons.some(({ action }) => action === 'start' || action === 'signal'));
    }
  }
  return result;
}

export const screenLabels = {
  inventoryAdd: 'ajouter {amount} {item} à l’inventaire',
  inventoryCount: 'nombre de {item} dans l’inventaire',
  inventoryClear: 'vider l’inventaire',
  inventoryVisible: '{mode} l’inventaire',
};

const itemName = (value) => String(value).trim().slice(0, 40);
export function registerScreens({ action, pure, text, num, choice, clamp }) {
  const item = text('Objet', 'Clé');
  action(
    'inventoryAdd',
    'Modifier l’inventaire',
    'Indique le nom de l’objet et la quantité à ajouter au sac. Pour retirer une clé, garde le nom « Clé » et choisis −1 comme quantité.',
    { amount: num('Quantité', 1), item },
    ({ game }, p) => {
      const inventory = (game.inventory ??= new Map());
      const name = itemName(p.item);
      if (!name || (!inventory.has(name) && inventory.size >= 100)) return;
      const count = clamp((inventory.get(name) ?? 0) + Math.trunc(p.amount), 0, 999999);
      if (count) inventory.set(name, count);
      else inventory.delete(name);
    },
  );
  pure(
    'inventoryCount',
    'Compter un objet dans le sac',
    'Place ce nombre dans une comparaison. Par exemple, ouvre la porte si le nombre de clés dépasse zéro.',
    { item },
    { value: num('Quantité') },
    ({ game }, p) => ({ value: game.inventory?.get(itemName(p.item)) ?? 0 }),
  );
  action(
    'inventoryClear',
    'Vider le sac',
    'Retire tous les objets du sac. Tu peux ainsi repartir les mains vides au début d’une manche.',
    {},
    ({ game }) => (game.inventory ??= new Map()).clear(),
  );
  action(
    'inventoryVisible',
    'Afficher ou masquer le sac',
    'Choisis « montrer » ou « cacher » pour afficher ou masquer le bouton du sac. Quand le joueur choisit un objet, le jeu envoie un signal qui porte le nom de cet objet.',
    {
      mode: choice('Action', [
        ['show', 'montrer'],
        ['hide', 'cacher'],
      ]),
    },
    ({ game }, p) => {
      game.inventoryVisible = p.mode === 'show';
    },
  );
}
