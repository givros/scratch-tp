import { islandLessons, millLessons, adventureLessons, animationLessons, playerLessons } from './basics.js';
import { paintLessons, paintControlLessons } from './paint.js';
import { runLessons, runControlLessons } from './run.js';
import { raceLessons, kartControlLessons } from './race.js';
import { blankLessons, driveLessons, spinLessons, mapCode } from './workshop.js';
import { islandBuild, millBuild, adventureBuild } from './exploration.js';
import { blankBuild, paintBuild } from './grounds.js';
import { raceBuild, runBuild } from './tracks.js';
import { studioBuild, studioCode, studioCount } from './studios.js';

export const courses = {
  island: {
    setup: islandBuild,
    title: 'L’île aux cristaux',
    build: islandLessons,
    level: 'Découverte',
    codeCount: 5,
    goal: 'Fais sauter Nova, ramasse les cristaux et gagne dès que le dernier disparaît.',
    challenge: 'Cache un cristal derrière une caisse. Peux-tu gagner sans toucher à ton programme ?',
  },
  mill: {
    setup: millBuild,
    title: 'Moulin GLB',
    build: millLessons,
    level: 'Découverte',
    codeCount: 7,
    goal: 'Anime les ailes, commande-les au clavier et traverse le pont pour chercher les cristaux.',
    challenge: 'Comment lancer les ailes seulement lorsque Nova passe près du moulin ? Essaie le capteur de distance.',
  },
  adventure: {
    setup: adventureBuild,
    title: 'Aventure 3D',
    build: adventureLessons,
    level: 'Intermédiaire',
    codeCount: 7,
    goal: 'Suis Nova à la troisième personne. Programme sa marche, son saut et des pièces à collecter.',
    challenge: 'Pose une pièce sur une plateforme en hauteur. Vérifie que le saut de Nova suffit pour l’atteindre.',
  },
  race: {
    setup: raceBuild,
    title: 'Circuit des cascades',
    build: raceLessons,
    level: 'Intermédiaire',
    codeCount: 12,
    goal: 'Pilote le kart, affiche sa vitesse et impose un ordre de passage aux cinq portiques.',
    challenge: 'Crée un raccourci sur la carte, puis déplace un portique pour que les deux chemins restent possibles.',
  },
  run: {
    setup: runBuild,
    title: 'Nova sur les toits',
    build: runLessons,
    level: 'Avancé',
    codeCount: 16,
    goal: 'Fais défiler le parcours. Alterne sauts et glissades pour garder tes trois vies.',
    challenge: 'Accorde une vie supplémentaire toutes les dix pièces. Comment éviter de la donner à chaque image ?',
  },
  paint: {
    setup: paintBuild,
    title: 'Défi couleur',
    build: paintLessons,
    level: 'Avancé',
    codeCount: 15,
    goal: 'Peins le sol, programme deux adversaires et compare les surfaces à la fin du chrono.',
    challenge:
      'Crée un partenaire bleu à partir de Pixel. Donne-lui une trajectoire qui évite de repeindre ta zone de départ.',
  },
  blank: {
    setup: blankBuild,
    title: 'Ma première carte',
    build: mapCode,
    codeCount: 5,
    goal: 'Pars d’une scène vide pour construire un terrain et le parcourir avec un robot.',
    challenge: 'Crée un deuxième chemin à une hauteur différente. Fais le trajet dans les deux sens.',
  },
  's-player': {
    title: 'Personnage joueur',
    build: playerLessons,
    challenge: 'Ajoute une plateforme à atteindre en prenant de l’élan.',
  },
  's-kart': {
    title: 'Pilotage du kart',
    build: kartControlLessons,
    challenge: 'Dessine un virage serré en vibreurs et entraîne-toi à déraper sans sortir de la piste.',
  },
  's-run': {
    title: 'Parcours à trois voies',
    build: runControlLessons,
    challenge: 'Place un obstacle sur la voie du milieu. Utilise les blocs de Parcours pour le faire défiler.',
  },
  's-paint': {
    title: 'Peindre le terrain',
    build: paintControlLessons,
    challenge: 'Ajoute un compteur pour savoir quel pourcentage du sol tu as recouvert.',
  },
  's-drive': {
    title: 'Déplacement au clavier',
    build: driveLessons,
    challenge:
      'Essaie de rejoindre le drapeau en ligne droite. Déplace ensuite les obstacles pour obliger le joueur à tourner au moins deux fois.',
  },
  's-spin': {
    title: 'Rotation',
    build: spinLessons,
    challenge: 'Duplique l’objet et fais tourner sa copie en sens inverse.',
  },
  's-animation': {
    title: 'Animation GLB',
    build: animationLessons,
    challenge: 'Ajoute une touche pour relancer l’animation depuis le début.',
  },
};

// Only the subject's type or GLB is offered again in the library. All transforms,
// roles, scripts, terrain and props must be created in the new scene.
export function startLessons(id, source, asset) {
  if (!Object.hasOwn(courses, id)) throw new Error('Tutoriel inconnu.');
  const tutorial = { id, fromZero: true, index: 0, completed: 0 };
  const project = { version: 1, title: courses[id].title, decor: 'studio', objects: [], selected: null, tutorial };
  if (id.startsWith('s-') && source?.kind) {
    tutorial.kind = source.kind;
    if (asset) {
      project.assets = [{ id: asset.id, bytes: asset.bytes, name: asset.name }];
      tutorial.assetId = asset.id;
    }
  }
  return project;
}

export function construction(project) {
  const { id, fromZero } = project.tutorial ?? {};
  if (!fromZero || !Object.hasOwn(courses, id)) return [];
  return (courses[id].setup ?? studioBuild)(project);
}

export function lessonCount(project, setup = construction(project), subject) {
  const { id, assetId, kind } = project.tutorial;
  const model = subject ?? (assetId ? project.objects.find((o) => o.assetId === assetId) : kind ? { kind } : undefined);
  return setup.length + (courses[id].codeCount ?? studioCount(id, model));
}

export function missingConstruction(setup, project) {
  return setup.findIndex((s) => !s.transient && !s.check(project));
}

export function lessonSteps(id, project, setup = construction(project)) {
  if (!Object.hasOwn(courses, id)) return [];
  const course = courses[id];
  // Projects saved before the construction courses keep their original step numbers.
  if (!project.tutorial?.fromZero) return (id === 'blank' ? blankLessons : course.build)(project, project.objects[0]);
  if (missingConstruction(setup, project) !== -1) return setup;
  const code = course.setup ? course.build(project) : studioCode(project, course.build);
  return [...setup, ...code];
}
