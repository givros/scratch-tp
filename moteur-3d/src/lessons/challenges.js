import { walkBlocks } from '../player.js';

// Judge the behaviour of the running game. No reference stacks are inserted,
// so alternate Scratch solutions work and old stacks can be changed freely.
// A new scratchpad is passed to the observer at the start of every attempt.
function task(title, goal, test, first, second, palette, observe) {
  const focus = palette
    .split(' ')
    .map((type) => (/^(control|operator|event|game|looks)_/.test(type) ? type : 'studio_' + type));
  return { title, goal, test, hints: [first, second], focus, observe };
}

const words = (text) =>
  String(text)
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const says = (g, text) => words(g.message) === words(text);
const shown = (g, kind) => g.objects.filter((o) => o.kind === kind && o.visible).length;
// A penalty only makes sense if the player can still win on a clean run.
function keepsVictory(o) {
  return o.script.blocks?.blocks.some((stack) => {
    if (stack.disabledReasons?.length || stack.enabled === false || !stack.next?.block) return false;
    return [...walkBlocks(stack)].some(
      (block) => block.type === 'studio_win' || (block.type === 'game_end' && block.fields?.RESULT === 'win'),
    );
  });
}
const onKey = (g, o, key) =>
  g.activeStacks(o.id).some((i) => {
    const hat = o.script.blocks.blocks[i];
    return (
      (hat.type === 'event_whenkeypressed' && hat.fields?.KEY_OPTION === key) ||
      (hat.type === 'studio_playerJump' && hat.fields?.key === key)
    );
  });

function jumping() {
  return [
    task(
      'Un cri au décollage',
      'Fais apparaître « Hop ! » dans la scène dès que le personnage décolle. Avant le saut, laisse la scène sans message.',
      'Attends un instant au sol, puis saute avec Espace.',
      'Repère la pile qui déclenche le saut. Ajoute une action au bas de cette pile.',
      'Dans Jeu, accroche « afficher Bravo ! » sous le son du saut. Remplace « Bravo ! » par « Hop ! ».',
      'message',
      (g, o, s) => {
        if (!o.airborne && !says(g, 'Hop')) s.ready = true;
        return s.ready && o.airborne && says(g, 'Hop');
      },
    ),
    task(
      'De retour au sol',
      'Garde « Hop ! » pendant le saut. Remplace-le par « Au sol » à l’atterrissage.',
      'Saute une fois et laisse le personnage retomber.',
      'Une seconde d’attente ne correspond pas forcément à la durée du saut.',
      'Dans la pile « quand j’atterris », ajoute « afficher Bravo ! » sous le son. Remplace « Bravo ! » par « Au sol ».',
      'message landed',
      (g, o, s) => {
        if (o.airborne && says(g, 'Hop')) s.up = true;
        return s.up && !o.airborne && says(g, 'Au sol');
      },
    ),
    task(
      'Combien de sauts ?',
      'Ajoute un compteur de sauts réussis dans la zone 1. Il doit avancer de 1 à chaque atterrissage.',
      'Saute, attends de lire 1, puis saute à nouveau. Le compteur doit passer à 2.',
      'Dans Variables, accroche « ajouter 1 à points » au bas de la pile « quand j’atterris ». Remplace « points » par « sauts ». Cette variable vaut zéro au départ.',
      'Dans Interface, accroche « afficher en 1 Points » sous « ramasser ». Remplace le titre par « Sauts ». Dans Variables, glisse « nombre points » sur le 0 de « valeur » et remplace « points » par « sauts ».',
      'increment getNumber displayValue landed',
      (g, o, s) => {
        if (o.airborne) s.air = true;
        if (!o.airborne && s.air) {
          s.landings = (s.landings ?? 0) + 1;
          s.air = false;
        }
        if (s.landings === 1 && g.hud?.one?.value === 1) s.one = true;
        return s.one && s.landings === 2 && g.hud?.one?.value === 2;
      },
    ),
  ];
}

function slalom() {
  return [
    task(
      'La règle du slalom',
      'Le joueur peut arriver au drapeau sans comprendre pourquoi il ne gagne pas. Affiche « Prends la pièce » dès le départ.',
      'Lance le jeu et lis le message avant de bouger.',
      'Une consigne de départ ne doit pas se répéter à chaque pas.',
      'Sous un nouveau drapeau vert, accroche « afficher » dans Jeu.',
      'event_whenflagclicked message',
      (g) => g.elapsed < 0.6 && g.score === 0 && says(g, 'Prends la pièce'),
    ),
    task(
      'Une nouvelle destination',
      'Dès que la pièce disparaît, remplace le conseil du départ par « Au drapeau ! ».',
      'Décale-toi avec → pour t’aligner sur la pièce à droite du tonneau, puis avance avec ↑ pour la prendre.',
      'Quel événement déclenche déjà un son au bon moment ?',
      'Accroche un nouveau message sous « quand le score change », après le son.',
      'scoreChanged message',
      (g, o, s) => {
        if (!g.score && says(g, 'Prends la pièce')) s.start = true;
        return s.start && g.score === 1 && says(g, 'Au drapeau');
      },
    ),
    task(
      'Gare au faux départ',
      'Si le joueur touche le drapeau sans avoir ramassé la pièce, il doit perdre la partie. Avec la pièce, il doit toujours gagner.',
      'Évite la pièce. Passe entre les obstacles ou saute avec Espace pour aller au drapeau.',
      'Les deux fins doivent rester dans le test du contact avec le drapeau.',
      'Remplace le « si » du score par « si … alors … sinon ». Garde le test score = 1 et choisis « défaite » dans le second creux.',
      'control_if_else operator_equals game_score game_end',
      (g, o) =>
        g.outcome === 'lose' && !g.score && keepsVictory(o) && g.objects.some((v) => g.api.touching(o, v, 'flag')),
    ),
  ];
}

