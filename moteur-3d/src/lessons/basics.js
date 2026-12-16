import { numbers } from '../blocks.js';
import { studioBlock as b } from '../studio-blocks.js';
import { roles, suggestClips } from '../player.js';
import { containsStack } from './check.js';

const stack = (...blocks) => blocks.reduceRight((next, head) => (next ? { ...head, next: { block: next } } : head), null);
const flag = (...actions) => stack({ type: 'event_whenflagclicked' }, ...actions);
const forever = (...actions) => ({ type: 'control_forever', inputs: { SUBSTACK: { block: stack(...actions) } } });
const key = (KEY_OPTION, ...actions) => stack({ type: 'event_whenkeypressed', fields: { KEY_OPTION } }, ...actions);
const when = (condition, ...actions) => ({
  type: 'control_if',
  inputs: { CONDITION: { block: condition }, SUBSTACK: { block: stack(...actions) } },
});
const crystals = (type) => ({ type, fields: { KIND: 'crystal' } });
const drive = () => ({ ...numbers('game_drive', { SPEED: 4 }), fields: { KEYS: 'arrows' } });
const leap = () => numbers('game_jump', { HEIGHT: 1.8 });
const win = () => ({ type: 'game_end', fields: { RESULT: 'win' } });
function noneLeft() {
  const equal = numbers('operator_equals', { OPERAND1: 0, OPERAND2: 0 });
  equal.inputs.OPERAND1.block = crystals('game_left');
  return when(equal, win());
}
const moving = (_game, actor, project) => {
  const start = project.objects.find((o) => o.id === actor.id);
  return !!start && Math.hypot(start.x - actor.x, start.z - actor.z) > 0.18;
};
const jumping = (_game, actor) => actor.velocity?.y > 0;
const hasPoint = (game) => game.score > 0;

function walk(actor) {
  return {
    actor,
    title: 'Marcher avec les flèches',
    why: 'Pour que Nova avance tant que tu tiens une flèche, il faut relire le clavier à chaque tour de boucle.',
    actions: [
      'Sur Nova, glisse le bloc au drapeau vert d’Événements sur une partie vide de la grille.',
      'Dans Contrôle, accroche « répéter indéfiniment » sous le drapeau.',
      'Dans Mouvement, glisse « se déplacer avec flèches à 4 » dans le creux de la boucle orange.',
    ],
    test: 'Clique sur Jouer. Maintiens →, puis relâche. Nova doit marcher et s’arrêter dès que tu lâches la touche.',
    hint: 'Si Nova ne fait qu’un pas, vérifie que les deux bras de la boucle entourent le bloc bleu.',
    stacks: [flag(forever(drive()))],
    waiting: 'Maintiens une flèche pour faire marcher Nova.',
    observe: moving,
  };
}
function jump(actor, afterDrive = false) {
  return {
    actor,
    title: 'Faire sauter Nova',
    why: 'Une pression sur Espace doit déclencher un seul saut. Commence la pile de Nova par un événement de touche.',
    actions: [
      afterDrive
        ? 'Sur Nova, pose « quand la touche espace est pressée » d’Événements en bas de la grille. Laisse de la place pour agrandir la boucle du drapeau.'
        : 'Sur Nova, glisse « quand la touche espace est pressée » d’Événements sur une partie vide de la grille.',
      'Dans Mouvement, accroche « sauter de 1.8 unités » juste en dessous.',
    ],
    test: 'Clique sur Jouer et appuie sur Espace. Nova doit décoller puis retomber. Clique sur le carré rouge pour revenir au code.',
    hint: 'Déplace le bloc jaune sur la grille. Si le bleu ne le suit pas, glisse-le sous le jaune jusqu’à ce qu’ils s’emboîtent.',
    stacks: [key('space', leap())],
    waiting: 'Appuie sur Espace pour faire sauter Nova.',
    observe: jumping,
  };
}
function collect(complete, sound = false) {
  const actions = [crystals('game_collect')];
  if (sound) actions.push(b('soundEffect', { effect: 'coin' }));
  if (complete) actions.push(noneLeft());
  return flag(forever(drive(), when(crystals('game_touch'), ...actions)));
}
function finishCrystals(actor, sound = false) {
  return {
    actor,
    title: 'Gagner au dernier cristal',
    why: 'En comptant les cristaux encore visibles, le jeu attend toujours le dernier, même si tu en ajoutes un quatrième.',
    actions: [
      'Dans le premier « si », juste sous « ' +
        (sound ? 'jouer le son Pièce' : 'ramasser') +
        ' », ajoute un deuxième « si … alors » de Contrôle.',
      'Glisse « = » d’Opérateurs dans le test. Mets « nombre de cristaux visibles » de Capteurs à gauche et remplace le 1 à droite par 0.',
      'Dans Jeu, prends « fin du jeu victoire » et glisse-le à l’intérieur du deuxième « si ».',
    ],
    test: 'Lance le jeu et choisis la vue « Dessus ». Ramasse deux cristaux avec les flèches. La partie doit continuer. Prends le dernier pour faire apparaître « Victoire ! ».',
    hint: 'Si tu testes avant de ramasser, il reste encore un cristal au moment du test. Place le deuxième « si » après « ramasser ».',
    stacks: [collect(true, sound)],
    waiting: 'Ramasse tous les cristaux de la scène.',
    observe: (game) => game.outcome === 'win' && !game.objects.some((o) => o.kind === 'crystal' && o.visible),
  };
}
function robotOf(project) {
  const robots = project.objects.filter((o) => o.kind === 'robot');
  return robots.find((o) => o.player) ?? robots[0];
}

