import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT_PRESETS, projectCourtCases, requiredCourtCompletions, quartersToCourtTarget, courtHistoricalResidual } from '../src/explorers/courts.mjs';

test('matching incoming cases preserves the accumulated caseload', () => {
  const projection = projectCourtCases({ starting: 80829, arrivals: 28234, completions: 28234, quarters: 20 });
  assert.equal(projection.length, 21);
  assert.ok(projection.every(point => point.open === 80829));
});

test('selected quarter yields the correct conditional two-year projection', () => {
  const projection = projectCourtCases({ ...COURT_PRESETS[0], quarters: 8 });
  assert.equal(projection[8].open, 84005);
});

test('completions cannot remove more cases than are available', () => {
  const projection = projectCourtCases({ starting: 5, arrivals: 2, completions: 20, quarters: 2 });
  assert.deepEqual(projection.map(({ open, completed }) => ({ open, completed })), [
    { open: 5, completed: 0 }, { open: 0, completed: 7 }, { open: 0, completed: 2 },
  ]);
});

test('reverse solving reaches the chosen target and rounding up does not overshoot it', () => {
  const input = { starting: 80829, target: 60000, arrivals: 28234, quarters: 8 };
  const required = requiredCourtCompletions(input);
  assert.equal(required, 30837.625);
  assert.equal(projectCourtCases({ ...input, completions: required })[8].open, input.target);
  assert.ok(projectCourtCases({ ...input, completions: Math.ceil(required) })[8].open <= input.target);
  assert.ok(projectCourtCases({ ...input, completions: Math.floor(required) })[8].open > input.target);
});

test('target horizon handles no improvement and targets already met', () => {
  assert.equal(quartersToCourtTarget({ starting: 80000, target: 60000, arrivals: 28000, completions: 28000 }), null);
  assert.equal(quartersToCourtTarget({ starting: 80000, target: 60000, arrivals: 28000, completions: 30000 }), 10);
  assert.equal(quartersToCourtTarget({ starting: 50000, target: 60000, arrivals: 28000, completions: 28000 }), 0);
});

test('historical stocks are preserved with a disclosed residual', () => {
  assert.equal(courtHistoricalResidual({ opening: 80437, arrivals: 28234, completions: 27837, closing: 80829 }), -5);
});

test('invalid assumptions are rejected rather than silently producing misleading outputs', () => {
  assert.throws(() => projectCourtCases({ starting: 10, arrivals: -1, completions: 2 }), RangeError);
  assert.throws(() => projectCourtCases({ starting: 10, arrivals: 1, completions: Infinity }), RangeError);
  assert.throws(() => projectCourtCases({ starting: 10, arrivals: 1, completions: 2, quarters: 2.5 }), RangeError);
  assert.throws(() => requiredCourtCompletions({ starting: 10, target: 5, arrivals: 1, quarters: 0 }), RangeError);
});