function countdown(seconds) {
  return task(
    'Un départ contre la montre',
    'Lance un décompte de ' + seconds + ' secondes au départ. Il doit continuer à descendre pendant que tu joues.',
    'Attends une seconde après le départ. Le décompte doit commencer même si tu n’as pas encore programmé son affichage.',
    'Une boucle qui relance sans arrêt le décompte le laisse bloqué au départ.',
    'Dans Interface, prends « décompter ». Accroche-le à un événement de départ, hors de la boucle.',
    'event_whenflagclicked startClock',
    (g) => g.elapsed >= 1 && Math.abs(g.deadline - seconds) < 0.05,
  );
}

function road() {
  return [
    countdown(20),
    task(
      'Rendre le temps visible',
      'Affiche les secondes restantes dans la zone 1 et donne un titre à ce compteur.',
      'Ne bouge pas. Vérifie que le compteur passe de 20 à 19.',
      'Le décompte est déjà lancé. Il manque un affichage mis à jour en permanence.',
      'Dans Interface, insère « secondes restantes » dans « afficher en 1 ». Mets cet affichage dans ta boucle de déplacement.',
      'displayValue timeLeft',
      (g, o, s) => {
        const panel = g.hud?.one;
        if (panel?.value === 20) s.ready = true;
        return s.ready && g.elapsed >= 1 && g.elapsed < 2 && panel?.value === 19 && !!String(panel.label ?? '').trim();
      },
    ),
    task(
      'Une pièce pour gagner du temps',
      'Chaque pièce doit donner cinq secondes de plus. Le temps déjà écoulé reste déduit.',
      'Avec →, ramasse la première pièce et regarde le temps remonter.',
      'Quand le score change, tu sais que le joueur vient de prendre une pièce.',
      'Dans Interface, cherche « ajouter … s au décompte ». Accroche-le dans la pile du son de la pièce.',
      'scoreChanged adjustClock',
      (g, o, s) => {
        if (g.score === 0 && g.deadline === 20) s.started = true;
        return s.started && g.score === 1 && shown(g, 'coin') === 2 && g.deadline === 25;
      },
    ),
  ];
}

function crystals() {
  return [
    task(
      'Des cristaux précieux',
      'Fais gagner deux points pour chaque cristal. Un cristal doit toujours disparaître dès la collecte.',
      'Maintiens → jusqu’au premier cristal. Arrête-toi pour vérifier que le score reste à 2.',
      'Ramasser le cristal rapporte déjà un point. Combien manque-t-il ?',
      'Dans le creux du contact, ajoute un point au score juste après la collecte, avant de chercher les cristaux restants.',
      'game_scoreadd',
      (g, o, s) => {
        if (shown(g, 'crystal') !== 2 || g.score !== 2) return false;
        s.first ??= g.elapsed;
        return g.elapsed - s.first >= 0.3;
      },
    ),
    task(
      'Les cristaux restants',
      'Indique dans la zone 1 combien de cristaux restent sur l’île. Affiche aussi le score en zone 2.',
      'Au départ, tu dois lire 3 et 0. Prends un cristal pour lire 2 et 2.',
      'Le nombre de points n’est plus le nombre de cristaux ramassés. Un capteur compte les cristaux encore visibles.',
      'Dans ta boucle, utilise deux blocs « afficher en ». Glisse « nombre de cristaux visibles » dans le premier, « score » dans le second.',
      'displayValue game_left game_score',
      (g, o, s) => {
        const left = g.hud?.one?.value,
          points = g.hud?.two?.value;
        if (left === 3 && points === 0) s.start = true;
        return s.start && left === 2 && points === 2 && g.score === 2 && shown(g, 'crystal') === 2;
      },
    ),
    task(
      'Le cristal du sommet',
      'Crée un bonus de trois points pour le dernier cristal seulement. Le joueur doit finir avec neuf points.',
      'Ramasse les deux cristaux proches du départ, puis monte la rampe vers la droite pour gagner.',
      'Ton programme sait déjà quand il ne reste plus de cristal.',
      'Dans le test « nombre de cristaux visibles = 0 », ajoute les trois points juste avant la victoire. Après la fin du jeu, rien ne s’exécute.',
      'game_scoreadd game_end',
      (g, o, s) => {
        if (shown(g, 'crystal') === 1 && g.score === 4) s.two = true;
        return s.two && !shown(g, 'crystal') && g.outcome === 'win' && g.score === 9;
      },
    ),
  ];
}