export function islandLessons(project) {
  const actor = robotOf(project)?.id;
  if (!actor) return [];
  const built = project.tutorial?.fromZero;
  return [
    jump(actor),
    walk(actor),
    {
      actor,
      title: 'Reconnaître le contact',
      why: 'Nova traverse le cristal sans réagir. Pour savoir quand le ramasser, pose une question à chaque tour de boucle.',
      actions: [
        'Dans Contrôle, glisse « si … alors » dans la boucle, juste sous le déplacement.',
        'Dans Capteurs, prends l’hexagone « touche un cristal ? » et glisse-le dans le trou de même forme après « si ».',
        'Dans Jeu, dépose « ramasser les cristaux (+1) » dans le creux du « si ».',
      ],
      test: built
        ? 'Clique sur Jouer, puis choisis « Dessus » au-dessus de la scène. Maintiens → jusqu’au premier cristal. Il disparaît et le score passe à 1.'
        : 'Clique sur Jouer, puis choisis la vue Dessus. Va vers le cristal avec ← puis ↑. Il disparaît et le score passe à 1.',
      hint: 'Le capteur « touche un cristal ? » répond oui ou non. L’action « ramasser » s’exécute seulement si la réponse est oui.',
      stacks: [collect(false)],
      observe: hasPoint,
    },
    built
      ? {
          actor,
          title: 'Faire sonner les cristaux',
          why: 'Le son permet de savoir si Nova a bien touché un cristal sans quitter le chemin des yeux.',
          actions: [
            'Dans Sons, prends « jouer le son Pièce ».',
            'Sur Nova, accroche-le sous « ramasser les cristaux (+1) », à l’intérieur du « si ».',
          ],
          test: 'Lance le jeu et choisis « Dessus ». Va jusqu’au premier cristal avec →. Descends avec ↓ pour prendre le deuxième. Reviens sur les pavés avec ↑ et monte la rampe avec →. Chaque cristal doit sonner une seule fois.',
          hint: 'Si le son joue sans arrêt, vérifie que le bloc reste entre les deux bras du « si ». Hors du test, la boucle le rejoue à chaque image.',
          stacks: [collect(false, true)],
          observe: (game) => game.score >= 3,
          waiting: 'Ramasse les trois cristaux. Le deuxième se trouve près de la caisse.',
        }
      : {
          actor,
          title: 'Inventer un trajet',
          why: 'Ton programme reconnaît tous les cristaux. Essaie maintenant de créer un parcours qui oblige à contourner une caisse.',
          actions: [
            'Arrête le jeu. Sous la scène, clique sur le + d’Objets et choisis Cristal. Glisse le nouveau cristal derrière une caisse.',
            'Ajoute encore un cristal près d’un sapin. Laisse assez de place à Nova pour l’atteindre.',
          ],
          test: 'Joue et cherche un chemin pour atteindre les trois cristaux. Si l’un est coincé, arrête la partie et déplace-le.',
          hint: 'Pour déplacer un cristal, choisis l’outil flèche dans la scène et commence le geste sur le cristal.',
          stacks: [],
          observe: (game) => game.score >= 3,
          waiting: 'Ramasse trois cristaux pendant la même partie.',
          check: (p) => p.objects.filter((o) => o.kind === 'crystal' && o.visible).length >= 3,
          missing:
            'Il faut au moins trois cristaux visibles sur l’île. Utilise + dans Objets pour ajouter ceux qui manquent.',
        },
    finishCrystals(actor, built),
  ];
}

