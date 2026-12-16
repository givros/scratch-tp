import { courses, lessonSteps, lessonCount, construction, missingConstruction, startLessons } from './lessons/courses.js';
import { checkStep } from './lessons/check.js';
import { walkBlocks } from './player.js';
import island from './assets/island.jpg';
import mill from './assets/mill.jpg';
import adventure from './assets/adventure.jpg';
import paint from './assets/paint-preview.jpg';
import run from './assets/run-preview.jpg';
import race from './assets/race-preview.jpg';

const $ = (id) => document.getElementById(id);
const covers = { island, mill, adventure, race, run, paint };

function blockTypes(stacks) {
  const types = new Set();
  for (const stack of stacks) for (const block of walkBlocks(stack)) types.add(block.type);
  return types;
}

function instruction(text) {
  const row = document.createElement('li');
  for (const part of text.split(/(«[^»]+»)/g)) {
    if (!part.startsWith('«')) row.append(part);
    else {
      const phrase = document.createElement('strong');
      phrase.textContent = part;
      row.append(phrase);
    }
  }
  return row;
}

export function createTutorial({
  choose,
  begin,
  mapOpen,
  openMap,
  asset,
  refreshCode,
  select,
  stop,
  play,
  store,
  thumb,
  showBlocks,
  closeSearch,
  preview,
  copy,
  closeMap,
  notify,
}) {
  const dock = $('lesson'),
    library = $('lesson-library'),
    index = $('lesson-index');
  const next = $('lesson-next'),
    status = $('lesson-status'),
    target = $('lesson-target');
  let project,
    progress,
    steps = [],
    setup = [],
    total = 0,
    step,
    ready = false,
    playing = false,
    attempted = false,
    failedEarlier = -1;

  function object(id = step?.actor) {
    return project?.objects.find((o) => (id === '@robot' ? o.kind === 'robot' : o.id === id));
  }

  function showLibrary() {
    stop();
    $('lesson-resume').hidden = !progress;
    if (progress) $('lesson-resume').textContent = 'Reprendre · ' + courses[progress.id].title;
    library.showModal();
  }
  function launch(id) {
    library.close();
    begin(id);
  }
  for (const [id, src] of Object.entries(covers)) {
    const course = courses[id],
      button = document.createElement('button');
    button.id = 'lesson-' + id;
    const image = document.createElement('img'),
      title = document.createElement('b'),
      goal = document.createElement('span'),
      tag = document.createElement('em');
    image.src = src;
    image.alt = '';
    title.textContent = course.title;
    goal.textContent = course.goal;
    tag.textContent = course.level + '  ·  ' + lessonCount(startLessons(id)) + ' étapes';
    button.append(image, title, goal, tag);
    button.onclick = () => launch(id);
    $('lesson-courses').append(button);
  }
  $('lesson-blank').onclick = () => launch('blank');
  $('lesson-blank').querySelector('b').textContent += ' · ' + lessonCount(startLessons('blank')) + ' étapes';
  const workshopGoals = {
    's-player': 'Suivre un sentier avec une caméra à la troisième personne et sauter sur une caisse.',
    's-kart': 'Créer une piste d’essai, piloter le kart et afficher la charge du turbo.',
    's-run': 'Tracer trois voies et programmer les changements de file, le saut et la glissade.',
    's-paint': 'Aménager une arène, viser à la souris puis peindre en courant.',
    's-drive': 'Construire un slalom et guider un robot entre les obstacles.',
    's-spin': 'Créer une exposition où un visiteur peut se déplacer autour d’un objet en rotation.',
    's-animation': 'Bâtir une terrasse et commander la lecture des animations du moulin.',
  };
  for (const [id, goal] of Object.entries(workshopGoals)) {
    const button = document.createElement('button');
    button.id = 'lesson-' + id;
    const title = document.createElement('b'),
      body = document.createElement('span'),
      count = document.createElement('em');
    title.textContent = courses[id].title;
    body.textContent = goal;
    count.textContent = lessonCount(startLessons(id)) + ' étapes';
    button.append(title, body, count);
    button.onclick = () => launch(id);
    $('lesson-studios').append(button);
  }
  function showWorkshops(value) {
    $('lesson-courses').hidden = $('lesson-blank').hidden = value;
    $('lesson-studios').hidden = !value;
    $('games-tab').setAttribute('aria-pressed', String(!value));
    $('studios-tab').setAttribute('aria-pressed', String(value));
  }
  $('games-tab').onclick = () => showWorkshops(false);
  $('studios-tab').onclick = () => showWorkshops(true);
  $('tutorials').onclick = () => (progress?.minimized ? minimize(false) : showLibrary());
  $('lesson-resume').onclick = () => {
    library.close();
    minimize(false);
  };
  $('lesson-catalog').onclick = showLibrary;
  $('lesson-hide').onclick = () => minimize(true);

  function visibility() {
    dock.hidden = !progress || !!progress.minimized;
    document.body.classList.toggle('guided', !dock.hidden);
    $('tutorials').querySelector('span').textContent = progress?.minimized ? 'Reprendre' : 'Tutoriels';
    $('tutorials').setAttribute('aria-pressed', String(!dock.hidden));
  }
  function minimize(value) {
    if (!progress) return;
    progress.minimized = value;
    visibility();
    if (value) closeSearch();
    else update();
    store();
  }
  function leave() {
    if ($('code').classList.contains('expanded')) $('expand-code').click();
    delete project.tutorial;
    attach(project);
    if (!mapOpen()) refreshCode();
    store();
  }
  $('lesson-leave').onclick = () =>
    choose(
      'Quitter le tutoriel ?',
      'La scène et tes blocs resteront dans le projet. Le suivi des étapes sera retiré.',
      'Quitter',
      leave,
    );

  function attach(data) {
    project = data;
    progress = project.tutorial;
    closeSearch();
    playing = false;
    step = null;
    steps = [];
    setup = [];
    $('lesson-pins').hidden = true;
    document.body.classList.remove('constructing');
    $('empty-details').textContent = 'Ajoute un objet à la scène pour modifier ses propriétés.';
    pinButton.setAttribute('aria-pressed', 'true');
    if (progress) {
      try {
        setup = construction(data);
        steps = lessonSteps(progress.id, data, setup);
        total = steps.length > setup.length ? steps.length : lessonCount(data, setup, asset(progress.assetId));
        if (setup.length && progress.index >= setup.length && steps.length === setup.length) {
          progress.index = Math.max(0, missingConstruction(setup, project));
        }
      } catch {
        // A saved file may have lost a required model. Keep the editable project.
      }
      if (!steps.length) {
        delete project.tutorial;
        progress = null;
        notify('Le tutoriel est indisponible pour cette scène. Tu peux toujours modifier ton projet.');
      }
    }
    visibility();
    if (!progress) return;
    progress.completed = Math.min(progress.completed, total);
    progress.index = Math.min(progress.index, progress.completed);
    $('lesson-catalog').querySelector('span').textContent = courses[progress.id].title;
    render();
  }

  function render() {
    step = steps[progress.index];
    const constructing = progress.index < setup.length;
    if (constructing && $('code').classList.contains('expanded')) $('expand-code').click();
    document.body.classList.toggle('constructing', constructing);
    $('lesson-phases').hidden = !setup.length;
    const current = step?.phase ?? 'Scratch';
    for (const phase of $('lesson-phases').children) phase.classList.toggle('current', phase.textContent === current);
    const marks = step?.marks ?? [];
    updatePinButton();
    $('lesson-pins').replaceChildren(
      ...marks.map(([x, z], i) => {
        const el = document.createElement('span');
        el.textContent = i + 1;
        el.title = 'X ' + x + ' · Z ' + z;
        return el;
      }),
    );
    $('empty-details').textContent = constructing
      ? 'Dans Carte, utilise Terrain pour modeler le sol et Objets pour placer les modèles. Leurs propriétés apparaîtront ici.'
      : 'Ajoute un objet à la scène pour modifier ses propriétés.';
    attempted = false;
    failedEarlier = -1;
    $('lesson-scroll').scrollTop = 0;
    $('lesson-back').disabled = progress.index === 0;
    index.replaceChildren(
      ...steps.map(({ title }, i) => {
        const option = new Option((i < progress.completed ? '✓ ' : '') + (i + 1) + ' / ' + total + '  ·  ' + title, i);
        option.disabled = i > progress.completed;
        return option;
      }),
    );
    if (steps.length < total) {
      const remaining = new Option('Scratch · ' + (total - steps.length) + ' étapes après la construction');
      remaining.disabled = true;
      index.add(remaining);
    } else if (progress.completed === total) index.add(new Option('Tutoriel terminé', total));
    index.value = String(progress.index);
    $('lesson-progress').style.setProperty('--done', (100 * progress.completed) / total + '%');
    $('lesson-title').textContent = step?.title ?? 'À toi de jouer !';
    $('lesson-why').textContent =
      step?.why ?? 'Tu as terminé les ' + total + ' étapes. Enregistre ton projet pour garder ta version du jeu.';
    const instructions = (step?.actions ?? []).map(instruction);
    if (setup.length && progress.index === setup.length && step?.stacks.length) {
      instructions.unshift(
        instruction(
          'Clique sur « Blocs utiles ». Attrape un bloc par son bord gauche et glisse-le sur la grille. Pour ajouter le suivant, vise l’encoche et relâche quand tu vois le raccord.',
        ),
      );
    }
    $('lesson-list').replaceChildren(...instructions);
    $('lesson-test').querySelector('h3 span').textContent = step
      ? step.editOnly
        ? 'À vérifier'
        : 'À tester'
      : 'Défi libre';
    $('lesson-test').querySelector('p').textContent = step?.test ?? courses[progress.id].challenge;
    $('lesson-hint').hidden = !step;
    $('lesson-hint').open = false;
    $('lesson-hint').querySelector('p').textContent = step?.hint ?? '';
    $('lesson-view').hidden = !step?.stacks.length;
    $('lesson-copy').hidden = !step?.copyFrom;
    if (step?.copyFrom)
      $('lesson-copy').querySelector('span').textContent = 'Copier les piles de ' + object(step.copyFrom)?.name;
    $('lesson-blocks').hidden = !step?.stacks.length;
    $('lesson-actions').hidden = !step?.actor;
    update();
  }

  const pins = $('lesson-pins');
  const pinButton = $('lesson-marks');
  let wasOpen;
  function updatePinButton() {
    wasOpen = mapOpen();
    const hasMarks = !!step?.marks?.length;
    const resume = step?.phase === 'Terrain' && progress.index > 0;
    pinButton.hidden = !hasMarks && (wasOpen || !resume);
    pinButton.querySelector('span').textContent = !wasOpen
      ? 'Ouvrir la carte'
      : pinButton.getAttribute('aria-pressed') === 'true'
        ? 'Masquer les repères'
        : 'Afficher les repères';
  }
  pinButton.onclick = () => {
    if (!mapOpen()) {
      openMap(step.phase);
      pinButton.setAttribute('aria-pressed', 'true');
    } else pinButton.setAttribute('aria-pressed', String(pinButton.getAttribute('aria-pressed') !== 'true'));
    updatePinButton();
  };
  // Project the same terrain samples used by the brush. The markers never intercept a stroke.
  function showPins(scene) {
    if (wasOpen !== mapOpen()) updatePinButton();
    const hide =
      !scene || !step?.marks?.length || !wasOpen || dock.hidden || pinButton.getAttribute('aria-pressed') !== 'true';
    if (pins.hidden !== hide) pins.hidden = hide;
    if (hide) return;
    for (const [i, [x, z]] of step.marks.entries()) {
      const point = scene.projectCell(x, z);
      const el = pins.children[i];
      if (el.hidden !== !point) el.hidden = !point;
      if (point) {
        const transform = 'translate(' + point[0] + 'px,' + point[1] + 'px)';
        if (el.style.transform !== transform) el.style.transform = transform;
      }
    }
  }

  function selectTarget() {
    const actor = object();
    if (!actor) return;
    closeMap();
    select(actor.id);
  }
  target.onclick = selectTarget;
  $('lesson-blocks').onclick = () => {
    stop();
    selectTarget();
    showBlocks(blockTypes(step.stacks));
  };
  $('lesson-copy').onclick = () => {
    stop();
    selectTarget();
    const from = object(step.copyFrom),
      to = object();
    if (from && to && !to.script.blocks?.blocks?.length) copy(from, to);
  };
  $('lesson-hint').ontoggle = () => {
    if ($('lesson-hint').open) $('lesson-hint').scrollIntoView({ block: 'nearest' });
  };
  $('lesson-view').onclick = () => {
    stop();
    selectTarget();
    const dialog = $('lesson-preview');
    dialog.showModal();
    const dispose = preview($('lesson-workspace'), step.stacks);
    dialog.onclose = dispose;
    $('lesson-diagram').scrollTo(0, 0);
  };
  function go(i) {
    stop();
    closeSearch();
    const openingCode = setup.length && i >= setup.length && progress.index < setup.length;
    if (openingCode) {
      closeMap();
      steps = lessonSteps(progress.id, project, setup);
      if (steps.length === setup.length) {
        const missing = missingConstruction(setup, project);
        const first = missing < 0 ? setup.length - 1 : missing;
        progress.index = first;
        render();
        attempted = true;
        update();
        notify('Vérifie cette étape avant de programmer.');
        store();
        return;
      }
      total = steps.length;
    }
    progress.index = Math.min(i, total);
    render();
    if (step?.actor) selectTarget();
    if (openingCode) refreshCode();
    store();
  }
  index.onchange = () => go(Number(index.value));
  $('lesson-back').onclick = () => go(progress.index - 1);

  function feedback(label, message, state = '') {
    if (next.textContent !== label) next.textContent = label;
    if (status.textContent !== message) status.textContent = message;
    status.hidden = !message;
    status.dataset.state = state;
  }
  function update() {
    if (!progress) return;
    if (!step) return feedback('Continuer en création libre', '');
    const actor = object();
    if (actor) {
      const img = target.querySelector('img');
      if (img.src !== thumb(actor)) img.src = thumb(actor);
      target.querySelector('span').textContent = actor.name;
      target.setAttribute('aria-pressed', String(actor.id === project.selected));
      $('lesson-copy').disabled = !!actor.script.blocks?.blocks?.length;
    }
    target.disabled = $('lesson-blocks').disabled = $('lesson-view').disabled = !actor;
    if (failedEarlier >= 0) return;
    const result = checkStep(step, project);
    ready = result.ok;
    if (!ready) {
      const different = actor && actor.id !== project.selected && step.stacks.length;
      const message = different
        ? 'Clique sur « ' + actor.name + ' » ci-dessus pour retrouver ses blocs.'
        : attempted
          ? result.message
          : '';
      return feedback('Vérifier', message, attempted ? 'error' : '');
    }
    if (attempted || progress.completed > progress.index) {
      // A detached earlier stack can prevent the current playtest from ever succeeding.
      failedEarlier = steps.findIndex((s, i) => i < progress.index && s.stacks.length && !checkStep(s, project).ok);
      if (failedEarlier >= 0) {
        ready = false;
        const earlier = steps[failedEarlier];
        return feedback(
          'Revoir l’étape ' + (failedEarlier + 1),
          'Vérifie « ' + earlier.title + ' ». ' + checkStep(earlier, project).message,
          'error',
        );
      }
    }
    if (step.editOnly || progress.completed > progress.index) {
      return feedback(
        progress.index + 1 === setup.length
          ? 'Passer à Scratch'
          : progress.index + 1 === total
            ? 'Terminer'
            : 'Étape suivante',
        step.editOnly ? 'Construction vérifiée.' : 'Étape validée.',
        'ok',
      );
    }
    if (playing) return feedback('Rejouer', step.waiting ?? '');
    feedback(
      'Jouer et tester',
      step.stacks.length ? 'Blocs en place. Essaie ton programme.' : 'La scène est prête pour ton essai.',
    );
  }

  next.onclick = () => {
    if (!step) return leave();
    if (failedEarlier >= 0) return go(failedEarlier);
    attempted = true;
    update();
    if (!ready) return;
    if (!step.editOnly && progress.completed <= progress.index) {
      stop();
      play();
      return;
    }
    progress.completed = Math.max(progress.completed, progress.index + 1);
    go(progress.index + 1);
  };

  function tick(game) {
    if (!step || !playing || !ready || step.editOnly || progress.index < progress.completed || !game.elapsed) return;
    const id = object()?.id;
    const live = game.objects.find((o) => o.id === id);
    if (step.observe && (!live || !step.observe(game, live, project))) {
      if (game.outcome)
        feedback('Rejouer', step.waiting ?? 'La partie est finie. Rejoue pour faire l’essai de cette étape.');
      return;
    }
    progress.completed = progress.index + 1;
    if (index.options[progress.completed]) index.options[progress.completed].disabled = false;
    $('lesson-progress').style.setProperty('--done', (100 * progress.completed) / total + '%');
    update();
    store();
  }
  function changed() {
    if (!step) return;
    failedEarlier = -1;
    update();
  }
  function gameState(running) {
    playing = running;
    if (running) {
      attempted = true;
      if (step && ready && progress.completed <= progress.index && !dock.hidden)
        $('lesson-test').scrollIntoView({ block: 'nearest' });
    }
    if (step) update();
  }
  function needs(id) {
    if (progress?.index < setup.length) return false;
    return (
      steps.some((s) => s.actor === id || s.copyFrom === id) || (progress?.id === 'race' && object(id)?.kind === 'gate')
    );
  }
  return { attach, showPins, showLibrary, changed, gameState, tick, needs, leave };
}
