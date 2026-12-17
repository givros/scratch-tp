export const toolLabels = {
  displayValue: 'afficher en {slot} {label}\nvaleur {value}',
  displayText: 'afficher en {slot} {label}\ntexte {value}',
  displayBar: 'jauge en {slot} {label}\n{value} sur {max}\ncouleur {tint}',
  hideSlot: 'effacer la zone {slot}',
  startClock: 'décompter {seconds} secondes',
  adjustClock: 'ajouter {seconds} s au décompte',
  timeLeft: 'secondes restantes',
  clockEnded: 'quand le décompte se termine',
  mouseHeld: 'clic gauche maintenu ?',
  clicked: 'quand je clique dans le jeu',
  pointerOnMap: 'souris sur le terrain ?',
  pointerPoint: 'point au sol sous la souris',
  cloneAt: 'créer un clone de {target}\nen {point}',
  cloneHere: 'cloner {target} ici',
  whenClone: 'quand je commence comme clone',
  isClone: 'suis-je un clone ?',
  removeClone: 'supprimer ce clone',
  newestClone: 'mon dernier clone',
  cloneCount: 'nombre de clones de {kind}',
  age: 'âge de {target} en s',
  setStat: 'pour {target}\nmettre {name} à {value}',
  addStat: 'pour {target}\najouter {value} à {name}',
  stat: '{name} de {target}',
  roam: 'patrouiller à vitesse {speed}\nvirage {turn} ° par s',
};

export function registerTools({ action, event, pure, choice, num, text, color, bool, vec, clamp }) {
  const slot = choice('Zone', [
    ['one', '1'],
    ['two', '2'],
    ['three', '3'],
  ]);
  const label = text('Titre', 'Points');
  const value = num();
  function display({ game }, p) {
    game.hud ??= {};
    game.hud[p.slot] = p;
  }
  action(
    'displayValue',
    'Afficher un nombre',
    'Actualise une des trois zones en haut du jeu. Utilise ce bloc à chaque image pour suivre une valeur.',
    { slot, label, value },
    display,
  );
  action(
    'displayText',
    'Afficher un texte',
    'Affiche un titre et un message pendant le jeu.',
    { slot, label, value: text('Message', 'Prêt') },
    display,
  );
  action(
    'displayBar',
    'Afficher une jauge',
    'Affiche la progression, la vie ou une réserve sous forme de barre.',
    {
      slot,
      label: text('Titre', 'Vie'),
      value: num('Valeur', 75),
      max: num('Maximum', 100),
      tint: color('Teinte', '#3ae696'),
    },
    ({ game }, p) => display({ game }, { ...p, ratio: clamp(p.value / Math.max(0.001, p.max), 0, 1) }),
  );
  action(
    'hideSlot',
    'Effacer une zone',
    'Retire un indicateur. Sans indicateur, le score par défaut revient.',
    { slot },
    ({ game }, p) => {
      if (game.hud) delete game.hud[p.slot];
    },
  );
  action(
    'startClock',
    'Lancer le décompte',
    'Lance ou relance un compte à rebours commun à tous les objets.',
    { seconds: num('Secondes', 45) },
    ({ game }, p) => {
      game.deadline = game.elapsed + Math.max(0, p.seconds);
    },
  );
  action(
    'adjustClock',
    'Modifier le décompte',
    'Accorde du temps supplémentaire, ou retire du temps avec une valeur négative.',
    { seconds: num('Secondes', 5) },
    ({ game }, p) => {
      game.deadline = (game.deadline ?? game.elapsed) + p.seconds;
    },
  );
  pure('timeLeft', 'Temps restant', 'Donne le temps restant avant la fin du décompte, arrondi à la seconde supérieure. Utilise ce nombre pour afficher le temps dans le jeu.', {}, { value }, ({ game }) => ({
    value: Math.ceil(Math.max(0, (game.deadline ?? 0) - game.elapsed)),
  }));
  event('clockEnded', 'Fin du décompte', 'La pile démarre une fois quand le décompte arrive à zéro. Accroche un bloc de victoire ou de défaite pour finir la partie.', {}, ({ game, state }) => {
    if (game.deadline == null || game.elapsed < game.deadline) {
      state.fired = false;
      return false;
    }
    if (state.fired) return false;
    return (state.fired = true);
  });
  pure('mouseHeld', 'Bouton gauche maintenu', 'Le résultat reste vrai tant que tu maintiens le bouton gauche de la souris enfoncé dans la scène.', {}, { value: bool() }, ({ game }) => ({
    value: game.pointer?.down,
  }));
  event('clicked', 'Clic de souris', 'Cette pile démarre une fois par clic gauche dans la scène 3D. Garde le bouton enfoncé pour vérifier que la pile ne redémarre pas.', {}, ({ game }) => game.pointer?.pressed);
  pure(
    'pointerOnMap',
    'Souris sur le sol',
    'Teste si la souris pointe sur le sol de la scène.',
    {},
    { value: bool() },
    ({ game }) => ({ value: !!game.pointer?.point }),
  );
  pure(
    'pointerPoint',
    'Position 3D de la souris',
    'Coordonnées au sol sous le pointeur. Hors de la carte, renvoie le centre.',
    {},
    { value: vec('Point') },
    ({ game }) => ({ value: game.pointer?.point }),
  );
}

