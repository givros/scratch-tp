import { searchTerms } from './search.js';
import { courses, guidedProject, lessonCount } from './lessons/courses.js';
import { icon } from './icons.js';
import penalty from './assets/penalty.webp';
import escape from './assets/escape.webp';
import survival from './assets/survival.webp';
import arcade from './assets/arcade.webp';
import island from './assets/island.jpg';
import mill from './assets/mill.jpg';
import adventure from './assets/adventure.jpg';
import paint from './assets/paint-preview.jpg';
import run from './assets/run-preview.jpg';
import race from './assets/race-preview.jpg';
import player from './assets/player.webp';
import drive from './assets/drive.webp';
import spin from './assets/spin.webp';
import kart from './assets/kart.webp';
import runner from './assets/runner.webp';
import color from './assets/color.webp';
import animation from './assets/animation.webp';
import tiles from './assets/tiles.webp';

const $ = (id) => document.getElementById(id);
const additions = { penalty, escape, survival, arcade };
const genres = { penalty: 'Sport', escape: 'Énigme', survival: 'Survie', arcade: 'Réflexes' };
const entries = {
  ...Object.fromEntries(
    Object.entries(additions).map(([id, image]) => [id, [image, courses[id].title, courses[id].goal]]),
  ),
  's-drive': [drive, 'Le slalom de Zig', 'Guide Zig avec les flèches du clavier pour éviter les obstacles.'],
  's-kart': [kart, 'Au volant du kart', 'Programme l’accélération, les virages et le turbo de Comète.'],
  's-player': [player, 'Fais bouger Nova', 'Fais marcher, courir et sauter Nova jusqu’au coffre.'],
  's-paint': [color, 'Sur la piste de Zig', 'Dessine un chemin de peinture en pilotant ton robot.'],
  's-spin': [spin, 'La caisse tournante', 'Fais tourner une caisse pendant que Zig se déplace autour.'],
  's-animation': [animation, 'Les ailes du moulin', 'Utilise les touches du clavier pour commander une animation 3D.'],
  's-run': [runner, 'Trois voies pour Zig', 'Change de file, saute et glisse sans arrêter ta course.'],
  blank: [tiles, 'Le parcours de Pilote', 'Franchis la caisse et collecte les pièces en chemin.'],
  island: [island, 'L’île aux cristaux', 'Déclenche la victoire quand le dernier cristal disparaît.'],
  race: [race, 'Circuit des cascades', 'Chronomètre deux tours en passant sous les cinq portiques.'],
  run: [run, 'Nova sur les toits', 'Fais défiler la piste et esquive les obstacles pour garder tes vies.'],
  paint: [paint, 'Défi couleur', 'Affronte deux robots pour peindre la plus grande surface en 45 secondes.'],
  adventure: [adventure, 'Aventure 3D', 'Suis Nova avec la caméra et ramasse les pièces du parcours.'],
  mill: [mill, 'Le pont du moulin', 'Anime le moulin et traverse le pont pour récupérer les cristaux.'],
};
// Include the action a learner wants to program even if the title names a character.
const topics = {
  's-player': 'caméra déplacement troisième personne',
  's-kart': 'course voiture dérapage frein',
  's-run': 'runner glissade obstacles',
  's-drive': 'robot',
  's-paint': 'couleur pinceau',
  's-spin': 'rotation robot',
  's-animation': 'modèle',
  blank: 'saut',
  island: 'score personnage',
  adventure: 'personnage déplacement',
  run: 'course runner sauter glisser',
  paint: 'peinture territoire',
  race: 'course voiture caméra',
  mill: 'animation modèle',
};
const keywords = new Map(
  Object.entries(entries).map(([id, [, name, goal]]) => [
    id,
    searchTerms([name, goal, courses[id].title, courses[id].goal, courses[id].topics, topics[id]].join(' ')),
  ]),
);

export function projectName(id) {
  return entries[id][1];
}

export function cover(id) {
  return entries[id][0];
}

