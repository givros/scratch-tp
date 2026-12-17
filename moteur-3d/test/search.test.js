import test from 'node:test';
import assert from 'node:assert/strict';
import { matchingBlocks, normalizeSearch, searchTerms } from '../src/search.js';

test('search accepts unaccented words, decomposed accents and both apostrophes', () => {
  assert.equal(normalizeSearch('  COMÈTE  '), 'comete');
  assert.equal(normalizeSearch('Come\u0300te'), 'comete');
  assert.deepEqual(searchTerms('L’île aux cristaux'), searchTerms(" l'ile  AUX cristaux "));
});

test('search splits words and ignores whitespace-only filters', () => {
  assert.deepEqual(searchTerms('  Caméra    3D  '), ['camera', '3d']);
  assert.deepEqual(searchTerms('   '), []);
});

test('block names outrank examples while program searches respect execution order', () => {
  const timer = { label: 'toutes les … secondes', keywords: 'fait sauter le personnage' };
  const motion = { label: 'sauter avec la touche espace' };
  const jump = { title: 'Sauter', label: 'sauter de 1.8 unités' };
  const entries = [timer, motion, jump];
  assert.deepEqual(matchingBlocks(entries, 'SAUTER'), [jump, motion, timer]);
  assert.deepEqual(matchingBlocks(entries, 'sauter', true), entries);
  assert.deepEqual(matchingBlocks(entries, 'unites sauter'), [jump]);
  assert.deepEqual(matchingBlocks(entries, 'autre'), []);
  assert.deepEqual(matchingBlocks(entries, ''), entries);
});