function treasure() {
  return [
    task(
      'Le carnet de voyage',
      'Le score peut aussi être une jauge. Fais-la progresser dans la zone 1 à mesure que tu trouves les quatre pièces.',
      'Avance avec ↑ jusqu’à la première pièce. La jauge doit indiquer 1 sur 4.',
      'Chaque pièce fait déjà avancer le score. Il suffit de le lire depuis le programme du joueur.',
      'Dans Interface, utilise une jauge avec un maximum de 4. Glisse « score » dans sa valeur et actualise-la à chaque image.',
      'displayBar game_score',
      (g) => g.score === 1 && g.hud?.one?.value === 1 && g.hud.one.max === 4,
    ),
    task(
      'Le passage du pont',
      'Annonce « À mi-chemin » exactement au deuxième point. Au premier, laisse le message vide.',
      'Avec ↑, ramasse les deux premières pièces et arrête-toi sur le pont.',
      'Un événement avertit le joueur quand une pièce a changé le score. Compare alors le score à 2.',
      'Sous « quand le score change », place « si score = 2 alors ». Glisse « afficher » dans son creux.',
      'scoreChanged control_if operator_equals game_score message',
      (g, o, s) => {
        if (g.score === 1 && !g.message) s.one = true;
        return s.one && g.score === 2 && says(g, 'À mi-chemin');
      },
    ),
    task(
      'La dernière pièce',
      'Déclenche la victoire dès que les quatre pièces sont ramassées. Aucun autre déplacement ne devrait être nécessaire.',
      'Maintiens ↑ et Maj jusqu’à la dernière pièce, en haut de la montée.',
      'Le score ne peut pas valoir 2 et 4 au même instant. Tes deux tests doivent être indépendants.',
      'Ajoute « si score = 4 alors » sous le premier « si », en dehors de son creux. Glisse « fin du jeu victoire » dans le nouveau test.',
      'control_if operator_equals game_score game_end',
      (g) => g.score === 4 && !shown(g, 'coin') && g.outcome === 'win',
    ),
  ];
}

function mill() {
  return [
    task(
      'La pause du meunier',
      'Aide le visiteur à comprendre pourquoi les ailes sont immobiles. Fais apparaître « Pause » quand P les arrête.',
      'Lance le jeu puis appuie sur P.',
      'Le moulin reçoit déjà la commande de pause. Une seule action manque.',
      'Sur le moulin, place « afficher » sous le bloc qui suspend l’animation.',
      'message',
      (g, o) => o.animation?.playing === false && o.animation.index > 0 && says(g, 'Pause') && onKey(g, o, 'p'),
    ),
    task(
      'Un coup de vent',
      'Quand R remet le moulin en marche, fais tourner ses ailes deux fois plus vite et affiche « Vent fort ».',
      'Appuie sur P puis sur R. Les ailes doivent reprendre leur course à vitesse double.',
      'La vitesse se règle séparément de la commande de reprise.',
      'Dans Animations, cherche « animation de moi-même × ». Ajoute-le à la pile de R, avec un facteur 2 et un nouveau message.',
      'setAnimationSpeed message',
      (g, o, s) => {
        if (o.animation?.playing === false) s.paused = true;
        return s.paused && o.animation?.playing && o.animation.speed === 2 && says(g, 'Vent fort');
      },
    ),
    task(
      'Un cristal coupe le vent',
      'Quand le visiteur ramasse un cristal, le moulin doit s’arrêter une seconde puis repartir tout seul à vitesse normale.',
      'Appuie sur P puis R. Avance avec ↑ pour prendre le cristal près du départ. Observe les ailes sans retoucher au clavier.',
      'Le score est commun à toute la scène. Le moulin aussi peut détecter son changement.',
      'Sur le moulin, pars de « quand le score change ». Suspends l’animation, attends une seconde, règle la vitesse à 1 et reprends la lecture.',
      'scoreChanged pauseAnimation control_wait setAnimationSpeed resumeAnimation',
      (g, o, s) => {
        if (!g.score && o.animation?.playing && o.animation.speed === 2) s.fast = true;
        if (s.fast && g.score === 1 && o.animation?.playing === false) s.pause ??= g.elapsed;
        return o.animation?.playing && o.animation.speed === 1 && Math.abs(g.elapsed - s.pause - 1) < 0.2;
      },
    ),
  ];
}

function animation() {
  return [
    task(
      'Avance rapide',
      'Ajoute la touche V pour lire le mouvement à vitesse double, sans le relancer depuis le début.',
      'Appuie sur V pendant que le modèle bouge.',
      'Regarde la pile qui commande le ralenti avec L. Quelle valeur ferait l’inverse ?',
      'Commence une pile avec la touche V. Dans Animations, règle « animation de moi-même × » sur 2.',
      'event_whenkeypressed setAnimationSpeed',
      (g, o) => o.animation?.playing && o.animation.speed === 2 && onKey(g, o, 'v'),
    ),
    task(
      'La vitesse à l’écran',
      'Affiche dans la zone 1 le multiplicateur de vitesse actuel du modèle. La valeur doit suivre chaque changement.',
      'Appuie sur V pour lire 2, puis sur N pour revenir à 1.',
      'Un bloc d’Animations sait lire plusieurs informations, dont la vitesse.',
      'À chaque image, affiche en 1 le bloc « N° de l’animation de moi-même ». Ouvre son menu et choisis « Vitesse ».',
      'tick displayValue animationState',
      (g, o, s) => {
        const v = g.hud?.one?.value;
        if (o.animation?.speed === 2 && v === 2) s.fast = true;
        return s.fast && o.animation?.speed === 1 && v === 1;
      },
    ),
    task(
      'Un ralenti temporaire',
      'Ajoute un raccourci T pour ralentir le mouvement à la moitié de sa vitesse pendant deux secondes. La lecture normale reprend toute seule.',
      'Appuie une seule fois sur T. La zone 1 doit afficher 0,5 puis 1.',
      'La touche T lance trois actions dans l’ordre. Le compteur déjà créé se mettra à jour tout seul.',
      'Sous T, règle la vitesse à 0.5. Dans Contrôle, prends « attendre ». Après les deux secondes, remets la vitesse à 1.',
      'event_whenkeypressed setAnimationSpeed control_wait',
      (g, o, s) => {
        if (onKey(g, o, 't') && o.animation?.speed === 0.5 && g.hud?.one?.value === 0.5) s.slow ??= g.elapsed;
        return o.animation?.speed === 1 && g.hud?.one?.value === 1 && Math.abs(g.elapsed - s.slow - 2) < 0.2;
      },
    ),
  ];
}

