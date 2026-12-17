// The order is a recommendation. All projects are available immediately.
export const levels = [
  [
    'Découverte',
    {
      's-player': 'Diriger un personnage et le faire sauter',
      's-drive': 'Diriger un robot avec les flèches du clavier',
      's-spin': 'Faire tourner un objet dans une boucle',
      's-animation': 'Déclencher une animation avec une touche',
    },
  ],
  [
    'Premiers jeux',
    {
      blank: 'Combiner saut, obstacles et collecte',
      island: 'Détecter le dernier cristal pour gagner',
      mill: 'Animer un modèle 3D et collecter des objets',
      's-paint': 'Laisser une trace de peinture',
      's-run': 'Changer de voie et éviter les obstacles',
      's-kart': 'Contrôler la vitesse et les virages',
      adventure: 'Suivre le joueur avec la caméra',
      escape: 'Commander une barrière avec un signal',
    },
  ],
  [
    'Jeux avancés',
    {
      arcade: 'Viser une cible mobile à la souris',
      survival: 'Créer des clones qui poursuivent le joueur',
      penalty: 'Régler une trajectoire et détecter un but',
      race: 'Compter les tours et vérifier les passages',
      run: 'Faire défiler les obstacles et compter les vies',
      paint: 'Programmer des adversaires et un décompte',
    },
  ],
];

export const pathway = levels.flatMap(([label, skills], index) =>
  Object.entries(skills).map(([id, skill]) => ({ id, label, level: index + 1, skill })),
);

export function achievements(records) {
  const earned = new Map();
  for (const { earned: p } of records) {
    if (p && (earned.get(p.id)?.challenges ?? -1) < p.challenges) earned.set(p.id, p);
  }
  return earned;
}
