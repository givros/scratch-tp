export const missionBriefs = {
  'lancer-scratch': {
    goals: [
      {
        label: 'Lancer le carré',
        cue: 'flag',
        help: 'La scène, c’est l’endroit où le carré apparaît. Clique sur le drapeau vert juste au-dessus pour le voir bouger.',
      },
      {
        label: 'Arrêter le carré',
        cue: 'stop',
        help: 'Pendant que le carré bouge, clique sur le bouton rouge à côté du drapeau. Le carré doit s’arrêter.',
      },
    ],
  },
  'essayer-bloc': {
    goals: [
      {
        label: 'Glisser le bloc bleu',
        cue: 'palette-motion',
        help: 'Dans Mouvement, à gauche, repère « avancer de 10 pas ». Garde le bouton de la souris enfoncé, déplace le bloc vers la grande zone vide au milieu, puis relâche.',
      },
      {
        label: 'Faire avancer le carré',
        cue: 'workspace-motion',
        help: 'Clique une fois sur la partie bleue du bloc que tu as déposé. Regarde le carré avancer sur la scène.',
      },
    ],
  },
  'changer-valeur': {
    goals: [
      {
        label: 'Remplacer 10 par 30',
        cue: 'motion-number',
        help: 'Clique sur le nombre 10 dans le bloc bleu. Écris 30 et appuie sur Entrée.',
      },
      {
        label: 'Essayer avec 30',
        cue: 'workspace-motion',
        help: 'Clique sur la partie bleue du bloc. Le carré avance davantage parce que tu as augmenté le nombre de pas.',
      },
    ],
  },
  'premier-script': {
    goals: [
      {
        label: 'Emboîter les deux blocs',
        cue: 'connect',
        help: 'Glisse le bloc bleu juste sous le bloc jaune du drapeau. Relâche quand les deux bords s’emboîtent.',
      },
      {
        label: 'Essayer avec le drapeau vert',
        cue: 'flag',
        help: 'Clique sur le drapeau vert au-dessus de la scène. Il lance le programme que tu viens d’assembler et le carré avance.',
      },
    ],
  },
  'parler-carre': {
    goals: [
      {
        label: 'Faire dire « Salut ! »',
        cue: 'intro-speech',
        help: 'Clique sur « Bonjour ! » dans la case blanche du bloc violet. Écris « Salut ! » et appuie sur Entrée. Clique sur la partie violette pour voir la bulle.',
      },
    ],
  },
  'ajouter-bloc': {
    goals: [
      {
        label: 'Faire avancer puis parler',
        cue: 'intro-appearance',
        help: 'Dans Apparence, repère le bloc violet « dire … pendant … secondes ». Emboîte-le sous « avancer de 30 pas ». Au drapeau vert, le carré avance puis affiche une bulle.',
      },
    ],
  },
  'marquer-pause': {
    goals: [
      {
        label: 'Attendre entre deux déplacements',
        cue: 'intro-wait',
        help: 'Glisse « attendre 1 seconde » juste sous le premier « avancer de 30 pas ». Au drapeau vert, le carré avance, fait une pause, puis avance encore.',
      },
    ],
  },
  'enlever-bloc': {
    goals: [
      {
        label: 'Retirer le bloc qui fait reculer',
        cue: 'intro-discard',
        help: 'Fais un clic droit sur le dernier bloc « avancer de −30 pas » et choisis « Supprimer le bloc ». Garde le bloc « avancer de 30 pas » au-dessus.',
      },
    ],
  },
  'mini-programme-depart': {
    goals: [
      {
        label: 'Avancer au drapeau vert',
        help: 'Cherche le bloc du drapeau dans Événements et un bloc pour avancer dans Mouvement.',
      },
      {
        label: 'Attendre, puis dire « Salut ! »',
        help: 'Cherche dans Contrôle et Apparence. Lance le programme pour vérifier que la bulle apparaît après la pause.',
      },
    ],
  },
  'choisir-touche': {
    goals: [
      {
        label: 'Avancer avec Flèche droite',
        cue: 'change-key',
        help: 'Dans le bloc jaune du milieu, clique sur le petit triangle à côté d’« espace ». Choisis « flèche droite ». Essaie avec la touche → du clavier.',
      },
    ],
  },
  declencher: {
    goals: [
      {
        label: 'Monter avec Espace',
        help: 'Dans le code de Carré, emboîte « ajouter 40 à y » sous le bloc jaune de la touche Espace. Appuie sur Espace et observe y passer de −100 à −60.',
      },
      {
        label: 'Drapeau sans montée',
        help: 'Clique sur le drapeau vert et regarde le carré sur la scène. Seule la touche Espace doit déclencher la montée.',
      },
    ],
  },
  positionner: {
    goals: [
      {
        label: 'Régler x sur 60',
        help: 'Dans « aller à x : … y : … », saisis 60 dans la case x. Clique sur le drapeau et lis la position horizontale du carré sur la scène.',
      },
      {
        label: 'Régler y sur −40',
        help: 'Dans le même bloc, saisis −40 dans la case y. Au drapeau, le carré doit se placer sous le milieu de la scène, au-dessus du sol.',
      },
    ],
  },
  ordonner: {
    goals: [
      {
        label: 'Repartir du sol',
        help: 'Emboîte « aller à x : −145 y : −100 » juste sous le drapeau. Ce bloc doit replacer le carré au sol au début de chaque essai.',
      },
      {
        label: 'Monter puis attendre',
        help: 'Place « ajouter 40 à y » avant « attendre 0,5 secondes ». À la fin du script, le carré doit rester en haut à y = −60.',
      },
    ],
  },
  costumes: {
    goals: [
      {
        label: 'Allumer avec Espace',
        help: 'Compare les deux dessins dans Costumes. Dans Code, place « basculer sur le costume Carré éclairé » sous l’événement Espace.',
      },
      {
        label: 'Retrouver le costume normal',
        help: 'Sous Espace, ajoute « attendre 0,4 secondes » avant de revenir au costume Carré. Garde aussi le costume Carré au drapeau vert.',
      },
    ],
  },
  'repeter-bloc': {
    goals: [
      {
        label: 'Faire quatre déplacements',
        cue: 'first-loop',
        help: 'Glisse « avancer de 20 pas » à l’intérieur du bloc orange « répéter 4 fois », avec le bloc d’attente. Clique sur le drapeau et observe les quatre déplacements.',
      },
    ],
  },
  'decouverte-toujours': {
    goals: [
      {
        label: 'Avancer sans s’arrêter',
        cue: 'discover-forever',
        help: 'Glisse le bloc bleu dans « répéter indéfiniment ». Au drapeau, le carré avance et repart du début chaque fois qu’il touche le bord. Clique sur le bouton rouge pour l’arrêter.',
      },
    ],
  },
  'decouverte-jusqua': {
    goals: [
      {
        label: 'S’arrêter au bord',
        cue: 'discover-until',
        help: 'Glisse « touche le bord ? » dans le trou juste après « répéter jusqu’à ce que ». Au drapeau, le carré avance tant qu’il ne touche pas le bord. Dès qu’il le touche, la boucle s’arrête.',
      },
    ],
  },
  'mini-programme-bord': {
    goals: [
      {
        label: 'S’arrêter au bord droit',
        help: 'Cherche une boucle dans Contrôle et un moyen de détecter le bord dans Capteurs. Une courte attente permet de voir le carré avancer par petits pas.',
      },
      {
        label: 'Dire « Arrivé ! » à la fin',
        help: 'Observe le moment où la bulle apparaît. Elle doit apparaître une fois, quand le carré a fini sa traversée.',
      },
    ],
  },
  sauter: {
    goals: [
      {
        label: 'Atteindre le repère à −36',
        help: 'La première boucle ajoute 8 à y par tour. Depuis y = −100, règle le nombre de tours pour gagner au moins 64 pas.',
      },
      {
        label: 'Revenir à y = −100',
        help: 'La deuxième boucle retire 8 à y par tour. Règle-la pour que le carré retrouve exactement la hauteur du sol après le saut.',
      },
    ],
  },
  'premier-si': {
    goals: [
      {
        label: 'Monter seulement au sol',
        cue: 'first-condition',
        help: 'Glisse « ajouter 40 à y » dans l’ouverture du bloc orange « si ». Clique sur le drapeau, puis appuie deux fois sur Espace. Le carré monte au premier appui et reste à sa place au second.',
      },
    ],
  },
  'decouverte-si-sinon': {
    goals: [
      {
        label: 'Choisir entre deux réponses',
        cue: 'discover-else',
        help: 'Glisse « Au sol » sous « alors » et « En l’air » sous « sinon ». Essaie Espace au sol. Attends que la bulle disparaisse, monte avec Flèche haut et essaie de nouveau Espace.',
      },
    ],
  },
  'decouverte-et': {
    goals: [
      {
        label: 'Exiger les deux conditions',
        cue: 'discover-logic',
        help: 'Place un test dans chaque trou de « et ». Après le drapeau, essaie Flèche droite puis Espace. Appuie aussi sur Flèche haut, puis réessaie Espace. « Bravo ! » apparaît quand les deux tests sont vrais.',
      },
    ],
  },
  'decouverte-ou': {
    goals: [
      {
        label: 'Accepter l’une des conditions',
        cue: 'discover-logic',
        help: 'Place un test dans chaque trou de « ou ». Le carré doit dire « Bravo ! » après Flèche droite seule ou Flèche haut seule, suivie d’Espace. Relance le drapeau entre les deux essais.',
      },
    ],
  },
  'mini-programme-regle': {
    goals: [
      {
        label: 'Vérifier les deux positions',
        help: 'Le drapeau replace le carré. Flèche droite change x et Flèche haut change y. Relance le drapeau entre les essais avec une seule flèche et avec les deux.',
      },
      {
        label: 'Afficher la bonne réponse',
        help: 'Appuie sur Espace après chaque essai. Note quand le carré doit dire « Bravo ! » et quand il doit dire « Réessaie ! ». Attends que la bulle disparaisse avant de refaire un essai.',
      },
    ],
  },
  tester: {
    goals: [
      {
        label: 'Sauter depuis le sol',
        help: 'Dans le « si » du script Espace, prends « = » dans Opérateurs et teste « ordonnée y = −100 ». Clique sur le drapeau, puis essaie Espace.',
      },
      {
        label: 'Bloquer le saut en l’air',
        help: 'Appuie sur la flèche Haut pour placer le carré en l’air à y = −52, puis sur Espace. Il doit rester à la même hauteur.',
      },
    ],
  },
  defiler: {
    goals: [
      {
        label: 'Défiler vers la gauche',
        help: 'Chez Obstacle, saisis une valeur de −8 à −4 dans « ajouter … à x ». La boucle de traversée se termine quand x devient inférieur à −230.',
      },
      {
        label: 'Revenir à droite',
        help: 'Branche « aller à x : 225 y : −102 » après le bloc « répéter jusqu’à ce que ». Le retour doit se faire à la fin de la traversée.',
      },
    ],
  },
  recommencer: {
    goals: [
      {
        label: 'Enchaîner les traversées',
        help: 'Chez Obstacle, mets la traversée et le retour à l’intérieur de « répéter indéfiniment ». Au drapeau, l’obstacle doit repartir à droite après chaque traversée sans que tu relances le programme.',
      },
    ],
  },
  deboguer: {
    goals: [
      {
        label: 'Laisser le jeu tourner',
        help: 'Dans le code du drapeau de Carré, enlève le test sur y qui déclenche « stop tout » trop tôt. Garde le test sur y dans le script Espace, car il empêche les sauts en l’air.',
      },
      {
        label: 'Arrêter au contact',
        help: 'Dans le « si » du drapeau, place « touche le … ? » depuis Capteurs et sélectionne Obstacle. Essaie avec et sans saut pour vérifier l’arrêt.',
      },
    ],
  },
  'creer-variable': {
    goals: [
      {
        label: 'Créer la variable Sauts',
        cue: 'variable-category',
        help: 'Clique sur Variables dans la colonne de gauche, puis sur « Créer une variable ». Écris Sauts et laisse l’option « Pour tous les sprites » sélectionnée avant de valider.',
      },
    ],
  },
  'decouverte-variable': {
    goals: [
      {
        label: 'Repartir à zéro',
        cue: 'discover-reset',
        help: 'Glisse « mettre Sauts à 0 » sous le bloc jaune du drapeau. Clique sur le drapeau et regarde le compteur revenir à zéro.',
      },
      {
        label: 'Compter avec Espace',
        cue: 'discover-increment',
        help: 'Glisse « ajouter 1 à Sauts » sous le bloc jaune de la touche Espace. Essaie deux fois la touche pour voir le compteur augmenter.',
      },
    ],
  },
  'decouverte-total': {
    goals: [
      {
        label: 'Additionner Pièces et Bonus',
        cue: 'discover-sum',
        help: 'Glisse Pièces et Bonus dans les deux cases du bloc vert. Attrape le bloc vert par le signe + et dépose-le dans la case blanche de Score, sous Espace. Essaie Espace, puis D ou B et de nouveau Espace.',
      },
    ],
  },
  'decouverte-calcul': {
    goals: [
      {
        label: 'Calculer le double des sauts',
        cue: 'discover-product',
        help: 'Glisse Sauts à la place du 0. Le signe * sert à multiplier. Attrape le bloc vert par ce signe et dépose-le dans la case blanche de Score, sous Espace. Essaie Espace, puis D et de nouveau Espace.',
      },
    ],
  },
  'mini-programme-score': {
    goals: [
      {
        label: 'Remettre Jetons et Score à zéro',
        help: 'Crée Jetons et Score pour tous les sprites. Au drapeau vert, les deux compteurs doivent afficher 0.',
      },
      {
        label: 'Ajouter un jeton avec Espace',
        help: 'Après le drapeau, appuie deux fois sur Espace. Vérifie que le compteur affiche 1 puis 2.',
      },
      {
        label: 'Calculer le triple avec D',
        help: 'Essaie D avec 0, 1 puis 2 jetons. Score doit afficher 0, 3 puis 6. Le signe * dans les blocs verts sert à multiplier.',
      },
    ],
  },
  compter: {
    goals: [
      {
        label: 'Partir à zéro',
        help: 'Dans Variables, crée Sauts avec « Pour tous les sprites ». Dans le script du drapeau de Carré, ajoute « mettre Sauts à 0 » et garde le bloc de placement.',
      },
      {
        label: 'Compter les sauts',
        help: 'Place « ajouter 1 à Sauts » à l’intérieur du « si » du script Espace, juste avant le saut. En attendant de retomber entre deux sauts, tu dois voir Sauts passer de 0 à 1 puis à 2.',
      },
    ],
  },
  'premier-message': {
    goals: [
      {
        label: 'Envoyer Départ avec D',
        cue: 'first-message',
        actor: 'Carré',
        help: 'Chez Carré, glisse « envoyer à tous Départ » juste sous « quand la touche d est pressée ». Clique sur le drapeau, puis appuie sur D. L’obstacle reçoit le message et avance.',
      },
    ],
  },
  signal: {
    goals: [
      {
        label: 'Envoyer Départ avec D',
        actor: 'Carré',
        help: 'Chez Carré, relie « envoyer à tous Départ » à « quand la touche d est pressée ». Ce message peut lancer un script chez l’autre personnage.',
      },
      {
        label: 'Attendre le signal',
        actor: 'Obstacle',
        help: 'Chez Obstacle, garde son placement sous le drapeau et branche la boucle de déplacement sous « quand je reçois Départ ». Il doit attendre à droite jusqu’à ce que tu appuies sur D.',
      },
    ],
  },
  vies: {
    goals: [
      {
        label: 'Partir avec 3 vies',
        help: 'Dans le script du drapeau de Carré, règle « mettre Vies à … » sur 3. À chaque nouveau départ, le compteur doit afficher 3.',
      },
      {
        label: 'Retirer une vie par contact',
        help: 'Garde « ajouter −1 à Vies » au contact et « attendre jusqu’à ce que » les personnages se séparent. Vérifie que le compteur baisse une seule fois par passage.',
      },
      {
        label: 'Arrêter à zéro',
        help: 'Dans le « si » qui contient « stop tout », remplace « Vies > 0 » par « Vies = 0 ». Sans sauter, le jeu doit s’arrêter au troisième contact.',
      },
    ],
  },
  'double-commande': {
    goals: [
      {
        label: 'Monter avec les deux touches',
        help: 'Duplique « ajouter 40 à y » avec un clic droit et branche la copie sous « quand la touche flèche haut est pressée ». Garde le mouvement déjà branché à Espace et essaie les deux touches.',
      },
    ],
  },
  message: {
    goals: [
      {
        label: 'Afficher le message au choc',
        help: 'Dans le « si » qui détecte le contact, ajoute « dire … pendant … secondes » juste avant « stop tout ». Choisis le texte et laisse-le visible pendant au moins une seconde.',
      },
    ],
  },
  vitesse: {
    goals: [
      {
        label: 'Régler les deux vitesses',
        help: 'Chez Obstacle, garde « mettre Vitesse à −4 » sous la touche 1 et règle « mettre Vitesse à −8 » sous la touche 2.',
      },
      {
        label: 'Modifier le défilement',
        help: 'Glisse le bloc ovale « Vitesse » dans « ajouter … à x ». Pendant une traversée, essaie 2 pour accélérer, puis 1 pour ralentir.',
      },
    ],
  },
  atelier: {
    goals: [
      {
        label: 'Placer le carré',
        actor: 'Carré',
        help: 'Crée un script au drapeau pour Carré, puis place-le à x = −145 et y = −100.',
      },
      {
        label: 'Sauter au clavier',
        actor: 'Carré',
        help: 'Sous Espace, utilise « si » pour autoriser le saut quand « ordonnée y = −100 ». Essaie 8 tours de 8 pas, une pause de 0,35 seconde, puis 8 tours de −8 pas, avec 0,03 seconde entre deux mouvements.',
      },
      {
        label: 'Faire défiler l’obstacle',
        actor: 'Obstacle',
        help: 'Au drapeau, place Obstacle à x = 225 et y = −102. Fais-le avancer de −6 à x avec une courte attente par tour jusqu’à x < −230, ramène-le à droite et répète le trajet indéfiniment.',
      },
      {
        label: 'Arrêter au contact',
        actor: 'Carré',
        help: 'Chez Carré, attends 0,1 seconde après le placement, puis vérifie indéfiniment le contact avec Obstacle. Place « stop tout » dans le « si » qui détecte le contact.',
      },
      {
        label: 'Compter les sauts',
        actor: 'Carré',
        help: 'Crée Sauts pour tous les sprites, remets-le à 0 au drapeau et ajoute 1 dans le « si » qui autorise le saut. Vérifie le compteur avec deux sauts espacés.',
      },
    ],
    extras: [
      {
        label: 'Sauvegarde du jeu',
        help: 'Donne un titre au jeu. Dans Fichier, choisis « Sauvegarder sur votre ordinateur » et vérifie que le fichier téléchargé se termine par .sb3.',
      },
      {
        label: 'Bonus',
        help: 'Fais briller le carré pendant le saut en changeant de costume. Tu peux aussi faire attendre l’obstacle au départ et lancer son déplacement avec le message Départ envoyé par la touche D.',
      },
    ],
  },
};