function spin(model) {
  const normal = Math.max(10, Math.round(model.scale * 100));
  const small = Math.max(10, Math.round(normal / 2));
  const large = Math.round(normal * 1.5);
  return [
    task(
      'Version miniature',
      'Programme la touche M pour mettre le modèle à ' +
        small +
        ' %. La touche R doit toujours rétablir sa taille normale.',
      'Appuie sur M puis sur R. Observe les deux tailles.',
      'Tu disposes déjà de la commande inverse avec G.',
      'Sur le modèle, commence une pile avec M. Dans Apparence, règle « mettre la taille à » sur ' + small + ' %.',
      'event_whenkeypressed game_setsize',
      (g, o, s) => {
        if (o.scale === small / 100 && onKey(g, o, 'm')) s.small = true;
        return s.small && o.scale === normal / 100 && onKey(g, o, 'r');
      },
    ),
    task(
      'Un tour de magie',
      'Avec la touche C, fais disparaître le modèle pendant une seconde. Il doit revenir de lui-même.',
      'Appuie sur C puis attends le retour de l’objet.',
      'Sans une pause entre les deux changements, l’objet ne semblera jamais disparaître.',
      'Sous la touche C, utilise « cacher » et « montrer » dans Apparence. Place « attendre 1 seconde » entre les deux.',
      'event_whenkeypressed looks_hide control_wait looks_show',
      (g, o, s) => {
        if (!o.visible && onKey(g, o, 'c')) s.hide ??= g.elapsed;
        return o.visible && Math.abs(g.elapsed - s.hide - 1) < 0.2;
      },
    ),
    task(
      'Un modèle qui respire',
      'Fais varier la taille du modèle en douceur entre ' +
        small +
        ' % et ' +
        large +
        ' %, sans toucher au clavier. Il doit continuer à tourner.',
      'Observe un cycle complet. Fais-le durer environ quatre secondes.',
      'Il te faut un nombre qui monte puis redescend en continu. Cherche « osciller » avec la loupe.',
      'Dans la boucle de rotation, glisse « osciller de ' +
        small +
        ' à ' +
        large +
        ' en 4 s » à la place du nombre du bloc de taille.',
      'game_setsize wave',
      (g, o, s) => {
        const amount = (100 * o.scale - small) / (large - small);
        if (amount < 0.04) s.small = true;
        if (s.small && amount > 0.4 && amount < 0.6) s.middle = true;
        if (s.middle && amount > 0.96) s.large = true;
        s.angle ??= o.yaw;
        if (Math.abs(o.yaw - s.angle) > 10) s.turn = true;
        return s.turn && s.large && amount < 0.04 && g.elapsed > 3.5 && g.elapsed < 4.6;
      },
    ),
  ];
}

function sprint() {
  return [
    task(
      'Le kart de secours',
      'Quand le joueur revient au départ avec R, explique ce qui vient de se passer. Affiche « Retour au départ ».',
      'Avance un peu avec ↑ puis appuie sur R avant le portique.',
      'La touche R commande déjà un retour sur la piste.',
      'Dans la pile de R, ajoute « afficher » juste après le retour au dernier portique.',
      'message',
      (g, o, s) => {
        if (o.kart?.speed > 1) s.driven = true;
        return s.driven && onKey(g, o, 'r') && says(g, 'Retour au départ') && Math.abs(o.z - o.kart.spawn.z) < 0.1;
      },
    ),
    task(
      'Compter les secours',
      'Compte une pénalité chaque fois que tu reviens sur la piste avec R. Ajoute un point au score et affiche le total à la place du chrono dans la zone 3.',
      'Appuie deux fois sur R, en relâchant entre les deux. Tu dois voir 1 puis 2.',
      'Le score démarre à zéro. Ajoute le point lors du retour, puis lis le score à chaque image.',
      'Dans la pile de R, ajoute 1 au score. Dans la pile des compteurs, utilise « afficher en 3 » avec la valeur « score ».',
      'game_scoreadd displayValue game_score',
      (g, o, s) => {
        if (onKey(g, o, 'r') && g.score === 1 && g.hud?.three?.value === 1) s.once = true;
        return s.once && onKey(g, o, 'r') && g.score === 2 && g.hud?.three?.value === 2;
      },
    ),
    task(
      'Une course sans faute',
      'À l’arrivée, réserve la victoire aux joueurs sans pénalité. Une seule utilisation de R doit suffire pour perdre.',
      'Appuie une fois sur R puis traverse le portique avec ↑. Le jeu doit annoncer une défaite à l’arrivée.',
      'Attends la fin de la course pour examiner le score.',
      'Sous « quand je finis la course », utilise « si score = 0 alors … sinon ». Garde le son et la victoire dans le premier creux. Place la défaite dans le second.',
      'control_if_else game_score operator_equals game_end',
      (g, o) => o.race?.finished && g.score === 1 && g.outcome === 'lose' && keepsVictory(o),
    ),
  ];
}

