import test from 'node:test';
import assert from 'node:assert/strict';
import { validateFragmentLinks } from '../src/topic-links.mjs';

test('all in-page links require a single real destination', () => {
  assert.doesNotThrow(() => validateFragmentLinks('<a href="#target">Read</a><h3 id="target">Explanation</h3>', 'topic'));
  assert.throws(() => validateFragmentLinks('<a href="#missing">Read</a><p data-id="missing">No anchor</p>', 'topic'), /exactly one rendered destination/);
  assert.throws(() => validateFragmentLinks('<p id="same"></p><p id="same"></p>', 'topic'), /duplicate rendered anchor/);
  assert.doesNotThrow(() => validateFragmentLinks('<a href="../other/#target">Other page</a>', 'topic'));
});
