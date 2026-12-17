import { levelLabels } from './levels.js';
import { screenLabels } from './screens.js';
import { aiLabels } from './navigation.js';
import { atmosphereLabels } from './atmosphere.js';
import { listLabels } from './lists.js';
import { soundLabels } from './sounds.js';
import { paintLabels } from './paint.js';
import { runnerLabels } from './runner.js';
import { toolLabels } from './play-tools.js';
import { racingLabels } from './racing.js';
import { NODES, BEHAVIORS } from './nodes.js';

const menus = {
  objectMenu: { type: 'object', options: [['moi-même', 'self']] },
  soundMenu: { type: 'text', options: [['Premier son', '0']] },
  clipMenu: { type: 'number', options: [['aucune', '0']] },
  booleanMenu: {
    type: 'boolean',
    options: [
      ['vrai', 'true'],
      ['faux', 'false'],
    ],
  },
};

function shadow(key, name, port, value) {
  switch (port.type) {
    case 'object':
      return studioBlock('objectMenu', { value });
    case 'boolean':
      return studioBlock('booleanMenu', { value });
    case 'vector':
      return studioBlock('vector', value);
    case 'text':
      if (name === 'sound' && NODES[key].category === 'Sons') return studioBlock('soundMenu', { value });
    case 'color':
      return { type: 'text', fields: { TEXT: String(value) } };
    case 'number':
      if (key === 'locomotion' || (name === 'index' && NODES[key].category === 'Animations')) {
        return studioBlock('clipMenu', { value });
      }
      return { type: 'math_number', fields: { NUM: value } };
  }
}

// This is the native workspace serialization, also used by the toolbox.
// A linked reporter keeps a shadow so removing it restores the editable value.
export function studioBlock(key, values = {}) {
  const block = { type: 'studio_' + key };
  if (Object.hasOwn(menus, key)) {
    block.fields = { value: String(values.value ?? menus[key].options[0][1]) };
    return block;
  }
  const spec = NODES[key];
  const fields = {},
    inputs = {};
  if (BEHAVIORS[key].mode === 'pure' && Object.keys(spec.outputs).length > 1) {
    fields.output = values.output ?? Object.keys(spec.outputs)[0];
  }
  for (const [name, port] of Object.entries(spec.inputs)) {
    if (port.type === 'exec') continue;
    const value = values[name] ?? port.default;
    if (port.type === 'choice') {
      fields[name] = value;
    } else if (value?.type) {
      inputs[name] = { shadow: shadow(key, name, port, port.default), block: value };
    } else {
      const literal = shadow(key, name, port, value);
      // A Scratch shadow may only contain other shadows, never a real block.
      inputs[name] =
        port.type === 'vector' && Object.values(literal.inputs).some((entry) => entry.block)
          ? { shadow: shadow(key, name, port, port.default), block: literal }
          : { shadow: literal };
    }
  }
  if (Object.keys(fields).length) block.fields = fields;
  if (Object.keys(inputs).length) block.inputs = inputs;
  return block;
}

const styles = {
  Niveaux: 'data',
  Intelligence: 'sensing',
  Ambiance: 'looks',
  Effets: 'looks',
  Listes: 'data',
  Sons: 'sounds',
  Peinture: 'looks',
  Parcours: 'motion',
  Interface: 'data',
  Clones: 'control',
  Course: 'motion',
  Événements: 'event',
  Contrôle: 'control',
  Entrées: 'sensing',
  Joueur: 'motion',
  'Mouvement 3D': 'motion',
  Physique: 'motion',
  Objets: 'looks',
  Terrain: 'sensing',
  Animations: 'looks',
  Caméra: 'looks',
  Jeu: 'data',
  Variables: 'data',
  Vecteurs: 'operators',
  Calculs: 'operators',
  Logique: 'operators',
};
const checks = {
  boolean: 'Boolean',
  number: 'Number',
  object: 'StudioObject',
  vector: 'StudioVector',
  text: 'String',
  color: 'String',
};
const shape = {
  event: 'shape_hat',
  action: 'shape_statement',
  flow: 'shape_end',
  boolean: 'output_boolean',
  number: 'output_number',
  text: 'output_string',
  color: 'output_string',
  vector: 'output_string',
  object: 'output_string',
};

