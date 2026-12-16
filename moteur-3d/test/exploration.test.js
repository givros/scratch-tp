import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { startLessons, construction, lessonSteps, lessonCount } from '../src/lessons/courses.js';
import { checkStep, containsStack } from '../src/lessons/check.js';
import { parseGlb } from '../src/glb.js';
import { additionalObject, readProject } from '../src/project.js';
import { createRuntime } from '../src/runtime.js';
import { designatePlayer } from '../src/player.js';
import { createMap, fitToGround, stroke, tileIndex, supportHeight } from '../src/terrain.js';

const activities = [
  ['island', 17, 13],
  ['mill', 21, 15],
  ['adventure', 15, 21],
];

async function loadAsset(id, t) {
  if (id === 'island') return null;
  const mill = id === 'mill';
  const file = mill ? 'windmill' : 'pilot';
  const data = await readFile(new URL('../src/assets/' + file + '.glb', import.meta.url));
  // The windmill uses an embedded texture. Node has no image decoder.
  if (mill) {
    globalThis.self = globalThis;
    globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
    t.after(() => {
      delete globalThis.createImageBitmap;
      delete globalThis.self;
    });
  }
  const model = await parseGlb(data);
  t.after(() => model.dispose());
  return {
    id: 'a'.repeat(64),
    name: mill ? 'Moulin' : 'Nova',
    bytes: data.length,
    size: model.size,
    clips: model.clips,
  };
}

function build(p, asset, cards, width, depth) {
  const { id } = p.tutorial;
  const island = id === 'island';
  const pilot = id === 'adventure';
  let i = 0;
  function edit(action) {
    const card = cards[i++];
    assert.equal(lessonSteps(id, p).length, cards.length, 'code available before ' + card.title);
    assert.equal(card.check(p), false, 'already accepted ' + card.title);
    action(card.marks);
    assert.ok(card.check(p), card.title + ' ' + card.missing);
    p.tutorial.index = p.tutorial.completed = i;
    assert.ok(
      p.objects.every((o) => !o.script.blocks),
      'unexpected code in ' + card.title,
    );
  }
  function draw(mode, material, size, height, shape = 'square') {
    edit((marks) => {
      const [a, b = a] = marks?.map(([x, z]) => tileIndex(p.map, x, z)) ?? [0];
      assert.ok(stroke(p.map, a, b, { mode, size, material, height, shape }), cards[i - 1].title);
    });
  }
  function place(...kinds) {
    edit((marks) =>
      marks.forEach(([x, z], index) => {
        const kind = kinds[index] ?? kinds[0];
        if (kind === 'glb') p.assets = [{ name: asset.name, id: asset.id, bytes: asset.bytes }];
        p.objects.push(additionalObject(p.objects, kind, null, p.map, asset, { x, z }));
      }),
    );
  }
  const last = () => p.objects.at(-1);
  function adjust(changes) {
    edit(() => fitToGround(Object.assign(last(), changes), p.map));
  }
  for (const card of cards) {
    assert.equal(card.actor, null);
    assert.equal(card.editOnly, true);
    assert.ok(['Terrain', 'Objets', 'Personnage'].includes(card.phase));
    assert.deepEqual(card.stacks, []);
    assert.ok(card.actions.length >= 2 && card.test && card.hint && card.why && card.missing);
    assert.equal(card.check(p), false, card.title);
  }
  edit(() => (p.map = createMap(width, depth)));
  if (island) {
    draw('fill', 'water');
    draw('line', 'sand', 9, 0, 'circle');
    draw('line', 'grass', 7, 0, 'circle');
    draw('line', 'path', 1);
    draw('level', null, 3, 1);
    draw('ramp', null, 3, 1);
    place('tree');
    place('crate');
    place('crystal');
    place('crystal');
    place('crystal');
  } else {
    draw('line', 'sand', 5);
    draw('line', 'water', 3);
    draw('line', 'path', 3);
    draw('rectangle', 'wood');
    if (pilot) {
      draw('level', null, 5, 1.5);
      draw('ramp', null, 3, 1.5);
      place('lamp');
      place('tree');
      place('chest');
      place('flag');
      place('coin');
    } else {
      draw('level', null, 3, 1);
      draw('ramp', null, 3, 1);
      draw('ramp', null, 3, 1);
      draw('level', null, 5, 1);
      place('tree');
      place('flag', 'rock');
      place('crystal');
      place('glb');
      adjust({ yaw: -15, scale: 2 });
    }
  }
  place(pilot ? 'glb' : 'robot');
  adjust({ name: 'Nova', yaw: pilot ? 180 : 90 });
  adjust({ scale: pilot ? 0.9 : 1.1 });
  edit(() => designatePlayer(p.objects, last()));
  assert.equal(i, cards.length);
  for (const o of p.objects) {
    assert.equal(o.y, supportHeight(p.map, o), o.name);
    assert.equal(o.y, supportHeight(p.map, o, true), o.name);
  }
  for (const card of cards) assert.ok(card.check(p), card.title);
}

