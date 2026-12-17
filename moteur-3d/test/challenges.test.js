import test from 'node:test';
import assert from 'node:assert/strict';
import { toolbox } from '../src/palette.js';
import { numbers } from '../src/blocks.js';
import { walkBlocks } from '../src/player.js';
import { studioBlock as b } from '../src/studio-blocks.js';
import { createRuntime } from '../src/runtime.js';
import { readProject } from '../src/project.js';
import { challengesFor } from '../src/lessons/challenges.js';
import { courses, guidedProject, lessonCount, lessonSteps } from '../src/lessons/courses.js';
import { containsStack } from '../src/lessons/check.js';
import { applySetup } from '../src/lessons/quick-setup.js';
import { stack, condition } from '../src/lessons/code-steps.js';

const asset = {
  id: 'a'.repeat(64),
  bytes: 64,
  name: 'Model',
  size: { x: 1.14, y: 2, z: 0.83 },
  clips: ['Idle', 'Walk', 'Run', 'Jump'].map((name) => ({ name, duration: 1 })),
};
const reload = (project) => readProject(JSON.stringify(project));
async function complete(id, kind) {
  const project = guidedProject(id, kind ? { kind } : undefined, kind === 'glb' ? asset : undefined);
  for (let i = 0; i < 3; i++) await applySetup(project, i, () => asset);
  const steps = lessonSteps(id, project);
  assert.equal(steps.length, lessonCount(project));
  for (const step of steps.slice(3)) {
    const actor = project.objects.find((o) => o.id === step.actor);
    if (step.copyFrom) actor.script = structuredClone(project.objects.find((o) => o.id === step.copyFrom).script);
    actor.script.blocks ??= { languageVersion: 0, blocks: [] };
    const blocks = actor.script.blocks.blocks;
    for (const next of step.stacks) {
      const match = blocks.findIndex((previous) => containsStack(next, previous));
      blocks[match === -1 ? blocks.length : match] = structuredClone(next);
    }
  }
  project.tutorial.index = project.tutorial.completed = steps.length;
  return reload(project);
}

// Each row plays with actual inputs in the simulation. No runtime property is
// patched to trigger the observer. The two mouse commands target the court.
const up = 'up arrow',
  down = 'down arrow',
  right = 'right arrow',
  left = 'left arrow';
const idle = [[100]];
const jump = [[10], [2, 'space'], [62]];
const goal = [[75, up], [5, 'space'], [165]];
const crystal = [
  [45, right],
  [30, down],
  [30, up],
  [105, right],
];
const flight = [
  [45, up],
  [45, up, 'shift'],
  [60, up, 'f'],
];
const collect = [[90, left], [30, up], [4]];
const track = [[210, up]];
const capture = [[5], [1, 'hit'], [80]];
const routes = {
  's-player': [jump, jump, [...jump, ...jump]],
  's-drive': [
    idle,
    [
      [42, up, right],
      [30, up],
    ],
    [[310, up]],
  ],
  's-kart': [
    [
      [60, up],
      [3, 'r'],
    ],
    [[1, 'r'], [15], [1, 'r'], [5]],
    [[1, 'r'], ...track],
  ],
  's-run': [
    [[350, right]],
    [
      [30, right],
      [30, left],
    ],
    [[380]],
  ],
  's-spin': [[[2, 'm'], [15], [3, 'r']], [[5, 'c'], [70]], [[290]]],
  's-animation': [
    [[6, 'v']],
    [
      [6, 'v'],
      [5, 'n'],
    ],
    [[2, 't'], [140]],
  ],
  's-paint': [
    [[60, up], ...jump],
    [[15, 'f'], [15], [5, 'e']],
    [
      [210, up, 'f'],
      [180, right, 'f'],
    ],
  ],
  adventure: [track, track, [[300, up, 'shift']]],
  island: [crystal, crystal, crystal],
  mill: [
    [[5], [3, 'p']],
    [[5], [3, 'p'], [5, 'r']],
    [[3, 'p'], [5, 'r'], [36, up], [75]],
  ],
  blank: [idle, idle, [[55, right]]],
  paint: [idle, flight, flight],
  race: [track, idle, track],
  run: [[[170]], [[110]], [[330]]],
  penalty: [goal, goal, goal],
  arcade: [capture, Array(5).fill(capture).flat(), [[8], [1, 'miss'], ...capture]],
  survival: [
    [[210]],
    idle,
    [
      [60, up],
      [150, right],
      [120, down],
      [100, left],
    ],
  ],
  escape: [idle, collect, [...collect, [30, down], [180, right], [30, up], [210]]],
};