function racing() {
  return [
    task(
      'Un coup de turbo',
      'Offre deux secondes de turbo à chaque portique franchi dans le bon sens.',
      'Accélère avec ↑ jusqu’au premier portique, sans utiliser Maj. Observe le kart accélérer.',
      'Le son du passage te donne un indice sur la pile à modifier.',
      'Dans Course, cherche « activer le turbo ». Accroche-le à « au passage d’un portique » et choisis 2 secondes.',
      'gatePassed boostKart',
      (g, o) => o.race?.crossings === 1 && o.kart?.turbo > 1.8 && o.kart.turbo <= 2,
    ),
    countdown(30),
    task(
      'Gagner du temps en roulant',
      'Ajoute cinq secondes à chaque portique. À la place du chrono de la zone 3, affiche le temps qu’il reste pour finir la course.',
      'Maintiens ↑. Tu dois lire le décompte, puis voir le temps remonter au passage du premier portique.',
      'Le chrono compte vers le haut. Le décompte que tu as programmé se lit avec un autre bloc.',
      'Accroche « ajouter 5 s au décompte » sous le turbo. Dans la pile des compteurs, utilise « afficher en 3 » et « secondes restantes » dans Interface.',
      'adjustClock displayValue timeLeft',
      (g, o, s) => {
        const time = g.hud?.three?.value;
        if (o.race?.crossings === 0 && g.deadline === 30 && time <= 30) s.starter = true;
        return s.starter && o.race?.crossings === 1 && g.deadline === 35 && Math.abs(time - (35 - g.elapsed)) <= 1.1;
      },
    ),
  ];
}

function lanes() {
  return [
    task(
      'Une pièce en or',
      'Fais gagner cinq points pour la pièce de droite. Le jeu doit toujours se terminer au moment de la collecte.',
      'Prends la voie de droite avec → et reste sur cette voie jusqu’à la pièce.',
      'Observe le bloc de collecte dans la pile qui déplace le joueur.',
      'Dans Jeu, trouve le bloc « ramasser ». Change le nombre de points après le signe +. Le score doit rester à zéro au départ.',
      'collect',
      (g) => !shown(g, 'coin') && g.score === 5 && g.outcome === 'win',
    ),
    task(
      'Le panneau de voie',
      'Annonce « À droite » lorsque le coureur se trouve sur la troisième voie, et uniquement sur cette voie.',
      'Passe à droite avec → puis reviens au milieu avec ←. Le message doit changer.',
      'Tu affiches déjà le numéro de voie. Il peut aussi servir de condition.',
      'À chaque image du joueur, teste « numéro de voie = 3 ». Dans le « sinon », utilise un autre message, par exemple « Cherche la pièce ».',
      'playerTick control_if_else raceLane operator_equals message',
      (g, o, s) => {
        if (o.runner?.lane === 3 && says(g, 'À droite')) s.right = true;
        return s.right && o.runner?.lane === 2 && !says(g, 'À droite');
      },
    ),
    task(
      'La pièce manquée',
      'Sur la voie du milieu, on peut continuer à courir sans gagner. Fais perdre le joueur dès qu’il a parcouru plus de 20 m sans prendre la pièce.',
      'Reste au milieu. Observe la distance et la défaite juste après le cap des 20 m.',
      'Le joueur qui prend la pièce gagne avant le cap des 20 m. Seuls les autres continuent.',
      'Dans une pile qui se répète, compare « distance parcourue » à 20 avec le signe >. En cas de dépassement, termine par une défaite.',
      'playerTick control_if raceDistance operator_gt game_end',
      (g, o) => g.outcome === 'lose' && !g.score && o.runner?.distance > 20 && o.runner.distance < 21,
    ),
  ];
}

function rooftops() {
  return [
    task(
      'Une vie de secours',
      'Accorde une quatrième vie à Nova. La jauge doit être pleine au départ et perdre un quart de sa longueur au premier choc.',
      'Reste sur la voie du milieu jusqu’à la première barrière. Tu dois passer de 4 vies à 3.',
      'La réserve de vies et la capacité de la jauge se règlent séparément.',
      'Au départ, mets « vies » à 4. Cherche les deux jauges dans le programme, dont celle dans la pile du choc. Fixe leurs maximums à 4.',
      'setNumber displayBar',
      (g, o, s) => {
        const bar = g.hud?.three;
        if (bar?.max === 4 && bar.value === 4) s.full = true;
        return s.full && bar?.value === 3 && bar.ratio === 0.75 && o.runner?.distance > 10;
      },
    ),
    task(
      'Une vie à racheter',
      'Accorde une vie supplémentaire quand le score atteint deux pièces. Au départ, Nova possède quatre vies.',
      'Reste au centre pour prendre les deux premières pièces. Vérifie que le compteur monte à 5 avant la barrière.',
      'Un bonus placé dans la boucle s’ajouterait à chaque image. Quelle pile se déclenche une fois par pièce ?',
      'Sous « quand le score change », ajoute un test « score = 2 ». Dans son creux, ajoute 1 à la variable « vies ».',
      'control_if game_score operator_equals increment',
      (g, o, s) => {
        const lives = g.hud?.three?.value;
        if (g.score === 1 && lives === 4) s.one = true;
        if (!s.one || g.score !== 2 || lives !== 5) return false;
        s.two ??= g.elapsed;
        return g.elapsed - s.two > 0.25;
      },
    ),
    task(
      'Un toit à atteindre',
      'Transforme la course infinie en sprint de 30 mètres. Nova doit gagner en atteignant cette distance avec encore au moins une vie.',
      'Observe la distance en haut de la scène. Essaie d’atteindre les 30 m.',
      'Ton programme gère déjà la défaite si Nova perd toutes ses vies. Ajoute un second moyen de terminer.',
      'À chaque image du joueur, teste si « distance parcourue » est supérieure à 30. Si oui, termine par une victoire.',
      'playerTick control_if raceDistance operator_gt game_end',
      (g, o) => o.runner?.distance >= 30 && o.runner.distance < 31 && g.hud?.three?.value > 0 && g.outcome === 'win',
    ),
  ];
}

