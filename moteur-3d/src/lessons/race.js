import { studioBlock as block } from '../studio-blocks.js';
import { routeGates } from './tracks.js';

// Build fresh examples even when the learner has removed every script.
function stack(...blocks) {
  for (let i = 1; i < blocks.length; i++) blocks[i - 1].next = { block: blocks[i] };
  return blocks[0];
}

function driving(...actions) {
  return stack(block('playerTick'), block('driveKart'), ...actions);
}

function dashboard(...actions) {
  const speed = block('displayValue', { slot: 'one', label: 'km/h', value: block('kartSpeed', { unit: 'kmh' }) });
  return stack(block('playerTick'), speed, ...actions);
}

function controls(actor, circuit) {
  const id = actor.id;
  const moved = new WeakSet();
  return [
    {
      actor: id,
      title: 'Prendre le volant',
      why: 'Pour accélérer tant que tu maintiens une touche, le jeu doit lire le clavier à chaque image.',
      actions: [
        'Sélectionne « ' + actor.name + ' ». Dans Joueur, glisse « à chaque image du joueur » dans la zone de code.',
        'Dans Course, accroche « conduire avec ZQSD » juste dessous. Garde les réglages proposés.',
      ],
      test: 'Clique sur Jouer. Maintiens ↑ pour accélérer, puis ↓ pour freiner. Garde ↓ enfoncée pour reculer.',
      hint: 'Les flèches fonctionnent aussi avec ZQSD. Pour tourner, avance en maintenant ← ou →.',
      stacks: [driving()],
      observe: (_, kart) => kart.kart?.speed > 0,
      waiting: 'Maintiens ↑ pour accélérer.',
    },
    {
      actor: id,
      title: 'Suivre les virages',
      why: 'La caméra doit connaître la nouvelle direction du véhicule avant de se placer derrière lui.',
      actions: [
        'Dans Course, prends « caméra de poursuite ».',
        'Accroche ce bloc sous « conduire avec ZQSD », dans la même pile.',
      ],
      test: 'Clique sur Jouer. Avance avec ↑ et appuie brièvement sur →. La vue pivote derrière le véhicule.',
      hint: 'Si la vue reste fixe, vérifie que la caméra est accrochée à la pile qui commence par « à chaque image du joueur ».',
      stacks: [driving(block('kartCamera'))],
      observe: (game, kart) => game.camera.mode === 'thirdPerson' && game.camera.target === kart.id,
    },
    {
      actor: id,
      title: 'Repartir avec R',
      why: 'Après une sortie de piste, une touche permet de revenir au départ sans relancer la partie.',
      actions: [
        'Dans Joueur, pose « quand le joueur appuie sur Espace » à côté de la première pile.',
        'Ouvre le menu Espace et choisis R.',
        'Dans Course, emboîte « revenir au dernier portique » sous ce nouvel événement.',
      ],
      test: 'Avance avec ↑, relâche la touche et appuie sur R. Le véhicule revient à son point de départ et s’arrête.',
      hint: 'Si le véhicule revient sans cesse au départ, détache le bloc de retour de la pile de conduite et place-le sous la touche R.',
      stacks: [stack(block('playerJump', { key: 'r' }), block('resetKart'))],
      observe: (game, live) => {
        const distance = Math.hypot(live.x - actor.x, live.z - actor.z);
        if (distance > 0.3) moved.add(game);
        return moved.has(game) && distance < 0.05 && live.kart?.speed === 0;
      },
      waiting: 'Avance un peu, relâche ↑ et appuie sur R.',
    },
    {
      actor: id,
      title: 'Afficher la vitesse',
      why: 'Un compteur doit afficher la vitesse réelle, qui change quand tu accélères ou que tu freines.',
      actions: [
        'Dans Joueur, pose un deuxième « à chaque image du joueur » à part.',
        'Dans Interface, accroche « afficher en 1 Points » avec la case « valeur ». Remplace Points par km/h.',
        'Dans Course, glisse le bloc rond « vitesse en km/h » dans la case « valeur » à la place du 0.',
      ],
      test: circuit
        ? 'Maintiens ↑ sur la ligne droite. À 54 km/h, appuie sur Maj. Le turbo fait dépasser 54 km/h au compteur.'
        : 'Avance avec ↑ puis freine avec ↓. Le nombre en haut du jeu augmente puis diminue.',
      hint: 'La vitesse maximale de 15 est en mètres par seconde. Cela donne 54 km/h sur l’asphalte. L’herbe ralentit le véhicule.',
      stacks: [dashboard()],
      observe: (game) => game.hud?.one?.value > 0,
    },
  ];
}