export function createLibrary({ begin, empty, example, resume }) {
  let project,
    free = false,
    filter = 'all';
  const catalogue = $('catalogue');
  const launch = $('launch');
  const search = $('course-search');
  const results = $('course-results');
  function filterCourses() {
    const words = searchTerms(search.value);
    let count = 0;
    for (const card of catalogue.children) {
      const terms = keywords.get(card.dataset.course);
      card.hidden = !words.every((word) => terms.some((term) => term.startsWith(word)));
      if (!card.hidden) count++;
    }
    const label = free ? (count === 1 ? 'exemple' : 'exemples') : (count === 1 ? 'tutoriel' : 'tutoriels');
    results.textContent = count
      ? count + ' ' + label
      : free ? 'Aucun exemple ne correspond à ta recherche.' : 'Aucun tutoriel ne correspond à ta recherche.';
    results.classList.toggle('sr-only', !!count);
    $('reset-courses').hidden = !!count;
  }
  search.oninput = filterCourses;
  search.onkeydown = (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    catalogue.querySelector('button:not([hidden])')?.focus();
  };
  $('reset-courses').onclick = () => {
    search.value = '';
    if (!free) $('filters').querySelector('[data-filter="all"]').click();
    else filterCourses();
    search.focus();
  };
  function render() {
    const saved = project?.tutorial;
    const total = saved && lessonCount(project);
    const continuing = project && !free;
    $('learn').setAttribute('aria-pressed', !free);
    $('create').setAttribute('aria-pressed', free);
    $('filters').hidden = free;
    const prompt = free ? 'Chercher un exemple' : 'Chercher un tutoriel';
    search.setAttribute('aria-label', prompt);
    search.placeholder = prompt + '…';
    const artwork = $('lesson-library').querySelector('.horizon');
    const useCover = saved && !saved.kind && !free && saved.id !== 's-player';
    artwork.classList.toggle('course-art', !!useCover);
    artwork.style.backgroundImage = useCover ? 'url("' + cover(saved.id) + '")' : '';
    $('collection').textContent = free ? 'Pars d’un jeu existant' : 'Choisis ton tutoriel';
    $('kicker').textContent = free ? 'Création libre' : continuing ? 'Ton dernier projet' : 'Pour commencer';
    $('feature').textContent = free ? 'Crée ton propre jeu' : project?.title || entries['s-player'][1];
    $('promise').textContent = free
      ? 'Construis ton terrain, ajoute des modèles 3D et programme leurs actions avec les blocs Scratch.'
      : saved
        ? (saved.index >= total ? 'Tutoriel terminé' : 'Étape ' + (saved.index + 1) + ' sur ' + total) +
          ' · Retrouve ta scène et tes blocs.'
        : project
          ? 'Retrouve ta scène et tes blocs là où tu les as laissés.'
          : 'Assemble tes premiers blocs Scratch pour guider Nova jusqu’au coffre et sauter par-dessus la caisse.';
    launch.querySelector('span').textContent = free ? 'Créer un projet vide' : continuing ? 'Reprendre' : 'Commencer';
    launch.onclick = free ? empty : continuing ? resume : () => begin('s-player');
    $('restart').hidden = free || !saved || !!saved.kind;
    $('restart').onclick = () => begin(saved.id);
    catalogue.replaceChildren();
    for (const [id, [src, name, goal]] of Object.entries(entries)) {
      const basic = id.startsWith('s-') || id === 'blank';
      if (free && basic) continue;
      if (!free && filter === 'new' && !Object.hasOwn(additions, id)) continue;
      if (!free && filter === 'basic' && !basic) continue;
      if (!free && filter === 'game' && basic) continue;
      const button = document.createElement('button');
      button.className = 'course';
      button.dataset.course = id;
      button.id = (free ? 'example-' : 'lesson-') + id;
      const image = document.createElement('img');
      image.src = src;
      image.alt = '';
      const label = document.createElement('b');
      label.textContent = name;
      const description = document.createElement('span');
      description.textContent = goal;
      const footer = document.createElement('div');
      footer.innerHTML = free
        ? icon('code', 17) + 'Ouvrir dans l’éditeur'
        : icon('steps', 17) + lessonCount(guidedProject(id)) + ' étapes';
      if (!free && genres[id]) footer.append(' · ' + genres[id]);
      footer.insertAdjacentHTML('beforeend', icon('arrow', 19));
      button.append(image, label, description, footer);
      if (!free && saved?.id === id) {
        const marker = document.createElement('em');
        marker.textContent = saved.index >= total ? 'Terminé' : 'En cours';
        button.append(marker);
      }
      button.onclick = !free && saved?.id === id ? resume : () => (free ? example(id) : begin(id));
      catalogue.append(button);
    }
    filterCourses();
  }
  $('create').onclick = () => {
    if (!free) search.value = '';
    free = true;
    render();
  };
  $('learn').onclick = () => {
    if (free) search.value = '';
    free = false;
    render();
  };
  for (const button of $('filters').children)
    button.onclick = () => {
      filter = button.dataset.filter;
      for (const option of $('filters').children) option.setAttribute('aria-pressed', option === button);
      render();
    };
  return {
    show(current) {
      project = current;
      search.value = '';
      free = false;
      render();
      document.body.classList.add('landing');
      $('lesson-library').scrollTop = 0;
      $('lesson-library').focus({ preventScroll: true });
    },
  };
}