function brush() {
  return [
    task(
      'Un saut qui éclabousse',
      'Fais apparaître une tache bleue de rayon 2 sous le joueur à chaque atterrissage.',
      'Éloigne-toi de la tache du départ avec ↑, puis saute avec Espace sans utiliser les pinceaux.',
      'Il faut détecter la fin du saut, pas son départ.',
      'Sous « quand j’atterris » dans Événements, mets « peindre ici » dans Peinture. Règle le rayon sur 2.',
      'landed paintHere',
      (g, o, s) => {
        if (o.airborne) s.jump = g.elapsed;
        const mark = g.paint?.splash;
        return (
          !o.airborne && mark?.radius === 2 && mark.time >= s.jump - 0.1 && Math.hypot(mark.x - o.x, mark.z - o.z) < 1
        );
      },
    ),
    task(
      'Nettoyer la piste',
      'Ajoute la touche E pour effacer toute la peinture. Le pourcentage de bleu doit revenir à zéro.',
      'Peins un peu avec F, relâche, puis appuie sur E.',
      'La carte peut être nettoyée en une seule fois. Le compteur lit directement la surface peinte.',
      'Commence une pile avec la touche E. Dans Peinture, prends « nettoyer toute la carte ».',
      'event_whenkeypressed clearPaint',
      (g, o, s) => {
        if (g.paint?.version > 1) s.painted = true;
        return s.painted && !g.paint && g.hud?.one?.value === 0 && onKey(g, o, 'e');
      },
    ),
    task(
      'Victoire à deux chiffres',
      'Double la surface à conquérir. Donne la victoire seulement quand plus de 10 % du terrain est bleu.',
      'Avance avec ↑ et F. Tourne sur le côté si tu manques de place. Passe les 5 % puis les 10 %.',
      'Le test de victoire compare déjà la part du sol bleu à un seuil.',
      'Dans le « si » qui contient la victoire, remplace le seuil 5 par 10. Conserve le signe >.',
      'coverage operator_gt',
      (g, o, s) => {
        const blue = g.hud?.one?.value;
        if (!g.outcome && blue > 5 && blue <= 10) s.half = true;
        return s.half && g.outcome === 'win' && blue > 10 && blue < 13;
      },
    ),
  ];
}

function paint() {
  return [
    task(
      'Un partenaire dans l’arène',
      'Fais passer Pixel dans l’équipe bleue dès le départ. Flash reste dans l’équipe rose.',
      'Lance le jeu et vérifie que Pixel laisse des taches bleues et Flash des taches roses.',
      'L’équipe du robot détermine la couleur de ses prochaines taches.',
      'Sur Pixel, modifie le choix du bloc « choisir mon équipe » sous le drapeau vert. Laisse la trajectoire intacte.',
      'setTeam',
      (g, o) =>
        g.elapsed > 0.5 &&
        o.team === 'blue' &&
        g.objects.some((v) => !v.player && v.team === 'pink') &&
        g.paint?.counts[2] > 0,
    ),
    task(
      'Un pinceau pour sprinter',
      'Fais apparaître une trace de peinture sous les pieds du joueur uniquement quand il court. Plus besoin de cliquer pour tracer une piste au sol.',
      'Avance avec ↑ puis maintiens aussi Maj. Ne touche ni à la souris ni à F.',
      'Le bloc « le joueur court ? » sait distinguer la marche de la course.',
      'Sous « à chaque image du joueur », ajoute « si le joueur court ? alors ». Dans son creux, mets « peindre ici » avec un rayon de 1.',
      'playerTick control_if isRunning paintHere',
      (g, o, s) => {
        const mark = g.paint?.splash;
        if (o.moving && !o.sprinting) s.walked = true;
        return (
          s.walked &&
          o.sprinting &&
          mark?.radius === 1 &&
          !g.pointer?.down &&
          Math.hypot(mark.x - o.x, mark.z - o.z) < 0.4
        );
      },
    ),
    task(
      'Une zone à conquérir',
      'Affiche « Couvre le sol » au départ. Quand le bleu dépasse 5 % du terrain, affiche « Zone conquise ».',
      'Surveille le pourcentage de bleu. Peins en avançant avec ↑ et F pour passer la barre des 5 %.',
      'La comparaison qui choisit le gagnant à la fin peut aussi servir pendant la partie.',
      'Teste à chaque image si la part du sol bleu dépasse 5. Mets un message différent dans chaque creux du « si … alors … sinon ».',
      'playerTick control_if_else operator_gt coverage message',
      (g, o, s) => {
        const blue = g.hud?.one?.value;
        if (blue <= 5 && says(g, 'Couvre le sol')) s.early = true;
        return s.early && blue > 5 && says(g, 'Zone conquise');
      },
    ),
  ];
}

