import { numbers } from '../blocks.js';
import { suggestClips } from '../player.js';
import { studioBlock as b } from '../studio-blocks.js';
import { routeGates } from './tracks.js';
import { stack, condition, lesson, question } from './code-steps.js';

const start = (...parts) => stack(b('playerStart'), ...parts);
const tick = (...parts) => stack(b('playerTick'), ...parts);
const sound = (effect) => b('soundEffect', { effect });
const end = (RESULT) => ({ type: 'game_end', fields: { RESULT } });
const number = (slot, label, value) => b('displayValue', { slot, label, value });
const text = (slot, label, value) => b('displayText', { slot, label, value });

function racing(project, kart, circuit) {
  const gates = routeGates(project);
  if (gates.length < (circuit ? 5 : 1)) return [];
  const [first, second, third, fourth, finish] = gates;
  const laps = circuit ? 2 : 1;
  const route = (count) =>
    start(
      b('startRace', { laps }),
      ...gates.slice(0, count).map((gate) => b('addGate', { target: gate.id, width: 8 })),
    );
  const drive = (...extra) => tick(b('driveKart'), b('kartCamera'), ...extra);
  const controls = drive(b('checkRace'));
  const reset = () => stack(b('playerJump', { key: 'r' }), b('resetKart'));
  const speed = () => number('one', 'km/h', b('kartSpeed'));
  const dashboard = (...extra) =>
    tick(
      speed(),
      circuit
        ? text('two', 'Tour', b('lapStatus'))
        : b('displayBar', { slot: 'two', label: 'Turbo', value: b('kartState', { output: 'charge' }), max: 100 }),
      ...extra,
    );
  const clock = dashboard(text('three', 'Chrono', b('raceClock')));
  const victory = stack(b('raceFinished'), sound('success'), end('win'));
  const moved = new WeakSet();
  const drained = new WeakSet();
  const add = (blocks, focus, content) => lesson(kart, blocks, focus, content);
  const intro = [
    add(tick(), ['playerTick'], {
      title: 'Quand lire le clavier ?',
      why: `Pour piloter ${kart.name}, tu dois pouvoir accélérer et freiner en pleine course. Le jeu doit donc vérifier les touches en permanence.`,
      actions: [
        'Dans Joueur, attrape « à chaque image du joueur » par son bord gauche.',
        'Glisse ce bloc jaune sur la grille et relâche-le en haut à gauche.',
      ],
      test: 'Tu vois un bloc avec une bosse en haut. Il commencera ta pile de conduite.',
      hint: '« Au départ du joueur » ne se déclenche qu’une fois. Cherche les mots « à chaque image ».',
    }),
    add(tick(b('driveKart')), ['driveKart'], {
      title: 'Faire rouler le kart',
      why: 'À chaque image, le jeu exécute les blocs placés sous ce bloc jaune. Il pourra ainsi réagir dès que tu appuies sur une flèche.',
      actions: [
        'Dans Course, glisse « conduire avec ZQSD » juste sous le bloc jaune.',
        'Relâche quand les deux encoches se rejoignent. Garde les réglages proposés.',
      ],
      test: 'Maintiens ↑ pour avancer puis ↓ pour freiner. Les flèches fonctionnent aussi en mode ZQSD.',
      hint: 'Déplace le bloc jaune sur la grille. Si le bloc bleu reste derrière, accroche-le à nouveau.',
      observe: (_, o) => o.kart?.speed > 0,
      waiting: 'Maintiens ↑ pour quitter la ligne de départ.',
    }),
    add(drive(), ['kartCamera'], {
      title: circuit ? 'Voir le prochain virage' : 'Garder le portique en vue',
      why: 'Pour viser le milieu du prochain portique, place la caméra derrière le kart. Elle suivra ses changements de direction.',
      actions: ['Dans Course, accroche « caméra de poursuite » sous « conduire avec ZQSD ».'],
      test: 'Maintiens ↑ et donne un petit coup de →. La vue doit tourner avec le kart.',
      hint: 'À l’arrêt, le kart ne tourne pas. Commence par accélérer.',
      observe: (g, o) =>
        g.camera.target === o.id &&
        g.camera.mode === 'thirdPerson' &&
        Math.abs(o.kart?.steer) > 0.1 &&
        o.kart.speed > 0,
      waiting: 'Avance avec ↑ et tourne brièvement avec → ou ←.',
    }),
    question(
      kart,
      'Éviter un retour sans fin',
      'Tu veux pouvoir revenir au départ avec R si tu sors de la piste.',
      'Que se passerait-il si tu mettais le retour juste sous la caméra dans la pile de conduite ?',
      ['Il faudrait appuyer sur R.', 'Le kart reviendrait au départ à chaque image.', 'La caméra resterait au départ.'],
      1,
      'Toute la pile se répète. Il faut une pile séparée pour que le retour attende la touche R.',
      'Relis le bloc jaune tout en haut de la pile. Parle-t-il de la touche R ?',
    ),
    add(b('playerJump', { key: 'r' }), ['playerJump'], {
      title: 'Réserver une touche de secours',
      why: 'Un événement commence une pile au moment précis où il se produit. Ici, cet événement sera un appui sur R.',
      actions: [
        'Dans Joueur, pose « quand le joueur appuie sur Espace » à droite de la conduite.',
        'Ouvre le menu « Espace » du nouveau bloc et choisis R.',
      ],
      test: 'Les deux blocs jaunes sont séparés. Le nouveau porte la lettre R.',
      hint: 'Garde Espace disponible pour les dérapages. La touche de secours doit être R.',
    }),
    add(reset(), ['resetKart'], {
      title: 'Revenir sur la piste',
      why: 'Aucun portique ne compte encore. Pour le moment, le point de retour est donc la position du kart au départ.',
      actions: ['Dans Course, emboîte « revenir au dernier portique » sous l’événement de la touche R.'],
      test: 'Avance un peu avec ↑. Relâche ↑ puis appuie brièvement sur R. Le kart doit revenir au départ et s’arrêter.',
      hint: 'Si tu gardes ↑ appuyée, le kart repart tout de suite après le retour.',
      observe(g, o) {
        const d = Math.hypot(o.x - kart.x, o.z - kart.z);
        if (d > 0.4) moved.add(g);
        return moved.has(g) && d < 0.05 && o.kart?.speed === 0;
      },
      waiting: 'Éloigne-toi du départ, relâche les flèches puis appuie sur R.',
    }),
    add(tick(speed()), ['playerTick', 'displayValue', 'kartSpeed'], {
      title: 'Construire le compteur de vitesse',
      why: 'Le bloc rond de vitesse donne une nouvelle mesure à chaque image. Utilise-le pour alimenter ton compteur.',
      actions: [
        'Dans Joueur, pose « à chaque image du joueur » à part.',
        'Dans Interface, accroche « afficher en 1 Points » avec la ligne « valeur » sous ce nouveau bloc jaune. Remplace Points par km/h.',
        'Dans Course, dépose le bloc rond « vitesse en km/h » sur le 0 de la ligne « valeur ».',
      ],
      test: 'Accélère avec ↑. Le nombre augmente. Freine avec ↓ et regarde-le diminuer.',
      hint: 'Le bloc « afficher » avec la ligne « texte » ressemble au bon bloc. Cherche celui qui indique « valeur ».',
      observe: (g) => g.hud?.one?.value > 0,
      waiting: 'Accélère et regarde le compteur dans la scène.',
    }),
  ];

  const turbo = [
    add(dashboard(), ['displayBar', 'kartState'], {
      title: 'Montrer la réserve de turbo',
      why: 'Le turbo donne un coup d’accélérateur, puis sa réserve se vide. Une barre permet de voir ce qui reste.',
      actions: [
        'Dans Interface, accroche « jauge en 1 Vie » sous la vitesse. Choisis la zone 2 et écris Turbo à la place de Vie.',
        'Dans Course, glisse « Charge (%) du kart » sur 75. Garde 100 comme maximum.',
      ],
      test: 'Maintiens ↑ et appuie sur Maj. La vitesse augmente et la barre de turbo se vide.',
      hint: 'Si la vitesse disparaît, vérifie les numéros. Le compteur occupe la zone 1 et la jauge la zone 2.',
      observe: (g, o) => o.kart?.turbo > 0 && g.hud?.two?.value === 0,
      waiting: 'Appuie sur Maj pendant que tu roules.',
    }),
    add(dashboard(), [], {
      title: 'Recharger en dérapant',
      why: 'La jauge mesure aussi la recharge. Vérifie que le jeu récompense les dérapages en virage.',
      actions: [
        'Lance un essai, avance avec ↑ et appuie sur Maj pour vider la jauge.',
        'Garde ↑ enfoncée. Ajoute Espace et tourne un instant avec →.',
      ],
      test: 'La jauge remonte pendant le dérapage. Relâche Espace et compare.',
      hint: 'Il faut déjà rouler assez vite. Si tu sors de la piste, relâche les flèches et utilise R.',
      observe(g, o) {
        if (o.kart?.charge === 0) drained.add(g);
        return drained.has(g) && g.hud?.two?.value > 0;
      },
      waiting: 'Vide la jauge avec Maj, puis garde ↑ et Espace enfoncées en tournant.',
    }),
  ];
  const prepare = [
    add(route(0), ['playerStart', 'startRace'], {
      title: circuit ? 'Préparer deux tours' : 'Organiser un sprint',
      why: circuit
        ? 'À chaque partie, la course repart du premier tour. Cette remise à zéro doit se produire une seule fois.'
        : 'Transforme ta piste en course contre la montre. Un seul passage sous le portique suffira pour terminer.',
      actions: [
        'Dans Joueur, commence une pile à part avec « au départ du joueur ». Laisse de la place dessous.',
        circuit
          ? 'Dans Course, accroche « préparer une course » et garde 2 tours.'
          : 'Dans Course, accroche « préparer une course » et remplace 2 par 1.',
      ],
      test: 'La préparation est seule sous « au départ du joueur ». La conduite reste dans sa propre pile.',
      hint: 'Si tu prépares la course à chaque image, le compteur revient sans cesse au premier tour.',
    }),
    add(route(1), ['addGate'], {
      title: circuit ? 'Choisir le premier contrôle' : 'Indiquer la ligne d’arrivée',
      why: circuit
        ? `Le damier est juste devant toi. Le compter dès le départ donnerait un tour gratuit. Le premier contrôle sera « ${first.name} », plus loin sur la ligne droite.`
        : 'Le kart voit le portique comme un objet. Il faut aussi le déclarer dans la liste des passages à compter.',
      actions: [
        'Dans Course, accroche « ajouter le portique » sous « préparer une course ».',
        `Dans le menu « moi-même », choisis « ${first.name} ». Garde 8 en largeur.`,
      ],
      test: `Le nom « ${first.name} » apparaît dans le bloc. La largeur donne la distance entre les deux poteaux.`,
      hint: 'Ouvre le petit menu dans le bloc bleu. Cliquer sur le portique dans la scène changerait l’objet que tu programmes.',
      ordered: true,
    }),
  ];
  const speedClock = add(clock, ['displayText', 'raceClock'], {
    title: 'Chronométrer le trajet',
    why: 'Le chrono démarre quand le kart bouge. Pour suivre ton temps, il faut actualiser son affichage aussi souvent que la vitesse.',
    actions: [
      `Dans Interface, prends « afficher en 1 Points » avec la ligne « texte ». Accroche-le sous ${circuit ? 'le bloc qui affiche Tour' : 'la jauge du turbo'}.`,
      'Remplace 1 par 3 et Points par Chrono. Dans Course, glisse « chrono formaté » sur « Prêt ».',
    ],
    test: 'Reste immobile, puis avance avec ↑. Le chrono commence à défiler dès le premier mouvement.',
    hint: 'Le bloc « chrono formaté » contient des minutes, des secondes et des centièmes. Il entre dans une case de texte.',
    observe: (g, o) => !!g.hud?.three && o.race?.elapsed > 0.2,
    waiting: 'Démarre avec ↑ pour lancer le chrono.',
  });
  const control = add(controls, ['checkRace'], {
    title: 'Détecter le passage',
    why: 'La liste indique où passer. Il manque encore un test pour savoir si le kart vient de franchir la ligne dans le bon sens.',
    actions: [
      'Retrouve la pile de conduite, celle qui contient la caméra.',
      'Dans Course, accroche « vérifier le passage » sous « caméra de poursuite ».',
    ],
    test: circuit
      ? `Maintiens ↑. Passe le damier puis franchis « ${first.name} ». Comme la liste contient un seul portique, le compteur passe déjà à 2 / 2.`
      : 'Maintiens ↑ jusqu’au portique. Le jeu valide ton passage au moment où tu franchis la ligne.',
    hint: 'Place le test dans la pile qui déplace le kart. Il doit lire la nouvelle position juste après la conduite.',
    observe: (_, o) => o.race?.crossings > 0,
    waiting: `Maintiens ↑ jusqu’à « ${first.name} ».`,
  });
  const cheer = add(stack(b('raceFinished'), sound('success')), ['raceFinished', 'soundEffect'], {
    title: 'Faire sonner l’arrivée',
    why: 'Un événement peut aussi venir du jeu. Celui-ci se déclenche quand le kart finit le tout dernier tour.',
    actions: [
      'Dans Course, pose « quand je finis la course » à part.',
      'Dans Sons, accroche « jouer le son Pièce » dessous. Remplace Pièce par Victoire.',
    ],
    test: 'Le son est seul sous le bloc jaune de fin de course. Tu vas ajouter une deuxième action à cet endroit.',
    hint: '« Quand je termine un tour » sonnerait à la fin de chaque tour, même s’il en reste un.',
  });
  const win = add(victory, ['game_end'], {
    title: 'Arrêter le jeu à l’arrivée',
    why: 'Après le signal sonore, le joueur doit pouvoir lire son résultat sans que le kart continue sa route.',
    actions: ['Dans Jeu, accroche « fin du jeu » sous le son Victoire. Choisis « victoire ».'],
    test: circuit
      ? `Franchis « ${first.name} » avec ↑. Maintiens ↓ pour repasser en arrière. Reviens en marche avant avec ↑. Tu dois gagner au deuxième passage en avant.`
      : 'Garde ↑ enfoncée jusqu’au portique, sans utiliser le turbo. À la victoire, retiens le temps affiché.',
    hint: circuit
      ? 'Le retour en arrière ne compte pas. Attends que le portique réapparaisse devant toi avant de repartir avec ↑.'
      : 'Si le chrono continue après la ligne, vérifie que la fin du jeu est sous « quand je finis la course ».',
    observe: (g) => g.outcome === 'win',
    waiting: circuit ? 'Passe deux fois sous le même portique en marche avant.' : 'Traverse le portique avec ↑.',
  });
  if (!circuit) {
    return [
      ...intro,
      ...turbo,
      ...prepare,
      control,
      speedClock,
      cheer,
      win,
      question(
        kart,
        'Choisir un essai équitable',
        'Tu veux savoir combien de temps le turbo te fait gagner.',
        'Que dois-tu changer entre les deux essais pour mesurer son effet ?',
        ['La piste et le kart', 'La vitesse maximale et le turbo', 'Seulement l’utilisation de Maj'],
        2,
        'En gardant la même piste et le même kart, tu peux attribuer la différence de temps au turbo.',
        'Imagine que le portique soit deux fois plus proche au second essai. Pourrais-tu encore comparer tes chronos ?',
      ),
      add(clock, [], {
        title: 'Battre ton premier chrono',
        why: 'Tu as programmé un jeu complet. Sers-toi de ton compteur et de la jauge pour comparer deux départs.',
        actions: ['Relance le sprint. Maintiens ↑ et appuie sur Maj dès le départ. Garde la même trajectoire.'],
        test: 'À la victoire, compare le chrono à celui obtenu sans turbo. Un temps plus petit signifie que tu as été plus rapide.',
        hint: 'Le turbo se consomme en un seul appui. La barre vide confirme que tu l’as utilisé.',
        observe: (g, o) => g.outcome === 'win' && o.kart?.charge < 1,
        waiting: 'Utilise Maj, puis tiens ↑ jusqu’à la victoire.',
      }),
    ];
  }
  return [
    ...intro,
    ...prepare,
    add(dashboard(), ['displayText', 'lapStatus'], {
      title: 'Afficher le tour en cours',
      why: 'Le message « 1 / 2 » indique au pilote qu’il roule dans le premier des deux tours.',
      actions: [
        'Dans Interface, prends « afficher en 1 Points » avec la ligne « texte ». Accroche-le sous le bloc qui affiche les km/h.',
        'Choisis la zone 2 et remplace Points par Tour.',
        'Dans Course, glisse « tour actuel / total » à la place de « Prêt ».',
      ],
      test: `Franchis « ${first.name} » avec ↑. Le compteur reste à 1 / 2. Il manque la détection du passage.`,
      hint: 'La vitesse occupe la zone 1. Si elle disparaît, donne le numéro 2 au nouveau bloc.',
      observe: (g, o) => !!g.hud?.two && o.race?.gates.length === 1 && o.z < first.z,
      waiting: `Traverse le damier et continue jusqu’à « ${first.name} ».`,
    }),
    control,
    add(stack(b('gatePassed'), sound('pop')), ['gatePassed', 'soundEffect'], {
      title: 'Vérifier le sens de passage',
      why: 'Un son court va te dire exactement quand le jeu valide un portique. Il doit rester silencieux si tu recules.',
      actions: [
        'Dans Course, pose « au passage d’un portique » à part.',
        'Dans Sons, accroche « jouer le son » sous ce bloc jaune et choisis Bulle.',
      ],
      test: `Avance avec ↑ sous « ${first.name} » jusqu’au son. Garde ↓ enfoncée pour repasser en marche arrière. Le retour doit rester silencieux.`,
      hint: 'Le kart freine avant de reculer. Garde ↓ enfoncée jusqu’à voir le portique devant toi.',
      observe: (_, o) => o.race?.crossings === 1 && o.kart?.speed < 0 && o.z > first.z,
      waiting: 'Traverse en marche avant, puis recule pour repasser sous le portique.',
    }),
    cheer,
    win,
    add(route(2), ['addGate'], {
      title: 'Fermer le raccourci',
      why: 'Tu as gagné en faisant un aller-retour sur une seule ligne droite. Un deuxième contrôle obligera le pilote à prendre le virage.',
      actions: [
        `Retrouve « au départ du joueur ». Dans Course, accroche « ajouter le portique » sous « ${first.name} ».`,
        `Choisis « ${second.name} » à la place de « moi-même ».`,
      ],
      test: `Passe sous « ${first.name} ». Le compteur reste à 1 / 2. Le prochain contrôle est le portique bleu « ${second.name} ».`,
      hint: 'Si le tour change trop tôt, vérifie que les deux portiques appartiennent à la même pile et que leurs noms diffèrent.',
      ordered: true,
      observe: (_, o) => o.race?.crossings === 1 && o.race.next === 1 && !o.race.completed,
      waiting: 'Passe le damier et continue tout droit jusqu’au premier contrôle.',
    }),
    add(route(4), ['addGate'], {
      title: 'Imposer le trajet de retour',
      why: 'Les deux prochains contrôles obligent le kart à passer de l’autre côté du circuit avant de revenir vers le damier.',
      actions: [
        `Dans Course, accroche « ajouter le portique » sous « ${second.name} ». Sélectionne « ${third.name} ».`,
        `Accroche un autre exemplaire sous « ${third.name} » et choisis « ${fourth.name} ».`,
      ],
      test: `Lis les quatre noms du haut vers le bas. Tu dois avoir ${[first, second, third, fourth].map((o) => o.name).join(', ')}.`,
      hint: 'Si tu manques de place, fais glisser le fond de la grille pour remonter les piles.',
      ordered: true,
    }),
    add(route(5), ['addGate'], {
      title: 'Terminer sur le damier',
      why: 'Le tour ne compte qu’au dernier contrôle de la liste. Le damier doit donc venir en dernier même si tu le vois dès le départ.',
      actions: [`Dans Course, accroche « ajouter le portique » sous « ${fourth.name} ». Choisis « ${finish.name} ».`],
      test: 'Vérifie que la pile commence par la préparation de la course, suivie de cinq portiques, tous différents.',
      hint: `« ${finish.name} » correspond au damier entre le dernier virage et le premier contrôle.`,
      ordered: true,
    }),
    speedClock,
    add(route(5), [], {
      title: 'Prendre le premier virage',
      why: 'Le circuit est prêt. Essaie maintenant de valider deux contrôles dans le bon ordre, sans revenir sur tes pas.',
      actions: [
        `Avec ↑, franchis « ${first.name} ». Relâche brièvement ↑ et commence à tourner avec → dès que tu passes sous le portique.`,
        `Dès que tu fais face à « ${second.name} », relâche → et accélère avec ↑ pour passer dessous.`,
      ],
      test: `Le deuxième son valide cette étape. Pour gagner la course, passe ensuite sous « ${third.name} », « ${fourth.name} » et le damier. Refais le même trajet au deuxième tour.`,
      hint: 'Si tu rates le virage, relâche les flèches et appuie sur R. Tu repars du dernier contrôle validé.',
      ordered: true,
      observe: (_, o) => o.race?.crossings >= 2 && o.race.gates.length === 5,
      waiting: 'Valide les deux premiers contrôles en suivant la route vers la droite.',
    }),
  ];
}

