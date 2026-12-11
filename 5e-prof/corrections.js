export const corrections = {
  'lancer-scratch': {
    explanation: 'Le programme est déjà prêt. Le drapeau vert lance le va-et-vient du carré et le bouton rouge arrête le projet.',
    checks: [
      'Le carré change de direction tant que le programme tourne.',
      'Clique sur le bouton rouge pendant le mouvement. Le carré s’immobilise.',
    ],
  },
  'essayer-bloc': {
    explanation: 'Dépose « avancer de 10 pas » dans la zone de code. Un clic sur ce bloc seul suffit pour l’exécuter.',
    checks: ['Clique sur la partie bleue du bloc. Le carré avance de 10 pas.'],
  },
  'changer-valeur': {
    explanation: 'Dans « avancer de 10 pas », remplace 10 par 30.',
    checks: ['Clique sur le bloc. Le carré avance de 30 pas vers la droite.'],
  },
  'premier-script': {
    explanation: 'Emboîte « avancer de 30 pas » sous « quand le drapeau vert est cliqué ».',
    checks: ['Un clic sur le drapeau déclenche le déplacement de 30 pas.'],
  },
  'parler-carre': {
    explanation: 'Remplace « Bonjour ! » par « Salut ! » dans le bloc violet « dire … pendant … secondes ».',
    checks: ['Clique sur le bloc violet. La bulle affiche « Salut ! ».'],
  },
  'ajouter-bloc': {
    explanation: 'Sous le drapeau vert, garde le bloc de placement et le déplacement de 30 pas. Ajoute « dire … pendant 2 secondes » à la fin.',
    checks: ['Au drapeau vert, le carré avance de 30 pas, puis sa bulle apparaît pendant 2 secondes.'],
  },
  'marquer-pause': {
    explanation: 'Glisse « attendre 1 seconde » entre les deux blocs « avancer de 30 pas ».',
    checks: ['Au drapeau vert, observe un premier déplacement, une pause, puis un deuxième déplacement.'],
  },
  'enlever-bloc': {
    explanation: 'Supprime le dernier bloc « avancer de −30 pas ». Garde le bloc qui fait avancer le carré de 30 pas.',
    checks: ['Au drapeau vert, le carré avance une fois de 30 pas et reste à sa nouvelle place.'],
  },
  'mini-programme-depart': {
    explanation: 'Sous un seul drapeau vert, emboîte « avancer de 30 pas », « attendre 1 seconde » puis « dire Salut ! ». L’ordre des blocs fixe le moment où chaque action se produit.',
    checks: ['Le carré avance de 30 pas et la bulle « Salut ! » apparaît une seconde après le déplacement.'],
  },
  'repeter-bloc': {
    explanation: 'Place « avancer de 20 pas » à l’intérieur de « répéter 4 fois », avant la courte pause.',
    checks: ['Au drapeau vert, le carré avance quatre fois de 20 pas, soit 80 pas au total.'],
  },
  'decouverte-toujours': {
    explanation: 'Place « avancer de 20 pas » dans « répéter indéfiniment ». Garde la courte pause et le retour au point de départ quand le carré touche le bord.',
    checks: [
      'Au drapeau vert, le carré avance par pas de 20 et repart après chaque traversée.',
      'Le bouton rouge arrête la boucle.',
    ],
  },
  'decouverte-jusqua': {
    explanation: 'Emboîte le capteur « touche le bord ? » dans « répéter jusqu’à ce que ». Le déplacement de 20 pas et la pause restent dans la boucle.',
    checks: ['Au drapeau vert, le carré avance par à-coups, puis s’arrête au bord droit.'],
  },
  'mini-programme-bord': {
    explanation: 'Au drapeau vert, utilise « répéter jusqu’à ce que <touche le bord ?> » pour avancer par petits pas. Place « dire Arrivé ! » après la boucle.',
    checks: [
      'Le carré avance jusqu’au bord droit et s’y arrête.',
      'La bulle « Arrivé ! » apparaît une seule fois après la traversée.',
    ],
  },
  'premier-si': {
    explanation: 'Sous Espace, glisse « ajouter 40 à y » dans « si ordonnée y = −100 alors ».',
    checks: [
      'Au sol, Espace fait passer y de −100 à −60.',
      'Appuie à nouveau sur Espace ou place le carré en l’air avec la flèche haut. Espace le laisse à la même hauteur.',
    ],
  },
  'decouverte-si-sinon': {
    explanation: 'Sous Espace, teste si y vaut −100. Mets « dire Au sol » dans la première branche et « dire En l’air » sous « sinon ».',
    checks: [
      'Après le drapeau vert, Espace affiche « Au sol ».',
      'Après la flèche haut, Espace affiche « En l’air ». Attends entre les essais que la bulle disparaisse.',
    ],
  },
  'decouverte-et': {
    explanation: 'Réunis les tests x = −60 et y = −52 dans l’opérateur « et ». Utilise ce test dans le « si » qui affiche « Bravo ! » avec Espace.',
    checks: [
      'Sans flèche, ou avec une seule flèche, Espace ne déclenche aucune bulle.',
      'Après la flèche droite et la flèche haut, Espace affiche « Bravo ! ».',
    ],
  },
  'decouverte-ou': {
    explanation: 'Réunis les tests x = −60 et y = −52 dans l’opérateur « ou ». Le bloc « si » peut alors être vrai avec l’une ou les deux conditions.',
    checks: [
      'Après le drapeau seul, Espace ne déclenche aucune bulle.',
      'Relance le drapeau entre les essais. Avec la flèche droite seule, la flèche haut seule ou les deux, Espace affiche « Bravo ! ».',
    ],
  },
  'mini-programme-regle': {
    explanation: 'Sous Espace, construis « si… sinon » avec « x = 60 et y = −52 ». Fais dire « Bravo ! » quand le test est vrai et « Réessaie ! » dans l’autre branche.',
    checks: [
      'Après la flèche droite et la flèche haut, Espace affiche « Bravo ! ».',
      'Relance le drapeau, puis essaie sans flèche ou avec une seule des deux flèches. Espace affiche « Réessaie ! ».',
    ],
  },
  'creer-variable': {
    explanation: 'Dans Variables, crée une variable nommée « Sauts » avec l’option « Pour tous les sprites ».',
    checks: ['Sauts apparaît dans la catégorie Variables et son compteur affiche 0 sur la scène.'],
  },
  'decouverte-variable': {
    explanation: 'Place « mettre Sauts à 0 » sous le drapeau vert et « ajouter 1 à Sauts » sous « quand la touche espace est pressée ».',
    checks: ['Le drapeau remet Sauts à 0. Deux appuis sur Espace font passer le compteur de 0 à 1, puis à 2.'],
  },
  'decouverte-total': {
    explanation: 'Emboîte les variables Pièces et Bonus dans un bloc « + ». Place le calcul dans « mettre Score à » sous Espace.',
    checks: [
      'Après le drapeau, Espace calcule 3 + 2. Score affiche 5.',
      'Appuie sur D pour ajouter une pièce ou sur B pour ajouter un bonus, puis appuie de nouveau sur Espace. Score recalcule la somme.',
    ],
  },
  'decouverte-calcul': {
    explanation: 'Place « Sauts * 2 » dans « mettre Score à » sous Espace. Le calcul utilise la valeur actuelle de Sauts.',
    checks: [
      'Au drapeau, Sauts vaut 3. Appuie sur Espace pour vérifier que Score vaut 6.',
      'Appuie sur D, puis sur Espace. Sauts vaut 4 et Score vaut 8.',
    ],
  },
  'mini-programme-score': {
    explanation: 'Crée Jetons et Score pour tous les sprites. Au drapeau, mets les deux variables à 0. Sous Espace, ajoute 1 à Jetons. Sous D, mets Score à « Jetons * 3 ».',
    checks: [
      'Teste D avec 0, 1, puis 2 jetons. Score affiche respectivement 0, 3 et 6.',
      'Un clic sur le drapeau remet les deux compteurs à 0.',
    ],
  },
  'choisir-touche': {
    explanation: 'Dans le bloc jaune du clavier, choisis « flèche droite » et garde « avancer de 30 pas » en dessous.',
    checks: ['La flèche droite fait avancer le carré de 30 pas par appui. Espace le laisse à sa place.'],
  },
  declencher: {
    explanation: 'Branche « ajouter 40 à y » sous l’événement « quand la touche espace est pressée ».',
    checks: ['Le drapeau laisse le carré au sol. Avec Espace, y passe de −100 à −60.'],
  },
  positionner: {
    explanation: 'Sous le drapeau vert, règle le bloc « aller à » sur x = 60 et y = −40.',
    checks: ['Au drapeau, les coordonnées du carré deviennent x = 60 et y = −40, même s’il part d’un autre point.'],
  },
  ordonner: {
    explanation: 'Sous le drapeau vert, place « aller à x = −145, y = −100 », puis « ajouter 40 à y », puis « attendre 0,5 seconde ».',
    checks: ['Le carré se replace au sol, monte à y = −60 et marque la pause à cette hauteur.'],
  },
  costumes: {
    explanation: 'Au drapeau, affiche le costume « Carré ». Sous Espace, affiche « Carré éclairé », attends 0,4 seconde, puis reviens au costume « Carré ».',
    checks: ['Le carré s’éclaire brièvement à chaque appui sur Espace, puis reprend son apparence normale.'],
  },
  sauter: {
    explanation: 'Règle les deux boucles sur 8 tours. La première ajoute 8 à y par tour, la seconde retire 8 à y. Depuis le sol, le carré monte de 64 pas et redescend d’autant.',
    checks: ['Au drapeau, le carré atteint le repère à y = −36 et revient au sol à y = −100.'],
  },
  tester: {
    explanation: 'Dans le script Espace, remplace le test par « ordonnée y = −100 ». Garde la montée et la descente dans le bloc « si ».',
    checks: [
      'Au sol, Espace lance un saut et le carré retombe à y = −100.',
      'Utilise la flèche haut pour placer le carré à y = −52. Espace le laisse à cette hauteur.',
    ],
  },
  defiler: {
    explanation: 'Chez Obstacle, ajoute −6 à x à chaque tour jusqu’à ce que x soit inférieur à −230. Replace ensuite l’obstacle à x = 225 et y = −102.',
    checks: ['Au drapeau, l’obstacle traverse une fois vers la gauche, puis se replace à droite.'],
  },
  recommencer: {
    explanation: 'Chez Obstacle, emboîte la traversée jusqu’à x < −230 et le retour à x = 225, y = −102 dans « répéter indéfiniment ».',
    checks: ['Au drapeau, l’obstacle effectue plusieurs traversées sans relancer le projet.'],
  },
  deboguer: {
    explanation: 'Chez Carré, place le capteur « touche Obstacle ? » dans le « si » qui contient « stop tout ». Le test y = −100 reste dans le script qui autorise le saut.',
    checks: [
      'Au drapeau, l’obstacle se déplace pendant que les deux personnages sont séparés.',
      'Sans saut, le jeu s’arrête au moment du contact avec l’obstacle.',
    ],
  },
  compter: {
    explanation: 'Crée Sauts pour tous les sprites et remets-le à 0 au drapeau. Place « ajouter 1 à Sauts » dans le « si » du saut, avant la montée.',
    checks: [
      'Deux sauts séparés par un retour au sol portent le compteur de 0 à 2.',
      'Un nouvel appui sur Espace pendant le saut laisse le compteur intact.',
    ],
  },
  'premier-message': {
    explanation: 'Chez Carré, emboîte « envoyer à tous Départ » sous la touche D. Chez Obstacle, le script de réception fourni ajoute −60 à x.',
    checks: ['Après le drapeau, appuie sur D. L’obstacle avance de 60 pas vers la gauche.'],
  },
  signal: {
    explanation: 'Chez Carré, envoie « Départ » avec D. Chez Obstacle, mets le placement sous le drapeau et accroche le défilement à « quand je reçois Départ ».',
    checks: ['Au drapeau, l’obstacle attend à droite. Avec D, il commence à défiler vers la gauche.'],
  },
  vies: {
    explanation: 'Au drapeau, mets Vies à 3. À chaque contact, retire 1 à Vies. Arrête tout si Vies = 0. Sinon, attends la séparation avant de détecter un autre contact.',
    checks: [
      'Sans sauter, le compteur passe de 3 à 2, puis de 2 à 1, avec une seule vie perdue par passage.',
      'Au troisième contact, Vies vaut 0 et la partie s’arrête.',
    ],
  },
  'double-commande': {
    explanation: 'Garde « ajouter 40 à y » sous Espace. Duplique ce bloc et branche la copie sous l’événement de la flèche haut.',
    checks: ['Relance le drapeau entre les deux essais. Espace et la flèche haut font chacun passer y de −100 à −60.'],
  },
  message: {
    explanation: 'Dans le « si » qui détecte le contact avec Obstacle, place « dire … pendant … secondes » avant « stop tout ». La bulle doit rester visible au moins une seconde.',
    checks: ['La bulle apparaît à la collision. Après l’affichage du message, la partie s’arrête.'],
  },
  vitesse: {
    explanation: 'Chez Obstacle, place la variable Vitesse dans « ajouter … à x ». La touche 1 met Vitesse à −4 et la touche 2 la met à −8.',
    checks: [
      'Pendant une traversée, appuie sur 2 pour accélérer et sur 1 pour ralentir.',
      'À chaque traversée, l’obstacle revient à droite.',
    ],
  },
  atelier: {
    explanation: 'Au drapeau, place Carré à x = −145, y = −100 et remets Sauts à 0. Sous Espace, teste y = −100 avant de compter et d’exécuter le saut. Chez Obstacle, répète la traversée vers la gauche et le retour à droite. Dans le code de Carré, surveille le contact pour arrêter le jeu.',
    checks: [
      'Espace fait sauter le carré depuis le sol. Deux sauts distincts portent Sauts à 2.',
      'L’obstacle revient à droite après chaque traversée réussie. Au contact, la partie s’arrête.',
      'Relance le drapeau pour replacer les deux personnages et remettre Sauts à 0.',
    ],
  },
};