function play(project, index) {
  const task = challengesFor(project)[index];
  const game = createRuntime(project.objects, undefined, project.map);
  const actor = game.objects.find((o) => o.id === task.actor);
  const attempt = {};
  for (const [frames, ...keys] of routes[project.tutorial.id][index]) {
    const mouse = ['hit', 'miss'].includes(keys[0]);
    const ball = game.objects.find((o) => o.kind === 'ball');
    game.pointer = mouse
      ? {
          pressed: true,
          down: true,
          point: { x: keys[0] === 'hit' ? ball.x : -4, y: 0, z: keys[0] === 'hit' ? ball.z : 1 },
        }
      : { pressed: false, down: false, point: null };
    for (let i = 0; i < frames && !game.outcome; i++) {
      game.step(1 / 60, new Set(mouse ? [] : keys), 0);
      if (task.observe(game, actor, attempt)) return true;
    }
  }
  return false;
}

const say = (message) => b('message', { message });
const key = (KEY_OPTION) => ({ type: 'event_whenkeypressed', fields: { KEY_OPTION } });

const wait = (DURATION) => numbers('control_wait', { DURATION });
const end = (RESULT) => ({ type: 'game_end', fields: { RESULT } });
const points = (VALUE) => numbers('game_scoreadd', { VALUE });
const display = (value, slot = 'one', label = 'Points') => b('displayValue', { value, slot, label });
const score = { type: 'game_score' };
function compare(type, left, n) {
  const block = numbers('operator_' + type, { OPERAND1: 0, OPERAND2: n });
  block.inputs.OPERAND1.block = left;
  return block;
}
function either(test, first, second) {
  const block = condition(test, first);
  block.type = 'control_if_else';
  block.inputs.SUBSTACK2 = { block: second };
  return block;
}
function append(block, ...actions) {
  while (block.next) block = block.next.block;
  block.next = { block: stack(...actions) };
}
function solve(project, i) {
  const task = challengesFor(project)[i];
  const actor = project.objects.find((o) => o.id === task.actor);
  const stacks = actor.script.blocks.blocks;
  const blocks = stacks.flatMap((hat) => [...walkBlocks(hat)]);
  const find = (type) => blocks.find((v) => v.type === type);
  const add = (...parts) => stacks.push(stack(...parts));
  const when = (k) => stacks.find((v) => v.fields?.key === k || v.fields?.KEY_OPTION === k);
  const repeat = (...parts) => add(b('tick'), ...parts);
  const start = (...parts) => add({ type: 'event_whenflagclicked' }, ...parts);
  switch (project.tutorial.id) {
    case 's-player':
      if (!i) append(when('space'), say('Hop !'));
      if (i === 1) append(find('studio_landed'), say('Au sol'));
      if (i === 2) {
        append(find('studio_landed'), b('increment', { name: 'sauts', delta: 1 }));
        repeat(display(b('getNumber', { name: 'sauts' })));
      }
      break;
    case 's-drive':
      if (!i) start(say('Prends la pièce'));
      if (i === 1) append(find('studio_scoreChanged'), say('Au drapeau !'));
      if (i === 2) {
        const card = blocks.find((v) => v.type === 'control_if' && v.inputs.CONDITION.block.type === 'operator_equals');
        card.type = 'control_if_else';
        card.inputs.SUBSTACK2 = { block: end('lose') };
      }
      break;
    case 's-kart':
      if (!i) append(when('r'), say('Retour au départ'));
      if (i === 1) {
        append(when('r'), points(1));
        Object.assign(find('studio_displayText'), display(score, 'three'));
      }
      if (i === 2)
        find('studio_raceFinished').next = { block: either(compare('equals', score, 0), end('win'), end('lose')) };
      break;
    case 's-run':
      if (!i) find('studio_collect').inputs.points.shadow.fields.NUM = 5;
      if (i === 1) repeat(either(compare('equals', b('raceLane'), 3), say('À droite'), say('Cherche la pièce')));
      if (i === 2) repeat(condition(compare('gt', b('raceDistance'), 20), end('lose')));
      break;
    case 's-spin':
      if (!i) add(key('m'), numbers('game_setsize', { SIZE: Math.max(10, Math.round(actor.scale * 50)) }));
      if (i === 1) add(key('c'), { type: 'looks_hide' }, wait(1), { type: 'looks_show' });
      if (i === 2) {
        const block = numbers('game_setsize', { SIZE: 100 });
        block.inputs.SIZE.block = b('wave', { min: 50, max: 150, seconds: 4 });
        repeat(block);
      }
      break;
    case 's-animation':
      if (!i) add(key('v'), b('setAnimationSpeed', { speed: 2 }));
      if (i === 1) repeat(display(b('animationState', { output: 'speed' })));
      if (i === 2) add(key('t'), b('setAnimationSpeed', { speed: 0.5 }), wait(2), b('setAnimationSpeed', { speed: 1 }));
      break;
    case 's-paint':
      if (!i) add(b('landed'), b('paintHere', { radius: 2 }));
      if (i === 1) add(key('e'), b('clearPaint'));
      if (i === 2) find('operator_gt').inputs.OPERAND2.shadow.fields.NUM = 10;
      break;
    case 'blank':
      if (!i) start(b('startClock', { seconds: 20 }));
      if (i === 1) repeat(display(b('timeLeft')));
      if (i === 2) append(find('studio_scoreChanged'), b('adjustClock', { seconds: 5 }));
      break;
    case 'adventure':
      if (!i) repeat(b('displayBar', { value: score, max: 4 }));
      if (i === 1) add(b('scoreChanged'), condition(compare('equals', score, 2), say('À mi-chemin')));
      if (i === 2) append(find('studio_scoreChanged'), condition(compare('equals', score, 4), end('win')));
      break;
    case 'island':
      if (!i) {
        const pickup = find('game_collect');
        pickup.next = { block: stack(points(1), pickup.next.block) };
      }
      if (i === 1) repeat(display({ type: 'game_left', fields: { KIND: 'crystal' } }), display(score, 'two'));
      if (i === 2) {
        const last = blocks.filter((v) => v.type === 'control_if').at(-1);
        last.inputs.SUBSTACK.block = stack(points(3), end('win'));
      }
      break;
    case 'mill':
      if (!i) append(when('p'), say('Pause'));
      if (i === 1) append(when('r'), b('setAnimationSpeed', { speed: 2 }), say('Vent fort'));
      if (i === 2)
        add(
          b('scoreChanged'),
          b('pauseAnimation'),
          wait(1),
          b('setAnimationSpeed', { speed: 1 }),
          b('resumeAnimation'),
        );
      break;
    case 'paint':
      if (!i) find('studio_setTeam').fields.team = 'blue';
      if (i === 1) repeat(condition(b('isRunning'), b('paintHere', { radius: 1 })));
      if (i === 2)
        repeat(either(compare('gt', b('coverage', { team: 'blue' }), 5), say('Zone conquise'), say('Couvre le sol')));
      break;
    case 'race':
      if (!i) append(find('studio_gatePassed'), b('boostKart', { seconds: 2 }));
      if (i === 1) start(b('startClock', { seconds: 30 }));
      if (i === 2) {
        append(find('studio_gatePassed'), b('adjustClock', { seconds: 5 }));
        Object.assign(
          blocks.find((v) => v.type === 'studio_displayText' && v.fields.slot === 'three'),
          display(b('timeLeft'), 'three'),
        );
      }
      break;
    case 'run':
      if (!i) {
        find('studio_setNumber').inputs.value.shadow.fields.NUM = 4;
        for (const bar of blocks.filter((v) => v.type === 'studio_displayBar')) bar.inputs.max.shadow.fields.NUM = 4;
      }
      if (i === 1)
        append(
          find('studio_scoreChanged'),
          condition(compare('equals', score, 2), b('increment', { name: 'vies', delta: 1 })),
        );
      if (i === 2) repeat(condition(compare('gt', b('raceDistance'), 30), end('win')));
      break;
    case 'penalty':
      if (!i) append(find('studio_enterMaterial'), say('But !'));
      if (i === 1) append(find('studio_enterMaterial'), b('adjustClock', { seconds: 5 }));
      if (i === 2) append(find('studio_enterMaterial'), wait(1), b('stop'), numbers('game_goto', { X: 0, Y: 0, Z: 0 }));
      break;
    case 'arcade':
      if (!i) find('game_scoreadd').inputs.VALUE.shadow.fields.NUM = 2;
      if (i === 1) find('operator_gt').inputs.OPERAND2.shadow.fields.NUM = 9;
      if (i === 2) {
        const touch = blocks.find((v) => v.type === 'control_if' && v.inputs.CONDITION.block.type === 'game_touch');
        touch.type = 'control_if_else';
        touch.inputs.SUBSTACK2 = { block: b('adjustClock', { seconds: -1 }) };
      }
      break;
    case 'escape':
      if (!i) start(say('Cherche à gauche'));
      if (i === 1) repeat(display(score, 'one', 'Clé'));
      if (i === 2) append(find('studio_receive'), wait(3), { type: 'looks_show' });
      break;
    case 'survival':
      if (!i) find('studio_timer').inputs.seconds.shadow.fields.NUM = 3;
      if (i === 1) Object.assign(find('studio_displayValue'), b('displayBar', { value: b('timeLeft'), max: 15 }));
      if (i === 2) repeat(condition(compare('gt', b('cloneCount', { kind: 'ball' }), 1), say('Alerte !')));
      break;
  }
}

