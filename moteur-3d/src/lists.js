// Named lists are shared by all scripts. Object entries store an ID, so a
// deleted clone can't be kept alive or modified through an old list entry.
const types = { Number: 'nombre', Text: 'texte', Vector: 'position', Object: 'objet' };
export const listLabels = {
  listLength: 'longueur de la liste {name}',
  listRead: '{output} n° {index}\nde la liste {name}',
  listDelete: 'supprimer le n° {index}\nde la liste {name}',
  listClear: 'vider la liste {name}',
};
for (const [type, label] of Object.entries(types)) {
  listLabels['append' + type] = 'ajouter ' + label + ' {item}\nà la liste {name}';
  listLabels['replace' + type] = 'dans {name} au n° {index}\nmettre ' + label + ' {item}';
}

export function registerLists({ action, pure, num, text, obj, vec, bool }) {
  const name = text('Liste', 'route');
  const index = num('N°', 1);
  function put(game, p, type, replace) {
    const lists = (game.lists ??= new Map());
    if (!lists.has(p.name) && !replace && lists.size < 128) lists.set(p.name, []);
    const list = lists.get(p.name);
    if (!list) return;
    const i = replace ? Math.trunc(p.index) - 1 : list.length;
    if (i < 0 || (replace && i >= list.length) || i >= 4096) return;
    list[i] = { type, value: type === 'Object' ? p.item?.id : p.item };
  }
  const ports = { Number: num('Nombre', 1), Text: text('Texte', 'A'), Vector: vec('Position'), Object: obj('Objet') };
  const articles = { Number: 'un nombre', Text: 'un texte', Vector: 'une position', Object: 'un objet' };
  for (const [type, item] of Object.entries(ports)) {
    action(
      'append' + type,
      'Ajouter ' + articles[type] + ' à la liste',
      'Ajoute une valeur en fin de liste. Tu peux conserver jusqu’à 4 096 valeurs par liste.',
      { item, name },
      ({ game }, p) => put(game, p, type, false),
    );
    action(
      'replace' + type,
      'Remplacer ' + articles[type] + ' dans la liste',
      'Remplace une valeur existante. Le premier élément porte le numéro 1.',
      { name, index, item },
      ({ game }, p) => put(game, p, type, true),
    );
  }
  pure(
    'listLength',
    'Longueur de la liste',
    'Nombre de valeurs mémorisées dans la liste.',
    { name },
    { value: num() },
    ({ game }, p) => ({ value: game.lists?.get(p.name)?.length ?? 0 }),
  );
  pure(
    'listRead',
    'Lire la liste',
    'Sélectionne le type à lire dans la liste. La première valeur porte le numéro 1.',
    { name, index },
    { ...ports, exists: bool('Présence'), type: text('Type') },
    ({ game }, p) => {
      const entry = game.lists?.get(p.name)?.[Math.trunc(p.index) - 1];
      if (!entry) return;
      const { type, value } = entry;
      return {
        type: types[type],
        exists: true,
        [type]: type === 'Object' ? game.objects.find((o) => o.id === value && !o.deleted) : value,
      };
    },
  );
  action(
    'listDelete',
    'Retirer de la liste',
    'Indique le numéro de l’élément à supprimer. Si tu supprimes le premier, le deuxième devient le premier et ainsi de suite.',
    { name, index },
    ({ game }, p) => {
      if (p.index >= 1) game.lists?.get(p.name)?.splice(Math.trunc(p.index) - 1, 1);
    },
  );
  action('listClear', 'Vider la liste', 'Oublie toutes les valeurs de cette liste.', { name }, ({ game }, p) =>
    game.lists?.delete(p.name),
  );
}