export function playCount(id) {
  return { race: 19, 's-kart': 17, run: 28, 's-run': 17, paint: 28, 's-paint': 17 }[id];
}

export function playCode(project) {
  const { id } = project.tutorial;
  const player = project.objects.find((o) => o.player);
  if (!player) return [];
  if (id === 'race' || id === 's-kart') return racing(project, player, id === 'race');
  if (id === 'run' || id === 's-run') return running(project, player, id === 'run');
  if (id === 'paint' || id === 's-paint') return painting(project, player, id === 'paint');
  return [];
}

function running(project, hero, endless) {
  const name = hero.name;
  const add = (blocks, focus, content) => lesson(hero, blocks, focus, content);
  const camera = b('thirdPerson', { distance: 6.25, height: 2.08, pitch: 14 });
  const lanes = b('raceLanes', { count: 3, width: 3, seconds: 0.24 });
  const speed = b('raceSpeed', {
    mode: endless ? 'track' : 'world',
    speed: endless ? 6.5 : 4,
    limit: endless ? 10.5 : 6,
    rate: 0.14,
  });
  const gait = endless ? [b('locomotion', suggestClips(hero.clips))] : [];
  const controls = (...extra) => tick(speed, lanes, ...extra, ...gait);
  const jump = b('raceJump');
  const slide = b('raceSlide');
  const rows = b('raceRows');
  const scroll = (kind) => b('raceScroll', { kind, span: 72 });
  const collect = b('collect', { kind: 'coin', points: 1 });
  const prizes = (...extra) => stack(b('scoreChanged'), condition(b('isPlayer'), ...extra));
  const meters = number('one', 'Distance (m)', b('floor', { value: b('raceDistance') }));
  const coins = number('two', 'Pièces', { type: 'game_score' });
  const life = () => b('getNumber', { name: 'vies' });
  const bar = () => b('displayBar', { slot: 'three', label: 'Vies', value: life(), max: 3, tint: '#ff5373' });
  const hit = (...extra) => stack(b('raceHit'), condition(b('isPlayer'), ...extra));
  const damage = (...extra) => hit(b('increment', { name: 'vies', delta: -1 }), ...extra);
  const signal = (...extra) => damage(bar(), sound('mistake'), ...extra);
  const lost = (...extra) => condition(b('atMost', { a: life(), b: 0 }), ...extra);
  const finalHit = (...extra) => signal(lost(end('lose')), ...extra);
  const scrolled = (game, kind) =>
    game.objects.some(
      (o) => o.kind === kind && o.z > project.objects.find((original) => original.id === o.id)?.z + 0.5,
    );
  const intro = [
    add(start(), ['playerStart'], {
      title: 'Préparer le départ',
      why: endless
        ? `${name} court sur les toits. Tu vas lui apprendre à éviter des obstacles et à récupérer des pièces. Commence par préparer sa vue.`
        : `Sur les trois voies, une pièce attend ${name} à droite et une barrière bloque la gauche. Avant de courir, il faut voir la piste.`,
      actions: [
        'Dans Joueur, attrape « au départ du joueur » par le bord gauche.',
        'Glisse ce bloc jaune sur la grille et relâche-le en haut à gauche.',
      ],
      test: 'La pile commencera dès que tu lanceras le jeu. Pour l’instant, elle ne contient aucune action.',
      hint: 'Cherche « au départ du joueur ». Il faudra placer la caméra une seule fois au début de la partie.',
    }),
    add(start(camera), ['thirdPerson'], {
      title: 'Voir les trois voies',
      why: 'Une caméra un peu surélevée permet de repérer les obstacles sans que le casque cache la route.',
      actions: [
        'Dans Joueur, glisse « caméra derrière le joueur » sous le bloc jaune. Relâche dès que les encoches se rejoignent.',
        'Mets 6.25 en distance, 2.08 en hauteur et 14 en angle.',
      ],
      test: `Tu dois voir le dos de ${name} au centre et de la place pour passer à gauche comme à droite.`,
      hint: 'Utilise le point pour les décimales. Si la caméra reste loin, déplace le bloc jaune et vérifie que le bloc bleu le suit.',
      observe: (g, o) => g.camera.target === o.id && g.camera.mode === 'thirdPerson',
    }),
  ];
  if (!endless) {
    intro.push(
      add(start(camera, b('cameraAngle', { yaw: 0, pitch: 14 })), ['cameraAngle'], {
        title: 'Garder la piste dans l’axe',
        why: 'Si la caméra tourne autour du personnage, la gauche de la piste peut se retrouver à droite de l’écran. Fixe sa direction.',
        actions: [
          'Dans Caméra, accroche « caméra direction » sous « caméra derrière le joueur ».',
          'Écris 0 en direction pour regarder le fond de la piste et 14 en inclinaison pour voir le sol.',
        ],
        test: 'Pendant l’essai, maintiens le clic gauche sur la scène et déplace la souris de gauche à droite. La piste reste dans l’axe du personnage.',
        hint: 'Le premier nombre règle le côté vers lequel tu regardes. Le second permet de regarder vers le bas.',
        observe: (g) => g.camera.yaw === 0,
        waiting: 'Vérifie que la direction est bien réglée sur 0.',
      }),
    );
  }
  intro.push(
    add(tick(), ['playerTick'], {
      title: 'Écouter le clavier pendant la partie',
      why: 'Le joueur peut changer de voie à tout instant. Pour ne manquer aucun appui, le jeu doit lire les touches à chaque image.',
      actions: [
        'Dans Joueur, pose « à chaque image du joueur » à droite de la pile de caméra. Laisse de la place dessous.',
      ],
      test: 'Tu vois deux départs de pile jaunes. Le premier prépare la vue, le second va commander le personnage.',
      hint: 'Laisse la caméra dans sa première pile. C’est le déplacement qui doit se répéter.',
    }),
    add(tick(lanes), ['raceLanes'], {
      title: 'Passer d’une voie à l’autre',
      why: 'Il y a trois mètres entre les centres de deux voies voisines. Un seul appui doit déplacer le personnage de cette distance.',
      actions: [
        'Dans Parcours, accroche « changer de voie avec ← → » sous « à chaque image du joueur ».',
        'Choisis 3 voies espacées de 3. Garde une transition de 0.24 s.',
      ],
      test: 'Appuie une fois sur ← puis relâche. Le personnage passe à gauche. Appuie sur → pour revenir au centre.',
      hint: 'Le premier 3 donne le nombre de voies. Le second 3 indique la distance entre deux voies.',
      observe: (_, o) => Math.abs(o.x - hero.x) > 2.9,
      waiting: 'Appuie une fois sur ← et laisse le personnage terminer son déplacement.',
    }),
    add(tick(speed, lanes), ['raceSpeed'], {
      title: endless ? 'Simuler une piste sans fin' : 'Courir sans tenir de touche',
      why: endless
        ? 'Tu vas donner l’impression d’une piste infinie. Le personnage restera sur place et le décor viendra vers lui.'
        : 'Tu dois pouvoir te concentrer sur les obstacles. Le personnage va avancer tout seul et accélérer petit à petit.',
      actions: [
        'Dans Parcours, glisse « courir sur » entre « à chaque image du joueur » et « changer de voie ».',
        endless
          ? 'Choisis « une piste infinie ». Mets 6.5 en vitesse, 10.5 en maxi et 0.14 en accélération.'
          : 'Choisis « la carte ». Mets 4 en vitesse, 6 en maxi et 0.14 en accélération.',
      ],
      test: endless
        ? 'Tout semble encore immobile. Le bloc calcule la vitesse. Les prochaines piles s’en serviront pour faire défiler la piste.'
        : 'Lance le jeu sans toucher au clavier. Le personnage avance vers la pièce et la barrière.',
      hint: endless
        ? 'Si le personnage avance vers les obstacles, ouvre le menu après « courir sur » et choisis « une piste infinie ».'
        : 'Si le personnage reste sur place, vérifie que le menu indique bien « la carte ».',
      observe: (_, o) => o.runner?.distance > 1,
      waiting: 'Laisse le programme calculer le premier mètre de course.',
    }),
  );
  if (endless) {
    intro.push(
      add(controls(), ['locomotion'], {
        title: 'Mettre les jambes en mouvement',
        why: `Le fichier 3D de ${name} contient plusieurs mouvements. Le jeu peut choisir le bon selon ce que fait le personnage.`,
        actions: [
          'Dans Joueur, accroche « animer le joueur » sous « changer de voie ».',
          'Pour le repos, choisis Idle. Pour la marche, choisis Walk.',
          'Pour la course, choisis Run. Pour le saut, choisis Jump.',
        ],
        test: `${name} court sur place. Regarde les bras et les jambes bouger alors que les pièces restent à la même distance.`,
        hint: 'Run correspond à la course. Si les jambes restent immobiles, vérifie la ligne « course » du bloc.',
        observe: (_, o) => o.locomotion?.state === 'run' && o.animation?.index > 0,
      }),
      add(tick(rows), ['playerTick', 'raceRows'], {
        title: 'Faire venir les obstacles',
        why: 'Après son passage, chaque rangée repart au loin. Les mêmes objets peuvent donc servir plusieurs fois dans la partie.',
        actions: [
          'Dans Joueur, pose un autre « à chaque image du joueur » à part pour le décor.',
          'Dans Parcours, accroche « rangées tous les 12 m » dessous.',
          'Vérifie les trois menus. Choisis Barrière au sol, Drone en l’air et Pièce en bonus.',
        ],
        test: 'Reste au milieu. Une barrière orange approche, puis un drone rose. Pour le moment, les chocs ne coûtent rien.',
        hint: 'Si rien ne défile, vérifie « une piste infinie » dans la pile de course. Les rangées utilisent la vitesse de cette pile.',
        observe: (g) => scrolled(g, 'hurdle'),
      }),
    );
  }
  intro.push(
    add(controls(jump), ['raceJump'], {
      title: 'Sauter au-dessus de la barrière',
      why: 'La barrière est basse. Au lieu de quitter ta voie, tu peux la franchir en sautant juste avant de la toucher.',
      actions: [
        'Dans Parcours, prends « sauter de 1.8 avec ↑ ou espace ».',
        endless
          ? 'Insère-le entre « changer de voie » et « animer le joueur ».'
          : 'Accroche-le juste sous « changer de voie ».',
      ],
      test: endless
        ? 'Reste au centre. Quand la première barrière orange arrive juste au-dessus du casque à l’écran, appuie sur Espace pour la franchir.'
        : 'Appuie sur ← au départ pour aller sur la voie de gauche. Appuie sur Espace juste avant la barrière.',
      hint: 'Le saut commence au sol. Pour sauter à nouveau, relâche Espace et attends d’atterrir.',
      observe: (_, o) => o.airborne && o.velocity.y > 0,
      waiting: 'Appuie sur Espace pendant la course.',
    }),
    add(controls(jump, slide), ['raceSlide'], {
      title: endless ? 'Glisser sous le drone' : 'Passer en glissade',
      why: endless
        ? 'Le drone vole à hauteur de tête. Sauter te rapprocherait de lui. Pour passer dessous, il faut te baisser.'
        : 'Pour passer sous un obstacle suspendu, le personnage peut aussi se baisser pendant un court instant.',
      actions: ['Dans Parcours, emboîte « glisser 0.75 s avec ↓ » juste sous le bloc de saut.'],
      test: endless
        ? 'Reste au centre. Saute la première barrière, puis appuie sur ↓ juste avant le drone rose.'
        : 'Sur la voie du milieu, appuie brièvement sur ↓. Le personnage se baisse puis se relève tout seul.',
      hint: 'La glissade commence au sol. Un appui pendant un saut ne déclenche rien.',
      observe: (_, o) => o.runner?.slide > 0.5,
      waiting: 'Quand les pieds touchent la piste, appuie sur ↓.',
    }),
  );
  const road = [rows, scroll('skyRail'), scroll('skyTower'), scroll('laneMark')];
  if (endless) {
    intro.push(
      add(tick(...road.slice(0, 2)), ['raceScroll'], {
        title: 'Faire défiler les bords de piste',
        why: 'Les obstacles avancent mais les glissières restent fixes. Leur donner la même vitesse rend la course plus réaliste.',
        actions: [
          'Dans la pile du décor, retrouve « rangées tous les 12 m ».',
          'Dans Parcours, accroche « faire défiler les objets » sous les rangées. Choisis Glissière et garde 72 m.',
        ],
        test: 'Regarde les rails de chaque côté de la piste se rapprocher. Les bâtiments restent encore fixes.',
        hint: 'Un seul bloc déplace toutes les glissières. Les 72 m indiquent la longueur du trajet avant leur retour au loin.',
        observe: (g) => scrolled(g, 'skyRail'),
      }),
      add(tick(...road), ['raceScroll'], {
        title: 'Entraîner le reste de la ville',
        why: 'Il manque encore le mouvement des tours et des traits blancs qui séparent les voies. Ces traits se nomment des balises.',
        actions: [
          'Dans Parcours, accroche « faire défiler les objets » sous celui des glissières. Choisis Tour.',
          'Ajoute un troisième exemplaire juste dessous. Choisis Balise. Laisse 72 m dans les deux blocs.',
        ],
        test: 'Regarde une tour et un trait blanc. Ils doivent défiler dans le même sens que les obstacles.',
        hint: 'Les pièces font déjà partie des rangées. Si tu les choisis aussi ici, elles avanceront deux fois trop vite.',
        observe: (g) => ['skyTower', 'laneMark'].every((kind) => scrolled(g, kind)),
      }),
    );
  }
  intro.push(
    add(endless ? tick(...road, collect) : tick(speed, lanes, jump, slide, collect), ['collect'], {
      title: 'Ramasser les pièces',
      why: 'Pour compter une pièce une seule fois, le jeu la fait disparaître dès que le personnage la touche.',
      actions: [
        `Dans Jeu, accroche « ramasser Cristal (+ 1) » sous ${endless ? 'le bloc qui fait défiler les balises' : 'le bloc de glissade'}.`,
        'Ouvre le menu Cristal et choisis Pièce. Garde 1 dans la case blanche pour gagner un point par pièce.',
      ],
      test: endless
        ? 'Reste au milieu pour prendre les deux premières pièces. Dès que la deuxième disparaît, appuie sur ← pour attraper la troisième.'
        : 'Appuie une fois sur → dès le départ. La pièce disparaît quand tu passes dessus et le score passe à 1.',
      hint: 'Si le score reste à 0, lis le nom dans le menu du bloc. Sur cette piste, il y a des pièces à ramasser et aucun cristal.',
      observe: (g) => g.score > 0,
      waiting: endless
        ? 'Reste sur la voie du milieu pour prendre la première pièce.'
        : 'Rejoins la voie de droite avant la pièce.',
    }),
    add(b('scoreChanged'), ['scoreChanged'], {
      title: 'Repérer le moment du gain',
      why: 'Pour entendre un seul son par pièce, il faut attendre que le score change. Un son dans la pile de course se répéterait sans arrêt.',
      actions: ['Dans Événements, glisse « quand le score change » dans un espace libre de la grille.'],
      test: 'Tu as une nouvelle pile jaune. Elle ne sert qu’au moment où le score change.',
      hint: 'Tu peux déplacer le fond de la grille pour trouver de la place sans déplacer les autres piles.',
    }),
    add(prizes(), ['control_if', 'isPlayer'], {
      title: 'Réserver le son au joueur',
      why: 'Si tu copies la pile sur un autre objet, il recevra lui aussi le signal du score. Vérifie qui exécute la pile pour que seul le personnage joue le son.',
      actions: [
        'Dans Contrôle, accroche « si … alors » sous « quand le score change ».',
        'Dans Joueur, glisse « moi-même est le joueur ? » dans le trou à six côtés du « si ».',
      ],
      test: 'Le bloc bleu remplit le trou de la première ligne. Le creux entre les deux bras orange reste libre.',
      hint: 'Le test a deux réponses possibles, oui ou non. Sa forme correspond au trou juste après « si ».',
    }),
    add(prizes(sound('coin')), ['soundEffect'], {
      title: 'Faire sonner la pièce',
      why: 'Quand le score change, le jeu vérifie qui exécute la pile. Seul le personnage du joueur doit jouer le son de la pièce.',
      actions: ['Dans Sons, glisse « jouer le son Pièce » entre les deux bras du « si ».'],
      test: endless
        ? 'Reste au centre. Tu dois entendre deux sons séparés pour les deux premières pièces.'
        : 'Prends la pièce à droite. Tu dois entendre un seul son.',
      hint: 'Si le bloc de son est tout en bas, sous le bord orange, remonte-le dans le creux du « si ».',
      observe: (g) => g.score > 0,
      waiting: endless ? 'Laisse la première pièce arriver.' : 'Appuie sur → pour récupérer la pièce.',
    }),
    add(tick(meters), ['playerTick', 'displayValue', 'floor', 'raceDistance'], {
      title: 'Compter les mètres entiers',
      why: 'À 4,8 m, tu as franchi 4 mètres entiers. « Entier inférieur » garde le 4 pour rendre le compteur plus lisible.',
      actions: [
        'Dans Joueur, pose « à chaque image du joueur » à part pour les compteurs.',
        'Dans Interface, accroche « afficher en 1 Points » avec la ligne « valeur » sous le bloc jaune. Remplace Points par Distance (m).',
        'Dans Opérateurs, glisse « entier inférieur » sur le 0 de la ligne « valeur ».',
        'Dans Parcours, glisse « distance parcourue » sur le 0 du bloc vert.',
      ],
      test: 'Les mètres défilent un par un. Le compteur remplace le score.',
      hint: 'Tu dois voir le bloc de distance entouré de vert. Le bloc vert est lui-même dans le bloc orange « afficher ».',
      observe: (g) => g.hud?.one?.value > 0,
    }),
    add(tick(meters, coins), ['displayValue', 'game_score'], {
      title: 'Garder les pièces à côté des mètres',
      why: 'La distance augmente tant que tu cours. Le score augmente seulement quand tu prends une pièce. Chaque nombre a besoin de sa propre place.',
      actions: [
        'Dans Interface, accroche un deuxième « afficher en 1 Points » sous la distance.',
        'Choisis la zone 2 et écris Pièces. Dans Jeu, glisse le bloc rond « score » sur le 0 de « valeur ».',
      ],
      test: endless
        ? 'Reste au milieu et compare les deux nombres au passage des premières pièces.'
        : 'Va à droite avec →. Seul le compteur de pièces doit s’arrêter à 1.',
      hint: 'Deux affichages dans la même zone se remplacent. Vérifie que le premier indique 1 et le second 2.',
      observe: (g) => g.score > 0 && g.hud?.two?.value === g.score,
      waiting: endless ? 'Laisse les deux premières pièces arriver.' : 'Va chercher la pièce sur la voie de droite.',
    }),
  );
  if (!endless) {
    return [
      ...intro,
      add(tick(meters, coins, number('three', 'Voie', b('raceLane'))), ['displayValue', 'raceLane'], {
        title: 'Numéroter les voies',
        why: 'Une voie peut se désigner par un numéro. Affiche-le pour vérifier que chaque appui te déplace d’une seule voie.',
        actions: [
          'Dans Interface, accroche un troisième « afficher en 1 Points » sous les pièces. Choisis 3 et écris Voie.',
          'Dans Parcours, dépose « numéro de voie » sur le 0 de la ligne « valeur ».',
        ],
        test: 'Au départ, lis 2 au centre. Appuie sur ← pour lire 1 à gauche. Relâche puis appuie deux fois sur → pour lire 3 à droite.',
        hint: 'Le chiffre de la zone indique où écrire. Le bloc rond fournit le numéro de voie à afficher.',
        observe: (g) => g.hud?.three?.value === 3,
        waiting: 'Avec →, rejoins la voie 3, tout à droite.',
      }),
      add(stack(b('raceHit'), end('lose')), ['raceHit', 'game_end'], {
        title: 'Perdre en heurtant la barrière',
        why: 'Jusqu’ici, une erreur ne coûtait rien. Fais perdre la partie si le personnage heurte la barrière.',
        actions: [
          'Dans Parcours, pose « quand je heurte » dans un espace libre. Garde Barrière et Drone.',
          'Dans Jeu, accroche « fin du jeu » dessous et choisis « défaite ».',
        ],
        test: 'Appuie sur ← au départ et reste sur la voie de gauche sans sauter. La partie doit s’arrêter au choc.',
        hint: 'Si tu passes à côté, vérifie les deux 3 dans le bloc « changer de voie ». La barrière est à trois mètres du centre.',
        observe: (g) => g.outcome === 'lose',
        waiting: 'Rejoins la voie de gauche et laisse le personnage heurter la barrière.',
      }),
      add(prizes(sound('coin'), end('win')), ['game_end'], {
        title: 'Gagner en prenant la pièce',
        why: 'Une seule pièce est en jeu. Dès que le score augmente, tu sais que le personnage l’a trouvée.',
        actions: [
          'Retrouve la pile « quand le score change ».',
          'Dans Jeu, prends un autre « fin du jeu ». Choisis « victoire » et accroche-le sous le son Pièce, dans le « si ».',
        ],
        test: 'Rejoins la voie de droite avec →. Tu dois entendre le son de la pièce et lire « Victoire ! ».',
        hint: 'Garde la défaite sous « quand je heurte ». Pour la victoire, c’est le gain du point qui déclenche la fin.',
        observe: (g) => g.outcome === 'win' && g.score === 1,
        waiting: 'Attrape la pièce de droite pour gagner.',
      }),
    ];
  }
  return [
    ...intro,
    add(start(camera, b('setNumber', { name: 'vies', value: 3 })), ['setNumber'], {
      title: 'Donner trois vies au départ',
      why: 'Une variable garde un nombre en mémoire. Appelle la tienne « vies » pour pouvoir la retrouver quand un obstacle touche le personnage.',
      actions: [
        'Retrouve « au départ du joueur ». Si cette pile est hors de vue, fais glisser une partie vide de la grille.',
        'Dans Variables, accroche « mettre le nombre points à 0 » sous la caméra.',
        'Remplace points par vies et 0 par 3.',
      ],
      test: 'Le nombre 3 sera enregistré au début de chaque partie. Rien ne l’affiche encore.',
      hint: 'Écris « vies » en minuscules sans guillemets. Garde exactement ce nom pour lire ou retirer une vie.',
    }),
    add(tick(meters, coins, bar()), ['displayBar', 'getNumber'], {
      title: 'Afficher la réserve de vies',
      why: 'La jauge représente tes trois vies. À chaque choc, elle devra perdre un tiers de sa longueur.',
      actions: [
        'Retrouve le compteur de pièces. Si le bas de la pile est coupé, fais glisser le fond de la grille vers le haut.',
        'Dans Interface, accroche « jauge en 1 Vie » sous ce compteur. Choisis la zone 3 et remplace Vie par Vies.',
        'Remplace 100 par 3 pour indiquer le maximum de vies.',
        'Dans Variables, glisse « nombre points » sur 75. Remplace points par vies, en minuscules.',
      ],
      test: 'La jauge démarre pleine. Même si tu heurtes la barrière, tu gardes encore trois vies.',
      hint: 'Vies avec une majuscule est le titre affiché. Dans le bloc rond, écris « vies » comme dans la pile de départ.',
      observe: (g) => g.hud?.three?.value === 3 && g.hud.three.ratio === 1,
      waiting: 'Vérifie le nom de la variable et le maximum 3 dans la jauge.',
    }),
    add(b('raceHit'), ['raceHit'], {
      title: 'Détecter un choc',
      why: 'Le contact avec une barrière dure plusieurs images. Pour retirer une seule vie, repère l’instant où le choc commence.',
      actions: ['Dans Parcours, commence une pile avec « quand je heurte ». Garde Barrière et Drone.'],
      test: 'Le bloc jaune est séparé de la pile de course. Il ne se déclenche qu’au début du contact.',
      hint: 'Une pièce est un bonus. Le choc doit viser les deux types d’obstacles, Barrière et Drone.',
    }),
    add(hit(), ['control_if', 'isPlayer'], {
      title: 'Vérifier qui a été touché',
      why: 'Le nombre de vies est commun au jeu. Un autre objet qui heurterait une barrière ne doit pas te faire perdre de vie.',
      actions: [
        'Dans Contrôle, accroche « si … alors » sous « quand je heurte ».',
        'Dans Joueur, insère « moi-même est le joueur ? » dans le trou à six côtés.',
      ],
      test: 'Compare avec la pile du son des pièces. Tu retrouves la même condition, sous un événement différent.',
      hint: 'Laisse « moi-même » pour désigner le personnage dont tu construis le programme.',
    }),
    add(damage(), ['increment'], {
      title: 'Retirer une seule vie',
      why: 'Ajouter −1 au nombre de vies revient à retirer une vie. Au premier choc, tu passeras de trois vies à deux.',
      actions: [
        'Retrouve « quand je heurte ». Si la pile est cachée, déplace le fond de la grille pour la faire apparaître.',
        'Dans Variables, glisse « ajouter 1 à points » entre les deux bras du « si » de cette pile.',
        'Remplace 1 par -1 et points par vies.',
      ],
      test: 'Reste sur la voie centrale. Au premier choc, tu dois lire 2 sur la jauge.',
      hint: 'Si tu vois 4, il manque le signe moins. Si tu vois toujours 3, vérifie que « mettre le nombre » est uniquement au départ.',
      observe: (g) => g.hud?.three?.value === 2,
      waiting: 'Reste au milieu sans sauter jusqu’à la première barrière.',
    }),
    add(damage(bar()), ['displayBar', 'getNumber'], {
      title: 'Actualiser la jauge dès le choc',
      why: 'Pour l’instant, la jauge attend l’image suivante pour changer. Au dernier choc, le jeu va s’arrêter. Mets aussi la jauge à jour dans la pile du choc pour qu’elle affiche zéro à temps.',
      actions: [
        'Dans Interface, ajoute une autre « jauge » sous « ajouter -1 à vies », dans le « si ».',
        'Reprends la zone 3 et le titre Vies. Remplace 100 par 3.',
        'Dans Variables, mets « nombre » sur 75 et écris vies dedans.',
      ],
      test: 'Les deux blocs écrivent dans la même jauge. Le premier sert dès le départ, le second au moment du choc.',
      hint: 'Vérifie le bord gauche de la nouvelle jauge. Il doit être aligné avec celui du bloc qui retire une vie.',
    }),
    add(signal(), ['soundEffect'], {
      title: 'Reconnaître le choc à l’oreille',
      why: 'Un son différent de celui des pièces te préviendra dès que tu perds une vie, même si tu gardes les yeux sur la piste.',
      actions: ['Dans Sons, ajoute « jouer le son » sous la jauge du choc, dans le « si ». Choisis Erreur.'],
      test: 'Reste au milieu. Écoute les sons de deux pièces, puis le son du choc au passage de la barrière.',
      hint: 'Si le son se répète, vérifie que tu as choisi la jauge dans « quand je heurte », pas celle des compteurs.',
      observe: (g) => g.hud?.three?.value === 2,
      waiting: 'Reste sur la voie centrale. Laisse arriver la barrière.',
    }),
    add(signal(lost()), ['control_if', 'atMost', 'getNumber'], {
      title: 'Reconnaître la dernière vie',
      why: 'Si le joueur est touché, il reste une question à poser. Le nombre de vies est-il inférieur ou égal à zéro ?',
      actions: [
        'Dans Contrôle, ajoute « si … alors » sous le son Erreur, dans le premier « si ».',
        'Dans Opérateurs, glisse « ≤ » dans le trou du nouveau « si ».',
        'À gauche du signe, insère « nombre » de Variables et écris vies. À droite, écris 0.',
      ],
      test: 'À une vie, le test répond non. À zéro vie, il répond oui.',
      hint: 'Les deux formes orange doivent s’emboîter. La plus grande entoure le son Erreur et la plus petite.',
    }),
    add(finalHit(), ['game_end'], {
      title: 'Arrêter le jeu à zéro',
      why: 'Tu peux maintenant décider du résultat selon la réponse à la question sur les vies.',
      actions: ['Dans Jeu, glisse « fin du jeu » dans le plus petit « si ». Choisis « défaite ».'],
      test: 'Reste au milieu sans intervenir. La partie doit s’arrêter au troisième choc et la jauge doit indiquer 0.',
      hint: 'Si tu perds au premier choc, le bloc de fin est probablement sous le petit « si ». Remonte-le dans le creux.',
      observe: (g) => g.outcome === 'lose' && g.hud?.three?.value === 0,
      waiting: 'Reste au centre sans sauter ni glisser. Laisse passer les trois premiers obstacles.',
    }),
    add(finalHit(b('setColor', { color: '#ff536a' })), ['setColor'], {
      title: 'Montrer le choc sur le personnage',
      why: 'Tant qu’il reste des vies, la course continue. Une couleur rouge indiquera quel personnage vient de se faire toucher.',
      actions: [
        'Dans Objets, place « couleur de moi-même » sous le petit « si », à l’intérieur du grand « si ».',
        'Écris #ff536a à la place du code couleur.',
      ],
      test: `Au premier choc, ${name} doit devenir rouge. La couleur reste encore après le passage de la barrière.`,
      hint: 'Aligne le bloc violet avec le son Erreur. Si tu le places dans le petit « si », le jeu s’arrête avant le changement de couleur.',
      observe: (_, o) => o.color?.toLowerCase() === '#ff536a',
      waiting: 'Laisse la première barrière toucher le personnage.',
    }),
    add(
      finalHit(
        b('setColor', { color: '#ff536a' }),
        numbers('control_wait', { DURATION: 0.2 }),
        b('setColor', { color: '#ffffff' }),
      ),
      ['control_wait', 'setColor'],
      {
        title: 'Limiter le rouge à un éclair',
        why: 'Deux changements de couleur dans la même image seraient invisibles. Une courte pause laisse le temps de voir le rouge.',
        actions: [
          'Dans Contrôle, accroche « attendre … secondes » sous la couleur rouge et mets 0.2.',
          'Dans Objets, ajoute un autre « couleur de moi-même » juste dessous. Écris #ffffff pour retrouver les couleurs du modèle.',
        ],
        test: `Reste au milieu. Après le premier choc, ${name} clignote puis reprend sa course. Rejoue et suis les pièces pour préserver tes vies.`,
        hint: 'L’attente ne bloque que cette pile. Les autres continuent de faire défiler la ville.',
        observe: (g, o) => g.hud?.three?.value === 2 && o.color?.toLowerCase() === '#ffffff',
        waiting: 'Laisse arriver la première barrière puis regarde le personnage reprendre ses couleurs.',
      },
    ),
  ];
}

