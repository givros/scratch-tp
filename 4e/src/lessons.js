export const lampLabels = { a1: 'Feu 1', a2: 'Feu 2', b1: 'Feu 3', b2: 'Feu 4', pedestrian: 'Piétons', pedestrian2: 'Passage 2' };
export const passageLabels = { pedestrian: 'Passage 1', pedestrian2: 'Passage 2' };

export const lessons = {
  1: {
    title: 'Un feu',
    lamps: ['a1'],
    assignment: 'Programme le feu 1. Il doit rester vert 4 s, orange 2 s, puis rouge 4 s et recommencer.',
    instructions: [
      'Au clic sur le drapeau vert, le feu 1 passe au vert pendant 4 s.',
      'Le feu devient orange pendant 2 s, puis rouge pendant 4 s.',
      'Le cycle recommence automatiquement après le rouge.',
    ],
  },
  2: {
    title: 'Quatre feux',
    lamps: ['a1', 'a2', 'b1', 'b2'],
    assignment: 'Fais alterner les deux axes. Avant chaque passage au vert, vérifie que les deux feux de l’autre axe sont rouges.',
    instructions: [
      'Les feux 1 et 2 passent au vert pendant 4 s, puis à l’orange pendant 2 s. Les feux 3 et 4 restent rouges.',
      'Mets les quatre feux au rouge pendant 1 s avant de laisser passer l’autre axe.',
      'Les feux 3 et 4 passent au vert pendant 4 s, puis à l’orange pendant 2 s. Les feux 1 et 2 restent rouges.',
      'Mets les quatre feux au rouge pendant 1 s, puis recommence le cycle.',
      'Utilise une condition avant chaque ouverture. Les feux 1 et 2 peuvent passer au vert si les feux 3 et 4 sont rouges. Pour ouvrir les feux 3 et 4, vérifie les feux 1 et 2.',
    ],
  },
  3: {
    title: 'Passage piéton',
    lamps: ['a1', 'a2', 'b1', 'b2', 'pedestrian'],
    assignment: 'Programme l’alternance des quatre feux et une traversée de 7 s qui répond à l’appel d’un piéton.',
    instructions: [
      'Garde l’ordre et les durées des feux routiers de l’étape 2. Au départ, les feux piétons sont rouges et le minuteur affiche 0.',
      'Après le passage des voitures aux feux 1 et 2 et la seconde où tout est rouge, vérifie si un appel piéton est en attente.',
      'S’il y a un appel, efface la demande, laisse les quatre feux routiers au rouge et mets les feux piétons au vert. Le minuteur affiche 7, puis enlève 1 chaque seconde.',
      'À 0, remets les feux piétons au rouge. Les feux 3 et 4 peuvent alors passer au vert. Sans appel, le cycle continue comme à l’étape 2.',
    ],
  },
  4: {
    title: 'Deux passages piétons',
    lamps: ['a1', 'a2', 'b1', 'b2', 'pedestrian', 'pedestrian2'],
    assignment: 'Programme les deux passages piétons. Les traversées suivent l’ordre des appels.',
    instructions: [
      'Au lancement, les feux 1 et 2 passent au vert en premier. Chaque axe passe au vert 4 s, puis à l’orange 2 s. Après l’orange, tous les feux restent rouges pendant 1 s.',
      'Les traversées demandées commencent après la seconde au rouge qui suit l’orange des feux 1 et 2. Un appel reçu pendant la phase des feux 3 et 4 attend la fin du prochain tour des feux 1 et 2.',
      'Quand deux appels sont en attente, le premier appui donne la première traversée. Un appel à l’autre passage pendant une traversée attend son tour.',
      'Chaque traversée dure 7 s. Les quatre feux routiers et l’autre passage restent rouges. Le minuteur affiche 7 au début, puis diminue de 1 chaque seconde.',
      'À 0, le passage repasse au rouge. Tous les feux restent rouges pendant 1 s. Le prochain passage demandé peut alors s’ouvrir.',
      'Après la dernière traversée et cette seconde au rouge, les feux 3 et 4 passent au vert. En l’absence d’appel, ils passent au vert dès la fin de la seconde au rouge des feux 1 et 2.',
    ],
  },
};