export function animationLessons(_project, model) {
  const clip = model?.clips?.findIndex((c) => c.duration > 0) ?? -1;
  if (clip < 0) return [];
  const actor = model.id;
  const name = model.clips[clip].name;
  const isPaused = (o) => o.animation?.index === clip + 1 && !o.animation.playing && !o.animation.ended;
  const pausedGames = new WeakSet();
  return [
    {
      actor,
      title: 'Lancer l’animation du modèle',
      why: 'Le fichier GLB contient déjà un mouvement. Le drapeau vert permet de lancer sa lecture au début du jeu.',
      actions: [
        'Sur « ' + model.name + ' », pose le drapeau vert de la catégorie Événements sur la grille.',
        'Dans Animations, accroche « jouer … sur moi-même » au drapeau. Choisis « ' + name + ' » dans le premier menu.',
        'Garde « en boucle » sur vrai pour que le mouvement recommence.',
      ],
      test: 'Clique sur Jouer. Regarde le mouvement assez longtemps pour le voir recommencer.',
      hint: 'Si tout le modèle tourne sur le sol, tu as utilisé « pivoter ». Le bloc violet « jouer » lit le mouvement enregistré dans le fichier.',
      stacks: [flag(b('playAnimation', { index: clip + 1 }))],
      observe: (_g, o) => o.animation?.index === clip + 1 && o.animation.playing && o.animation.loop,
    },
    {
      actor,
      title: 'Suspendre le mouvement avec P',
      why: 'Une pause garde la position exacte du modèle. Tu pourras reprendre à cet endroit sans revenir à la première image.',
      actions: [
        'Dans Événements, pose « quand la touche espace est pressée » à côté du drapeau. Remplace « espace » par « p ».',
        'Dans Animations, accroche « suspendre l’animation de moi-même » à cet événement.',
      ],
      test: 'Lance le jeu et appuie sur P en plein mouvement. Seul le modèle doit se figer. Le jeu reste en marche.',
      hint: 'Le bouton Pause en haut suspend toute la partie. Utilise la touche P pour agir uniquement sur ce modèle.',
      stacks: [key('p', b('pauseAnimation'))],
      observe: (_g, o) => isPaused(o),
    },
    {
      actor,
      title: 'Repartir avec R',
      why: 'La reprise continue le mouvement à partir de la position mémorisée par la pause.',
      actions: [
        'Dans Événements, pose un autre « quand la touche espace est pressée » à part. Choisis « r » dans le menu.',
        'Dans Animations, accroche « reprendre l’animation de moi-même » sous ce nouvel événement.',
      ],
      test: 'Clique sur Jouer, puis appuie sur P. Attends un instant et appuie sur R. Le mouvement reprend là où tu l’avais laissé.',
      hint: 'Si rien ne s’arrête, regarde la pile de P. Le bloc « reprendre » doit avoir sa propre touche, sinon les deux actions se suivent aussitôt.',
      stacks: [key('r', b('resumeAnimation'))],
      waiting: 'Appuie sur P pour faire une pause, puis sur R pour reprendre.',
      observe: (game, o) => {
        if (isPaused(o)) pausedGames.add(game);
        return pausedGames.has(game) && o.animation?.index === clip + 1 && o.animation.playing;
      },
    },
  ];
}
export function millLessons(project) {
  const mills = project.objects.filter((o) => o.kind === 'glb' && o.clips?.some((c) => c.name === 'Spin' && c.duration > 0));
  const mill =
    mills.find((o) => o.visible && Math.abs(o.x - 5) < 0.4 && Math.abs(o.z + 4) < 0.4) ??
    mills[0] ??
    project.objects.find((o) => o.kind === 'glb' && !o.player);
  const robot = robotOf(project);
  if (!robot || !mill) return [];
  const actor = robot.id;
  return [
    ...animationLessons(project, mill),
    {
      ...walk(actor),
      title: 'Traverser le pont avec Nova',
      why: 'Les ailes du moulin ont leur programme. Donne à Nova ses propres commandes pour traverser le pont pendant que les ailes sont à l’arrêt.',
      test: 'Clique sur Jouer, puis choisis « Dessus » au-dessus de la scène. Appuie sur P et maintiens → jusqu’à la fin de la pente. Les ailes restent immobiles.',
      waiting: 'Appuie sur P, puis maintiens → pour rejoindre l’autre rive.',
      observe: project.tutorial?.fromZero
        ? (game, live) => live.x > 4 && game.objects.find((o) => o.id === mill.id)?.animation?.playing === false
        : moving,
    },
    jump(actor, true),
    {
      actor,
      title: 'Ramasser les cristaux de la vallée',
      why: 'Le moulin peut rester en pause. C’est le robot qui doit tester le contact avec les cristaux.',
      actions: [
        'Dans la boucle de Nova, sous le déplacement, glisse « si … alors » de Contrôle.',
        'Glisse « touche un cristal ? » de Capteurs dans l’hexagone du « si ».',
        'Dans Jeu, ajoute « ramasser les cristaux (+1) » à l’intérieur du « si ».',
      ],
      test: project.tutorial?.fromZero
        ? 'Clique sur Jouer et vérifie que la vue est sur « Dessus ». Maintiens ↑ pour prendre le cristal au-dessus du départ. Le score passe à 1. Reviens sur la route avec ↓.'
        : 'En vue Dessus, traverse le pont avec →, puis tourne avec ↓ pour prendre le cristal de la rive droite. Le score doit passer à 1.',
      hint: 'Si le cristal reste visible, vérifie le nom en haut de la grille. Ces blocs doivent être sur Nova.',
      stacks: [collect(false)],
      observe: hasPoint,
    },
    {
      ...finishCrystals(actor),
      why: 'Un cristal se trouve à gauche du pont et deux à droite. Pour gagner, Nova doit tous les ramasser.',
      test: 'Lance le jeu et choisis la vue « Dessus ». Prends le premier cristal avec ↑ et reviens au départ avec ↓. Traverse le pont avec →. Au pied de la pente, descends avec ↓ pour prendre le deuxième. Remonte avec ↑ et va vers le drapeau avec →.',
    },
  ];
}

