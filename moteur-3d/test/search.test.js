import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSearch, searchTerms } from '../src/search.js';

test('search accepts unaccented words, decomposed accents and both apostrophes', () => {
  assert.equal(normalizeSearch('  COMÈTE  '), 'comete');
  assert.equal(normalizeSearch('Come\u0300te'), 'comete');
  assert.deepEqual(searchTerms('L’île aux cristaux'), searchTerms(" l'ile  AUX cristaux "));
});

test('search splits words and ignores whitespace-only filters', () => {
  assert.deepEqual(searchTerms('  Caméra    3D  '), ['camera', '3d']);
  assert.deepEqual(searchTerms('   '), []);
});