const types = new Set(toolbox().contents.flatMap((category) => category.contents.map((v) => v.type)));
for (const id of Object.keys(courses)) {
  test(id + ' has three successive challenges verified against the running game', async () => {
    let project = await complete(id);
    const tasks = challengesFor(project);
    assert.equal(tasks.length, 3);
    for (const [i, task] of tasks.entries()) {
      project.tutorial.challenge = i + 1;
      assert.ok(task.title && task.goal && task.test && task.hints.length === 2 && task.focus.length > 0);
      for (const type of task.focus) assert(types.has(type), type + ' is not in the palette');
      assert.equal(play(project, i), false, task.title + ' must require a change');
      solve(project, i);
      project = reload(project);
      assert.equal(project.tutorial.challenge, i + 1);
      assert.equal(play(project, i), true, task.title + ' must accept the extra behaviour');
      project.tutorial.challenges = i + 1;
      project = reload(project);
      assert.equal(project.tutorial.challenges, i + 1);
    }
  });
}

test('challenge controls track the custom model instead of a default object', async () => {
  for (const [id, kind] of [
    ['s-player', 'robot'],
    ['s-animation', 'glb'],
    ['s-spin', 'barrel'],
    ['s-drive', 'kart'],
    ['s-drive', 'tree'],
    ['s-paint', 'glb'],
    ['s-kart', 'glb'],
    ['s-run', 'glb'],
  ]) {
    const project = await complete(id, kind);
    for (const [i, task] of challengesFor(project).entries()) {
      const subject = project.objects.find((o) => o.id === task.actor);
      assert.equal(subject.kind, id === 's-drive' && kind === 'tree' ? 'robot' : kind);
      solve(project, i);
      assert.ok(play(project, i), id + ' with ' + kind + ' / ' + task.title);
    }
  }
});

test('a penalty should not reward a script where the player can only lose', async () => {
  for (const id of ['s-drive', 's-kart']) {
    const project = await complete(id);
    for (let i = 0; i < 3; i++) solve(project, i);
    const player = project.objects.find((o) => o.player);
    for (const hat of player.script.blocks.blocks)
      for (const block of walkBlocks(hat)) {
        if (block.type === 'game_end') block.fields.RESULT = 'lose';
      }
    assert.equal(play(project, 2), false);
  }
});
