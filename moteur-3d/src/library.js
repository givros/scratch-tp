import './shelf.css';
import { progressText } from './shelf.js';
import { achievements, pathway, levels } from './learning-path.js';
import welcome from './assets/welcome.webp';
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
    searchTerms(
      [
        name,
        goal,
        courses[id].title,
        courses[id].goal,
        courses[id].topics,
        topics[id],
        genres[id],
        pathway.find((item) => item.id === id)?.skill,
      ].join(' '),
    ),
  ]),
);

export function projectName(id) {
  return entries[id][1];
}

export function cover(id) {
  return entries[id][0];
}

export function createLibrary({ begin, empty, example, resume, shelf, openSaved, removeSaved }) {
  let projects = false;
  const progress = $('progress-sheet');
  progress.querySelector('button').onclick = () => progress.close();
  const recentByCourse = new Map();
  function courseProject(id) {
    return recentByCourse.get(id);
  }
  function launchCourse(id) {
    const record = courseProject(id);
    if (!record) return begin(id);
    if (record.id === shelf.current()?.id) return resume();
    openSaved(record);
  }
  $('progress-book').onclick = () => {
    const earned = achievements(shelf.list());
    const total = [...earned.values()].reduce((sum, p) => sum + p.challenges, 0);
    progress.querySelector('p').textContent =
      'Tu as terminé ' +
      earned.size +
      (earned.size <= 1 ? ' tutoriel' : ' tutoriels') +
      ' sur ' +
      pathway.length +
      ' et réussi ' +
      total +
      (total <= 1 ? ' défi' : ' défis') +
      ' sur ' +
      pathway.length * 3 +
      '. Clique sur une ligne pour ouvrir le tutoriel correspondant.';
    const list = $('skills');
    list.replaceChildren();
    for (const [level, skills] of levels) {
      const header = document.createElement('h3');
      header.textContent = level;
      list.append(header);
      for (const [id, skill] of Object.entries(skills)) {
        const button = document.createElement('button');
        const record = courseProject(id);
        const done = earned.get(id);
        const label = document.createElement('span');
        label.textContent = skill;
        const title = document.createElement('small');
        title.textContent = projectName(id);
        const state = document.createElement('strong');
        state.textContent = done ? 'Validé · ' + done.challenges + '/3 défis' : record ? 'En cours' : 'À découvrir';
        if (done) button.className = 'mastered';
        button.innerHTML = icon(done ? 'check' : 'right', 18);
        button.append(label, title, state);
        button.onclick = () => {
          progress.close();
          launchCourse(id);
        };
        list.append(button);
      }
    }
    progress.showModal();
    progress.scrollTop = 0;
  };
  $('first-project').onclick = () => $('create').click();
  function projectCard(record) {
    const cell = document.createElement('article');
    cell.className = 'saved-project';
    cell.dataset.terms = searchTerms(record.title).join(' ');
    const open = document.createElement('button');
    const picture = document.createElement('img');
    picture.src = record.preview || (record.progress ? cover(record.progress.id) : welcome);
    picture.alt = '';
    const name = document.createElement('b');
    name.textContent = record.title;
    const status = document.createElement('span');
    status.textContent = progressText(record.progress);
    open.append(picture, name, status);
    open.onclick = () => openSaved(record);
    const tools = document.createElement('footer');
    const date = document.createElement('time');
    date.textContent = new Date(record.updated).toLocaleString('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    tools.append(date);
    for (const [symbol, label, action] of [
      ['copy', 'Dupliquer', () => openSaved(record, true)],
      ['trash', 'Supprimer', () => removeSaved(record)],
    ]) {
      const button = document.createElement('button');
      button.title = label;
      button.className = 'square ' + symbol;
      button.setAttribute('aria-label', label + ' « ' + record.title + ' »');
      button.innerHTML = icon(symbol, 17);
      button.onclick = action;
      tools.append(button);
    }
    cell.append(open, tools);
    return cell;
  }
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
    for (const card of catalogue.querySelectorAll('.course, .saved-project')) {
      const terms = projects ? searchTerms(card.dataset.terms) : keywords.get(card.dataset.course);
      card.hidden = !words.every((word) => terms.some((term) => term.startsWith(word)));
      if (!card.hidden) count++;
    }
    for (const heading of catalogue.querySelectorAll('h3')) {
      heading.hidden = !catalogue.querySelector('.course[data-level="' + heading.dataset.level + '"]:not([hidden])');
    }
    const label = projects
      ? count === 1
        ? 'projet'
        : 'projets'
      : free
        ? count === 1
          ? 'exemple'
          : 'exemples'
        : count === 1
          ? 'tutoriel'
          : 'tutoriels';
    results.textContent = count
      ? count + ' ' + label
      : projects
        ? catalogue.children.length
          ? 'Aucun projet ne correspond à ta recherche.'
          : 'Tu n’as pas encore de projet dans ce navigateur. Commence un tutoriel ou crée ton premier jeu.'
        : free
          ? 'Aucun exemple ne correspond à ta recherche.'
          : 'Aucun tutoriel ne correspond à ta recherche.';
    results.classList.toggle('sr-only', !!count);
    $('first-project').hidden = !projects || !!catalogue.children.length;
    $('reset-courses').hidden = !!count || !catalogue.children.length;
  }
  search.oninput = filterCourses;
  search.onkeydown = (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    catalogue.querySelector('.course:not([hidden]), .saved-project:not([hidden]) > button')?.focus();
  };
  $('reset-courses').onclick = () => {
    search.value = '';
    if (!free && !projects) $('filters').querySelector('[data-filter="all"]').click();
    else filterCourses();
    search.focus();
  };
  function render() {
    const saved = project?.tutorial;
    const total = saved && lessonCount(project);
    const continuing = project && !free;
    const records = shelf.list();
    recentByCourse.clear();
    for (const record of records) {
      const p = record.progress;
      if (p && !p.custom && !recentByCourse.has(p.id)) recentByCourse.set(p.id, record);
    }
    const earned = achievements(records);
    $('learn').setAttribute('aria-pressed', !free && !projects);
    $('projects').setAttribute('aria-pressed', projects);
    $('project-info').hidden = !projects;
    $('progress-book').hidden = free || projects;
    $('progress-book').querySelector('span').textContent = earned.size + ' / ' + pathway.length;
    $('progress-book').title = 'Ma progression';
    $('progress-book').setAttribute(
      'aria-label',
      'Ma progression, tutoriels terminés ' + earned.size + ' / ' + pathway.length,
    );
    $('lesson-library').querySelector('.welcome').hidden = projects;
    $('create').setAttribute('aria-pressed', free);
    $('filters').hidden = free || projects;
    const prompt = projects ? 'Chercher un projet' : free ? 'Chercher un exemple' : 'Chercher un tutoriel';
    search.setAttribute('aria-label', prompt);
    search.placeholder = prompt + '…';
    const artwork = $('lesson-library').querySelector('.horizon');
    const useCover = saved && !saved.kind && !free && saved.id !== 's-player';
    artwork.classList.toggle('course-art', !!useCover);
    artwork.style.backgroundImage = useCover ? 'url("' + cover(saved.id) + '")' : '';
    $('collection').textContent = projects ? 'Mes projets' : free ? 'Pars d’un jeu existant' : 'Mon parcours';
    if (projects) {
      catalogue.replaceChildren(...records.map(projectCard));
      filterCourses();
      return;
    }
    $('kicker').textContent = free ? 'Création libre' : continuing ? 'Ton dernier projet' : 'Pour commencer';
    $('feature').textContent = free ? 'Crée ton propre jeu' : project?.title || entries['s-player'][1];
    $('promise').textContent = free
      ? 'Construis ton terrain, ajoute des modèles 3D et programme leurs actions avec les blocs Scratch.'
      : saved
        ? (saved.index >= total ? 'Tutoriel terminé' : 'Étape ' + (saved.index + 1) + ' sur ' + total) +
          ' · Retrouve ta scène et tes blocs.'
        : project
          ? 'Retrouve ta scène et tes blocs là où tu les as laissés.'
          : 'Assemble tes premiers blocs Scratch pour faire sauter Nova par-dessus la caisse et l’aider à rejoindre le coffre.';
    launch.querySelector('span').textContent = free ? 'Créer un projet vide' : continuing ? 'Reprendre' : 'Commencer';
    if (continuing && saved?.guided && saved.index >= total) {
      const completed = saved.challenges ?? 0;
      $('promise').textContent =
        completed === 3
          ? 'Tu as terminé le tutoriel et réussi les trois défis. Tu peux maintenant personnaliser ton jeu.'
          : 'Les ' + total + ' étapes sont terminées. Essaie maintenant de modifier le jeu par toi-même.';
      if (completed < 3)
        launch.querySelector('span').textContent = saved.challenge ? 'Reprendre le défi' : 'Voir les défis';
    }
    launch.onclick = free ? empty : continuing ? resume : () => begin('s-player');
    $('restart').hidden = free || !saved || !!saved.kind;
    $('restart').onclick = () => begin(saved.id);
    catalogue.replaceChildren();
    let lastLevel;
    const cards = free || filter === 'new' ? Object.keys(entries) : pathway.map((item) => item.id);
    for (const id of cards) {
      const [src, name, goal] = entries[id];
      const { level, label: difficulty } = pathway.find((item) => item.id === id);
      const basic = id.startsWith('s-') || id === 'blank';
      if (free && basic) continue;
      if (!free && filter === 'new' && !Object.hasOwn(additions, id)) continue;
      if (!free && filter === 'basic' && !basic) continue;
      if (!free && filter === 'game' && basic) continue;
      if (!free && filter !== 'new' && level !== lastLevel) {
        const group = document.createElement('h3');
        group.dataset.level = level;
        group.textContent = 'Niveau ' + level + ' · ' + difficulty;
        catalogue.append(group);
        lastLevel = level;
      }
      const button = document.createElement('button');
      button.dataset.level = level;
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
      const course = courseProject(id);
      if (!free && (course || earned.has(id))) {
        const marker = document.createElement('em');
        marker.textContent = progressText(course?.progress ?? earned.get(id));
        button.append(marker);
      }
      button.onclick = () => (free ? example(id) : launchCourse(id));
      catalogue.append(button);
    }
    filterCourses();
  }
  $('projects').onclick = () => {
    search.value = '';
    projects = true;
    free = false;
    render();
  };
  $('create').onclick = () => {
    projects = false;
    if (!free) search.value = '';
    free = true;
    render();
  };
  $('learn').onclick = () => {
    if (free || projects) search.value = '';
    projects = free = false;
    render();
  };
  for (const button of $('filters').children)
    button.onclick = () => {
      filter = button.dataset.filter;
      for (const option of $('filters').children) option.setAttribute('aria-pressed', option === button);
      render();
    };
  return {
    show(current, showProjects = false) {
      projects = showProjects;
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
