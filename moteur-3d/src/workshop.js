import './workshop.css';
import { icon } from './icons.js';
import { addLevel, currentIndex, levelCount, selectLevel, moveLevel, removeLevel, renameLevel } from './levels.js';

const tools = [
  ['levels', 'layers', 'Niveaux', 'Créer et enchaîner des cartes'],
  ['screens', 'panel', 'Interfaces', 'Créer des menus et des compteurs'],
  ['sounds', 'music', 'Sons', 'Importer de la musique et des bruitages'],
  ['environment', 'sun', 'Environnement', 'Régler la lumière et la météo'],
  ['effects', 'spark', 'Effets', 'Ajouter une explosion ou une traînée'],
  ['ai', 'eye', 'Intelligence artificielle', 'Repérer et poursuivre le joueur'],
  ['custom', 'blocks', 'Mes blocs', 'Réutiliser une suite d’actions'],
];
const $ = (id) => document.getElementById(id);
function button(text, symbol, handler, label, style) {
  const b = document.createElement('button');
  if (symbol) b.innerHTML = icon(symbol);
  if (text) b.append(text);
  if (label) {
    b.title = label;
    b.setAttribute('aria-label', label);
  }
  b.className = style ?? (text ? '' : 'square');
  b.onclick = handler;
  return b;
}

