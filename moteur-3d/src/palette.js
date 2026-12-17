import { numbers } from './blocks.js';
import { studioBlock, studioGroups } from './studio-blocks.js';

export const palette = {
  sounds: ['#cf63cf', '#c94fc9', '#bd42bd'],
  event: ['#ffbf00', '#e6ac00', '#cc9900'],
  motion: ['#4c97ff', '#4280d7', '#3373cc'],
  control: ['#ffab19', '#ec9c13', '#cf8b17'],
  sensing: ['#5cb1d6', '#47a8d1', '#2e8eb8'],
  operators: ['#59c059', '#46b946', '#389438'],
  looks: ['#9966ff', '#855cd6', '#774dcb'],
  data: ['#ff8c1a', '#db6e00', '#b85c00'],
  textField: ['#ffffff', '#ffffff', '#d9dfe6'],
};

function category(name, style, blocks) {
  return {
    kind: 'category',
    name,
    colour: palette[style][0],
    secondaryColour: palette[style][2],
    contents: blocks.map((value) =>
      typeof value === 'string' ? { kind: 'block', type: value } : { kind: 'block', ...value },
    ),
  };
}

export function toolbox() {
  const group = (category, ...skip) =>
    studioGroups[category].filter((key) => !skip.includes(key)).map((key) => studioBlock(key));
  const sensingKey = { type: 'sensing_keyoptions', fields: { KEY_OPTION: 'space' } };
  return {
    kind: 'categoryToolbox',
    contents: [
      category('Événements', 'event', [
        'event_whenflagclicked',
        'event_whenkeypressed',
        ...group('Événements', 'start', 'key'),
        studioBlock('send'),
      ]),
      category('Joueur', 'motion', [
        studioBlock('playerMove'),
        studioBlock('locomotion'),
        studioBlock('thirdPerson'),
        ...group('Joueur', 'playerMove', 'locomotion', 'thirdPerson'),
      ]),
      category('Course', 'motion', group('Course')),
      category('Parcours', 'motion', group('Parcours')),
      category('Peinture', 'looks', group('Peinture')),
      category('Mouvement', 'motion', [
        numbers('game_drive', { SPEED: 4 }),
        numbers('game_jump', { HEIGHT: 1.8 }),
        numbers('game_move', { STEPS: 1 }),
        numbers('game_turn', { ANGLE: 15 }),
        numbers('game_face', { ANGLE: 90 }),
        numbers('game_change', { VALUE: 1 }),
        numbers('game_goto', { X: 0, Y: 0, Z: 0 }),
        'game_axis',
        ...group('Mouvement 3D', 'forward'),
      ]),
      category('Jeu', 'data', [
        'game_collect',
        numbers('game_scoreset', { VALUE: 0 }),
        numbers('game_scoreadd', { VALUE: 1 }),
        'game_end',
        'game_score',
        ...group('Jeu', 'setScore', 'addScore', 'score', 'win', 'lose'),
      ]),
      category('Niveaux', 'data', group('Niveaux')),
      category('Intelligence', 'sensing', group('Intelligence')),
      category('Effets', 'looks', group('Effets')),
      category('Ambiance', 'looks', group('Ambiance')),
      category('Interface', 'data', group('Interface')),
      category('Clones', 'control', group('Clones')),
      category('Contrôle', 'control', [
        'control_forever',
        'control_if',
        'control_if_else',
        numbers('control_wait', { DURATION: 1 }),
        numbers('control_repeat', { TIMES: 10 }),
        'control_wait_until',
        'control_repeat_until',
        ...group('Contrôle', 'send', 'win', 'lose'),
      ]),
      category('Capteurs', 'sensing', [
        { type: 'sensing_keypressed', inputs: { KEY_OPTION: { shadow: sensingKey } } },
        'game_ground',
        'game_touch',
        'game_left',
        ...group('Entrées', 'drive'),
      ]),
      category('Apparence', 'looks', ['looks_show', 'looks_hide', numbers('game_setsize', { SIZE: 100 })]),
      category('Animations', 'looks', group('Animations')),
      category('Sons', 'sounds', group('Sons')),
      category('Physique', 'motion', group('Physique', 'jump', 'grounded')),
      category('Objets', 'looks', group('Objets', 'count')),
      category('Terrain', 'sensing', group('Terrain')),
      category('Caméra', 'looks', group('Caméra')),
      category('Variables', 'data', group('Variables')),
      category('Listes', 'data', group('Listes')),
      category('Vecteurs', 'operators', group('Vecteurs')),
      category('Opérateurs', 'operators', [
        ...['equals', 'gt', 'lt'].map((op) => numbers('operator_' + op, { OPERAND1: 0, OPERAND2: 1 })),
        'operator_and',
        'operator_or',
        'operator_not',
        ...['add', 'subtract', 'multiply', 'divide'].map((op) => numbers('operator_' + op, { NUM1: 1, NUM2: 1 })),
        ...group('Logique', 'and', 'or', 'not', 'equal', 'less', 'greater'),
        ...group('Calculs', 'add', 'subtract', 'multiply', 'divide'),
      ]),
    ],
  };
}