export function playerLessons(project, model = project.objects.find((o) => o.player)) {
  if (!model) return [];
  const actor = model.id;
  const clips = suggestClips(model.clips);
  const trail = project.tutorial?.fromZero && project.tutorial.id === 'adventure';
  const lessons = [
    {
      actor,
      title: 'Voir le chemin devant soi',
      why: 'Une caméra placée derrière ton personnage le suit quand il avance. Un seul bloc au départ suffit pour la régler.',
      actions: [
        'Sur « ' + model.name + ' », glisse « au départ du joueur » de Joueur sur la grille.',
        'Dans la même catégorie, accroche « caméra derrière le joueur » en dessous.',
        ...(trail ? ['Dans « angle », remplace 15 par 30 pour voir la pièce au-dessus du casque de Nova.'] : []),
      ],
      test: 'Clique sur Jouer. La vue passe derrière le personnage. Glisse la souris sur la scène pour tourner autour de lui et zoome avec la molette.',
      hint: 'Si la vue ne change pas, vérifie que le personnage choisi a le rôle Joueur. Clique sur « Rétablir la vue » pour revenir derrière lui.',
      stacks: [stack(b('playerStart'), b('thirdPerson', trail ? { pitch: 30 } : {}))],
      observe: (game, o) =>
        game.camera.target === o.id &&
        game.camera.mode === 'thirdPerson' &&
        (!trail || Math.abs(game.camera.pitch - 30) <= 2),
      waiting: trail
        ? 'Arrête le jeu. Dans « caméra derrière le joueur », règle la dernière case « angle » sur 30, puis rejoue. La première pièce doit se voir au-dessus du casque.'
        : undefined,
    },
    {
      actor,
      title: 'Passer de la marche à la course',
      why: 'La caméra se règle au départ. Le clavier, lui, doit être lu en continu pour savoir si tu marches ou si tu cours.',
      actions: [
        'Dans Joueur, pose « à chaque image du joueur » dans un espace libre. Laisse la première pile séparée.',
        'Dans Joueur, accroche « déplacer le joueur avec ZQSD » sous ce nouvel événement. Garde Maj pour courir.',
      ],
      test: 'Maintiens Z ou ↑ pour avancer. Ajoute Maj pour accélérer, puis relâche Maj pour retrouver la vitesse de marche.',
      hint: 'Si tu avances à peine, vérifie le titre de la pile. « Au départ » se lance une seule fois, « à chaque image » recommence pendant tout le jeu.',
      stacks: [stack(b('playerTick'), b('playerMove'))],
      observe: (_game, o) => o.moving && o.sprinting,
      waiting: 'Maintiens ↑ et Maj ensemble pour courir.',
    },
    {
      actor,
      title: 'Sauter en courant',
      why: 'Une deuxième commande permet de sauter sans interrompre la marche.',
      actions: [
        'Dans Joueur, pose « quand le joueur appuie sur Espace » à part.',
        'Dans Mouvement, glisse « sauter de 1.8 unités » sous cet événement.',
      ],
      test: 'Maintiens ↑ et Maj, puis appuie sur Espace. Le personnage doit avancer pendant le saut et retomber tout seul.',
      hint: 'Si le personnage rebondit sans cesse, le saut est peut-être dans la pile de marche. Accroche-le à la touche Espace.',
      stacks: [stack(b('playerJump'), leap())],
      observe: jumping,
    },
  ];
  if (clips.walk || clips.run)
    lessons.push({
      actor,
      title: 'Animer la marche et la course',
      why: 'Le modèle se déplace sur la carte. Associe ses animations à la marche, à la course et aux autres mouvements disponibles.',
      actions: [
        'Dans Joueur, accroche « animer le joueur » juste après le déplacement, dans la pile qui tourne à chaque image.',
        'Dans les menus, choisis ' +
          Object.entries(clips)
            .filter(([, n]) => n)
            .map(([k, n]) => '« ' + model.clips[n - 1].name + ' » pour ' + roles[k].toLowerCase())
            .join(', ') +
          '.',
      ],
      test: 'Marche, cours avec Maj, saute, puis arrête-toi. Observe les jambes à chaque changement.',
      hint: 'Le bloc « jouer » ne connaît qu’une animation. Pour passer automatiquement de la marche à la course, prends « animer le joueur » dans Joueur.',
      stacks: [stack(b('playerTick'), b('playerMove'), b('locomotion', clips))],
      observe: (_g, o) => o.moving && o.animation?.index > 0,
    });
  return lessons;
}

