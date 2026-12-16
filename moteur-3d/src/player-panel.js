import { hasController, playerSettings, playerScript, roles } from './player.js';

const $ = (id) => document.getElementById(id);
const numbers = {
  'player-walk': ['move', 'walk'],
  'player-run': ['move', 'run'],
  'player-jump': ['jump', 'height'],
  'player-distance': ['camera', 'distance'],
  'player-height': ['camera', 'height'],
  'player-angle': ['camera', 'pitch'],
};

export function openPlayerPanel(actor, current, portrait, bottom, apply) {
  const dialog = $('player-dialog');
  const settings = playerSettings(actor);
  $('player-name').textContent = actor.name;
  $('player-image').src = portrait;
  $('player-info').textContent = [
    current && current !== actor ? 'Ce personnage prendra la place de ' + current.name + '.' : '',
    hasController(actor.script)
      ? 'Ces réglages modifient tes blocs Scratch. Les calculs emboîtés restent prioritaires.'
      : 'Les commandes seront ajoutées dans Scratch. Tu pourras modifier chaque bloc.',
  ]
    .filter(Boolean)
    .join(' ');
  $('player-error').hidden = true;
  $('apply-player').textContent = actor.player ? 'Appliquer' : 'Définir comme joueur';
  $('remove-player').hidden = !actor.player;
  $('remove-player').onclick = () => {
    apply(null);
    dialog.close();
  };
  $('cancel-player').onclick = $('close-player').onclick = () => dialog.close();
  $('player-keys').value = settings.move.keys;
  $('player-facing').value = settings.facing;
  $('facing-field').hidden = $('clip-fields').hidden = actor.kind !== 'glb';
  for (const [id, [part, key]] of Object.entries(numbers)) $(id).value = settings[part][key];
  const clips = $('player-clips');
  clips.replaceChildren();
  const available = actor.clips?.some((clip) => clip.duration > 0);
  for (const [key, name] of Object.entries(roles)) {
    const label = document.createElement('label');
    const select = document.createElement('select');
    select.id = 'clip-' + key;
    select.add(new Option('Aucune', 0));
    actor.clips?.forEach((clip, i) => {
      if (clip.duration > 0) select.add(new Option(clip.name, i + 1));
    });
    select.value = settings.clips[key];
    if (!select.value) select.value = 0;
    label.append(name, select);
    clips.append(label);
  }
  clips.hidden = !available;
  $('clip-info').textContent = available
    ? 'Vérifie les animations proposées. Un même clip peut servir à la marche et à la course.'
    : 'Ce modèle n’a pas d’animation intégrée. Ses déplacements et ses sauts restent disponibles.';
  $('player-form').onsubmit = (e) => {
    e.preventDefault();
    settings.facing = Number($('player-facing').value);
    settings.move.keys = $('player-keys').value;
    for (const [id, [part, key]] of Object.entries(numbers)) settings[part][key] = $(id).valueAsNumber;
    for (const key of Object.keys(roles)) settings.clips[key] = Number($('clip-' + key).value);
    try {
      const script = playerScript(actor.script, settings, bottom);
      apply(actor, settings.facing, script);
      dialog.close();
    } catch (error) {
      $('player-error').hidden = false;
      $('player-error').textContent = error.message;
    }
  };
  dialog.showModal();
}
