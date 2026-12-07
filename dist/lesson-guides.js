export const lessonGuides = {
  declencher: [
    {
      title: 'Repère la scène',
      instruction: 'Choisis Carré dans le menu « Personnage » en haut de la page. Dans la fenêtre Scène, l’ordonnée y indique la hauteur du carré. Elle vaut −100 au départ.',
    },
    {
      title: 'Explore la zone Code',
      instruction: 'Code sert à assembler des blocs, Costumes à modifier le dessin et Sons à ajouter des bruits. Dans Code, ouvre Événements, puis Mouvement pour comparer les blocs jaunes et bleus.',
    },
    {
      title: 'Essaie les commandes',
      instruction: 'Clique sur le drapeau vert, puis appuie sur Espace. Le carré reste immobile car aucun mouvement n’est branché. Le bouton rouge arrête les scripts en cours.',
      hint: 'Si tu viens de saisir une valeur dans un bloc, clique d’abord dans la scène pour quitter le champ.',
    },
    {
      title: 'Branche le mouvement',
      instruction: 'Glisse le bloc bleu « ajouter 40 à y » sous le bloc jaune de la touche Espace. Quand les deux blocs s’emboîtent, le mouvement fait partie du script déclenché par cette touche.',
      hint: 'Prends le bloc bleu par son bord et approche-le du bas du bloc jaune. Relâche quand Scratch indique le raccord.',
    },
    {
      title: 'Observe le déplacement',
      instruction: 'Appuie une fois sur Espace. Le carré monte et son ordonnée passe de −100 à −60. Clique ensuite sur le drapeau. Il doit rester à la même hauteur.',
    },
    {
      title: 'Vérifie ton code',
      instruction: 'Clique sur « Vérifier mon code ». La mission est réussie si Espace déclenche la montée et si le drapeau ne la déclenche pas.',
    },
  ],
  ordonner: [
    {
      title: 'Observe le départ',
      instruction: 'Clique sur le drapeau vert. Regarde le carré et son ordonnée y. Le dernier bloc le fait revenir à y = −100, même si un bloc lui a demandé de monter juste avant.',
    },
    {
      title: 'Place le départ en premier',
      instruction: 'Prends le dernier bloc « aller à x : −145 y : −100 » et emboîte-le juste sous le drapeau. Il doit remettre le carré au départ avant les autres actions.',
      hint: 'Si tu prends un bloc au milieu d’un script, ceux qui sont branchés en dessous le suivent.',
    },
    {
      title: 'Monte avant la pause',
      instruction: 'Glisse « ajouter 40 à y » entre le bloc de départ et « attendre 0,5 secondes ». La pause doit se produire quand le carré est déjà monté.',
    },
    {
      title: 'Relance le programme',
      instruction: 'Clique deux fois sur le drapeau, en laissant le premier essai se terminer. À chaque essai, le carré revient à y = −100, monte à y = −60 et y reste.',
    },
    {
      title: 'Vérifie ton code',
      instruction: 'Clique sur « Vérifier mon code ». En cas d’erreur, suis chaque bloc de haut en bas et demande-toi où se trouve le carré après son exécution.',
    },
  ],
  sauter: [
    {
      title: 'Lis les deux boucles',
      instruction: 'Clique sur le drapeau et observe la valeur de y au sommet. Une boucle « répéter » rejoue les blocs qu’elle contient. La première fait monter le carré, la seconde le fait descendre.',
    },
    {
      title: 'Règle la montée',
      instruction: 'Modifie le nombre de tours dans la première boucle pour atteindre au moins y = −36. Relance le drapeau et lis l’ordonnée pendant la pause au sommet.',
      hint: 'De −100 à −36, tu dois gagner 64 pas. Chaque tour de la première boucle fait gagner 8 pas.',
    },
    {
      title: 'Règle la descente',
      instruction: 'La seconde boucle retire 8 à y par tour. Règle son nombre de tours pour que le carré retrouve exactement sa hauteur de départ.',
      hint: 'Les deux boucles déplacent le carré du même nombre de pas par tour, dans des sens opposés.',
    },
    {
      title: 'Contrôle le saut entier',
      instruction: 'Relance le programme. Note l’ordonnée au sommet, puis à l’arrêt. Pour réussir, le carré atteint y = −36 ou plus haut et finit exactement à y = −100.',
    },
    {
      title: 'Vérifie ton code',
      instruction: 'Clique sur « Vérifier mon code ». Si le carré n’atteint pas le repère ou ne retombe pas au sol, compare les nombres dans tes deux blocs « répéter ».',
    },
  ],
  tester: [
    {
      title: 'Teste le code au sol',
      instruction: 'Clique sur le drapeau pour partir du sol. Appuie sur Espace. Le carré reste à y = −100 car le test « ordonnée y > −100 » est faux à cette hauteur.',
    },
    {
      title: 'Teste le code en l’air',
      instruction: 'Appuie sur la flèche Haut pour placer le carré à y = −52, puis appuie sur Espace. Le carré monte alors qu’il est déjà en l’air. Le test doit accepter le sol uniquement.',
    },
    {
      title: 'Choisis le bon comparateur',
      instruction: 'Dans le script Espace, retire le test vert « > » du bloc « si ». Dans Opérateurs, prends le bloc « = » et glisse-le dans la case à côté de « si ».',
      hint: 'Garde les blocs sous la flèche Haut. Ce script te permet de faire un essai en l’air sans modifier le saut.',
    },
    {
      title: 'Complète le test',
      instruction: 'Place « ordonnée y », dans Mouvement, à gauche du signe « = ». Écris −100 dans la case de droite. Le test devient vrai uniquement à la hauteur du sol.',
    },
    {
      title: 'Vérifie les deux cas',
      instruction: 'Essaie Espace après le drapeau, puis après la flèche Haut. Le carré doit sauter au sol et ne plus monter en l’air. Clique ensuite sur « Vérifier mon code ».',
    },
  ],
  defiler: [
    {
      title: 'Observe le sens du trajet',
      instruction: 'Choisis Obstacle dans « Personnage », puis clique sur le drapeau. Son abscisse x augmente. Il reste à droite alors qu’il doit traverser à gauche. Arrête avec le bouton rouge.',
    },
    {
      title: 'Règle le déplacement',
      instruction: 'Dans la boucle, modifie le nombre du bloc « ajouter … à x ». L’obstacle doit avancer de 4 à 8 pas par tour vers la gauche. Lance un essai pour vérifier la direction.',
      hint: 'Une abscisse qui diminue correspond à un mouvement vers la gauche. Essaie une valeur négative.',
    },
    {
      title: 'Observe la fin de traversée',
      instruction: 'Suis l’abscisse sur la scène. La boucle « répéter jusqu’à ce que » se termine quand x devient inférieur à −230. L’obstacle est alors sorti à gauche.',
    },
    {
      title: 'Prépare le retour à droite',
      instruction: 'Emboîte le bloc libre « aller à x : 225 y : −102 » sous la boucle. Il doit s’exécuter après la traversée. Placé à l’intérieur, il ramènerait l’obstacle à droite à chaque tour.',
    },
    {
      title: 'Vérifie le trajet complet',
      instruction: 'Clique sur le drapeau. Vérifie que l’obstacle traverse bien vers la gauche, puis revient à x = 225. Clique sur « Vérifier mon code ».',
    },
  ],
  deboguer: [
    {
      title: 'Repère le mauvais arrêt',
      instruction: 'Clique sur le drapeau sans sauter. Le jeu s’arrête alors que l’obstacle est encore loin. Dans le script du drapeau du Carré, repère le « si » qui contient « stop tout ».',
    },
    {
      title: 'Remplace la condition',
      instruction: 'Ouvre Capteurs et prends le bloc « touche le […] ? ». Place-le dans le « si » du script du drapeau à la place du test sur y. Dans sa liste, sélectionne Obstacle.',
      hint: 'Le test sur y dans le script Espace sert à empêcher un deuxième saut en l’air. Garde-le.',
    },
    {
      title: 'Teste le contact',
      instruction: 'Clique sur le drapeau et laisse l’obstacle avancer jusqu’au carré. Cette fois, la partie continue tant que les personnages sont séparés et s’arrête quand ils se touchent.',
    },
    {
      title: 'Essaie de passer au-dessus',
      instruction: 'Relance le jeu et appuie sur Espace juste avant le contact. Si le carré passe au-dessus de l’obstacle, celui-ci continue sa traversée. Rejoue si tu sautes trop tôt ou trop tard.',
    },
    {
      title: 'Vérifie ton code',
      instruction: 'Clique sur « Vérifier mon code ». Le bloc « stop tout » doit rester dans la branche du « si » et ce test doit porter sur le contact avec Obstacle.',
    },
  ],
  compter: [
    {
      title: 'Repère le saut autorisé',
      instruction: 'Clique sur le drapeau, puis appuie sur Espace. Le carré sait déjà sauter. Repère le bloc « si » dans le script Espace. C’est là que tu vas compter chaque saut autorisé.',
    },
    {
      title: 'Crée le compteur',
      instruction: 'Dans Variables, clique sur « Créer une variable ». Nomme-la Sauts et choisis « Pour tous les sprites ». Une variable garde une valeur que le programme peut changer.',
      hint: 'Coche la case à côté de Sauts dans la palette si le compteur n’apparaît pas sur la scène.',
    },
    {
      title: 'Remets le compteur à zéro',
      instruction: 'Ajoute « mettre Sauts à 0 » sous le drapeau, en gardant le bloc de départ du carré. Clique sur le drapeau. Le compteur doit afficher 0 à chaque nouvelle partie.',
    },
    {
      title: 'Compte un saut',
      instruction: 'Branche « ajouter 1 à Sauts » à l’intérieur du « si » du script Espace, juste avant le saut. Le compteur ne doit augmenter que si le carré est autorisé à sauter.',
    },
    {
      title: 'Vérifie le compteur',
      instruction: 'Fais deux sauts en attendant le retour au sol entre les deux. Vérifie que Sauts passe de 0 à 1 puis à 2. Relance le drapeau pour retrouver 0, puis vérifie ton code.',
    },
  ],
  'double-commande': [
    {
      title: 'Teste la première commande',
      instruction: 'Clique sur le drapeau, puis appuie sur Espace. Le carré monte de 40 pas. Clique à nouveau sur le drapeau, puis essaie la flèche Haut. Elle ne lance pas encore de mouvement.',
    },
    {
      title: 'Duplique le mouvement',
      instruction: 'Fais un clic droit sur le bloc bleu « ajouter 40 à y » et choisis « Dupliquer ». Le nouveau bloc doit garder la valeur 40. Laisse la première commande branchée.',
    },
    {
      title: 'Ajoute un autre événement',
      instruction: 'Prends un nouveau bloc jaune « quand la touche […] est pressée ». Choisis « flèche haut » dans la liste et branche le bloc bleu dupliqué en dessous.',
    },
    {
      title: 'Compare les deux touches',
      instruction: 'Teste Espace, puis clique sur le drapeau pour revenir au départ. Teste ensuite la flèche Haut. Les deux touches doivent faire monter le carré de 40 pas. Vérifie ton code.',
    },
  ],
  message: [
    {
      title: 'Observe la collision',
      instruction: 'Lance le jeu et laisse le carré toucher l’obstacle. La partie s’arrête aussitôt. Repère le bloc « stop tout » à l’intérieur de la condition qui détecte le contact.',
    },
    {
      title: 'Choisis un bloc de message',
      instruction: 'Dans Apparence, prends « dire […] pendant […] secondes ». Écris un message de fin de partie et laisse-le visible pendant au moins une seconde.',
      hint: 'Utilise le bloc dont la durée se règle. Le bloc « dire […] » seul ne laisse pas le temps de lire avant l’arrêt.',
    },
    {
      title: 'Place le message avant l’arrêt',
      instruction: 'Insère le bloc violet juste au-dessus de « stop tout », dans le même « si ». Le message doit apparaître seulement lorsque le carré touche l’obstacle.',
    },
    {
      title: 'Vérifie l’ordre à l’écran',
      instruction: 'Relance la partie. Le carré reste silencieux tant qu’il ne touche rien. Au contact, lis le message et vérifie que le jeu s’arrête ensuite. Clique sur « Vérifier mon code ».',
    },
  ],
  vitesse: [
    {
      title: 'Observe les deux commandes',
      instruction: 'Choisis Obstacle dans « Personnage », puis clique sur le drapeau. Essaie les touches 1 et 2. Le compteur reste à −4 dans les deux cas. Repère les deux scripts qui règlent Vitesse.',
    },
    {
      title: 'Règle les deux vitesses',
      instruction: 'Garde −4 dans le script de la touche 1 et remplace −4 par −8 dans celui de la touche 2. Essaie les deux touches. Le compteur doit maintenant afficher deux valeurs différentes.',
    },
    {
      title: 'Relie le mouvement à Vitesse',
      instruction: 'Dans Variables, prends le petit bloc ovale « Vitesse ». Glisse-le à la place du nombre −4 dans « ajouter … à x », à l’intérieur de la boucle qui fait avancer l’obstacle.',
      hint: 'Ne déplace pas « mettre Vitesse à … ». Tu as besoin du bloc ovale qui lit la valeur de la variable.',
    },
    {
      title: 'Compare les déplacements',
      instruction: 'Relance le drapeau. Pendant la même partie, appuie sur 2 puis sur 1. L’obstacle doit défiler plus vite avec 2 et ralentir avec 1. Il revient toujours à droite après chaque traversée.',
    },
    {
      title: 'Vérifie ton code',
      instruction: 'Clique sur « Vérifier mon code ». Si le compteur change mais pas la vitesse de l’obstacle, regarde si le bloc de mouvement lit bien la variable Vitesse.',
    },
  ],
  atelier: [
    {
      title: 'Place le carré au départ',
      instruction: 'Les deux personnages sont dessinés et leur code est vide. Choisis Carré dans « Personnage ». Crée un script au drapeau vert pour le placer à x = −145 et y = −100. Teste ce départ.',
    },
    {
      title: 'Prépare la commande de saut',
      instruction: 'Ajoute un nouveau script qui démarre avec Espace. Place un bloc « si » sous cet événement et règle son test pour que le carré saute uniquement au sol, à y = −100.',
      hint: 'Associe « ordonnée y », dans Mouvement, avec « = », dans Opérateurs.',
    },
    {
      title: 'Construis le saut',
      instruction: 'Dans le « si », construis une boucle pour monter, une courte pause, puis une boucle pour redescendre. Teste le saut au clavier et vérifie que le carré retrouve y = −100.',
      hint: 'Essaie 8 tours de 8 pas puis 8 tours de −8 pas, avec 0,03 seconde d’attente par tour et 0,35 seconde au sommet.',
    },
    {
      title: 'Place l’obstacle à droite',
      instruction: 'Choisis Obstacle dans le menu « Personnage ». Crée un script au drapeau vert pour le placer à x = 225 et y = −102. Vérifie que les deux personnages retrouvent leur place.',
    },
    {
      title: 'Fais défiler l’obstacle',
      instruction: 'Ajoute une boucle qui déplace l’obstacle vers la gauche jusqu’à x < −230. Remets-le à droite après la traversée et fais recommencer le trajet indéfiniment.',
      hint: 'Dans « répéter indéfiniment », emboîte d’abord la traversée, puis le retour. Essaie −6 pas et une petite attente à chaque tour.',
    },
    {
      title: 'Arrête le jeu au contact',
      instruction: 'Choisis Carré dans « Personnage ». Après son placement de départ, vérifie indéfiniment le contact avec Obstacle. Mets « stop tout » dans le « si ». Teste sans sauter.',
      hint: 'Le bloc de contact est dans Capteurs. Après le placement du carré, attends 0,1 seconde avant de tester le contact, pour laisser l’obstacle revenir à droite au redémarrage.',
    },
    {
      title: 'Crée le compteur de sauts',
      instruction: 'Crée Sauts dans Variables et choisis « Pour tous les sprites ». Remets le compteur à 0 au drapeau dans le script du Carré, avant la boucle de collision.',
    },
    {
      title: 'Mets le compteur à jour',
      instruction: 'Ajoute 1 à Sauts dans le « si » du script Espace, avant la montée. Fais deux sauts séparés et vérifie que le compteur augmente une fois à chaque départ du sol.',
    },
    {
      title: 'Teste les deux issues du jeu',
      instruction: 'Laisse d’abord l’obstacle heurter le carré et vérifie l’arrêt. Relance, saute avant le contact et vérifie que la partie continue et que le compteur augmente.',
    },
    {
      title: 'Sauvegarde ton jeu',
      instruction: 'Donne un titre à ton jeu. Dans Fichier, choisis « Sauvegarder sur votre ordinateur ». Vérifie que le fichier téléchargé porte bien l’extension .sb3.',
    },
  ],
};
