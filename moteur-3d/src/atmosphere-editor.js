import './atmosphere-editor.css';
import { icon } from './icons.js';
import { createScene } from './scene.js';
import { additionalObject } from './project.js';
import { effectDefaults, effectNames, hourAt, readAtmosphere, weatherNames } from './atmosphere.js';

const presets = [
  ['Matin', 6],
  ['Midi', 12],
  ['Soir', 18],
  ['Nuit', 0],
];
const slider = (key, name, min, max, step = 1) => `
  <div class="air-row">
    <label for="air-${key}">${name}</label>
    <input id="air-${key}" type="range" min="${min}" max="${max}" step="${step}">
    <span id="air-${key}-value"></span>
  </div>`;
const swatch = (key, name) =>
  `<label class="air-color"><span>${name}</span><input id="air-${key}" type="color"></label>`;
const template = `
  <header>
    <h2 id="air-title"></h2>
    <button class="square" id="air-close" aria-label="Fermer sans appliquer">${icon('close')}</button>
  </header>
  <div class="air-main">
    <div id="air-settings">
      <section id="air-env">
        <h3>Heure au début du niveau</h3>
        <div class="air-choices">
          ${presets.map(([name, hour]) => `<button data-hour="${hour}">${name}</button>`).join('')}
        </div>
        ${slider('hour', 'Heure', 0, 23.75, 0.25)}
        <div class="air-line">
          <label><input id="air-auto" type="checkbox"> Alterner le jour et la nuit</label>
          <label id="air-speed">24 h en <input id="air-cycle" aria-label="Durée du cycle en secondes" aria-describedby="air-error" type="number" step="any" min="5" max="600" required> s</label>
        </div>
        <h3>Météo et visibilité</h3>
        <div class="air-choices">
          ${Object.entries(weatherNames)
            .map(([id, name]) => `<button data-weather="${id}">${name}</button>`)
            .join('')}
        </div>
        ${slider('fog', 'Brouillard', 0, 100)}
        <h3>Éclairage</h3>
        ${slider('light', 'Intensité', 0, 200)}
        ${swatch('tint', 'Couleur de la lumière')}
        ${slider('lamps', 'Lampadaires', 0, 200)}
      </section>
      <section id="air-fx">
        <h3>Effet à personnaliser</h3>
        <div class="air-choices">
          ${Object.entries(effectNames)
            .map(([id, name]) => `<button data-effect="${id}">${name}</button>`)
            .join('')}
        </div>
        ${swatch('color', 'Couleur des particules')}
        ${slider('size', 'Taille', 20, 250, 5)}
        ${slider('duration', 'Durée', 0.2, 5, 0.1)}
        ${slider('density', 'Quantité', 10, 200, 5)}
        <h3>Quand le bloc s’exécute</h3>
        <div class="air-choices">
          <button data-repeat="once">Une fois</button><button data-repeat="loop">En continu</button>
        </div>
        <p id="air-behaviour"></p>
      </section>
    </div>
    <div class="air-side">
      <div id="air-window">
        <canvas id="air-canvas" aria-label="Aperçu en trois dimensions"></canvas>
        <span id="air-clock"></span>
        <button id="air-pause"></button>
      </div>
      <p id="air-help"></p>
      <p id="air-error" role="alert"></p>
    </div>
  </div>
  <footer>
    <button id="air-reset">${icon('undo')}<span></span></button>
    <button id="air-cancel">Annuler</button>
    <button id="air-save">Appliquer</button>
    <button id="air-insert" class="primary">${icon('blocks')}Appliquer et ajouter le bloc…</button>
  </footer>`;

function timeLabel(value) {
  const mins = Math.floor(value * 60);
  return (Math.floor(mins / 60) % 24) + ' h ' + String(mins % 60).padStart(2, '0');
}

