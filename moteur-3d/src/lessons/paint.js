import { paintScript } from '../paint-project.js';
import { studioBlock as b } from '../studio-blocks.js';

// Build hints from the playable example, never from the learner's workspace.
// Each card shows only the stack being edited and stops at the current block.
function through(stack, type, occurrence = 1) {
  const hint = structuredClone(stack);
  let tail = hint;
  while (tail.type !== type || --occurrence > 0) tail = tail.next.block;
  delete tail.next;
  return hint;
}

function controls(actor, [start, movement, jump, forward], match) {
  const lessons = [
    {
      actor: actor.id,
      title: 'Voir le sol devant toi',
      why: match
        ? 'En 45 secondes, le bleu de Nova doit couvrir plus de terrain que le rose des robots. Place la caméra derrière Nova pour voir où viser.'
        : 'Pour viser le sol, place la caméra derrière ton personnage et incline-la vers le bas.',
      actions: [
        'Sélectionne « ' + actor.name + ' ». Dans Joueur, glisse « au départ du joueur » sur la grille.',
        'Accroche « caméra derrière le joueur » juste dessous. Mets 6 en distance, 1.2 en hauteur et 26 en angle.',
      ],
      test: 'Clique sur Jouer. Tu dois voir le dos du personnage et le sol devant lui. Clique sur le carré rouge pour revenir au code.',
      hint: 'Les nombres décimaux se saisissent avec un point. Pour 1,2, tape 1.2.',
      stacks: [through(start, 'studio_thirdPerson')],
      observe: (game, live) => game.camera.mode === 'thirdPerson' && game.camera.target === live.id,
    },
    {
      actor: actor.id,
      title: 'Marquer le départ en bleu',
      why: 'Chaque personnage choisit la couleur de ses prochaines taches. La première tache indique ton point de départ.',
      actions: [
        'Dans Peinture, accroche « choisir mon équipe » sous la caméra. Garde Bleu dans le menu.',
        'Ajoute « peindre ici rayon » juste après et saisis 1.5.',
      ],
      test: 'Clique sur Jouer sans toucher au clavier. Une tache bleue doit entourer tes pieds.',
      hint: 'Place les deux blocs sous « au départ du joueur ». Cette pile ne se lance qu’une fois par partie.',
      stacks: [through(start, 'studio_paintHere')],
      observe: (game, live) => live.team === 'blue' && game.paint?.counts[1] > 0,
    },
    {
      actor: actor.id,
      title: 'Marcher et courir',
      why: 'Pour avancer tant que tu tiens une touche, le jeu doit lire le clavier à chaque image.',
      actions: [
        'Dans Joueur, commence une nouvelle pile avec « à chaque image du joueur ».',
        'Accroche « déplacer le joueur avec ». Choisis ZQSD et règle la marche sur 3.7, la course sur 6 et la touche sur Maj.',
      ],
      test: 'Maintiens Z, puis ajoute Maj. Tu dois accélérer et laisser la première tache derrière toi.',
      hint: 'Si ton personnage ne fait qu’un pas, vérifie que le déplacement est sous « à chaque image du joueur ».',
      stacks: [through(movement, 'studio_playerMove')],
      observe: (_, live) => live.moving && live.sprinting,
      waiting: 'Avance avec Z, puis maintiens aussi Maj pour courir.',
    },
  ];

  const animation = movement.next.block.next.block;
  const clips = ['idle', 'walk', 'run', 'jump'].map(
    (role) => actor.clips?.[Number(animation.inputs[role].shadow.fields.value) - 1]?.name,
  );
  if (clips.some(Boolean)) {
    const [idle, walk, run, leap] = clips.map((name) => name || 'aucune');
    lessons.push({
      actor: actor.id,
      title: 'Animer les pas',
      why: 'Le bloc de déplacement change la position du personnage. Les animations du modèle font bouger ses bras et ses jambes.',
      actions: [
        'Dans Joueur, accroche « animer le joueur » sous « déplacer le joueur avec ».',
        'Pour le repos, choisis ' + idle + '. Pour la marche, choisis ' + walk + '.',
        'Pour la course, choisis ' + run + '. Pour le saut, choisis ' + leap + '.',
      ],
      test: 'Avance avec Z, ajoute Maj puis relâche tout. Observe les animations choisies pour la marche, la course et le repos.',
      hint: 'Le menu de saut prépare le mouvement des jambes. Il faut encore programmer le décollage.',
      stacks: [through(movement, 'studio_locomotion')],
      observe: (_, live) => live.moving && (!match || live.animation?.index > 0),
      waiting: 'Marche avec Z pour voir les jambes en mouvement.',
    });
  } else {
    // A built-in robot is animated by the scene and has no GLB clip menus.
    movement.next.block.next = animation.next;
  }

  lessons.push(
    {
      actor: actor.id,
      title: 'Sauter avec Espace',
      why: 'Un appui doit déclencher un seul saut. Un son court marque le départ du saut.',
      actions: [
        'Dans Joueur, pose « quand le joueur appuie sur » à part et choisis Espace.',
        'Dans Mouvement, accroche « sauter de 1.8 unités » sous cet événement.',
        'Dans Sons, ajoute « jouer le son » sous le saut et choisis Saut.',
      ],
      test: 'Appuie sur Espace en restant sur place. Ton personnage doit quitter le sol puis retomber. Réessaie en avançant avec Z.',
      hint: match
        ? 'Approche-toi d’un cube en courant. Appuie sur Espace un peu avant de l’atteindre pour passer au-dessus.'
        : 'Pour sauter à nouveau, attends de toucher le sol, relâche Espace puis appuie encore une fois.',
      stacks: [jump],
      observe: (_, live) => live.airborne && live.jumpDuration > 0,
    },
    {
      actor: actor.id,
      title: 'Peindre à la souris',
      why: 'La portée limite la distance entre toi et la tache. Le rayon règle la taille de chaque tache.',
      actions: [
        'Retrouve la pile « à chaque image du joueur » qui te fait avancer.',
        'Dans Peinture, glisse « peindre à la souris » sous le dernier bloc bleu. Garde 6 en portée et 1 en rayon.',
      ],
      test: 'Maintiens le clic gauche sur le sol et balaie la scène. Une bande bleue suit la souris jusqu’à 6 mètres du personnage.',
      hint: 'Si le bloc violet recouvre une partie du bleu, il est détaché. Reprends-le par le bord gauche et descends-le sous le bloc bleu jusqu’à voir le raccord.',
      stacks: [movement],
      observe: (game) => game.paint?.version > 1,
      waiting: 'Peins au-delà du premier rond bleu avec le clic gauche.',
    },
    {
      actor: actor.id,
      title: 'Tracer une piste avec F',
      why: 'Pour peindre en courant sans utiliser la souris, teste à chaque image si la touche F est enfoncée.',
      actions: [
        'Dans Joueur, pose un autre « à chaque image du joueur ». Ajoute « si … alors » de Contrôle.',
        'Dans Capteurs, glisse « touche Espace pressée ? » dans le trou hexagonal du « si ». Ouvre le menu Espace et choisis F.',
        'Dans Peinture, place « peindre à … m devant moi » à l’intérieur du « si ». Mets 2.3 en distance et 1.4 en rayon.',
      ],
      test: 'Avance avec Z et tiens F. Relâche seulement F. La trace bleue doit s’arrêter pendant que tu continues à marcher.',
      hint: 'Si tu peins en permanence, replace le bloc de peinture entre les deux bras du « si ».',
      stacks: [forward],
      observe: (game, live) => live.moving && !game.pointer?.down && game.paint?.version > 1,
      waiting: 'Maintiens Z et F ensemble pour dessiner une traînée.',
    },
  );
  return lessons;
}