export function kartControlLessons(project, actor) {
  const player = actor ?? project.objects.find((o) => o.player);
  if (!player) return [];
  return [
    ...controls(player, false),
    {
      actor: player.id,
      title: 'Recharger le turbo',
      why: 'Une accélération au turbo vide la réserve. Un dérapage en virage permet de la remplir.',
      actions: [
        'Dans Interface, accroche « jauge en 1 Vie » sous le compteur de vitesse.',
        'Choisis la zone 2, remplace Vie par Turbo et garde 100 pour le maximum.',
        'Dans Course, glisse « Charge (%) du kart » à la place du 75, juste avant « sur 100 ».',
      ],
      test: 'Accélère avec ↑ et appuie sur Maj. Le turbo tombe à 0. Garde ↑ et Espace enfoncées et donne de petits coups de ← puis de →. La jauge remonte à chaque dérapage.',
      hint: 'Pour rester sur la piste, change de côté dès que le kart commence à tourner. Si tu heurtes un obstacle, appuie sur R et repars du damier.',
      stacks: [
        dashboard(
          block('displayBar', {
            slot: 'two',
            label: 'Turbo',
            value: block('kartState', { output: 'charge' }),
            max: 100,
            tint: '#12d9eb',
          }),
        ),
      ],
      observe: (game, live) => live.kart?.turbo > 0 && game.hud?.two?.value < 100,
      waiting: 'Appuie sur Maj en roulant pour activer le turbo.',
    },
  ];
}

