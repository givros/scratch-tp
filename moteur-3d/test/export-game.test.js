import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile as readBytes } from 'node:fs/promises';
import { gameFile, gameDocument } from '../src/export-game.js';
import { gameControls, mapped } from '../src/game-controls.js';
import { starterProject } from '../src/example.js';
import { addLevel, levelAt } from '../src/levels.js';
import { readFile, prepareAudio } from '../src/files.js';
import { studioBlock } from '../src/studio-blocks.js';
import { gameExample } from '../src/lessons/game-examples.js';
import { condition, stack } from '../src/lessons/code-steps.js';

const player = {
  js: 'const x = "</script>";',
  css: 'p::before{content:"</style>"}',
  licenses: '</template><b>License</b>',
};

test('only the playable project is embedded and titles, licenses and scripts cannot end their containers', async () => {
  const project = starterProject();
  project.title = 'Été 🎮 & </title><script>window.injected=1';
  project.initialView = 'front';
  project.tutorial = { id: 'nova', completed: 2, index: 2 };
  project.assets = [{ id: 'a'.repeat(64), name: 'Unused', bytes: 42 }];
  const before = structuredClone(project);
  const html = await gameDocument(gameFile(project), project.title, player);
  assert.deepEqual(project, before);
  assert.match(html.type, /^text\/html/);
  const text = await html.text();
  assert.match(text, /Été 🎮 &amp; &lt;\/title&gt;&lt;script&gt;/);
  assert.match(text, /&lt;\/template&gt;&lt;b&gt;License/);
  assert.equal(text.match(/<\/script>/gi).length, 2);
  assert.equal(text.match(/<\/style>/gi).length, 1);
  const data = text.match(/type="application\/octet-stream">([^<]+)</)[1];
  const loaded = await readFile(new Blob([Buffer.from(data, 'base64')]));
  assert.equal(loaded.project.title, project.title);
  assert.equal(loaded.project.tutorial, undefined);
  assert.equal(loaded.project.initialView, 'front');
  assert.deepEqual(loaded.project.assets, []);
  assert.deepEqual(loaded.project.objects, project.objects);
});

test('large binary payloads are chunked losslessly with monotonic progress and can be cancelled', async () => {
  const bytes = Buffer.alloc(1024 * 1024 + 17);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i & 255;
  const file = new Blob([bytes]);
  const progress = [];
  const text = await (await gameDocument(file, 'Test', player, (v) => progress.push(v))).text();
  const parts = [...text.matchAll(/type="application\/octet-stream">([^<]+)</g)].map((m) =>
    Buffer.from(m[1], 'base64'),
  );
  assert.ok(parts.length > 1);
  assert.deepEqual(Buffer.concat(parts), bytes);
  assert.ok(progress.every((n, i) => n > (progress[i - 1] ?? 0)));
  assert.equal(progress.at(-1), 100);
  await assert.rejects(
    gameDocument(file, 'Test', player, () => {
      throw new DOMException('Cancelled', 'AbortError');
    }),
    { name: 'AbortError' },
  );
});

test('identify the empty level even when a different one is selected', () => {
  assert.throws(() => gameFile({ objects: [] }), /Ajoute un objet/);
  const project = starterProject();
  addLevel(project);
  addLevel(project);
  project.objects = starterProject().objects;
  assert.throws(() => gameFile(project), /niveau 2 est vide/);
});

test('a sound in an inactive level survives export and the unused library is excluded', async (t) => {
  const data = await readBytes(new URL('../src/assets/bells.wav', import.meta.url));
  const wav = await prepareAudio(new File([data], 'Bells.wav'));
  t.after(() => wav.dispose());
  const { id, name, bytes, type, mime } = wav;
  const project = starterProject();
  project.assets = [
    { id, name, bytes, type, mime },
    { id: 'a'.repeat(64), name: 'Unused', bytes, type, mime },
  ];
  const music = studioBlock('loopMusic');
  project.objects[0].script.blocks.blocks.push(stack(studioBlock('start'), music));
  project.initialView = 'top';
  addLevel(project);
  project.initialView = 'perspective';
  project.objects = starterProject().objects;
  const resources = new Map([[id, wav]]);
  for (const selector of ['0', id]) {
    music.inputs.sound.shadow.fields.value = selector;
    const loaded = await readFile(gameFile(project, resources));
    t.after(() => loaded.assets.get(id).dispose());
    assert.equal(loaded.project.level, 1);
    assert.equal(levelAt(loaded.project, 0).initialView, 'top');
    assert.equal(levelAt(loaded.project, 1).initialView, 'perspective');
    assert.deepEqual([...loaded.assets.keys()], [id]);
    assert.deepEqual(loaded.assets.get(id).data, new Uint8Array(data));
    assert.deepEqual(levelAt(loaded.project, 0).objects[0].script.blocks.blocks.at(-1).next.block, music);
  }
  assert.throws(() => gameFile(project), /Bells/);
});

test('the standalone controls follow edited key events and identify custom level switches', async () => {
  const project = await gameExample('penalty');
  const player = project.objects.find((o) => o.player);
  const shoot = player.script.blocks.blocks.find((block) => block.type === 'studio_playerJump');
  shoot.fields.key = 'k';
  player.script.blocks.blocks.push(stack(studioBlock('key', { key: 'n' }), studioBlock('nextLevel')));
  const { commands } = gameControls(project.objects, { standalone: true });
  assert.deepEqual(
    commands.filter(([key]) => ['K', 'R', 'N'].includes(key)),
    [
      ['K', 'Tirer'],
      ['R', 'Replacer'],
      ['N', 'Changer de niveau'],
    ],
  );
  assert.equal(mapped({ key: 'ArrowRight' }), 'right arrow');
  assert.equal(mapped({ key: ' ' }), 'space');
  assert.equal(mapped({ key: 'K' }), 'k');
});

test('the paint shortcut follows the held key in its own condition and disappears when disconnected', () => {
  const held = studioBlock('held', { key: 'p' });
  const button = condition(held, studioBlock('paintForward'));
  const actor = starterProject().objects[0];
  actor.player = true;
  actor.script.blocks.blocks = [stack(studioBlock('playerTick'), studioBlock('paintPointer'), button)];
  for (const standalone of [true, false]) {
    const hint = () => gameControls([actor], { standalone }).commands.find(([, caption]) => caption === 'Peindre')[0];
    held.fields.key = 'p';
    assert.equal(hint(), 'Clic / P');
    held.fields.key = 'e';
    assert.equal(hint(), 'Clic / E');
    delete button.inputs.CONDITION;
    assert.equal(hint(), 'Clic');
    button.inputs.CONDITION = { block: held };
  }
});