function assemble(actor, stacks) {
  actor.script.blocks ??= { languageVersion: 0, blocks: [] };
  const all = actor.script.blocks.blocks;
  for (const stack of stacks) {
    const index = all.findIndex((s) => containsStack(stack, s));
    all[index === -1 ? all.length : index] = structuredClone(stack);
  }
}

for (const [id, width, depth] of activities) {
  test(id + ' can be built from scratch, programmed and played in lesson order', async (t) => {
    const empty = startLessons(id);
    assert.deepEqual(empty.objects, []);
    assert.equal(empty.decor, 'studio');
    assert.ok(!empty.map && !empty.assets?.length);
    const cards = construction(empty);
    const total = lessonCount(empty);
    build(empty, await loadAsset(id, t), cards, width, depth);
    const p = readProject(JSON.stringify(empty));
    const code = lessonSteps(id, p).slice(cards.length);
    assert.equal(total, cards.length + code.length);
    assert.equal(code.length, id === 'island' ? 5 : 7);
    assert.ok(cards.length >= 16 && cards.length + code.length >= 20);
    for (const [index, card] of code.entries()) {
      const actor = p.objects.find((o) => o.id === card.actor);
      assemble(actor, card.stacks);
      if (id === 'adventure' && index === 6) {
        assert.equal(card.check(p), false);
        let source = actor;
        for (const z of [0, -3, -6]) {
          source = additionalObject(p.objects, 'coin', source, p.map);
          p.objects.push(source);
          fitToGround(Object.assign(source, { x: 0, z }), p.map);
        }
      }
      const saved = readProject(JSON.stringify(p));
      for (const earlier of [...cards, ...code.slice(0, index + 1)]) {
        const result = checkStep(earlier, saved);
        assert.ok(result.ok, earlier.title + ' ' + result.message);
      }
      const game = createRuntime(saved.objects, undefined, saved.map);
      const live = game.objects.find((o) => o.id === actor.id);
      const player = game.objects.find((o) => o.player);
      let observed = false,
        sounds = 0,
        highest = 0;
      game.audio = {
        play() {
          sounds++;
        },
      };
      function run(frames, ...keys) {
        for (let i = 0; i < frames; i++) {
          game.step(1 / 60, new Set(keys), 0);
          highest = Math.max(highest, player.y);
          observed ||= card.observe(game, live, saved);
        }
      }
      run(2);
      if (id === 'island') {
        if (index === 0) run(1, 'space');
        else {
          run(45, 'right arrow');
          if (index >= 2) assert.equal(game.score, 1);
          if (index >= 3) {
            run(30, 'down arrow');
            run(30, 'up arrow');
            run(90, 'right arrow');
            assert.equal(game.score, 3);
            assert.equal(sounds, 3);
            assert.equal(highest, 1);
          }
          if (index === 4) assert.equal(game.outcome, 'win');
        }
      } else if (id === 'mill') {
        if (index <= 2) {
          if (index >= 1) run(15, 'p');
          if (index === 2) {
            assert.equal(observed, false);
            run(2, 'r');
          }
        } else if (index === 3) {
          run(2, 'p');
          run(165, 'right arrow');
          assert.equal(highest, 1);
          assert.ok(player.x > 4.5);
          assert.equal(game.objects.find((o) => o.kind === 'glb').animation.playing, false);
        } else if (index === 4) run(1, 'space');
        else {
          run(30, 'up arrow');
          assert.equal(game.score, 1);
          run(30, 'down arrow');
          run(165, 'right arrow');
          run(30, 'down arrow');
          run(30, 'up arrow');
          run(45, 'right arrow');
          assert.equal(game.score, 3);
          if (index === 6) assert.equal(game.outcome, 'win');
        }
      } else {
        if (index === 0) {
          const withAngle = (pitch) => ({ camera: { ...game.camera, pitch } });
          assert.equal(card.observe(withAngle(15), live, saved), false);
          assert.match(card.waiting, /angle.+30/);
          assert.equal(card.observe(withAngle(29), live, saved), true);
        }
        if (index === 1) run(20, 'up arrow', 'shift');
        if (index === 2) run(1, 'space', 'up arrow', 'shift');
        if (index === 3) run(20, 'up arrow');
        if (index >= 4) {
          run(200, 'up arrow', 'shift');
          assert.equal(highest, 1.5);
          assert.equal(game.score, [0, 1, 4][index - 4]);
        }
      }
      assert.ok(observed, card.title);
    }
  });
}