export function studioOutputType(key, selected) {
  if (Object.hasOwn(menus, key)) return menus[key].type;
  const outputs = NODES[key].outputs;
  return outputs[selected ?? Object.keys(outputs)[0]]?.type;
}
export function studioOutputCheck(key, selected) {
  return checks[studioOutputType(key, selected)];
}

// A multi-result reporter can change from a rounded value to a hexagonal
// predicate. Keep the renderer, connection checker and loader in sync.
export function registerStudioOutputs(Scratch) {
  if (Scratch.Extensions.isRegistered('studio_output')) return;
  Scratch.Extensions.register('studio_output', function () {
    const key = this.type.slice(7);
    const field = this.getField('output');
    const apply = (selected) => {
      const check = studioOutputCheck(key, selected);
      this.outputConnection.setCheck(check);
      this.setOutputShape(check === 'Boolean' ? Scratch.OUTPUT_SHAPE_HEXAGONAL : Scratch.OUTPUT_SHAPE_ROUND);
      return selected;
    };
    apply(field?.getValue());
    field?.setValidator(apply);
  });
}

const labels = {
  ...listLabels,
  ...levelLabels,
  ...screenLabels,
  ...aiLabels,
  ...atmosphereLabels,
  ...soundLabels,
  ...paintLabels,
  ...runnerLabels,
  ...toolLabels,
  ...racingLabels,
  start: 'quand le jeu démarre',
  tick: 'à chaque image',
  key: 'quand la touche {key} est pressée',
  released: 'quand la touche {key} est relâchée',
  timer: 'toutes les {seconds} s',
  contact: 'au début du contact avec {kind}',
  exit: 'à la fin du contact avec {kind}',
  landed: 'quand j’atterris',
  scoreChanged: 'quand le score change',
  receive: 'quand je reçois {signal}',
  send: 'envoyer le signal {signal}',
  selectNumber: 'si {test} alors {a} sinon {b}',
  selectColor: 'si {test}\nalors {a} sinon {b}',
  selectObject: 'si {test}\nalors {a}\nsinon {b}',
  selectVector: 'si {test}\nalors {a}\nsinon {b}',
  held: 'touche {key} pressée ?',
  axis: 'axe de {negative} à {positive}',
  inputVector: 'direction avec {keys}',
  drive: 'se déplacer avec {keys} à {speed}',
  playerStart: 'au départ du joueur',
  playerTick: 'à chaque image du joueur',
  playerJump: 'quand le joueur appuie sur {key}',
  playerMove: 'déplacer le joueur avec {keys}\nmarche {walk} course {run} avec {sprint}',
  locomotion: 'animer le joueur\nrepos {idle} marche {walk}\ncourse {run} saut {jump}',
  thirdPerson: 'caméra derrière le joueur\ndistance {distance} hauteur {height} angle {pitch} °',
  player: 'joueur actif',
  isPlayer: '{target} est le joueur ?',
  isRunning: 'le joueur court ?',
  position: 'position de {target}',
  rotation: 'rotation de {target}',
  scale: 'échelle de {target}',
  setPosition: 'aller à {position}',
  place: 'placer {target}\nen {position}',
  move: 'déplacer de {delta}',
  moveLocal: 'déplacer localement de\n{delta}',
  forward: 'avancer de {distance} pas',
  toward: 'aller vers {point}\nà la vitesse {speed}',
  setRotation: 'orienter {target}\nà {angles}',
  rotate: 'tourner de {angles}',
  spin: 'pivoter de {speed} ° par seconde',
  lookAt: 'regarder vers {point}',
  orbit: 'tourner de {angle} °\nautour de {pivot}\nselon l’axe {axis}',
  setScale: 'mettre l’échelle de {target} à {scale}',
  front: 'avant de {target}',
  right: 'droite de {target}',
  up: 'haut de {target}',
  worldPoint: 'point local\n{point}\nde {target} dans la scène',
  localPoint: 'point de la scène\n{point}\npar rapport à {target}',
  jump: 'sauter de {height} unités',
  grounded: 'au sol ?',
  touching: '{output} avec {kind}',
  overlap: 'touche {target} ?',
  velocity: 'vitesse de {target}',
  setVelocity: 'fixer la vitesse de {target}\nà {velocity}',
  impulse: 'impulsion {impulse}',
  accelerate: 'accélérer de {acceleration}',
  brake: 'freiner de {force}',
  stop: 'immobiliser {target}',
  gravity: 'gravité de {target} active {enabled}',
  solid: 'rendre {target} solide {enabled}',
  raycast: 'rayon {output} portée {range}\ndépart {origin}\ndirection {direction}\nsolides seuls {solids}',
  lineOfSight: 'vue dégagée vers {target} ?',
  self: 'moi-même',
  nearest: 'plus proche {kind} • {output}',
  count: 'nombre de {kind} visibles',
  name: 'nom de {target}',
  visible: '{target} visible ?',
  objectColor: 'couleur de {target}',
  setColor: 'couleur de {target} {color}',
  hide: 'cacher {target}',
  show: 'montrer {target}',
  objectDistance: 'distance à {target}',
  directionTo: 'direction vers {target}',
  terrainAt: '{output} en {point}',
  terrainUnder: '{output} sous {target}',
  onMaterial: 'sur le matériau {material} ?',
  enterMaterial: 'quand j’arrive sur {material}',
  ground: 'poser {target} au sol',
  placeOnTerrain: 'poser {target} sur la carte\nen {point}',
  mapSize: '{output} de la carte',
  playAnimation: 'jouer {index} sur {target}\nen boucle {loop}',
  stopAnimation: 'arrêter l’animation de {target}',
  pauseAnimation: 'suspendre l’animation de {target}',
  resumeAnimation: 'reprendre l’animation de {target}',
  setAnimationSpeed: 'animation de {target} × {speed}',
  seekAnimation: 'animation de {target} à {time} s',
  animationEnded: 'quand l’animation de {target} finit',
  animationState: '{output} de l’animation de {target}',
  animationInfo: '{output} de l’animation {index}\nde {target}',
  follow: 'suivre {target} avec la caméra',
  freeCamera: 'libérer la caméra',
  cameraAngle: 'caméra direction {yaw} ° inclinaison {pitch} °',
  zoom: 'régler le zoom à {zoom}',
  cameraYaw: 'direction de la caméra',
  sun: 'lumière {color} intensité {intensity}',
  sky: 'colorer le ciel en {color}',
  collect: 'ramasser {kind} (+ {points})',
  score: 'score',
  setScore: 'mettre le score à {value}',
  addScore: 'ajouter {value} au score',
  time: 'temps écoulé en secondes',
  timeScale: 'régler la vitesse du jeu à {factor}',
  message: 'afficher {message}',
  win: 'terminer par une victoire',
  lose: 'terminer par une défaite',
  increment: 'ajouter {delta} à {name}',
  join: 'regrouper {a} et {b}',
  asText: '{value} en texte avec {digits} décimales',
  vector: 'x {x} y {y} z {z}',
  split: '{output} de {vector}',
  vectorAdd: '{a}\n+ {b}',
  vectorSubtract: '{a}\n− {b}',
  vectorScale: '{vector} × {factor}',
  normalize: 'normaliser {vector}',
  length: 'longueur de {vector}',
  distance: 'distance de {a}\nà {b}',
  direction: 'direction de {a}\nvers {b}',
  dot: 'produit scalaire de\n{a}\net {b}',
  cross: 'produit vectoriel de\n{a}\net {b}',
  angle: 'angle entre {a}\net {b}',
  vectorLerp: 'de {a}\nà {b}\npart {ratio}',
  rotateVector: 'tourner {vector}\nde {angle} ° autour de\n{axis}',
  project: 'projeter {vector}\nsur l’axe {axis}',
  projectPlane: 'projeter {vector}\nsur le plan de normale\n{normal}',
  reflect: 'réfléchir {vector}\nselon la normale\n{normal}',
  randomDirection: 'direction aléatoire',
  add: '{a} + {b}',
  subtract: '{a} − {b}',
  multiply: '{a} × {b}',
  divide: '{a} / {b}',
  modulo: '{a} modulo {b}',
  pow: '{a} puissance {b}',
  min: 'minimum de {a} et {b}',
  max: 'maximum de {a} et {b}',
  atan2: 'cap pour x {a} z {b}',
  clamp: 'limiter {value} entre {min} et {max}',
  random: 'nombre aléatoire entre {min} et {max}',
  randomInt: 'entier aléatoire entre {min} et {max}',
  lerp: 'de {a} à {b} part {ratio}',
  map: 'convertir {value}\nde {min} à {max} vers {a} à {b}',
  wave: 'osciller de {min} à {max} en {seconds} s',
  rgb: 'rouge {r} vert {g} bleu {b}',
  splitColor: '{output} de {color}',
  mixColor: 'mélanger {a} et {b}\npart {ratio}',
  equal: '{a} = {b}',
  less: '{a} < {b}',
  greater: '{a} > {b}',
  atLeast: '{a} ≥ {b}',
  atMost: '{a} ≤ {b}',
  and: '{a} et {b}',
  or: '{a} ou {b}',
  xor: 'soit {a} soit {b}',
  not: 'non {test}',
  between: '{value} entre {min} et {max} ?',
  sameObject: '{a} et {b}\nidentiques ?',
  sameText: 'texte {a} = {b}',
};
for (const [suffix, name] of Object.entries({
  Number: 'nombre',
  Vector: 'vecteur',
  Text: 'texte',
  Object: 'objet',
  Boolean: 'booléen',
})) {
  const article = suffix === 'Object' ? 'l’' : 'le ';
  labels['set' + suffix] = 'mettre ' + article + name + ' {name}' + (suffix === 'Vector' ? '\n' : ' ') + 'à {value}';
  labels['get' + suffix] = name + ' {name}';
}

