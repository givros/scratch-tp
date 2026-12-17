import { courses, lessonSteps, lessonCount, construction, missingConstruction } from './lessons/courses.js';
import { checkStep } from './lessons/check.js';
import { walkBlocks } from './player.js';
import { cover } from './library.js';
import { challengesFor } from './lessons/challenges.js';
import './challenges.css';

const $ = (id) => document.getElementById(id);

function blockTypes(stacks) {
  const types = new Set();
  for (const stack of stacks) for (const block of walkBlocks(stack)) types.add(block.type);
  return types;
}

// Keep French quotation marks with their words, including when the guide is enlarged.
const guideText = (text = '') => text.replaceAll('« ', '«\u00a0').replaceAll(' »', '\u00a0»');

function instruction(text) {
  const row = document.createElement('li');
  for (const part of text.split(/(«[^»]+»)/g)) {
    if (!part.startsWith('«')) row.append(part);
    else {
      const phrase = document.createElement('strong');
      phrase.textContent = guideText(part);
      row.append(phrase);
    }
  }
  return row;
}

export function createTutorial({
  choose,
  showLibrary,
  buildStep,
  codeMode,
  resetCamera,
  separateStacks,
  focus,
  portrait,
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
    index = $('lesson-index');
  const next = $('lesson-next'),
    status = $('lesson-status'),
    target = $('lesson-target');
  const instructions = $('lesson-scroll'),
    readMore = $('lesson-read');
  // Bonus tasks use the same reading area, controls and play loop as the guide.
  const challenges = document.createElement('div');
  challenges.id = 'challenges';
  challenges.hidden = true;
  $('lesson-options').after(challenges);
  const clue = document.createElement('div');
  clue.id = 'challenge-hint-text';
  const hintButton = document.createElement('button');
  hintButton.id = 'challenge-next-hint';
  hintButton.setAttribute('aria-controls', clue.id);
  $('lesson-hint').append(clue, hintButton);
  let tasks = [],
    challenge,
    attempt;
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

  $('tutorials').onclick = showLibrary;
  $('resume-guide').onclick = () => minimize(false);
  $('lesson-catalog').onclick = showLibrary;
  $('lesson-hide').onclick = () => minimize(true);

  function focusStep() {
    instructions.focus({ preventScroll: true });
  }

  function showProgress() {
    const bar = $('lesson-progress');
    bar.style.setProperty('--done', (100 * progress.completed) / total + '%');
    bar.setAttribute('aria-valuemax', total);
    bar.setAttribute('aria-valuenow', progress.completed);
    bar.setAttribute('aria-valuetext', progress.completed + ' sur ' + total);
  }

  // Keep the reading control outside the scrolling content. Recheck the
  // available space when a hint opens, feedback changes or text is enlarged.
  function readingControls() {
    const overflow = instructions.scrollHeight - instructions.clientHeight;
    const end = overflow - parseFloat(getComputedStyle(instructions).paddingBottom);
    const hidden = !progress?.guided || dock.hidden || end <= 2;
    if (hidden && document.activeElement === readMore) focusStep();
    if (readMore.hidden !== hidden) readMore.hidden = hidden;
    if (hidden) return;
    const atEnd = instructions.scrollTop >= end - 2;
    if (readMore.hasAttribute('title') && atEnd === readMore.classList.contains('at-end')) return;
    const label = atEnd ? 'Relire' : 'Lire la suite';
    readMore.classList.toggle('at-end', atEnd);
    readMore.title = atEnd ? 'Relire la consigne depuis le début' : 'Lire la suite de la consigne';
    readMore.setAttribute('aria-label', readMore.title);
    readMore.firstElementChild.textContent = label;
  }
  const readingSpace = new ResizeObserver(readingControls);
  readingSpace.observe(instructions);
  for (const section of instructions.children) readingSpace.observe(section);
  instructions.addEventListener('scroll', readingControls);
  readMore.onclick = () => {
    if (readMore.classList.contains('at-end')) instructions.scrollTop = 0;
    else instructions.scrollTop += Math.max(40, instructions.clientHeight - 36);
  };

  function visibility() {
    dock.hidden = !progress || !!progress.minimized;
    document.body.classList.toggle('guided', !dock.hidden);
    const guided = progress?.guided && !dock.hidden;
    document.body.classList.toggle('guided-fast', !!guided);
    $('resume-guide').hidden = !progress?.minimized;
    const parent = guided ? $('right') : document.body;
    if (dock.parentElement !== parent) parent.append(dock);
    $('scene-cover').hidden = !guided || !!project.map;
    const coverPanel = $('scene-cover');
    if (!coverPanel.hidden) {
      coverPanel.classList.toggle('custom-model', !!progress.kind);
      coverPanel.querySelector('img').src = progress.kind
        ? portrait(progress.kind, progress.assetId)
        : cover(progress.id);
      coverPanel.querySelector('span').textContent = progress.kind ? 'Ton modèle' : 'Aperçu du projet';
    }
  }
  function minimize(value) {
    if (!progress) return;
    codeMode();
    progress.minimized = value;
    visibility();
    if (value) {
      closeSearch();
      document.body.classList.remove('constructing');
      refreshCode();
      $('resume-guide').focus({ preventScroll: true });
    } else {
      attach(project);
      focusStep();
    }
    store();
  }
  function leave() {
    if ($('code').classList.contains('expanded')) $('expand-code').click();
    delete project.tutorial;
    attach(project);
    if (!mapOpen()) refreshCode();
    $('code-mode').focus({ preventScroll: true });
    store();
  }
  $('lesson-leave').onclick = () =>
    choose(
      'Quitter le tutoriel ?',
      'Tu garderas ta scène et tes blocs, mais tu perdras le suivi des étapes. Pour reprendre plus tard, annule et clique sur « Réduire ».',
      'Quitter',
      leave,
    );

  function attach(data) {
    project = data;
    progress = project.tutorial;
    challenge = attempt = null;
    tasks = [];
    closeSearch();
    playing = false;
    document.body.classList.remove('testing');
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
        // Older guided projects stored the view in the guide only.
        const view = setup[2]?.view;
        if (progress.guided && !data.initialView && view && view !== 'home' && data.objects.some((o) => o.player)) {
          data.initialView = view;
        }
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
        notify('Impossible de reprendre ce tutoriel. Tu peux continuer à modifier la scène et les blocs en création libre.');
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
    tasks = progress.guided && progress.index === total ? challengesFor(project) : [];
    const completed = progress.challenges ?? 0;
    challenge = progress.challenge <= completed + 1 ? tasks[progress.challenge - 1] : undefined;
    if (!challenge) delete progress.challenge;
    step = challenge ?? steps[progress.index];
    const constructing = progress.index < setup.length;
    if (constructing && $('code').classList.contains('expanded')) $('expand-code').click();
    document.body.classList.toggle('constructing', constructing && !dock.hidden);
    $('lesson-phases').hidden = !setup.length;
    $('lesson-phases').lastElementChild.textContent = progress.guided ? 'Code' : 'Scratch';
    const current = step?.phase ?? (progress.guided ? 'Code' : 'Scratch');
    for (const phase of $('lesson-phases').children) {
      const active = phase.textContent === current;
      phase.classList.toggle('current', active);
      if (active) phase.setAttribute('aria-current', 'step');
      else phase.removeAttribute('aria-current');
    }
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
      ? 'Dans « Carte », ouvre « Terrain » pour modifier le sol ou « Objets » pour placer un modèle. Sélectionne ensuite un objet pour voir ses réglages ici.'
      : 'Ajoute un objet à la scène pour modifier ses propriétés.';
    attempted = false;
    failedEarlier = -1;
    instructions.scrollTop = 0;
    $('lesson-back').disabled = progress.index === 0;
    index.replaceChildren(
      ...steps.map(({ title }, i) => {
        const option = new Option(i + 1 + ' / ' + total + '  ·  ' + title + (i < progress.completed ? '  ✓' : ''), i);
        option.disabled = i > progress.completed;
        return option;
      }),
    );
    if (steps.length < total) {
      const remaining = new Option('Scratch · ' + (total - steps.length) + ' étapes après la construction');
      remaining.disabled = true;
      index.add(remaining);
    } else if (progress.completed === total) {
      index.add(new Option(progress.guided ? 'Tutoriel terminé · Défis' : 'Tutoriel terminé', total));
    }
    index.value = String(progress.index);
    showProgress();
    dock.classList.toggle('trial', !!step && !step.focus?.length && !step.editOnly);
    $('lesson-title').textContent = step?.title ?? 'À toi de jouer !';
    $('lesson-why').textContent = guideText(
      step?.why ?? 'Tu as terminé les ' + total + ' étapes. Enregistre ton projet pour garder ta version du jeu.',
    );
    const done = step?.button && step.check(project);
    const actions = done
      ? [instruction('Cette partie de la scène est prête. Tu peux passer à la suite.')]
      : (step?.actions ?? []).map(instruction);
    if (!progress.guided && setup.length && progress.index === setup.length && step?.stacks.length) {
      actions.unshift(
        instruction(
          'Clique sur « Blocs utiles ». Saisis un bloc par son bord gauche et glisse-le sur la grille. Pour accrocher le suivant, vise l’encoche du premier et relâche quand les bords se rejoignent.',
        ),
      );
    }
    $('lesson-list').replaceChildren(...actions);
    $('lesson-test').hidden = !!step?.quiz;
    $('lesson-counter').textContent =
      progress.index < total ? 'Étape ' + (progress.index + 1) + ' sur ' + total : 'Terminé';
    $('lesson-counter').hidden = !progress.guided;
    options();
    $('lesson-test').querySelector('h3 span').textContent = step
      ? step.button
        ? progress.index === 0
          ? 'Sur ta future carte'
          : 'À repérer dans la scène'
        : step.editOnly
          ? 'À vérifier'
          : 'À tester'
      : 'Défi libre';
    $('lesson-test').querySelector('p').textContent = guideText(step?.test ?? courses[progress.id].challenge);
    $('lesson-hint').hidden = !step?.hint || !!step.button;
    $('lesson-hint').open = false;
    $('lesson-hint').querySelector('p').textContent = guideText(step?.hint ?? '');
    const overview = tasks.length > 0 && !challenge;
    challenges.hidden = !overview;
    if (overview) {
      $('lesson-title').textContent =
        completed === tasks.length ? 'Les trois défis sont réussis !' : 'À toi de jouer !';
      $('lesson-why').textContent =
        completed === tasks.length
          ? 'Clique sur un défi pour le relire ou sur « Création libre » pour continuer à modifier ton jeu.'
          : completed === 0
            ? 'Ton jeu est prêt. Clique sur « Essayer » pour relever le premier défi. Chaque réussite débloque le défi suivant.'
            : 'Clique sur « Essayer » pour commencer le défi ' + (completed + 1) + '. Tu peux aussi cliquer sur un défi réussi pour le relire.';
      $('lesson-test').hidden = true;
      challenges.replaceChildren(
        ...tasks.map((task, i) => {
          const button = document.createElement('button');
          const number = document.createElement('b');
          const label = document.createElement('span');
          number.textContent = i + 1;
          label.textContent = i < completed ? 'Réussi' : i === completed ? 'Essayer' : 'À suivre';
          button.disabled = i > completed;
          button.className = i < completed ? 'complete' : i === completed ? 'current' : '';
          button.append(number, task.title, label);
          button.onclick = () => go(total, i + 1);
          return button;
        }),
      );
    }
    clue.hidden = true;
    hintButton.hidden = !challenge;
    hintButton.textContent = 'Deuxième indice';
    if (challenge) {
      $('lesson-counter').textContent = 'Défi ' + progress.challenge + ' sur ' + tasks.length;
      $('lesson-why').textContent = guideText(challenge.goal);
      $('lesson-hint').hidden = false;
      $('lesson-hint').querySelector('p').textContent = guideText(challenge.hints[0]);
      clue.textContent = guideText(challenge.hints[1]);
    }
    $('lesson-view').hidden = !step?.stacks?.length;
    $('lesson-copy').hidden = !step?.copyFrom;
    if (step?.copyFrom)
      $('lesson-copy').querySelector('span').textContent = 'Copier les piles de ' + object(step.copyFrom)?.name;
    $('lesson-blocks').hidden = !step?.stacks?.length;
    $('lesson-actions').hidden =
      !step?.actor || (progress.guided && !challenge && !step.stacks.length && !step.copyFrom);
    update();
    if (progress.guided && !dock.hidden) {
      const currentStep = step;
      requestAnimationFrame(() => {
        if (dock.hidden || currentStep !== step || !progress?.guided) return;
        if (step?.actor) selectTarget();
        const types = challenge ? [] : (step?.focus ?? []);
        if (types.length) showBlocks(new Set(types));
        else if (!constructing) showBlocks(null);
        if (step?.actor && $('view').value !== view()) resetCamera();
        const subject = object();
        if (subject && !subject.player && ['s-animation', 's-spin', 'mill'].includes(progress.id)) focus(subject);
      });
    }
  }

  function view() {
    if (step?.view) return step.view;
    return setup[2]?.view ?? 'home';
  }

  let choice, answer;
  function options() {
    const area = $('lesson-options');
    area.replaceChildren();
    choice = step?.choices?.[0]?.value;
    answer = progress.index < progress.completed ? step?.quiz?.answer : undefined;
    const quiz = step?.quiz;
    area.hidden = !quiz && (!step?.choices || step.check(project));
    if (area.hidden) return;
    area.classList.toggle('quiz', !!quiz);
    area.setAttribute('aria-labelledby', quiz ? 'lesson-list' : 'lesson-title');
    for (const [i, option] of (quiz?.options ?? step.choices).entries()) {
      const button = document.createElement('button');
      button.textContent = quiz ? option : option.label;
      button.setAttribute('aria-pressed', quiz ? i === answer : i === 0);
      button.onclick = () => {
        if (quiz) answer = i;
        else choice = option.value;
        for (const item of area.children) item.setAttribute('aria-pressed', item === button);
        update();
        if (quiz) button.scrollIntoView({ block: 'nearest' });
      };
      area.append(button);
    }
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
  target.onclick = () => {
    selectTarget();
    if (target.hidden) focusStep();
  };
  $('lesson-blocks').onclick = () => {
    stop();
    selectTarget();
    showBlocks(step.focus?.length ? new Set(step.focus) : blockTypes(step.stacks));
  };
  $('lesson-copy').onclick = () => {
    stop();
    selectTarget();
    const from = object(step.copyFrom),
      to = object();
    if (from && to && !to.script.blocks?.blocks?.length) {
      copy(from, to);
      focusStep();
    }
  };
  hintButton.onclick = () => {
    if (!challenge) return;
    if (!clue.hidden) {
      stop();
      selectTarget();
      showBlocks(new Set(challenge.focus));
      return;
    }
    clue.hidden = false;
    hintButton.textContent = 'Voir les blocs utiles';
    clue.tabIndex = -1;
    clue.focus({ preventScroll: true });
    const area = instructions.getBoundingClientRect();
    const tip = clue.getBoundingClientRect();
    const button = hintButton.getBoundingClientRect();
    if (button.bottom - tip.top <= area.height) hintButton.scrollIntoView({ block: 'nearest' });
    else clue.scrollIntoView({ block: 'start' });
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
  function go(i, challengeNumber) {
    const usingSelector = document.activeElement === index;
    stop();
    if (!progress.guided || i < setup.length) closeSearch();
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
        focusStep();
        notify('Vérifie cette étape avant de programmer.');
        store();
        return;
      }
      total = steps.length;
    }
    progress.index = Math.min(i, total);
    progress.challenge = challengeNumber;
    render();
    if (step?.actor) selectTarget();
    if (openingCode) refreshCode();
    if (!usingSelector) focusStep();
    store();
  }
  index.onchange = () => go(Number(index.value));
  $('lesson-back').onclick = () => go(challenge ? total : progress.index - 1);

  function feedback(label, message, state = '') {
    if (next.textContent !== label) next.textContent = label;
    const detail = guideText(message);
    if (status.textContent !== detail) status.textContent = detail;
    status.dataset.state = state;
  }
  function update() {
    if (!progress) return;
    if (!step) return feedback(tasks.length ? 'Création libre' : 'Continuer en création libre', '');
    if (step.quiz) {
      ready = answer === step.quiz.answer;
      $('lesson-options').classList.toggle('incorrect', answer !== undefined && !ready);
      const message = ready
        ? 'Bonne réponse ! ' + step.quiz.explanation
        : answer !== undefined
          ? 'Essaie encore. ' + step.hint
          : attempted
            ? 'Choisis une réponse pour continuer.'
            : '';
      return feedback(ready ? 'Étape suivante' : 'Vérifier', message, ready ? 'ok' : message ? 'error' : '');
    }
    const actor = object();
    if (actor) {
      const img = target.querySelector('img');
      if (img.src !== thumb(actor)) img.src = thumb(actor);
      target.querySelector('span').textContent = actor.name;
      target.setAttribute('aria-pressed', String(actor.id === project.selected));
      $('lesson-copy').disabled = !!actor.script.blocks?.blocks?.length;
    }
    target.hidden = !!progress.guided && actor?.id === project.selected;
    target.disabled = $('lesson-blocks').disabled = $('lesson-view').disabled = !actor;
    if (challenge) {
      $('lesson-actions').hidden = target.hidden;
      ready = !!actor;
      if (progress.challenges >= progress.challenge)
        return feedback(progress.challenge === tasks.length ? 'Terminer' : 'Défi suivant', 'Défi réussi !', 'ok');
      return feedback(
        playing ? 'Rejouer' : 'Tester',
        attempted && !playing ? 'Le défi reste à réussir. Vérifie tes blocs ou consulte un indice, puis clique sur « Tester ».' : '',
      );
    }
    if (failedEarlier >= 0) return;
    const result = checkStep(step, project);
    ready = result.ok;
    if (!ready) {
      if (step.button) return feedback(step.button, '');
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
        step.editOnly ? (step.stacks.length ? 'Blocs bien assemblés.' : 'Scène prête.') : 'Étape validée.',
        'ok',
      );
    }
    if (playing) return feedback('Rejouer', progress.guided && step.waiting === step.test ? '' : (step.waiting ?? ''));
    feedback(
      progress.guided ? 'Tester' : 'Jouer et tester',
      step.stacks.length
        ? progress.guided
          ? 'Blocs en place. Clique sur « Tester » pour essayer ton programme.'
          : 'Blocs en place. Essaie ton programme.'
        : 'Essaie les commandes indiquées dans la consigne.',
    );
  }

  next.onclick = async () => {
    if (!step) return tasks.length ? minimize(true) : leave();
    if (challenge) {
      separateStacks();
      if (progress.challenges >= progress.challenge)
        return go(total, progress.challenge < tasks.length ? progress.challenge + 1 : undefined);
      stop();
      play();
      return;
    }
    if (failedEarlier >= 0) return go(failedEarlier);
    if (step.button && !step.check(project)) {
      next.disabled = true;
      try {
        await buildStep(progress.index, choice);
        progress.index++;
        progress.completed = Math.max(progress.completed, progress.index);
        attach(project);
        focusStep();
        store();
      } catch (error) {
        feedback(step.button, error.message, 'error');
        focusStep();
      } finally {
        next.disabled = false;
      }
      return;
    }
    attempted = true;
    update();
    if (!ready) return;
    if (progress.guided && step.stacks.length) separateStacks();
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
    if (challenge) {
      if (!attempt || progress.challenges >= progress.challenge) return;
      const actor = game.objects.find((o) => o.id === challenge.actor);
      if (actor && challenge.observe(game, actor, attempt)) {
        progress.challenges = progress.challenge;
        update();
        store();
      } else if (game.outcome) {
        feedback('Rejouer', 'La partie est terminée. Clique sur « Stop » pour modifier tes blocs ou sur « Rejouer » pour refaire un essai.');
      }
      return;
    }
    const id = object()?.id;
    const live = game.objects.find((o) => o.id === id);
    if (step.observe && (!live || !step.observe(game, live, project))) {
      if (game.outcome) {
        const retry = step.playTip ? 'Clique sur « Rejouer » pour réessayer.' : step.waiting;
        feedback('Rejouer', retry ?? 'La partie est finie. Rejoue pour faire l’essai de cette étape.');
      }
      return;
    }
    progress.completed = progress.index + 1;
    index.options[progress.index].text += '  ✓';
    if (index.options[progress.completed]) index.options[progress.completed].disabled = false;
    showProgress();
    update();
    store();
  }
  function changed() {
    if (!step) return;
    // The full script stays editable in a challenge. Give longer stacks room
    // immediately so the next connection remains visible before the test.
    if (challenge && !dock.hidden && !playing) {
      attempted = false;
      separateStacks();
    }
    failedEarlier = -1;
    update();
  }
  function gameState(running) {
    playing = running;
    attempt = running && challenge ? {} : null;
    if (attempt) $('lesson-hint').open = false;
    document.body.classList.toggle('testing', !!(running && step && ready && !step.editOnly && !dock.hidden));
    // Keep the controls in sight while the game is running, including on a replay.
    if (step?.playTip) $('lesson-test').querySelector('p').textContent = guideText(running ? step.playTip : step.test);
    if (running) {
      attempted = true;
      if (step && ready && !step.editOnly && !dock.hidden) {
        if (progress.guided) instructions.scrollTop = 0;
        else if (progress.completed <= progress.index) $('lesson-test').scrollIntoView({ block: 'nearest' });
      }
    }
    if (step) update();
  }
  function needs(id) {
    if (progress?.index < setup.length) return false;
    return (
      steps.some((s) => s.actor === id || s.copyFrom === id) || (progress?.id === 'race' && object(id)?.kind === 'gate')
    );
  }
  return { attach, view, showPins, showLibrary, changed, gameState, tick, needs, leave };
}