function pickup(...actions) {
  return flag(forever(when(b('overlap', { target: b('player') }), ...actions)));
}
export function adventureLessons(project) {
  const nova = project.objects.find((o) => o.kind === 'glb' && o.player);
  const coins = project.objects.filter((o) => o.kind === 'coin');
  const coin = coins.find((o) => Math.abs(o.x) < 0.4 && Math.abs(o.z - 4) < 0.4) ?? coins[0];
  if (!nova || !coin) return [];
  const actor = coin.id;
  const hide = { type: 'looks_hide' },
    point = numbers('game_scoreadd', { VALUE: 1 });
  const scoredPickup = pickup(hide, point);
  return [
    ...playerLessons(project, nova),
    {
      actor,
      title: 'Faire disparaître la première pièce',
      why: 'La pièce peut détecter Nova elle-même. Si tu programmes la pièce, toutes ses copies sauront aussi comment réagir.',
      actions: [
        'Sur « ' +
          coin.name +
          ' », pose le drapeau vert d’Événements. Dans Contrôle, ajoute « répéter indéfiniment » et glisse « si … alors » dedans.',
        'Dans Physique, glisse « touche moi-même ? » dans le trou du « si ». Dans Joueur, prends le bloc rond « joueur actif » et dépose-le sur « moi-même ».',
        'Dans Apparence, glisse « cacher » à l’intérieur du « si ».',
      ],
      test: 'Avec ↑, rejoins la pièce. Ajuste ta direction avec ← ou →. Dès que tu la touches, elle doit disparaître. Observe le score.',
      hint: 'La pièce ne peut pas se toucher elle-même. Prends bien le bloc de Physique avec un nom d’objet, pas le capteur qui demande un type comme « cristal ».',
      stacks: [pickup(hide)],
      observe: (_g, o) => !o.visible,
    },
    {
      actor,
      title: 'Compter chaque pièce une seule fois',
      why: 'La pièce disparaît, mais le score reste à zéro. Ajoute le point au moment précis du contact.',
      actions: [
        'Dans Jeu, prends « ajouter 1 au score ».',
        'Vise l’encoche sous le bloc violet « cacher ». Relâche quand le « si » s’agrandit pour entourer les deux actions.',
      ],
      test: 'Rejoins la pièce puis reste sur place. Le score doit passer à 1 et y rester.',
      hint: 'Si le score augmente avant de toucher la pièce, le bloc est sous le « si ». Attrape « ajouter 1 au score » par son bord gauche et remonte-le contre « cacher ».',
      stacks: [scoredPickup],
      observe: (game) => game.score === 1,
    },
    {
      actor,
      title: 'Tracer une piste de pièces',
      why: 'Il reste un pont à traverser et un coffre à rejoindre. Utilise les pièces pour indiquer le chemin au joueur.',
      actions: [
        'Arrête le jeu et sélectionne « ' +
          coin.name +
          ' ». Dans Propriétés, clique sur les deux carrés « Dupliquer l’objet et ses programmes ».',
        ...(project.tutorial?.fromZero
          ? [
              'Dans Position, mets X et Z à 0 pour placer la copie au milieu du pont.',
              'Duplique encore deux fois. Pour chaque copie, remets X à 0. Mets Z à -3 pour la troisième pièce et à -6 pour la quatrième.',
            ]
          : [
              'Glisse la copie au milieu du pont. Duplique-la encore deux fois et place les copies sur le chemin, entre le pont et le coffre.',
            ]),
      ],
      test: 'Avance avec ↑ jusqu’au coffre. Le score doit augmenter d’un point par pièce et atteindre 4. Si tu rates une pièce, vérifie que sa position X vaut 0.',
      hint: 'Dupliquer copie le programme de la pièce. Si une pièce reste visible quand tu la touches, regarde si sa pile est complète.',
      stacks: [],
      check: (p) =>
        p.objects.filter(
          (o) =>
            o.kind === 'coin' && o.visible && o.script?.blocks?.blocks?.some((stack) => containsStack(stack, scoredPickup)),
        ).length >= 4,
      missing:
        'Il manque des copies de la pièce programmée. Sélectionne la première pièce puis clique sur Dupliquer dans Propriétés.',
      waiting: 'Prends quatre pièces sur le chemin du coffre.',
      observe: (game) => game.score >= 4,
    },
  ];
}