export function setupWorkshop({
  project,
  openTool,
  prepare,
  choose,
  reload,
  store,
  start,
  insert,
  importFile,
  removeFile,
  refreshSounds,
  files,
  leave,
  hasActor,
}) {
  const dialog = document.createElement('dialog');
  dialog.id = 'workshop-panel';
  dialog.setAttribute('aria-labelledby', 'tool-title');
  dialog.innerHTML = `
    <header>
      <button id="tool-back" class="square" title="Retour à l’atelier" aria-label="Retour à l’atelier">${icon('undo')}</button>
      <h2 tabindex="-1" id="tool-title">Atelier</h2>
      <button id="tool-close" class="square" title="Fermer" aria-label="Fermer">${icon('close')}</button>
    </header>
    <div id="tool-body"></div>
    <p id="tool-feedback" role="status"></p>
    <input type="file" id="sound-file" accept=".mp3,.wav,.ogg,.oga,.m4a,.flac,.webm,.aac" hidden>
  `;
  document.body.append(dialog);
  const container = $('tool-body'),
    status = $('tool-feedback');
  let sample,
    importing = false;
  function silence() {
    if (sample) {
      sample.pause();
      sample.removeAttribute('src');
      sample.load();
      sample = null;
    }
  }
  function page(name = 'Atelier') {
    silence();
    status.textContent = '';
    $('tool-title').textContent = name;
    $('tool-back').hidden = name === 'Atelier';
    container.replaceChildren();
    container.scrollTop = 0;
    if (!dialog.open) dialog.showModal();
    $('tool-title').focus();
  }
  function note(text) {
    const p = document.createElement('p');
    p.textContent = text;
    container.append(p);
  }
  function section(style) {
    const el = document.createElement('div');
    el.className = style;
    container.append(el);
    return el;
  }
  function titleField(value, label, save) {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.maxLength = 40;
    input.setAttribute('aria-label', label);
    input.onkeydown = (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape' && input.value !== value) {
        e.preventDefault();
        input.value = value;
        input.select();
      } else if (e.key === 'Enter') input.blur();
    };
    input.onchange = () => {
      const name = input.value.trim() || value;
      input.value = name;
      if (name !== value) {
        if (save(name) === false) {
          input.value = value;
          return;
        }
        value = name;
        store();
        sync();
      }
    };
    return input;
  }
  function sync() {
    const data = project();
    const num = $('level-number');
    num.hidden = levelCount(data) < 2;
    const index = currentIndex(data);
    num.textContent = index + 1 + '/' + levelCount(data);
    $('workshop').title = num.hidden ? 'Ouvrir l’atelier' : 'Atelier · ' + data.levels[index].name;
  }
  function showLevels() {
    page('Niveaux');
    const data = project();
    if (data.tutorial) {
      note('Pour ajouter un niveau, passe en création libre. Tu garderas ta scène et tes blocs.');
      section('tool-actions').append(
        button('Passer en création libre', 'blocks', () =>
          choose(
            'Quitter le tutoriel ?',
            'Tu ne pourras plus reprendre les étapes dans ce projet. Tu garderas ta scène et tes blocs.',
            'Quitter',
            () => {
              leave();
              showLevels();
            },
          ),
        ),
      );
      return;
    }
    note(
      'Chaque niveau a sa carte et ses programmes. Quand le joueur gagne, il passe au niveau suivant avec son score et son inventaire. Si tu crées un écran de victoire, choisis l’action « Niveau suivant » pour un bouton.',
    );
    const list = section('tool-list');
    const count = levelCount(data);
    function edit(index) {
      dialog.close();
      selectLevel(data, index);
      reload();
      sync();
    }
    function reorder(index, direction) {
      moveLevel(data, index, index + direction);
      store();
      sync();
      showLevels();
      listFocus(index + direction);
    }
    function listFocus(i) {
      $('tool-body').querySelectorAll('input')[i]?.focus();
    }
    for (let i = 0; i < count; i++) {
      const row = document.createElement('div');
      row.className = 'level-row';
      const here = i === currentIndex(data);
      row.classList.toggle('here', here);
      const n = document.createElement('strong');
      n.textContent = i + 1;
      const title = titleField(data.levels?.[i].name ?? 'Niveau 1', 'Nom du niveau ' + (i + 1), (name) =>
        renameLevel(data, i, name),
      );
      const open = button(
        here ? 'En cours' : 'Modifier',
        null,
        () => edit(i),
        (here ? 'En cours · Niveau ' : 'Modifier le niveau ') + (i + 1),
        'level-edit',
      );
      open.disabled = here;
      const up = button('', 'up', () => reorder(i, -1), 'Monter le niveau ' + (i + 1));
      const down = button('', 'down', () => reorder(i, 1), 'Descendre le niveau ' + (i + 1));
      up.disabled = i === 0;
      down.disabled = i === count - 1;
      const del = button(
        '',
        'trash',
        () =>
          choose(
            'Supprimer « ' + title.value + ' » ?',
            'Sa carte, ses objets et ses programmes seront supprimés.',
            'Supprimer',
            () => {
              removeLevel(data, i);
              reload();
              sync();
              showLevels();
            },
          ),
        'Supprimer le niveau ' + (i + 1),
        'square danger',
      );
      del.disabled = count === 1;
      row.append(n, title, open, up, down, del);
      list.append(row);
    }
    const add = (copy) => {
      try {
        const draft = structuredClone(data);
        addLevel(draft, copy);
        // Keep the new project exportable before accepting a large duplication.
        prepare(draft);
        addLevel(data, copy);
        edit(currentIndex(data));
      } catch (e) {
        status.textContent = e.message;
      }
    };
    const actions = section('tool-actions');
    const create = button('Niveau vide', 'plus', () => add(false), 'Ajouter un niveau vide', 'primary');
    create.id = 'level-new';
    const copy = button('Dupliquer ce niveau', 'copy', () => add(true));
    copy.id = 'level-copy';
    const run = button('Jouer depuis le début', 'play', () => {
      dialog.close();
      start();
    });
    run.id = 'level-start';
    actions.append(create, copy, run);
    note(
      'Si tu modifies l’ordre des niveaux avec les flèches, vérifie les numéros dans les blocs « aller au niveau ».',
    );
  }
  function showSounds() {
    page('Sons');
    note(
      'Importe un fichier MP3, WAV, OGG, M4A, FLAC, AAC ou WebM. Tu pourras utiliser ce son dans tous les niveaux du jeu.',
    );
    const actions = section('tool-actions');
    const add = button('Importer un son', 'upload', () => $('sound-file').click(), null, 'primary');
    add.id = 'sound-add';
    actions.append(add);
    const list = section('tool-list');
    for (const asset of files()) {
      const row = document.createElement('div');
      row.className = 'sound-row';
      const preview = button(
        '',
        'play',
        async () => {
          const playing = sample?.src === asset.url && !sample.paused;
          silence();
          const reset = () => {
            for (const btn of list.querySelectorAll('.sound-preview')) {
              btn.innerHTML = icon('play');
              btn.setAttribute('aria-pressed', 'false');
            }
          };
          reset();
          if (playing) return;
          sample = new Audio(asset.url);
          sample.onended = reset;
          sample.volume = 0.75;
          preview.innerHTML = icon('stop');
          preview.setAttribute('aria-pressed', 'true');
          try {
            await sample.play();
          } catch (e) {
            if (e.name !== 'AbortError') {
              reset();
              status.textContent = 'Ce son est illisible. Essaie un fichier MP3 ou WAV.';
            }
          }
        },
        'Écouter ' + asset.name,
        'square sound-preview',
      );
      preview.setAttribute('aria-pressed', 'false');
      const name = titleField(asset.name, 'Nom du son ' + asset.name, (value) => {
        if (
          files().some(
            (other) => other !== asset && other.name.toLocaleLowerCase('fr') === value.toLocaleLowerCase('fr'),
          )
        ) {
          status.textContent =
            'Un autre son porte déjà ce nom. Choisis un nom différent pour les distinguer dans tes blocs.';
          return false;
        }
        status.textContent = '';
        asset.name = value;
        name.setAttribute('aria-label', 'Nom du son ' + value);
        preview.title = 'Écouter ' + value;
        preview.setAttribute('aria-label', preview.title);
        remove.title = 'Retirer ' + value;
        remove.setAttribute('aria-label', remove.title);
        project().assets.find((a) => a.id === asset.id).name = value;
        refreshSounds();
      });
      const use = (loop) => {
        dialog.close();
        insert(loop ? 'studio_loopMusic' : 'studio_playAudio', {
          sound: { shadow: { type: 'studio_soundMenu', fields: { value: asset.id } } },
        });
      };
      const sound = button(
        'Bruitage',
        'bolt',
        () => use(false),
        'Bruitage · Ajouter un bloc pour jouer ce son une fois',
      );
      const music = button(
        'Musique',
        'music',
        () => use(true),
        'Musique · Ajouter un bloc pour jouer ce son en boucle',
      );
      sound.disabled = music.disabled = !hasActor();
      const remove = button(
        '',
        'trash',
        () => {
          silence();
          choose(
            'Retirer « ' + asset.name + ' » ?',
            'Les blocs qui utilisent ce son resteront dans tes niveaux. Pense à y choisir un autre son.',
            'Retirer',
            () => {
              removeFile(asset);
              showSounds();
            },
            showSounds,
          );
        },
        'Retirer ' + asset.name,
        'square danger',
      );
      row.append(preview, name, sound, music, remove);
      list.append(row);
    }
    if (list.childElementCount)
      note(
        hasActor()
          ? 'Choisis « Bruitage » pour jouer le son une fois ou « Musique » pour le répéter en boucle. Dans la fenêtre qui s’ouvre, choisis où placer le bloc dans ton programme.'
          : 'Ajoute un objet à la scène pour y programmer un son.',
      );
  }
  $('sound-file').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || importing) return;
    silence();
    importing = true;
    $('sound-add').disabled = true;
    $('tool-back').disabled = $('tool-close').disabled = true;
    status.textContent = 'Lecture du fichier…';
    container.inert = true;
    try {
      const asset = await importFile(file);
      showSounds();
      status.textContent = '« ' + asset.name + ' » est prêt.';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      importing = false;
      container.inert = false;
      $('tool-close').disabled = $('tool-back').disabled = $('sound-add').disabled = false;
      $('sound-add').focus();
    }
  };
  function home() {
    page();
    const grid = section('tool-grid');
    for (const [key, symbol, title, caption] of tools) {
      const b = button(
        '',
        symbol,
        () => {
          if (key === 'levels') return showLevels();
          if (key === 'sounds') return showSounds();
          if (key === 'custom' && !hasActor()) {
            status.textContent = 'Commence par ajouter un objet à la scène. Chaque objet possède ses propres blocs.';
            return;
          }
          dialog.close();
          openTool(key);
        },
        null,
        'tool-option',
      );
      b.id = 'tool-' + key;
      const name = document.createElement('b'),
        help = document.createElement('span');
      name.textContent = title;
      help.textContent = caption;
      b.append(name, help);
      grid.append(b);
    }
  }
  $('tool-back').onclick = home;
  $('tool-close').onclick = () => dialog.close();
  dialog.oncancel = (e) => {
    if (importing) e.preventDefault();
  };
  dialog.onclose = silence;
  return { home, sync };
}
