import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePubRates, pubRatesCap, renderPubRatesExplorer } from '../src/explorers/pub-rates.mjs';

test('reproduces the published Treasury £30k to £39k example', () => {
  const result = calculatePubRates();
  assert.equal(result.previousBill, 8982);
  assert.equal(result.gross, 14898);
  assert.equal(Math.round(result.afterProtection), 10329);
  assert.equal(Math.round(result.finalBill), 8780);
  assert.equal(Math.round(result.billChange), -202);
  assert.ok(result.finalBill < result.previousBill);
});

test('£800 wins over the percentage for a smaller pub', () => {
  const result = calculatePubRates({ oldRv: 15000, newRv: 20000 });
  assert.equal(result.previousBill, 4491);
  assert.equal(result.ssbIncrease, 800);
  assert.equal(result.afterProtection, 5291);
  assert.equal(Math.round(result.finalBill), 4497);
});

test('RHL multiplier changes at £51,000; cap bands include their upper boundary', () => {
  assert.equal(calculatePubRates({ newRv: 50999 }).multiplier, .382);
  assert.equal(calculatePubRates({ newRv: 51000 }).multiplier, .43);
  assert.equal(pubRatesCap(20000), .05);
  assert.equal(pubRatesCap(20001), .15);
  assert.equal(pubRatesCap(100000), .15);
  assert.equal(pubRatesCap(100001), .30);
});

test('protection does not raise a bill when the new valuation falls', () => {
  const result = calculatePubRates({ oldRv: 100000, newRv: 15000 });
  assert.equal(result.protectionAmount, 0);
  assert.equal(result.afterProtection, 15000 * .392);
  assert.ok(Math.abs(result.finalBill - 4998) < .000001);
});

test('the 1p supplement is included before protection, never added after it', () => {
  const result = calculatePubRates();
  assert.equal(result.normalCharge, 15288);
  assert.ok(Math.abs(result.finalBill - (8982 * 1.15 * .85)) < .000001);
  assert.equal(result.normalCharge - result.protectionAmount, result.afterProtection);
});

test('removing policies is marked hypothetical and preserves correct relief order', () => {
  const noProtection = calculatePubRates({ protection: false });
  assert.equal(noProtection.afterProtection, noProtection.normalCharge);
  assert.ok(Math.abs(noProtection.finalBill - 15288 * .85) < .000001);
  assert.equal(noProtection.hypothetical, true);
  const noPubRelief = calculatePubRates({ pubRelief: false });
  assert.equal(noPubRelief.finalBill, noPubRelief.afterProtection);
  assert.equal(noPubRelief.hypothetical, true);
});

test('out-of-scope or invalid inputs do not silently produce a rates quote', () => {
  for (const oldRv of [0, 14999, 200001, NaN, Infinity]) assert.throws(() => calculatePubRates({ oldRv }), RangeError);
  assert.throws(() => calculatePubRates({ protection: 'false' }), TypeError);
});

test('published HTML contains the complete worked result and a method without JavaScript', () => {
  const html = renderPubRatesExplorer();
  assert.match(html, /£8,780/);
  assert.match(html, /id="pub-model-method"/);
  assert.match(html, /data-explorer="pub-rates"/);
  assert.match(html, /outside London/);
});
