import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { gameBlocks, validateScript } from '../src/blocks.js';
import { KINDS, specFor } from '../src/catalog.js';
import { makeProp } from '../src/props.js';
import { disposeTree } from '../src/shapes.js';

const props = ['coin', 'heart', 'spring', 'barrel', 'chest', 'rock', 'bush', 'lamp', 'football', 'goal'];

test('built-in props keep a ground pivot, matching heights and recolorable meshes', () => {
  for (const kind of props) {
    const spec = specFor({ kind });
    const object = makeProp(kind, spec.color);
    const recolored = makeProp(kind, '#3869ed');
    const bounds = new Box3();
    for (let sample = 0; sample < (object.userData.animate ? 60 : 1); sample++) {
      object.userData.animate?.(sample * 0.216);
      bounds.expandByObject(object, true);
    }
    assert.ok(bounds.min.y > -0.001, kind);
    assert.ok(Math.abs(bounds.max.y - spec.height) < 0.025, kind);
    if (spec.solid) assert.ok(bounds.min.y < 0.005, kind);
    if (spec.box) {
      assert.ok(Math.abs(bounds.max.x - spec.halfX) < 0.01);
      assert.ok(Math.abs(bounds.max.z - spec.halfZ) < 0.01);
    }
    const colors = (root) => root.getObjectByProperty('isMesh', true).geometry.attributes.color.array;
    assert.notDeepEqual(colors(object), colors(recolored), kind);
    disposeTree(object);
    disposeTree(recolored);
  }
});

test('each prop can be selected in Scratch contact, counting and collection blocks', () => {
  for (const type of ['game_touch', 'game_left', 'game_collect']) {
    const menu = gameBlocks.find((entry) => entry.type === type).args0.find((arg) => arg.name === 'KIND');
    for (const kind of props) {
      assert.ok(menu.options.some(([, id]) => id === kind));
      validateScript({ blocks: { blocks: [{ type, fields: { KIND: kind } }] } });
    }
  }
});