export function registerInstances({ action, event, pure, change, num, text, bool, vec, obj, target, kind, clamp }) {
  action(
    'cloneAt',
    'Créer un clone',
    'Recopie le modèle et ses scripts à la position voulue pour cette partie. Limite de 100 clones actifs.',
    { target, point: vec('Position') },
    ({ game, actor }, p) => game.api.spawn(actor, p.target, p.point),
  );
  action(
    'cloneHere',
    'Créer un clone ici',
    'Crée une copie visible de la cible à ma position.',
    { target },
    ({ game, actor }, p) => game.api.spawn(actor, p.target, actor),
  );
  event(
    'whenClone',
    'Au début du clone',
    'Lance les instructions de la copie dès sa première image.',
    {},
    ({ actor, frame }) => actor.birthTick === frame.tick,
  );
  pure(
    'isClone',
    'Est un clone',
    'Vrai uniquement pour une copie créée durant cette partie.',
    {},
    { value: bool() },
    ({ actor }) => ({ value: actor.birthTick != null }),
  );
  action('removeClone', 'Supprimer le clone', 'Retire uniquement la copie qui exécute ce bloc.', {}, ({ actor, game }) =>
    game.api.despawn(actor),
  );
  pure(
    'newestClone',
    'Dernier clone créé',
    'Dernière copie créée par cet objet, tant qu’elle existe.',
    {},
    { value: obj() },
    ({ actor, game }) => ({ value: game.objects.find((o) => o.id === actor.lastClone && !o.deleted) }),
  );
  pure(
    'cloneCount',
    'Nombre de clones',
    'Compte les copies actives de ce type.',
    { kind },
    { value: num() },
    ({ game }, p) => ({ value: game.objects.filter((o) => o.birthTick != null && !o.deleted && o.kind === p.kind).length }),
  );
  function setStat(o, name, value) {
    const stats = (o.stats ??= new Map());
    if (stats.size < 512 || stats.has(name)) stats.set(name, value);
  }
  change(
    'setStat',
    'Fixer un attribut',
    'Mémorise une valeur pour la cible choisie. Par exemple, donne à chaque adversaire ses propres points de vie.',
    { name: text('Nom', 'vie'), value: num('Valeur', 100) },
    (o, p) => setStat(o, p.name, p.value),
  );
  change(
    'addStat',
    'Modifier un attribut',
    'Ajoute un nombre à la valeur de la cible. Par exemple, mets −1 pour retirer un point de vie à un seul adversaire.',
    { name: text('Nom', 'vie'), value: num('Valeur', -1) },
    (o, p) => setStat(o, p.name, (o.stats?.get(p.name) ?? 0) + p.value),
  );
  pure(
    'stat',
    'Lire un attribut',
    'Donne la valeur mémorisée pour cette cible. Si tu n’as encore rien enregistré sous ce nom, le résultat vaut zéro.',
    { name: text('Nom', 'vie'), target },
    { value: num() },
    (_, p) => ({ value: p.target?.stats?.get(p.name) ?? 0 }),
  );
  pure('age', 'Âge', 'Indique depuis combien de secondes la cible existe. Tu peux t’en servir pour supprimer un clone après quelques secondes.', { target }, { value: num() }, ({ frame }, p) => ({
    value: Math.max(0, (frame.tick - (p.target?.birthTick ?? 0)) / 60),
  }));
  action(
    'roam',
    'Patrouiller',
    'Avance en courbe et change automatiquement de direction devant un obstacle ou un bord.',
    { speed: num('Vitesse', 3), turn: num('Virage', 20) },
    ({ actor, frame, game }, p) => {
      const step = clamp(p.speed, -40, 40) * frame.dt;
      actor.yaw = (actor.yaw + p.turn * frame.dt) % 360;
      const a = (actor.yaw * Math.PI) / 180,
        { x, z } = actor;
      game.api.move(actor, Math.sin(a) * step, Math.cos(a) * step);
      if (Math.hypot(actor.x - x, actor.z - z) < Math.abs(step) * 0.85) actor.yaw = (actor.yaw + 129) % 360;
    },
  );
}
