import { icon } from './icons.js';
import { defaultScreens, pauseScreen } from './screens.js';
import './game-screens.css';

const pages = {
  menu: ['Menu de départ', 'play', 'Clique sur un bouton de l’aperçu et choisis son action dans « Au clic ».'],
  hud: [
    'Pendant le jeu',
    'game',
    'Fais glisser un élément dans un cadre en pointillés ou choisis sa place dans « Position ».',
  ],
  win: [
    'Victoire',
    'trophy',
    'Dans « Jeu », choisis le bloc « fin du jeu » et garde « victoire ». Place-le sous le bloc qui détecte le contact avec le drapeau, par exemple.',
  ],
  lose: [
    'Défaite',
    'stop',
    'Dans « Jeu », prends le bloc « fin du jeu » et choisis « défaite ». Place-le par exemple sous le bloc qui détecte le contact avec un ennemi.',
  ],
};
const widgets = { button: 'Bouton', text: 'Texte', score: 'Score', inventory: 'Inventaire' };
const actions = {
  start: ['Commencer', 'Jouer', 'play'],
  exit: ['Quitter la partie', 'Quitter', 'house'],
  signal: ['Envoyer un signal', 'Action', 'bolt'],
  restart: ['Rejouer', 'Rejouer', 'undo'],
  next: ['Niveau suivant', 'Continuer', 'arrow'],
  menu: ['Ouvrir le menu de pause', 'Menu', 'steps'],
};
function node(tag, name, text) {
  const element = document.createElement(tag);
  if (name) element.className = name;
  if (text) element.textContent = text;
  return element;
}
function control(label, symbol, style = 'game-control') {
  const button = node('button', style);
  if (symbol) button.innerHTML = icon(symbol, 18);
  button.append(node('span', '', label));
  return button;
}
function setTint(root, color) {
  root.style.setProperty('--game-color', color);
  const [r, g, b] = color.match(/../g).map((hex) => {
    const n = parseInt(hex, 16) / 255;
    return n < 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  const bright = r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.179;
  root.style.setProperty('--game-ink', bright ? '#000' : '#fff');
}

function drawPage(layer, page, game, onAction, canAdvance) {
  layer.className = 'play-sheet play-curtain';
  setTint(layer, page.color);
  const body = node('div', 'play-intro');
  const title = node('b', 'play-title', page.title || 'Mon jeu');
  body.append(title);
  if (page.caption) body.append(node('span', 'play-caption', page.caption));
  if (page.score) {
    const score = node('span', 'play-score');
    score.innerHTML = icon('trophy', 18);
    score.append('Score ' + game.score);
    body.append(score);
  }
  const buttons = node('div', 'play-actions');
  const hasReplay = page.buttons.some((entry) => entry.action === 'restart');
  page.buttons.forEach((entry, index) => {
    const finalLevel = entry.action === 'next' && !canAdvance;
    if (finalLevel && hasReplay) return;
    const item = finalLevel ? { action: 'restart', text: 'Rejouer' } : entry;
    const button = control(item.text || 'Action', actions[item.action][2]);
    button.dataset.entry = index;
    button.onclick = () => onAction(item, index);
    buttons.append(button);
  });
  body.append(buttons);
  layer.replaceChildren(body);
}

function drawWidgets(layer, page, game, onAction, editing = false) {
  layer.className = 'play-sheet play-widgets';
  setTint(layer, page.color);
  const content = node('div', 'play-slots');
  const elements = page.enabled || editing ? page.widgets : [];
  const fallback = game.inventoryVisible && !elements.some((e) => e.kind === 'inventory');
  // Keep the five anchors intact if they are all occupied. A block can
  // request a bag even for games designed before the interface editor.
  let extra = fallback;
  for (const slot of [0, 1, 2, 3, 4, 5]) {
    const index = elements.findIndex((e) => e.slot === slot);
    let entry = elements[index];
    if (!entry && extra) {
      entry = { kind: 'inventory', text: 'Sac' };
      extra = false;
    }
    const cell = node('div', 'play-cell');
    cell.dataset.slot = slot;
    if (slot < 5 || entry) content.append(cell);
    if (!entry || (entry.kind === 'inventory' && game.inventoryVisible === false)) continue;
    const isBag = entry.kind === 'inventory';
    const clickable = isBag || entry.kind === 'button';
    const symbol = isBag ? 'box' : entry.kind === 'score' ? 'trophy' : clickable ? actions[entry.action][2] : null;
    const button = control(entry.text || widgets[entry.kind], symbol, 'game-control');
    const widget = editing || clickable ? button : node('div', 'game-control');
    if (widget !== button) widget.append(...button.childNodes);
    if (!clickable) widget.classList.add('play-label');
    if (entry.kind === 'score' || isBag) {
      const counter = node('b', isBag ? 'play-amount' : 'play-total');
      widget.append(counter);
    }
    widget.dataset.entry = index;
    if (editing || clickable) widget.onclick = () => onAction(entry, index);
    cell.append(widget);
  }
  layer.replaceChildren(content);
  updateCounts(layer, game);
}
function updateCounts(root, game) {
  const score = root.querySelector('.play-total');
  if (score && score.textContent !== String(game.score)) score.textContent = game.score;
  const amount = root.querySelector('.play-amount');
  if (!amount) return;
  let count = 0;
  for (const value of game.inventory?.values() ?? []) count += value;
  const label = count > 999 ? '999+' : String(count);
  if (amount.textContent !== label) amount.textContent = label;
}

function drawBag(layer, inventory, close) {
  layer.className = 'play-sheet play-curtain';
  const bag = node('div', 'play-bag');
  const header = node('div');
  const back = control('Retour', 'close', 'game-control');
  back.onclick = () => close();
  header.append(node('b', '', 'Inventaire'), back);
  const list = node('div', 'play-items');
  bag.append(header);
  if (!inventory?.size) {
    bag.append(node('span', '', 'Le sac est vide.'));
  } else {
    bag.append(node('span', '', 'Choisis l’objet à utiliser.'), list);
    for (const [name, count] of inventory) {
      const item = control(name, 'cube');
      item.append(node('b', '', '× ' + count));
      item.onclick = () => close(name);
      list.append(item);
    }
  }
  layer.replaceChildren(bag);
}

function mountedScreens({ project, stop, play, clearKeys, canAdvance, nextLevel, onStart, onModalChange }) {
  const stage = document.getElementById('screen');
  const layer = node('div', 'play-sheet');
  layer.id = 'game-screens';
  layer.hidden = true;
  layer.setAttribute('role', 'group');
  stage.insertBefore(layer, document.getElementById('overlay'));
  const focusGame = () => document.getElementById('canvas').focus({ preventScroll: true });
  let current, lastMode, modal, bagVisible, suspended;
  function reset() {
    current = lastMode = modal = undefined;
    layer.hidden = true;
    layer.replaceChildren();
    stage.classList.remove('play-covered', 'play-scored');
  }
  function ownsOutcome(game) {
    return !!game?.outcome && !!game.screens?.[game.outcome]?.enabled;
  }
  function unblock(signal) {
    if (modal === 'menu') onStart?.();
    modal = null;
    clearKeys?.();
    if (signal) current.broadcast?.(signal);
    update(current);
    focusGame();
  }
  function activate(entry) {
    if (entry.kind === 'inventory' || entry.action === 'menu') {
      modal = entry.kind === 'inventory' ? 'bag' : 'resume';
      return update(current);
    }
    if (entry.action === 'exit') return stop();
    if (entry.action === 'restart') return play();
    if (entry.action === 'next') return nextLevel();
    unblock(entry.action === 'signal' ? entry.signal : null);
  }
  function update(game, paused = false) {
    if (!game || current !== game) return;
    if (game.outcome) modal = null;
    const page = game.screens?.hud;
    const overlay = modal === 'resume' ? 'menu' : modal;
    const inGame = overlay || (page?.enabled || game.inventoryVisible ? 'hud' : null);
    const kind = game.outcome ? (ownsOutcome(game) ? game.outcome : null) : inGame;
    if (lastMode === kind && bagVisible === game.inventoryVisible && suspended === paused) {
      if (kind === 'hud' && !paused) updateCounts(layer, game);
      return;
    }
    if (kind !== lastMode) onModalChange?.();
    lastMode = kind;
    bagVisible = game.inventoryVisible;
    suspended = paused;
    layer.hidden = !kind || paused;
    stage.classList.toggle('play-covered', !layer.hidden && kind !== 'hud');
    stage.classList.toggle(
      'play-scored',
      !layer.hidden && kind === 'hud' && page?.enabled && page.widgets.some((entry) => entry.kind === 'score'),
    );
    if (layer.hidden) return;
    const resume = modal === 'resume';
    layer.setAttribute('aria-label', resume ? 'Menu de pause' : kind === 'bag' ? 'Inventaire' : pages[kind][0]);
    if (kind === 'hud') {
      drawWidgets(layer, page ?? defaultScreens().hud, game, activate);
    } else {
      clearKeys?.();
      if (game.pointer) game.pointer.down = game.pointer.pressed = false;
      if (kind === 'bag') drawBag(layer, game.inventory, unblock);
      else {
        const config = resume ? pauseScreen(game.screens) : game.screens[kind];
        drawPage(layer, config, game, activate, canAdvance?.() ?? false);
      }
      layer.querySelector('button')?.focus({ preventScroll: true });
    }
  }
  function start(game, data = project()) {
    reset();
    current = game;
    game.screens = data.screens;
    modal = game.screens?.menu?.enabled ? 'menu' : null;
    update(game);
  }
  function dismiss() {
    if (suspended || (modal !== 'bag' && modal !== 'resume')) return false;
    unblock();
    return true;
  }
  return { start, update, stop: reset, blocked: () => !!modal, ownsOutcome, dismiss };
}

export { pages, widgets, actions, node, drawPage, drawWidgets, mountedScreens };