export function raceLessons(project) {
  const kart = project.objects.find((o) => o.kind === 'kart' && o.player) ?? project.objects.find((o) => o.kind === 'kart');
  if (!kart) return [];
  const gates = routeGates(project);
  if (gates.length < 5) return kartControlLessons(project, kart);
  const [pine, pass, lake, straight, finish] = gates;
  const actor = kart.id;
  const route = (count) =>
    stack(
      block('playerStart'),
      block('startRace', { laps: 2 }),
      ...gates.slice(0, count).map((gate) => block('addGate', { target: gate.id, width: 8 })),
    );
  const laps = () => block('displayText', { slot: 'two', label: 'Tour', value: block('lapStatus') });
  return [
    ...controls(kart, true),
    {
      actor,
      title: 'Choisir le premier portique',
      why: 'Un tour se termine au dernier portique de la liste. Commence par un seul portique pour tester la règle sur la ligne droite.',
      actions: [
        'Dans Joueur, commence une pile avec « au départ du joueur ».',
        'Dans Course, accroche « préparer une course de 2 tours ».',
        'Accroche « ajouter le portique » dessous. Remplace « moi-même » par « ' +
          pine.name +
          ' » et garde une largeur de 8.',
      ],
      test:
        'Avance avec ↑. Passe sous « ' +
        finish.name +
        ' » puis sous « ' +
        pine.name +
        ' ». Le jeu ne vérifie encore aucun passage.',
      hint: 'Préparer la course efface la liste des portiques. Si tu le fais à chaque image, tu perds ta progression.',
      stacks: [route(1)],
      observe: (_, live) => live.race?.gates.length === 1 && live.kart?.speed > 0,
      waiting: 'Maintiens ↑ pour passer sous le premier portique.',
      ordered: true,
    },
    {
      actor,
      title: 'Compter les tours',
      why: 'Le pilote doit savoir combien de tours il reste. La deuxième zone permet de garder la vitesse visible.',
      actions: [
        'Dans Interface, prends cette fois « afficher en 1 Points » avec la case « texte ». Accroche-le sous le compteur de vitesse.',
        'Choisis la zone 2 et remplace Points par Tour.',
        'Dans Course, glisse « tour actuel / total » dans la case « texte », à la place de Prêt.',
      ],
      test: 'Au départ, lis « 1 / 2 ». Maintiens ↑ jusqu’à « ' + pine.name + ' ». Le compteur reste à « 1 / 2 ».',
      hint: 'La liste est prête, mais aucun bloc ne compare encore la position du kart avec celle du portique.',
      stacks: [dashboard(laps())],
      observe: (game, live) => !!game.hud?.two && live.kart?.speed > 0,
      waiting: 'Avance et vérifie que le compteur reste à 1 / 2.',
    },
    {
      actor,
      title: 'Valider le passage',
      why: 'Après chaque déplacement, le jeu doit vérifier si le kart vient de franchir le portique attendu dans le bon sens.',
      actions: [
        'Retrouve la pile qui commence par « à chaque image du joueur » et contient la conduite.',
        'Dans Course, accroche « vérifier le passage » sous « caméra de poursuite ».',
      ],
      test:
        'Maintiens ↑. Franchis le damier puis passe sous « ' +
        pine.name +
        ' ». Attends que Tour affiche « 2 / 2 ». Relâche ↑ et appuie sur R pour revenir à ce portique.',
      hint: 'Le portique du damier ne compte pas encore. Le seul portique de ta liste est « ' + pine.name + ' ».',
      stacks: [driving(block('kartCamera'), block('checkRace'))],
      observe: (_, live) => live.race?.crossings > 0,
      waiting: 'Continue tout droit après le damier. Si tu appuies sur R trop tôt, tu reviens au départ.',
    },
    {
      actor,
      title: 'Tester le mauvais sens',
      why: 'Un son court permet de savoir exactement quand le jeu valide un passage, même si tu regardes la piste.',
      actions: [
        'Dans Course, pose « au passage d’un portique » à part.',
        'Dans Sons, accroche « jouer le son Pièce » dessous et choisis Bulle.',
      ],
      test: 'Avance avec ↑ jusqu’au son. Relâche ↑ et maintiens ↓ pour repasser en marche arrière. Le retour doit rester silencieux.',
      hint: 'Si le son se répète en continu, il est probablement sous « à chaque image du joueur ». Déplace-le sous « au passage d’un portique ».',
      stacks: [stack(block('gatePassed'), block('soundEffect', { effect: 'pop' }))],
      observe: (_, live) => live.race?.crossings === 1 && live.kart?.speed < 0 && live.z > pine.z,
      waiting: 'Passe sous « ' + pine.name + ' » puis maintiens ↓ jusqu’à repasser dessous.',
    },
    {
      actor,
      title: 'Déclencher la victoire',
      why: 'Le jeu doit s’arrêter à la fin du dernier tour. Avec un seul portique, tu peux essayer la victoire en quelques secondes.',
      actions: [
        'Dans Course, pose « quand je finis la course » dans un espace libre, loin de la pile « au départ du joueur ». Il faudra encore de la place sous cette pile.',
        'Dans Sons, ajoute « jouer le son Pièce » et choisis Victoire.',
        'Dans Jeu, accroche « fin du jeu victoire » tout en bas.',
      ],
      test:
        'Passe sous « ' +
        pine.name +
        ' » avec ↑, recule derrière lui avec ↓, puis franchis-le à nouveau avec ↑. Tu dois gagner.',
      hint: 'Tu viens de gagner sans faire le tour du circuit. Pour empêcher ce raccourci, il faut obliger le kart à passer ailleurs entre deux tours.',
      stacks: [
        stack(block('raceFinished'), block('soundEffect', { effect: 'success' }), {
          type: 'game_end',
          fields: { RESULT: 'win' },
        }),
      ],
      observe: (game) => game.outcome === 'win',
      waiting: 'Franchis deux fois « ' + pine.name + ' » en marche avant.',
      ordered: true,
    },
    {
      actor,
      title: 'Fermer le raccourci',
      why: 'Une fois un portique franchi, seul le suivant peut faire avancer la course.',
      actions: [
        'Prévois la place de quatre blocs sous la liste des portiques. Si une autre pile gêne, déplace-la en saisissant son bloc jaune tout en haut.',
        'Dans la pile « au départ du joueur », garde « ' + pine.name + ' » en premier.',
        'Dans Course, ajoute « ajouter le portique » juste dessous et sélectionne « ' + pass.name + ' ».',
        'Accroche un autre « ajouter le portique » en dessous et choisis « ' + lake.name + ' ».',
      ],
      test:
        'Avec ↑, franchis le premier portique, recule et repasse. Le compteur reste à « 1 / 2 ». Le prochain portique attendu est « ' +
        pass.name +
        ' ».',
      hint:
        'Pour le rejoindre, tourne à droite après « ' +
        pine.name +
        ' ». Avec ↑ et →, maintiens aussi Espace pour déraper et recharger le turbo.',
      stacks: [route(3)],
      observe: (_, live) => live.race?.crossings > 0 && live.race.next === 1,
      waiting: 'Maintiens ↑ jusqu’à « ' + pine.name + ' ».',
      ordered: true,
    },
    {
      actor,
      title: 'Boucler le circuit',
      why: 'La ligne à damier se trouve juste devant le kart au départ. En la plaçant en dernier dans la liste, tu empêches le jeu de compter un tour dès le départ.',
      actions: [
        'Dans Course, ajoute « ajouter le portique » sous « ' + lake.name + ' » et sélectionne « ' + straight.name + ' ».',
        'Ajoute un dernier « ajouter le portique » et choisis « ' +
          finish.name +
          ' ». Garde une largeur de 8 pour chaque portique.',
      ],
      test:
        'Démarre avec ↑. Le damier ne compte pas au premier passage. Après « ' +
        pine.name +
        ' », tourne à droite avec → pour repérer les feux verts de « ' +
        pass.name +
        ' ».',
      hint: 'Suis les feux verts en tournant à droite à chaque virage. Si tu en rates un, appuie sur R pour repartir du dernier passage validé.',
      stacks: [route(5)],
      observe: (_, live) => live.race?.crossings > 0 && live.race.gates.length >= 5,
      waiting: 'Maintiens ↑ jusqu’à « ' + pine.name + ' ».',
      ordered: true,
    },
    {
      actor,
      title: 'Améliorer son temps',
      why: 'Le chronomètre permet de comparer deux trajets. Tu peux aussi modifier la piste pour tester un nouvel emplacement de turbo.',
      actions: [
        'Dans Interface, accroche un bloc « afficher en 1 Points » avec la case « texte » sous le compteur de tours.',
        'Choisis la zone 3 et écris Chrono. Dans Course, glisse « chrono formaté » dans la case « texte ».',
        'Clique sur Jouer. Maintiens ↑ jusqu’au portique « ' + pine.name + ' ». Note le temps et arrête le jeu.',
        'Ouvre Carte en vue Dessus. Avec Peindre et Turbo, place une bande entre le damier et « ' +
          pine.name +
          ' ». Clique sur Terminer la carte.',
      ],
      test: 'Rejoue avec ↑ sans appuyer sur Maj. Le kart accélère tout seul sur la bande. Compare le temps au même portique.',
      hint: 'Compare le temps au même portique avant et après ta modification. Une bande trop proche du virage peut te faire sortir de la piste.',
      stacks: [dashboard(laps(), block('displayText', { slot: 'three', label: 'Chrono', value: block('raceClock') }))],
      observe: (game, live) => !!game.hud?.three && live.race?.elapsed > 0.5,
      waiting: 'Avance pour déclencher le chrono.',
    },
  ];
}