const tips = {
  self: 'Désigne l’objet dont tu modifies le programme.',
  receive: 'Quand un objet envoie ce signal, lance les blocs suivants.',
  terrainAt: 'Lit la hauteur, le matériau ou la position au sol de la case aux coordonnées X et Z.',
  playerJump: 'Ajoute un bloc « sauter » sous cet événement.',
  locomotion:
    'Choisis les animations du modèle pour chaque déplacement. Place ce bloc sous « à chaque image du joueur ».',
  tick: 'Répète les actions de cette pile à chaque image du jeu.',
};

function definition(key, spec, mode) {
  const outputs = Object.entries(spec.outputs);
  const type = mode === 'pure' ? outputs[0][1].type : mode;
  const palette = mode === 'event' ? 'event' : styles[spec.category];
  const extensions = ['colours_' + palette, shape[type]];
  if (mode === 'pure' && (outputs.length > 1 || type === 'object' || type === 'vector'))
    extensions.push('studio_output');
  const args0 = [];
  const template = labels[key] ?? spec.title.toLowerCase() + ' {value}';
  const message0 = template.replace(/\{(\w+)\}/g, (_, name) => {
    const port = spec.inputs[name];
    if (name === 'output') {
      args0.push({ type: 'field_dropdown', name, options: outputs.map(([id, p]) => [p.label, id]) });
    } else if (port.type === 'choice') {
      args0.push({ type: 'field_dropdown', name, options: port.options.map(([id, label]) => [label, id]) });
    } else {
      const check = port.type === 'text' ? ['String', 'Number'] : checks[port.type];
      args0.push({ type: 'input_value', name, check });
    }
    return '%' + args0.length;
  });
  const tooltip = tips[key] ?? spec.description;
  return { type: 'studio_' + key, message0, args0, extensions, tooltip };
}

export const studioBlocks = Object.entries(menus).map(([key, { type, options }]) => ({
  type: 'studio_' + key,
  message0: '%1',
  args0: [{ type: 'field_dropdown', name: 'value', options }],
  extensions: [
    'colours_' + (type === 'boolean' ? 'operators' : 'looks'),
    shape[type],
    ...(type === 'object' ? ['studio_output'] : []),
  ],
}));
export const studioGroups = {};
for (const [key, spec] of Object.entries(NODES)) {
  const { mode } = BEHAVIORS[key];
  if (mode === 'flow' && !['win', 'lose'].includes(key)) continue;
  studioBlocks.push(definition(key, spec, mode));
  (studioGroups[spec.category] ??= []).push(key);
}