export function setupAtmosphere({ project, scene, change, insertEffect }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'atmosphere-editor';
  dialog.setAttribute('aria-labelledby', 'air-title');
  dialog.innerHTML = template;
  document.body.append(dialog);
  const el = (key) => dialog.querySelector('#air-' + key);
  let preview, settings, fx, type, loop, actor, game, elapsed, last, animation, nextBurst, paused;
  const item = () => settings.effects[type];
  function pressed(key, value) {
    for (const button of dialog.querySelectorAll('[data-' + key + ']'))
      button.setAttribute('aria-pressed', String(button.dataset[key] === String(value)));
  }
  function show(key, value) {
    el(key).value = value;
    const caption = el(key + '-value');
    if (!caption) return;
    caption.textContent =
      key === 'hour' ? timeLabel(value) : Number(value).toLocaleString('fr-FR') + (key === 'duration' ? ' s' : ' %');
    el(key).setAttribute('aria-valuetext', caption.textContent);
  }
  function playControl() {
    el('pause').innerHTML = icon(paused ? 'play' : 'pause') + (paused ? 'Reprendre' : 'Pause');
  }
  function replay() {
    preview.endPlay();
    elapsed = 0;
    last = performance.now();
    paused = false;
    nextBurst = 0;
    playControl();
    game.atmosphere = settings;
    if (fx) {
      actor.loopEffect = loop ? type : undefined;
      game.bursts = [];
    }
  }
  function resetClock() {
    elapsed = 0;
    pressed('hour', settings.hour);
    el('clock').textContent = timeLabel(settings.hour);
  }
  function cycleError(message = '') {
    el('error').textContent = message;
    el('cycle').setAttribute('aria-invalid', String(!!message));
    if (message) el('cycle').focus();
  }
  function refresh() {
    cycleError();
    if (fx) {
      pressed('effect', type);
      pressed('repeat', loop ? 'loop' : 'once');
      for (const [key, value] of Object.entries(item())) show(key, value);
      el('behaviour').textContent = loop
        ? 'Utilise « arrêter mon effet continu » dans le programme du même objet pour couper cet effet.'
        : type === 'trail'
          ? 'La traînée suit l’objet en mouvement pendant la durée choisie. Dans l’aperçu, elle se répète pour que tu puisses la régler.'
          : 'Le bloc déclenche l’effet une seule fois. Seul l’aperçu le répète pour que tu puisses le régler.';
      el('help').textContent =
        project().selected && insertEffect
          ? 'Ces réglages s’appliquent à tout le niveau. Pour déclencher l’effet sur « ' +
            project().objects.find((o) => o.id === project().selected)?.name +
            ' », clique sur « Appliquer et ajouter le bloc » et choisis son emplacement.'
          : 'Ces réglages s’appliquent à tout le niveau. Ajoute un objet à la scène, puis choisis un bloc dans « Effets » pour déclencher l’effet sur cet objet.';
    } else {
      for (const key of ['hour', 'light', 'lamps', 'fog', 'tint']) show(key, settings[key]);
      el('auto').checked = settings.cycle > 0;
      if (settings.cycle) el('cycle').value = settings.cycle;
      el('speed').hidden = !settings.cycle;
      pressed('weather', settings.weather);
      resetClock();
      el('help').textContent = settings.cycle
        ? 'Un cycle comprend le jour et la nuit. Choisis sa durée entre 5 et 600 secondes. Par exemple, avec 60 secondes, une journée entière passe en une minute.'
        : 'L’heure reste fixe. Coche « Alterner le jour et la nuit » pour voir le soleil se déplacer ou règle l’heure avec les blocs « Ambiance ».';
    }
    if (fx && loop && type === 'trail')
      el('behaviour').textContent =
        'La traînée suit l’objet quand il se déplace. Pour la faire disparaître, utilise « arrêter mon effet continu ».';
    replay();
  }
  function render(now) {
    if (!dialog.open) return;
    animation = requestAnimationFrame(render);
    if (now - last < 25) return;
    const dt = paused ? 0 : Math.min(0.09, (now - last) / 1000);
    last = now;
    elapsed += dt;
    game.elapsed = elapsed;
    if (fx) {
      actor.moving = type === 'trail';
      actor.x = actor.moving ? Math.sin(elapsed * 1.6) * 3.9 : 0;
      actor.z = actor.moving ? Math.cos(elapsed * 1.6) * 1.6 : 0;
      actor.yaw = actor.moving
        ? (Math.atan2(3.9 * Math.cos(elapsed * 1.6), -1.6 * Math.sin(elapsed * 1.6)) * 180) / Math.PI
        : 24;
      if (!loop && elapsed >= nextBurst) {
        game.bursts.push({ id: actor.id, effect: type, x: actor.x, y: actor.y, z: actor.z });
        nextBurst = elapsed + item().duration + 0.46;
      }
    } else {
      const hour = timeLabel(hourAt(settings, elapsed));
      if (el('clock').textContent !== hour) el('clock').textContent = hour;
    }
    preview.render(game.objects, null, game, elapsed, dt);
  }
  for (const key of ['hour', 'light', 'lamps', 'fog', 'tint', 'color', 'size', 'duration', 'density']) {
    el(key).oninput = () => {
      const value = el(key).type === 'range' ? el(key).valueAsNumber : el(key).value;
      (fx ? item() : settings)[key] = value;
      show(key, value);
      if (fx) replay();
      if (key === 'hour') resetClock();
    };
  }
  el('auto').onchange = () => {
    settings.cycle = el('auto').checked ? (el('cycle').validity.valid ? el('cycle').valueAsNumber : 60) : 0;
    refresh();
    if (settings.cycle) {
      el('cycle').focus();
      el('cycle').select();
    }
  };
  el('cycle').oninput = () => {
    if (!el('cycle').validity.valid) return;
    cycleError();
    settings.cycle = el('cycle').valueAsNumber;
    resetClock();
  };
  for (const button of dialog.querySelectorAll('[data-hour]'))
    button.onclick = () => {
      settings.hour = +button.dataset.hour;
      show('hour', settings.hour);
      resetClock();
    };
  for (const button of dialog.querySelectorAll('[data-weather]'))
    button.onclick = () => {
      settings.weather = button.dataset.weather;
      pressed('weather', settings.weather);
    };
  for (const button of dialog.querySelectorAll('[data-effect]'))
    button.onclick = () => {
      type = button.dataset.effect;
      loop = type === 'trail' || type === 'smoke';
      refresh();
    };
  for (const button of dialog.querySelectorAll('[data-repeat]'))
    button.onclick = () => {
      loop = button.dataset.repeat === 'loop';
      refresh();
    };
  el('pause').onclick = () => {
    paused = !paused;
    playControl();
  };
  el('reset').onclick = () => {
    if (fx) settings.effects[type] = { ...effectDefaults[type] };
    else {
      settings = { ...readAtmosphere({}), effects: settings.effects };
      el('cycle').value = 60;
    }
    refresh();
  };
  el('close').onclick = el('cancel').onclick = () => dialog.close();
  function save(insert) {
    if (!fx && settings.cycle && !el('cycle').validity.valid)
      return cycleError('Indique une durée comprise entre 5 et 600 secondes.');
    const data = project();
    data.atmosphere = readAtmosphere(settings);
    scene().setAtmosphere(data.atmosphere);
    change();
    dialog.close(insert ? 'insert' : '');
  }
  el('save').onclick = () => save(false);
  el('insert').onclick = () => save(true);
  dialog.onclose = () => {
    cancelAnimationFrame(animation);
    preview.endPlay();
    preview.setAssets(new Map());
    preview.setMap(null);
    game = null;
    if (dialog.returnValue === 'insert') insertEffect(loop ? 'studio_loopEffect' : 'studio_visualEffect', type);
  };
  return {
    open(which) {
      const data = project();
      if (!data || !scene() || dialog.open) return;
      fx = which === 'effects';
      type = 'explosion';
      loop = false;
      settings = readAtmosphere(data.atmosphere ?? {});
      el('cycle').value = 60;
      el('title').innerHTML = fx ? icon('bolt', 23) + 'Effets visuels' : icon('sun', 23) + 'Environnement du niveau';
      el('env').hidden = fx;
      el('lamps').parentElement.hidden = !data.objects.some((o) => o.kind === 'lamp');
      el('lamps').title = 'Les lampadaires s’allument à la tombée de la nuit.';
      el('fx').hidden = !fx;
      el('clock').hidden = fx;
      el('reset').querySelector('span').textContent = fx ? 'Réinitialiser cet effet' : 'Réinitialiser';
      el('insert').hidden = !fx || !data.selected || !insertEffect;
      el('save').classList.toggle('primary', el('insert').hidden);
      preview ??= createScene(el('canvas'), { onCamera() {}, preview: true, canEdit: () => false });
      preview.setAssets(fx ? new Map() : scene().assets);
      preview.setDecor(fx ? 'island' : data.decor);
      preview.setMap(fx ? null : data.map);
      preview.setView('home');
      preview.grid.visible = false;
      actor = fx ? additionalObject([], 'robot') : null;
      game = {
        objects: fx ? [actor] : data.objects,
        camera: fx ? { yaw: 23, pitch: 25, zoom: 1.42 } : {},
        light: { color: '#fff1df', intensity: 1, sky: '#61bafa' },
      };
      dialog.returnValue = '';
      dialog.showModal();
      refresh();
      animation = requestAnimationFrame(render);
    },
  };
}