export function paintControlLessons(project, actor = project.objects.find((o) => o.player)) {
  if (!actor) return [];
  const sample = paintScript({ ...actor, script: {} });
  return controls(actor, sample.blocks.blocks, false);
}

function rivals(speed, turn) {
  const flag = { type: 'event_whenflagclicked', x: 24, y: 24 };
  flag.next = { block: b('setTeam', { team: 'pink' }) };
  flag.next.block.next = { block: b('paintHere', { radius: 1.5 }) };
  const patrol = { ...b('tick'), x: 24, y: 250, next: { block: b('roam', { speed, turn }) } };
  const trail = { ...b('timer', { seconds: 0.18 }), x: 24, y: 450, next: { block: b('paintHere', { radius: 0.88 }) } };
  return [flag, patrol, trail];
}

export function paintLessons(project) {
  const nova = project.objects.find((o) => o.kind === 'glb' && o.player);
  const robots = project.objects.filter((o) => o.kind === 'robot' && o.visible);
  const pixel = robots.find((o) => o.name === 'Pixel') ?? robots.find((o) => o.x < 0);
  const flash = robots.find((o) => o.name === 'Flash') ?? robots.find((o) => o.x > 0);
  if (!nova || !pixel || !flash || pixel === flash) return [];
  const sample = paintScript({ ...nova, script: {} }, true).blocks.blocks;
  const [start, , , , hud, finish] = sample;
  const [flag, patrol, trail] = rivals(3.55, 19);
  return [
    ...controls(nova, sample, true),
    {
      actor: pixel.id,
      title: `Donner le rose à ${pixel.name}`,
      why: `${pixel.name} rejoint le camp adverse. Il doit pouvoir peindre alors que tu contrôles ${nova.name}.`,
      actions: [
        `Sur ${pixel.name}, ouvre Événements et pose le bloc avec le drapeau vert.`,
        'Dans Peinture, accroche « choisir mon équipe » sous le drapeau et choisis Rose.',
        'Ajoute « peindre ici rayon » et règle le rayon sur 1.5.',
      ],
      test: `Avance avec Z vers ${pixel.name}. Une tache rose doit apparaître à ses pieds dès le départ.`,
      hint: `Le drapeau vert lance le programme de ${pixel.name} même si ${nova.name} reste le personnage joueur.`,
      stacks: [flag],
      observe: (game, live) => live.team === 'pink' && game.paint?.counts[2] > 0,
    },
    {
      actor: pixel.id,
      title: `Faire patrouiller ${pixel.name}`,
      why: `${pixel.name} doit parcourir le terrain tout seul. En tournant un peu à chaque image, il suit une courbe.`,
      actions: [
        `Sur ${pixel.name}, commence une deuxième pile avec « à chaque image » dans Événements.`,
        'Dans Clones, accroche « patrouiller à vitesse ». Saisis 3.55 en vitesse et 19 en virage.',
      ],
      test: `Lance la partie et observe ${pixel.name} quelques secondes. Il doit quitter sa tache rose et tourner près des obstacles.`,
      hint: `Le bloc « à chaque image du joueur » est réservé à ${nova.name}. Pour ${pixel.name}, prends « à chaque image » dans Événements.`,
      stacks: [patrol],
      observe: (_, live) => Math.hypot(live.x - pixel.x, live.z - pixel.z) > 0.5,
    },
    {
      actor: pixel.id,
      title: 'Laisser une traînée rose',
      why: `La première tache reste au départ. En déposant régulièrement de nouvelles taches, ${pixel.name} peint tout son trajet.`,
      actions: [
        `Dans Événements, pose « toutes les … secondes » dans une troisième pile sur ${pixel.name}. Saisis 0.18.`,
        'Dans Peinture, accroche « peindre ici rayon » et règle le rayon sur 0.88.',
      ],
      test: `Suis ${pixel.name} avec ZQSD. Des taches roses doivent se rejoindre derrière lui. Repasse dessus avec F pour reprendre du terrain.`,
      hint: 'Chaque tache remplace la couleur déjà présente. Quand tu recouvres du rose, cette surface passe dans ton camp.',
      stacks: [trail],
      observe: (game) => game.paint?.version > 2 && game.paint.counts[2] > 0,
    },
    {
      actor: flash.id,
      title: `Envoyer ${flash.name} en renfort`,
      why: 'Les deux robots partagent la même couleur. Un virage de signe opposé les aide à couvrir des zones différentes.',
      actions: [
        `Sélectionne ${flash.name}. Sous les consignes, clique sur « Copier les piles de ${pixel.name} ». Vérifie que trois piles apparaissent.`,
        `Dans la pile « à chaque image » de ${flash.name}, règle « patrouiller à vitesse » sur 3.25 et le virage sur -24.`,
      ],
      test: 'Lance la partie. Les deux robots doivent peindre en rose et décrire des courbes de sens opposés.',
      hint: `Le signe moins inverse le sens du virage. Laisse la vitesse positive pour que ${flash.name} avance.`,
      copyFrom: pixel.id,
      stacks: rivals(3.25, -24),
      observe: (_, live) => live.team === 'pink' && Math.hypot(live.x - flash.x, live.z - flash.z) > 0.5,
    },
    {
      actor: nova.id,
      title: 'Mesurer ta part du terrain',
      why: 'Peindre dix fois au même endroit ne donne aucun point de plus. Ce qui compte, c’est la surface bleue.',
      actions: [
        `Sur ${nova.name}, commence une nouvelle pile avec « à chaque image du joueur » de Joueur.`,
        'Dans Interface, ajoute « afficher en … valeur ». Choisis la zone 1 et remplace Points par « Bleu % ».',
        'Dans Peinture, glisse « part du sol … en % » dans la case de valeur. Sélectionne Bleu.',
      ],
      test: 'Peins avec le clic gauche. Le nombre augmente sur du sol neuf et reste stable quand tu repasses sur le même bleu.',
      hint: 'Si tu lis toujours 0, vérifie que le bloc arrondi remplace le nombre dans « valeur » et que le menu indique Bleu.',
      stacks: [through(hud, 'studio_displayValue')],
      observe: (game) => game.hud?.one?.value > 0 && game.pointer?.down,
      waiting: 'Vise une zone libre puis maintiens le clic gauche.',
    },
    {
      actor: nova.id,
      title: 'Lancer les 45 secondes',
      why: 'Le décompte démarre une seule fois. L’écran, lui, doit afficher le temps restant à chaque image.',
      actions: [
        'Dans Interface, accroche « décompter 45 secondes » au bas de la pile « au départ du joueur ».',
        'Sous l’affichage du bleu, ajoute « afficher en … valeur » de la même catégorie. Choisis la zone 2 et écris « Secondes ».',
        'Dans Interface, glisse « secondes restantes » à la place du nombre de la zone 2.',
      ],
      test: 'Clique sur Jouer. Attends deux secondes et vérifie que le compteur passe de 45 à 43, même sans bouger.',
      hint: 'Si le compteur reste à 45, le bloc « décompter » redémarre à chaque image. Déplace-le sous la tache de départ.',
      stacks: [start, through(hud, 'studio_displayValue', 2)],
      observe: (game) => game.hud?.two?.value > 0 && game.hud.two.value < game.deadline,
    },
    {
      actor: nova.id,
      title: 'Surveiller les deux robots',
      why: `${pixel.name} et ${flash.name} peignent pour la même équipe. Un seul compteur suffit pour mesurer toute la surface rose.`,
      actions: [
        'Dans Interface, accroche un troisième « afficher en … valeur » sous le compteur de secondes.',
        'Choisis la zone 3 et écris « Rose % ».',
        'Dans Peinture, glisse « part du sol … en % » sur le 0 de la zone 3. Dans ce nouveau bloc, remplace Bleu par Rose.',
      ],
      test: 'Reste immobile au départ. Le pourcentage rose doit monter tout seul. Approche-toi avec Z, puis peins sur leur piste avec la souris.',
      hint: 'Si un compteur disparaît, vérifie les zones. Chacun des trois blocs doit avoir son propre numéro.',
      stacks: [hud],
      observe: (game) => game.hud?.three?.value > 0 && game.elapsed > 1,
    },
    {
      actor: nova.id,
      title: 'Décider qui gagne',
      why: 'À zéro seconde, le bleu gagne seulement s’il couvre plus de terrain que le rose. En cas d’égalité, le test est faux.',
      actions: [
        'Dans Interface, pose « quand le décompte se termine ». Accroche « si … alors … sinon » de Contrôle.',
        'Dans Opérateurs, glisse « 0 > 1 » dans le trou hexagonal du « si ».',
        'Dans Peinture, prends « part du sol … en % » deux fois. Dépose le premier sur 0 et garde Bleu. Dépose le second sur 1 et choisis Rose.',
        'Dans Jeu, prends deux blocs « fin du jeu ». Place « victoire » dans « alors » et « défaite » dans « sinon ».',
      ],
      test: 'Laisse les robots peindre seuls jusqu’à zéro. Tu dois lire « Partie terminée ». Rejoue avec ZQSD, Maj et F pour tenter de gagner.',
      hint: 'Lis le test à voix haute. Le pourcentage bleu est-il supérieur au pourcentage rose ? Si oui, le jeu affiche « Victoire ! ».',
      stacks: [finish],
      observe: (game) => Boolean(game.outcome) && game.elapsed >= game.deadline,
      waiting: 'Au bout de 45 secondes, vérifie quelle couleur gagne.',
    },
  ];
}