function penalty() {
  const shot = 'Avance avec ↑ puis relâche. Tire avec Espace juste après le passage du gardien au centre.';
  return [
    task(
      'L’annonce du but',
      'Fais annoncer « But ! » quand le ballon atteint le damier. Un tir arrêté ne doit déclencher aucune annonce.',
      shot,
      'Quel objet sait déjà que la ligne a été franchie ?',
      'Sur Ballon, accroche « afficher » dans Jeu après le son du but.',
      'message',
      (g, o, s) => {
        if (g.score === 0 && says(g, 'But')) s.early = true;
        return !s.early && g.score === 1 && says(g, 'But');
      },
    ),
    task(
      'Les prolongations',
      'Ajoute cinq secondes après chaque but. Si le gardien bloque le tir, le temps ne doit pas remonter.',
      shot,
      'Utilise le même événement que pour l’annonce du but.',
      'Dans Interface, prends « ajouter … s au décompte ». Accroche-le à la pile du damier sur Ballon. Ne relance pas le décompte.',
      'adjustClock',
      (g, o, s) => {
        if (g.score === 0 && g.deadline === 30) s.started = true;
        return s.started && g.score === 1 && g.deadline === 35;
      },
    ),
    task(
      'Le retour du ballon',
      'Après un but, laisse le ballon dans le filet une seconde. Il doit ensuite revenir tout seul au centre et y rester.',
      'Marque une fois. Lâche les touches et attends le retour du ballon, sans utiliser R.',
      'La pile de R contient déjà les deux actions utiles au retour. Garde cette touche pour les tirs ratés.',
      'Sur Ballon, après le but et les cinq secondes bonus, ajoute « attendre 1 seconde », « immobiliser moi-même » et « aller à x 0 y 0 z 0 ».',
      'control_wait stop game_goto',
      (g, o, s) => {
        if (g.score !== 1) return false;
        if (onKey(g, o, 'r')) s.manual = true;
        if (o.z < -5) s.goal ??= g.elapsed;
        if (Math.hypot(o.x, o.z) < 0.05 && Math.abs(o.velocity.z) < 0.05) s.back ??= g.elapsed;
        return !s.manual && Math.abs(s.back - s.goal - 1) < 0.2 && g.elapsed - s.back > 0.25;
      },
    ),
  ];
}

function escape() {
  return [
    task(
      'La piste du cristal',
      'Donne un premier indice à Zig. Au départ, fais apparaître « Cherche à gauche » avant qu’il ne bouge.',
      'Lance le jeu et lis le message près de la scène.',
      'La pile qui ramasse la clé commence trop tard pour guider le joueur.',
      'Sous un nouveau drapeau vert sur Zig, accroche « afficher » dans Jeu.',
      'event_whenflagclicked message',
      (g) => g.elapsed < 0.6 && !g.score && says(g, 'Cherche à gauche'),
    ),
    task(
      'Une clé dans la poche',
      'Fabrique un indicateur nommé « Clé » dans la zone 1. Il doit afficher 0 puis 1 quand Zig ramasse le cristal.',
      'Avec ← puis ↑, prends le cristal violet et vérifie le changement.',
      'Tu n’as pas besoin d’une nouvelle variable. Quel nombre la dalle teste-t-elle déjà ?',
      'Dans la pile du déplacement, ajoute « afficher en 1 ». Donne-lui le titre « Clé » et glisse « score » dans la valeur.',
      'displayValue game_score',
      (g, o, s) => {
        const panel = g.hud?.one;
        if (panel?.value === 0) s.empty = true;
        return s.empty && g.score === 1 && panel?.value === 1 && words(panel.label) === 'cle' && !shown(g, 'crystal');
      },
    ),
    task(
      'Un passage temporaire',
      'La barrière doit se refermer trois secondes après chaque ouverture. Tu pourras réactiver la dalle si tu rates le passage.',
      'Prends le cristal à gauche, redescends et va sur la dalle à droite. Reste sur place pour voir la barrière revenir.',
      'Le signal « ouvrir » est reçu par la barrière. Tu peux y programmer une suite d’actions.',
      'Après le message de la barrière, ajoute « attendre 3 secondes » dans Contrôle puis « montrer » dans Apparence.',
      'control_wait looks_show',
      (g, o, s) => {
        if (g.score === 1 && !o.visible) s.open ??= g.elapsed;
        return o.visible && Math.abs(g.elapsed - s.open - 3) < 0.2;
      },
    ),
  ];
}