function painting(project, hero, match) {
  const name = hero.name;
  const add = (blocks, focus, content) => lesson(hero, blocks, focus, content);
  const camera = b('thirdPerson', { distance: 6, height: 1.2, pitch: 26 });
  const team = b('setTeam');
  const spot = b('paintHere', { radius: 1.5 });
  const move = b('playerMove', { keys: 'zqsd', walk: 3.7, run: 6, sprint: 'shift' });
  const gait = match ? [b('locomotion', suggestClips(hero.clips))] : [];
  const jump = (...after) => stack(b('playerJump'), numbers('game_jump', { HEIGHT: 1.8 }), ...after);
  const held = b('held', { key: 'f' });
  const blue = b('coverage', { team: 'blue' });
  const pink = b('coverage', { team: 'pink' });
  const score = number('one', 'Bleu %', blue);
  const clock = number('two', 'Secondes', b('timeLeft'));
  const opposing = number('three', 'Rose %', pink);
  const more = numbers('operator_gt', { OPERAND1: 0, OPERAND2: match ? 1 : 5 });
  more.inputs.OPERAND1.block = blue;
  if (match) more.inputs.OPERAND2.block = pink;
  const controls = [
    add(start(), ['playerStart'], {
      title: 'Préparer le premier coup de pinceau',
      why: match
        ? `${name} va défendre le camp bleu. Avant d’affronter les robots, tu vas lui apprendre à viser le sol.`
        : `${name} doit tracer un chemin bleu entre les cubes. Commençons par marquer le départ avec une seule tache.`,
      actions: [
        'Dans Joueur, attrape « au départ du joueur » par son bord gauche.',
        'Glisse ce bloc jaune sur la grille et relâche-le en haut à gauche.',
      ],
      test: 'Le bloc jaune indique quand les actions placées dessous vont commencer. Ici, une seule fois au début de la partie.',
      hint: 'Choisis le bloc qui contient « départ ». Celui qui contient « chaque image » servira pour les actions à répéter.',
    }),
    add(start(camera), ['thirdPerson'], {
      title: 'Bien voir le sol',
      why: 'En plaçant la caméra au-dessus du personnage, tu verras où la peinture va tomber.',
      actions: [
        'Dans Joueur, glisse « caméra derrière le joueur » sous le bloc jaune. Relâche quand les encoches se rejoignent.',
        'Mets 6 en distance, 1.2 en hauteur et 26 en angle.',
      ],
      test: `Tu dois voir le dos de ${name} et le sol devant toi.`,
      hint: 'Utilise un point pour écrire 1.2. Si la vue reste éloignée, déplace le bloc jaune et vérifie que la caméra le suit.',
      observe: (g, o) => g.camera.target === o.id && g.camera.mode === 'thirdPerson',
    }),
    add(start(camera, team), ['setTeam'], {
      title: 'Choisir la couleur de la peinture',
      why: `Quelle que soit la couleur de ${name}, sa peinture est celle de son équipe. Choisis cette couleur avant de peindre.`,
      actions: ['Dans Peinture, emboîte « choisir mon équipe » sous la caméra. Garde Bleu dans le menu.'],
      test: 'Lis la pile de haut en bas. Le jeu installe la caméra, puis choisit le bleu. Il reste à déposer la peinture.',
      hint: 'Déplace le bloc jaune. Si le choix de l’équipe reste sur place, rattache-le au bas de la caméra.',
    }),
    add(start(camera, team, spot), ['paintHere'], {
      title: 'Marquer le point de départ',
      why: 'Le rayon est la distance entre le centre et le bord d’un cercle. Avec un rayon de 1,5 m, ta tache fera 3 m de large.',
      actions: ['Dans Peinture, accroche « peindre ici rayon » sous le choix de l’équipe. Écris 1.5 dans la case.'],
      test: `Lance un essai. Regarde sous ${name}. Le disque bleu se forme dès le début, sans clic de souris.`,
      hint: '« Ici » désigne la position du personnage au moment où le jeu arrive sur ce bloc.',
      observe: (g, o) => o.team === 'blue' && g.paint?.counts[1] > 0,
    }),
    add(tick(), ['playerTick'], {
      title: 'Préparer les commandes',
      why: 'Tu peux changer de direction à tout moment. Le jeu doit donc lire les touches pendant toute la partie.',
      actions: [
        'Dans Joueur, pose « à chaque image du joueur » sur une partie vide de la grille, à droite de la première pile.',
      ],
      test: 'Tu as deux débuts de pile. Lis leurs noms pour retrouver celle qui se répète.',
      hint: 'La tache de départ reste sous « au départ du joueur ». Si tu la déplaçais, tu peindrais en continu.',
    }),
    add(tick(move), ['playerMove'], {
      title: 'Quitter la tache en courant',
      why: `La première tache sert de repère. Si elle reste en place quand ${name} s’éloigne, tu as bien séparé le départ et les commandes.`,
      actions: [
        'Dans Joueur, accroche « déplacer le joueur avec » sous « à chaque image du joueur ».',
        'Garde ZQSD et Maj. Règle la marche sur 3.7 et la course sur 6.',
      ],
      test: 'Avance avec Z, puis ajoute Maj pour accélérer. Reviens en arrière avec S. La tache bleue est restée au départ.',
      hint: match
        ? `Pour l’instant, ${name} glisse sans bouger les jambes. Tu vas lui donner ses mouvements à l’étape suivante.`
        : 'Z et S font avancer et reculer. Q et D permettent de rejoindre les cubes à gauche et à droite.',
      observe: (_, o) => o.moving && o.sprinting,
      waiting: 'Maintiens Z et ajoute Maj pour courir.',
    }),
  ];
  if (match) {
    controls.push(
      add(tick(move, ...gait), ['locomotion'], {
        title: 'Adapter les pas à la vitesse',
        why: `Le modèle 3D de ${name} contient plusieurs animations. Le jeu doit savoir laquelle choisir quand tu passes de la marche à la course.`,
        actions: [
          'Dans Joueur, accroche « animer le joueur » sous le déplacement.',
          'Choisis Idle pour le repos et Walk pour la marche.',
          'Choisis Run pour la course et Jump pour le saut.',
        ],
        test: 'Marche avec Z. Ajoute Maj, puis relâche les deux touches. Regarde les jambes accélérer, puis s’arrêter.',
        hint: 'Si les jambes courent au ralenti, vérifie que Walk est sur la ligne de marche et Run sur celle de course.',
        observe: (_, o) => o.locomotion?.state === 'walk' && o.animation?.index > 0,
        waiting: 'Marche avec Z seul pour vérifier l’animation de marche.',
      }),
    );
  }
  controls.push(
    add(jump(), ['playerJump', 'game_jump'], {
      title: 'Sauter sur commande',
      why: 'Pour franchir un obstacle, un seul saut suffit. Le jeu va réagir au moment précis où tu enfonces Espace.',
      actions: [
        'Dans Joueur, pose « quand le joueur appuie sur Espace » à part.',
        'Dans Mouvement, accroche « sauter de … unités » sous ce bloc jaune. Écris 1.8.',
      ],
      test: `Garde Espace appuyée. ${name} saute une seule fois. Relâche la touche, puis appuie de nouveau pour refaire un saut.`,
      hint: 'La pile de saut commence par son propre bloc jaune. Placé sous le déplacement, le saut repartirait à chaque atterrissage.',
      observe: (_, o) => o.airborne && o.jumpDuration > 0,
    }),
    add(jump(sound('jump')), ['soundEffect'], {
      title: 'Faire entendre le décollage',
      why: 'Un seul appui sur Espace peut déclencher deux actions. Fais jouer un son en même temps que le saut.',
      actions: ['Dans Sons, accroche « jouer le son Pièce » sous le saut. Ouvre son menu et choisis Saut.'],
      test: 'Sous Espace, vérifie que « sauter » et « jouer le son » se touchent. Tu pourras écouter ce signal pendant le prochain essai.',
      hint: 'Si tu accroches le son sous « à chaque image du joueur », il se répétera sans arrêt.',
    }),
    add(tick(move, ...gait, b('paintPointer', { range: 6, radius: 1 })), ['paintPointer'], {
      title: 'Viser avec la souris',
      why: 'La portée indique jusqu’où tu peux peindre. Le rayon indique la taille de chaque tache.',
      actions: [
        `Dans Peinture, accroche « peindre à la souris » sous « ${match ? 'animer le joueur' : 'déplacer le joueur avec'} ».`,
        'Garde une portée de 6 et un rayon de 1.',
      ],
      test: 'Vise le sol au-delà de la tache bleue. Garde le clic gauche enfoncé et déplace la souris en arc de cercle. Relâche pour arrêter.',
      hint: 'Essaie de viser très loin. La peinture s’arrête à 6 m du personnage, même si tu cliques plus loin.',
      observe: (g) => g.pointer?.down && g.paint?.version > 1,
      waiting: 'Maintiens le clic gauche sur du sol encore libre, devant toi.',
    }),
    question(
      hero,
      'Élargir le trait',
      'Tu veux couvrir plus de sol en un seul passage, tout en gardant la même distance de tir.',
      'Quel réglage de « peindre à la souris » faudrait-il augmenter ?',
      ['La portée', 'Le rayon', 'La vitesse de course'],
      1,
      'Un rayon plus grand donne un cercle plus large à chaque clic. La portée peut rester à 6 m.',
      'Pense au premier disque bleu. Quelle distance as-tu réglée entre son centre et son bord ?',
    ),
    add(tick(condition()), ['playerTick', 'control_if'], {
      title: 'Préparer un pinceau au clavier',
      why: 'Tu veux aussi peindre sans souris, en maintenant F. Le bloc « si » permet de choisir à quel moment une action a le droit de démarrer.',
      actions: [
        'Dans Joueur, pose un autre « à chaque image du joueur » à part.',
        'Dans Contrôle, accroche « si … alors » sous le nouveau bloc jaune.',
      ],
      test: 'Repère les deux emplacements du « si ». La question va dans le trou à six côtés. L’action va entre les deux bras du bloc.',
      hint: 'Garde la pile qui déplace le personnage. Le nouveau pinceau a sa propre pile, ce qui permettra de le tester séparément.',
    }),
    add(tick(condition(held)), ['held'], {
      title: 'Vérifier si F est enfoncée',
      why: 'À chaque image, le bloc « touche pressée ? » répond oui ou non. Si la réponse est oui, le jeu exécutera ce qui se trouve dans le « si ».',
      actions: [
        'Dans Capteurs, glisse « touche Espace pressée ? » dans le trou à six côtés du « si ».',
        'Dans le menu de la touche, remplace Espace par F.',
      ],
      test: 'Relis la première ligne. Elle doit demander si F est pressée. Le creux du dessous reste vide pour le moment.',
      hint: 'Cherche le bloc qui se termine par un point d’interrogation. Sa forme correspond au trou du « si ».',
    }),
    add(tick(condition(held, b('paintForward', { range: 2.3, radius: 1.4 }))), ['paintForward'], {
      title: 'Tracer une bande en avançant',
      why: `En plaçant le centre de la tache un peu devant ${name}, tu vois la peinture arriver avant de marcher dessus.`,
      actions: [
        'Dans Peinture, glisse « peindre à … m devant moi » entre les deux bras du « si ».',
        'Mets 2.3 pour la distance et 1.4 pour le rayon.',
      ],
      test: 'Relâche le bouton de la souris. Maintiens Z et F pour peindre en avançant. Relâche seulement F. Le trait s’arrête et le personnage continue.',
      hint: 'Si la peinture coule même sans F, remonte « peindre » à l’intérieur du « si ». Vérifie que le bord inférieur du « si » passe dessous.',
      observe: (g, o) => o.moving && !g.pointer?.down && g.paint?.version > 1,
      waiting: 'Relâche le clic gauche et maintiens Z et F ensemble.',
    }),
    add(tick(score), ['playerTick', 'displayValue', 'coverage'], {
      title: 'Mesurer la surface bleue',
      why: 'Le compteur mesure la part du terrain que tu as coloriée. Repasser sur du bleu ne rapporte rien.',
      actions: [
        'Dans Joueur, pose « à chaque image du joueur » à part.',
        'Dans Interface, accroche « afficher en 1 Points » avec la ligne « valeur » sous ce nouveau bloc jaune. Remplace Points par Bleu %.',
        'Dans Peinture, glisse « part du sol … en % » sur le 0. Garde Bleu.',
      ],
      test: 'Maintiens le clic gauche sans bouger. Déplace la souris sur du sol libre pour voir le nombre monter.',
      hint: 'Le bloc arrondi qui mesure la surface entre dans la case du nombre. La case du dessus sert à nommer le compteur.',
      observe: (g) => g.hud?.one?.value > 0 && g.pointer?.down,
      waiting: 'Peins du sol libre au clic gauche et regarde le compteur Bleu %.',
    }),
  );
  if (!match) {
    return [
      ...controls,
      add(tick(score, condition()), ['control_if'], {
        title: 'Donner un but au jeu',
        why: 'Ton défi sera de couvrir plus de 5 % du terrain. Le jeu doit vérifier ta progression même quand tu utilises la souris à la place de F.',
        actions: ['Dans Contrôle, accroche un nouveau « si … alors » sous le compteur Bleu %.'],
        test: 'Vérifie que le compteur et ce nouveau « si » sont reliés au même bloc jaune.',
        hint: 'L’autre « si » sert déjà à peindre avec F. Laisse-le dans sa propre pile.',
      }),
      add(tick(score, condition(more)), ['operator_gt', 'coverage'], {
        title: 'Comparer le score à 5',
        why: 'Le signe > veut dire « est plus grand que ». Le nombre qui change ira à gauche, le score à dépasser à droite.',
        actions: [
          'Dans Opérateurs, glisse « 0 > 1 » dans le trou à six côtés du nouveau « si ».',
          'Dans Peinture, glisse « part du sol … en % » sur le 0. Garde Bleu.',
          'À droite du signe, remplace 1 par 5.',
        ],
        test: 'Avec 4, le test répond non. Avec 6, il répond oui. Et avec exactement 5 ?',
        hint: '5 est égal à 5. Il faut donc peindre un peu plus pour gagner. La pointe du signe regarde le nombre 5.',
      }),
      add(tick(score, condition(more, end('win'))), ['game_end'], {
        title: 'Faire gagner le joueur',
        why: 'Le test sait quand le bleu dépasse 5 %. Il reste à décider ce que le jeu fera à ce moment précis.',
        actions: ['Dans Jeu, glisse « fin du jeu » entre les bras du « si » sous le compteur. Garde « victoire ».'],
        test: 'Avance entre les cubes vers le drapeau avec Z et F. Surveille Bleu %. Le jeu annonce la victoire dès que tu dépasses 5 %.',
        hint: 'Si tu gagnes tout de suite, vérifie que la fin du jeu se trouve dans le « si ». Si le compteur bloque, vise du sol libre.',
        observe: (g) => g.outcome === 'win' && g.hud?.one?.value > 5,
        waiting: 'Peins du sol libre pour dépasser 5 %. Essaie Z et F ensemble.',
      }),
    ];
  }
  const robots = project.objects.filter((o) => o.kind === 'robot');
  const pixel = robots.find((o) => o.name === 'Pixel') ?? robots.find((o) => o.x < 0);
  const flash = robots.find((o) => o.name === 'Flash') ?? robots.find((o) => o.x > 0);
  if (!pixel || !flash || pixel === flash) return [];
  const flag = (...extra) => stack({ type: 'event_whenflagclicked' }, b('setTeam', { team: 'pink' }), ...extra);
  const patrol = (speed, turn) => stack(b('tick'), b('roam', { speed, turn }));
  const interval = b('timer', { seconds: 0.18 });
  const trail = stack(interval, b('paintHere', { radius: 0.88 }));
  const finish = (test, win, lose) => {
    const inputs = {};
    if (test) inputs.CONDITION = { block: more };
    if (win) inputs.SUBSTACK = { block: end('win') };
    if (lose) inputs.SUBSTACK2 = { block: end('lose') };
    return stack(b('clockEnded'), { type: 'control_if_else', inputs });
  };
  return [
    ...controls,
    lesson(pixel, flag(), ['event_whenflagclicked', 'setTeam'], {
      title: `Changer de camp avec ${pixel.name}`,
      why: `Tu programmes maintenant ${pixel.name}. C’est un adversaire. Les événements réservés au joueur ne se déclenchent que pour ${name}.`,
      actions: [
        'Dans Événements, pose le bloc jaune avec le drapeau vert sur la grille vide.',
        'Dans Peinture, emboîte « choisir mon équipe » sous le drapeau et choisis Rose.',
      ],
      test: `Vérifie le nom de l’objet sélectionné. Les piles de ${name} restent sur son personnage pendant que tu programmes le robot.`,
      hint: `Le drapeau vert démarre la pile dès le lancement du jeu, même si tu ne contrôles pas ${pixel.name}.`,
    }),
    lesson(pixel, flag(spot), ['paintHere'], {
      title: 'Repérer le départ adverse',
      why: `Une tache sur le sol permettra de voir d’où ${pixel.name} est parti quand il commencera à se déplacer.`,
      actions: [
        'Dans Peinture, accroche « peindre ici rayon » sous le choix de l’équipe. Écris 1.5 pour obtenir la même taille que le départ bleu.',
      ],
      test: `Avance avec Z vers les robots. Sous ${pixel.name}, à gauche, tu dois trouver une tache rose. À droite, ${flash.name} attend encore son programme.`,
      hint: 'Si tu vois du bleu, regarde le menu du bloc juste au-dessus de « peindre ici ». Il doit indiquer Rose.',
      observe: (g, o) => o.team === 'pink' && g.paint?.counts[2] > 0,
    }),
    lesson(pixel, patrol(3.55, 19), ['tick', 'roam'], {
      title: 'Faire patrouiller le robot',
      why: `Pour parcourir l’arène sans ton aide, ${pixel.name} doit avancer et tourner un peu à chaque image.`,
      actions: [
        'Dans Événements, commence une deuxième pile avec « à chaque image ».',
        'Dans Clones, accroche « patrouiller à vitesse ». Écris 3.55 en vitesse et 19 en virage.',
      ],
      test: `Reste sur place. ${pixel.name} s’éloigne de la tache rose en suivant une courbe. Sa peinture reste au départ.`,
      hint: 'Si le robot reste sur place, vérifie le bloc jaune. Il faut « à chaque image » sans les mots « du joueur ».',
      observe: (_, o) => Math.hypot(o.x - pixel.x, o.z - pixel.z) > 0.5,
    }),
    lesson(pixel, interval, ['timer'], {
      title: 'Espacer les coups de pinceau',
      why: 'Le robot peut déposer de petites taches régulièrement. Si le temps entre deux taches est assez court, elles vont se rejoindre.',
      actions: ['Dans Événements, pose « toutes les … s » à côté des deux piles. Saisis 0.18 avec un point.'],
      test: 'Vérifie que « toutes les 0.18 s » commence une troisième pile. Le robot pourra ainsi peindre pendant qu’il avance.',
      hint: 'Avec un intervalle de 0,18 seconde, le robot peindra environ cinq fois par seconde. Sans le point, il attendrait 18 secondes entre deux taches.',
    }),
    lesson(pixel, trail, ['paintHere'], {
      title: 'Peindre sur le trajet',
      why: `À chaque déclenchement, « ici » désigne la nouvelle position de ${pixel.name}. La peinture va donc suivre ses déplacements.`,
      actions: [
        'Dans Peinture, accroche un autre « peindre ici rayon » sous « toutes les 0.18 s ». Saisis 0.88.',
      ],
      test: `Avance vers ${pixel.name} avec Z. Regarde la piste rose derrière lui. Peins dessus au clic gauche pour lui reprendre du terrain.`,
      hint: 'Si tu ne vois qu’une seule tache, vérifie que la pile du drapeau et celle de l’intervalle ont chacune un bloc de peinture.',
      observe: (g) => g.paint?.version > 2 && g.paint.counts[2] > 0,
    }),
    lesson(flash, [flag(spot), patrol(3.25, -24), trail], [
      'event_whenflagclicked', 'setTeam', 'paintHere', 'tick', 'roam', 'timer',
    ], {
      title: `Envoyer ${flash.name} en renfort`,
      why: `Les deux robots ont le même rôle. Tu peux reprendre les trois piles de ${pixel.name}, puis inverser le sens du virage pour séparer leurs trajets.`,
      actions: [
        `Sur la grille vide de ${flash.name}, clique sur « Copier les piles de ${pixel.name} ». Tu peux aussi les refaire à la main avec « Voir le modèle ».`,
        'Sous « à chaque image », règle la vitesse sur 3.25 et le virage sur -24. Garde bien le signe moins.',
      ],
      test: 'Repère les deux taches de départ. Deux traces roses s’en éloignent, chacune avec une courbe différente.',
      hint: `Un virage négatif fait tourner ${flash.name} dans l’autre sens. La vitesse reste positive pour qu’il avance.`,
      copyFrom: pixel.id,
      observe: (_, o) => o.team === 'pink' && Math.hypot(o.x - flash.x, o.z - flash.z) > 0.5,
    }),
    add(start(camera, team, spot, b('startClock', { seconds: 45 })), ['startClock'], {
      title: 'Lancer le décompte',
      why: `Retour sur ${name}. Le match va durer 45 secondes. Il faut donner le départ une seule fois pour que le temps puisse s’écouler.`,
      actions: [
        'Retrouve « au départ du joueur » au-dessus de la caméra.',
        'Dans Interface, accroche « décompter … secondes » sous la tache de départ. Saisis 45.',
      ],
      test: 'Vérifie que la même pile installe la caméra, choisit le bleu, dépose la peinture et lance le décompte.',
      hint: 'Sous « à chaque image », le décompte repartirait à 45 sans arrêt.',
    }),
    add(tick(score, clock), ['displayValue', 'timeLeft'], {
      title: 'Voir le temps qui reste',
      why: 'Pour voir le temps restant sans effacer le score bleu, tu vas utiliser une deuxième zone.',
      actions: [
        'Dans Interface, accroche « afficher en 1 Points » avec « valeur » sous Bleu %.',
        'Choisis la zone 2 et écris Secondes à la place de Points.',
        'Dans Interface, glisse « secondes restantes » sur le 0.',
      ],
      test: 'Sans toucher au clavier, regarde le compteur passer de 45 à 44, puis à 43.',
      hint: 'Si le score bleu disparaît, vérifie les zones. Garde 1 pour le bleu et 2 pour les secondes.',
      observe: (g) => g.hud?.two?.value > 0 && g.hud.two.value < g.deadline,
      waiting: 'Regarde le nombre de secondes diminuer.',
    }),
    add(tick(score, clock, opposing), ['displayValue', 'coverage'], {
      title: 'Surveiller l’équipe rose',
      why: 'Les deux robots partagent une couleur. Un seul compteur suffit pour connaître le score de leur équipe.',
      actions: [
        'Dans Interface, accroche « afficher en 1 Points » avec « valeur » sous les secondes.',
        'Choisis la zone 3 et écris Rose % à la place de Points.',
        'Dans Peinture, glisse « part du sol … en % » sur le 0. Remplace Bleu par Rose.',
      ],
      test: 'Le rose gagne du terrain. Avance avec Z et peins sur une piste rose pour faire baisser leur score.',
      hint: 'Si les deux scores sont identiques, ouvre le menu du bloc rond dans la zone 3. Il doit indiquer Rose.',
      observe: (g) => g.hud?.three?.value > 0 && g.elapsed > 1,
    }),
    add(finish(), ['clockEnded', 'control_if_else'], {
      title: 'Préparer les deux fins du match',
      why: 'Une équipe peut passer devant, puis se faire dépasser. Les scores ne doivent décider du résultat qu’au dernier instant.',
      actions: [
        'Dans Interface, pose « quand le décompte se termine » à part.',
        'Dans Contrôle, accroche « si … alors … sinon » sous ce bloc jaune.',
      ],
      test: 'Repère les deux creux. La victoire ira dans celui du haut et la défaite dans celui du bas.',
      hint: 'Le premier « si » que tu as utilisé pour F n’a qu’un creux. Cette fois, cherche celui qui contient « sinon ».',
    }),
    add(finish(true), ['operator_gt', 'coverage'], {
      title: 'Comparer les surfaces',
      why: 'Le signe > veut dire « est plus grand que ». Tu gagnes si la surface bleue dépasse la surface rose.',
      actions: [
        'Dans Opérateurs, glisse « 0 > 1 » dans le trou à six côtés du « si ».',
        'Dans Peinture, glisse « part du sol … en % » sur le 0 à gauche. Garde Bleu.',
        'Glisse un deuxième « part du sol … en % » sur le 1 à droite. Dans ce bloc, remplace Bleu par Rose.',
      ],
      test: 'Lis ta comparaison de gauche à droite. Elle doit demander si le bleu couvre plus de terrain que le rose.',
      hint: 'Si tu ne vois pas le deuxième menu, fais glisser le fond de la grille vers la gauche. La pointe du signe doit viser le rose.',
    }),
    add(finish(true, true), ['game_end'], {
      title: 'Annoncer la victoire',
      why: 'Quand le bleu dépasse le rose, le jeu exécute ce qui se trouve juste sous « alors ».',
      actions: [
        'Dans Jeu, pose « fin du jeu » dans le premier creux, entre « alors » et « sinon ». Garde « victoire ».',
      ],
      test: 'Imagine 30 % de bleu pour 20 % de rose. Suis du doigt le chemin de la réponse oui. Il doit mener à « victoire ».',
      hint: 'Sous le bord inférieur du bloc entier, le jeu annoncerait la victoire quel que soit le résultat.',
    }),
    add(finish(true, true, true), ['game_end'], {
      title: 'Jouer le match complet',
      why: 'Il manque le cas où le bleu ne passe pas devant. La partie doit aussi se terminer si les robots gagnent ou si les deux équipes sont à égalité.',
      actions: ['Dans Jeu, ajoute un autre « fin du jeu » dans le creux sous « sinon ». Choisis « défaite ».'],
      test: 'Joue les 45 secondes. Cours avec ZQSD et Maj, peins avec F ou le clic gauche. À zéro, compare les deux scores au résultat annoncé.',
      hint: 'Vise les zones roses. Chaque tache reprise augmente ton score et diminue celui des robots.',
      observe: (g) => !!g.outcome && g.elapsed >= g.deadline,
      waiting: 'Continue de peindre jusqu’à la fin des 45 secondes.',
    }),
  ];
}