function survival() {
  return [
    task(
      'La première vague',
      'Fais arriver une copie de Braise toutes les trois secondes au lieu de quatre.',
      'Évite la balle avec ↑ puis →. Le premier clone doit apparaître quand le compteur approche de 12 secondes.',
      'Le délai entre deux copies appartient au bloc jaune, pas au bloc de clonage.',
      'Sur Volt, cherche « toutes les … s » au-dessus de la création du clone. Choisis 3.',
      'timer',
      (g, o, s) => {
        if (shown(g, 'ball') > 1) s.first ??= g.elapsed;
        return Math.abs(s.first - 3) < 0.2 && g.hud?.two?.value === 1;
      },
    ),
    task(
      'Le sablier de Volt',
      'Garde le nombre de copies et remplace les secondes de la zone 1 par une jauge qui se vide pendant les 15 secondes.',
      'Observe la jauge pendant au moins une seconde. Elle doit démarrer pleine, puis diminuer.',
      'Le bloc qui lit les secondes restantes peut aussi alimenter une jauge.',
      'Dans la pile du mouvement, remplace le premier affichage par « jauge en 1 ». Mets « secondes restantes » sur un maximum de 15.',
      'displayBar timeLeft',
      (g, o, s) => {
        const bar = g.hud?.one;
        if (bar?.max === 15 && bar.ratio === 1) s.full = true;
        return s.full && bar?.value === 14 && bar.max === 15 && g.hud?.two?.value === 0;
      },
    ),
    task(
      'L’alerte rouge',
      'À partir de la deuxième copie, fais apparaître « Alerte ! ». Le message ne doit pas apparaître pour la première copie.',
      'Fais de grands tours avec les flèches. Attends que la zone 2 affiche deux copies.',
      'Braise est l’original. Seules ses copies doivent compter dans la comparaison.',
      'À chaque image du joueur, teste « nombre de clones de Balle > 1 ». Dans le « si », ajoute « afficher » de la catégorie Jeu.',
      'playerTick control_if cloneCount operator_gt message',
      (g, o, s) => {
        const copies = g.hud?.two?.value;
        if (copies === 1 && !says(g, 'Alerte')) s.first = true;
        return s.first && copies === 2 && says(g, 'Alerte');
      },
    ),
  ];
}

function reflexes() {
  return [
    task(
      'Capture double',
      'Fais gagner deux points à Pico pour chaque capture réussie. Un clic à côté ne doit rien rapporter.',
      'Clique une fois sur la balle rose. Vérifie que le score reste à 2 pendant sa disparition.',
      'Le test du contact avec Bulle doit toujours protéger le gain de points.',
      'Dans le creux « si touche une balle », modifie la valeur du bloc qui ajoute les points.',
      'game_scoreadd',
      (g, o, s) => {
        if (g.score !== 2 || shown(g, 'ball')) return false;
        s.first ??= g.elapsed;
        return g.elapsed - s.first > 0.25;
      },
    ),
    task(
      'Toujours cinq captures',
      'Avec deux points par capture, la manche finit trop tôt. Rétablis la victoire à la cinquième capture, soit dix points.',
      'Clique sur Bulle à chaque retour. La partie doit continuer à 8 points et se terminer à 10.',
      'Le compteur avance de deux en deux. Cherche le test qui déclenche la victoire.',
      'Modifie la comparaison du score. Tester « score > 9 » convient, car le premier score gagnant est 10.',
      'operator_gt game_score',
      (g, o, s) => {
        if (g.score === 8 && !g.outcome) s.four = true;
        return s.four && g.score === 10 && g.outcome === 'win';
      },
    ),
    task(
      'Le prix d’un clic raté',
      'Retire une seconde si le joueur clique sur le terrain à côté de Bulle. Une capture doit conserver tout le temps restant.',
      'Clique une fois à côté de Bulle, puis vise juste. Tu dois obtenir 2 points avec une seule seconde de pénalité.',
      'Le test du sol sert à ignorer les clics dans le ciel. C’est le test du contact avec Bulle qui doit avoir deux issues.',
      'Sous la téléportation, utilise « si … alors … sinon ». Garde le gain dans le premier creux. Dans le second, ajoute −1 s au décompte.',
      'control_if_else game_touch adjustClock',
      (g, o, s) => {
        if (g.score === 0 && g.deadline === 20) s.ready = true;
        if (s.ready && !g.score && g.deadline === 19) s.miss = true;
        return s.miss && g.score === 2 && g.deadline === 19;
      },
    ),
  ];
}

const packs = {
  's-player': jumping,
  's-drive': slalom,
  's-spin': spin,
  's-animation': animation,
  's-kart': sprint,
  's-paint': brush,
  's-run': lanes,
  blank: road,
  island: crystals,
  adventure: treasure,
  mill,
  race: racing,
  run: rooftops,
  paint,
  penalty,
  escape,
  survival,
  arcade: reflexes,
};

export function challengesFor(project) {
  const { id, kind } = project.tutorial;
  if (!Object.hasOwn(packs, id)) return [];
  const player = project.objects.find((o) => o.player);
  if (!player) return [];
  const prop = (k) => project.objects.find((o) => !o.player && o.kind === k);
  let subject = player;
  if (id === 's-animation' || id === 'mill') subject = prop('glb');
  if (id === 's-spin') subject = prop(kind || 'crate');
  if (id === 'penalty') subject = prop('football');
  if (!subject) return [];
  const tasks = packs[id](subject);
  for (const [i, challenge] of tasks.entries()) {
    let actor = subject;
    if (id === 'escape' && i === 2) actor = prop('hurdle');
    if (id === 'paint' && i === 0) actor = prop('robot');
    if (!actor) return [];
    challenge.actor = actor.id;
    challenge.view = actor.player ? undefined : ['s-spin', 's-animation', 'mill'].includes(id) ? 'home' : 'top';
  }
  return tasks;
}
