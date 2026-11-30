import { escape, money, percent, renderRange, bindRanges } from './shared.mjs';

export const PUB_RATES_DEFAULTS = Object.freeze({ oldRv: 30000, newRv: 39000, protection: true, pubRelief: true });
export const PUB_RATES_BOUNDS = Object.freeze({ min: 15000, max: 200000 });

/** England outside London. Both valuations are the values on the respective list dates. */
export function pubRatesCap(rateableValue) {
  if (!Number.isFinite(rateableValue) || rateableValue < 0) throw new RangeError('A finite, non-negative rateable value is required.');
  return rateableValue <= 20000 ? 0.05 : rateableValue <= 100000 ? 0.15 : 0.30;
}

/**
 * Annual illustration for an unchanged, occupied, qualifying pub. The previous
 * bill has 40% RHL relief and no other reliefs. The £15k minimum excludes SBRR;
 * the £200k maximum stays below the prior RHL cash cap for a single property.
 * NCA includes the 1p supplement. Protection is applied before pub relief.
 * See MHCLG 2026 SSBR guidance, paragraphs 24–25, 32–34 and 41–43.
 */
export function calculatePubRates(input = {}) {
  const state = { ...PUB_RATES_DEFAULTS, ...input };
  for (const key of ['oldRv', 'newRv']) {
    if (!Number.isFinite(state[key]) || state[key] < PUB_RATES_BOUNDS.min || state[key] > PUB_RATES_BOUNDS.max) {
      throw new RangeError(`${key} must be between £15,000 and £200,000 for this model.`);
    }
  }
  if (typeof state.protection !== 'boolean' || typeof state.pubRelief !== 'boolean') throw new TypeError('Policy switches must be boolean.');
  const oldMultiplier = state.oldRv < 51000 ? 0.499 : 0.555;
  const multiplier = state.newRv < 51000 ? 0.382 : 0.43;
  const oldGross = state.oldRv * oldMultiplier;
  const previousBill = oldGross * 0.6;
  const gross = state.newRv * multiplier;
  const supplement = state.newRv * 0.01;
  const normalCharge = gross + supplement;
  const capRate = pubRatesCap(state.newRv);
  const transitionalCeiling = oldGross * (1 + capRate);
  const ssbIncrease = Math.max(800, previousBill * capRate);
  const ssbCeiling = previousBill + ssbIncrease;
  const afterTransitional = state.protection ? Math.min(normalCharge, transitionalCeiling) : normalCharge;
  const afterProtection = state.protection ? Math.min(afterTransitional, ssbCeiling) : normalCharge;
  const transitionalRelief = normalCharge - afterTransitional;
  const supportingSmallBusinessRelief = afterTransitional - afterProtection;
  const protectionAmount = normalCharge - afterProtection;
  const pubReliefAmount = afterProtection * (state.pubRelief ? 0.15 : 0);
  const finalBill = afterProtection - pubReliefAmount;
  return {
    ...state, oldMultiplier, multiplier, oldGross, previousBill, gross, supplement,
    normalCharge, capRate, transitionalCeiling, ssbIncrease, ssbCeiling,
    afterTransitional, afterProtection, transitionalRelief,
    supportingSmallBusinessRelief, protectionAmount, pubReliefAmount, finalBill,
    billChange: finalBill - previousBill,
    billChangePercent: (finalBill / previousBill - 1) * 100,
    valuationChangePercent: (state.newRv / state.oldRv - 1) * 100,
    hypothetical: !state.protection || !state.pubRelief,
  };
}

const PRESETS = {
  official: { ...PUB_RATES_DEFAULTS },
  smaller: { oldRv: 15000, newRv: 20000, protection: true, pubRelief: true },
  threshold: { oldRv: 49000, newRv: 51000, protection: true, pubRelief: true },
};
const signedMoney = value => `${value < 0 ? '−' : '+'}${money(Math.abs(value))}`;
const signedPercent = value => `${value < 0 ? '−' : '+'}${percent(Math.abs(value))}`;

function resultMarkup(result) {
  return `<div class="explorer-result"><span>2025/26 bill</span><strong>${money(result.previousBill)}</strong><small>After 40% RHL relief</small></div>
    <div class="explorer-result pub-final-result"><span>2026/27 bill${result.hypothetical ? ' · what if' : ''}</span><strong>${money(result.finalBill)}</strong><small>After the steps shown above</small></div>
    <div class="explorer-result"><span>Change in annual bill</span><strong>${signedMoney(result.billChange)}</strong><small>${signedPercent(result.billChangePercent)} · valuation ${signedPercent(result.valuationChangePercent)}</small></div>`;
}

function mobileOverviewMarkup(result) {
  const maximum = Math.max(result.normalCharge, result.finalBill, 1);
  const stages = [
    { label: 'Gross + 1p supplement', value: result.normalCharge, kind: 'gross' },
    { label: result.protection ? 'After increase protection' : 'Protection switched off', value: result.afterProtection, kind: 'protected' },
    { label: result.pubRelief ? 'After 15% pub relief' : 'Pub relief switched off', value: result.finalBill, kind: 'final' },
  ];
  return `<div class="pub-mobile-head"><div><span>2026/27 annual bill${result.hypothetical ? ' · what if' : ''}</span><strong>${money(result.finalBill)}</strong></div><div class="pub-mobile-comparison"><b>${signedMoney(result.billChange)}</b><small>vs ${money(result.previousBill)} before</small></div></div>
    <div class="pub-mini-mechanism" aria-label="Bill before and after each relief">${stages.map(stage => `<div class="pub-mini-stage pub-mini-stage--${stage.kind}"><div><span>${stage.label}</span><b>${money(stage.value)}</b></div><div class="pub-mini-track" aria-hidden="true"><span style="width:${(100 * stage.value / maximum).toFixed(3)}%"></span></div></div>`).join('')}</div>
    <p class="pub-mobile-hint">${result.hypothetical ? 'Hypothetical policy · other assumptions unchanged' : `Valuation ${signedPercent(result.valuationChangePercent)} · bill ${signedPercent(result.billChangePercent)}`}</p>`;
}

function waterfallMarkup(result) {
  const ceiling = Math.max(result.normalCharge, result.previousBill, 1) * 1.17;
  const previousPosition = 100 * result.previousBill / ceiling;
  const steps = [
    { label: 'Gross charge', from: 0, to: result.gross, amount: money(result.gross), detail: `${percent(result.multiplier * 100, 1).replace('%', 'p')} × valuation`, kind: 'gross' },
    { label: '1p supplement', from: result.gross, to: result.normalCharge, amount: `+${money(result.supplement)}`, detail: 'Before any protection', kind: 'addition' },
    { label: 'Increase protection', from: result.normalCharge, to: result.afterProtection, amount: `−${money(result.protectionAmount)}`, detail: `Leaves ${money(result.afterProtection)}`, kind: 'relief' },
    { label: 'Pub relief', from: result.afterProtection, to: result.finalBill, amount: `−${money(result.pubReliefAmount)}`, detail: result.pubRelief ? '15% of the amount left' : 'Switched off · what if', kind: 'relief' },
    { label: 'Your modelled bill', from: 0, to: result.finalBill, amount: money(result.finalBill), detail: '2026/27 · annual', kind: 'final' },
  ];
  return `<div class="pub-valuation"><span>Rateable value</span><strong>${money(result.oldRv)} <span aria-hidden="true">→</span> ${money(result.newRv)}</strong><span>${signedPercent(result.valuationChangePercent)}</span></div>
    <p class="pub-waterfall-key"><span aria-hidden="true"></span>Dashed line: previous bill, ${money(result.previousBill)}</p>
    <div class="pub-waterfall" aria-label="How the annual bill is calculated">
    ${steps.map((step, index) => {
      const low = Math.min(step.from, step.to);
      const height = Math.abs(step.to - step.from);
      return `<div class="pub-waterfall-column pub-waterfall-column--${step.kind}">
        <div class="pub-bar-track" aria-hidden="true">
          <span class="pub-reference-line" style="bottom:${previousPosition.toFixed(3)}%"></span>
          <span class="pub-waterfall-bar${height < 0.005 ? ' pub-waterfall-bar--zero' : ''}" style="bottom:${(100 * low / ceiling).toFixed(3)}%;height:${(100 * height / ceiling).toFixed(3)}%"></span>
          ${index > 0 && index < 4 ? `<span class="pub-connector" style="bottom:${(100 * step.from / ceiling).toFixed(3)}%"></span>` : ''}
        </div>
        <div class="pub-step-caption"><span class="pub-step-number">${index + 1}</span><strong>${step.label}</strong><span class="pub-step-amount">${step.amount}</span><small>${step.detail}</small></div>
      </div>`;
    }).join('')}</div>`;
}

function insightMarkup(result) {
  if (result.hypothetical) return `<strong>Policy experiment.</strong> ${!result.protection ? 'Increase protection is removed. ' : ''}${!result.pubRelief ? 'The 15% pub discount is removed. ' : ''}Other assumptions stay fixed. This is a counterfactual, not a statement of your entitlement.`;
  if (result.protectionAmount > 0.005) {
    return `<strong>${result.valuationChangePercent > 0 && result.billChange < 0 ? 'Higher valuation, lower bill.' : 'The protection is doing work.'}</strong> The ${percent(result.capRate * 100)} band allows an increase of ${money(result.previousBill * result.capRate)}; the £800 floor ${result.previousBill * result.capRate < 800 ? 'sets the larger allowance' : 'is smaller'}. The protected bill is ${money(result.afterProtection)}, then the pub discount removes ${money(result.pubReliefAmount)}.`;
  }
  return `<strong>The protection has stopped binding.</strong> The ordinary charge is already below the support ceiling. The 1p supplement stays in the charge, then the 15% pub discount applies. Keep the old valuation fixed and raise the new one to see the protection take over.`;
}

export function renderPubRatesExplorer() {
  const result = calculatePubRates();
  return `<section class="explorer explorer--pub-rates" id="explore-model" data-explorer="pub-rates" aria-labelledby="explorer-title">
    <header class="explorer-header"><p class="explorer-eyebrow">Try the machinery · England · 2026/27</p><h2 id="explorer-title">Pull apart a pub’s rates bill</h2><p class="explorer-intro">A 30% rise in valuation can still mean a lower bill. Change a value and watch each step respond.</p></header>
    <div class="explorer-toolbar"><label for="pub-rates-preset">Start with</label><select class="explorer-preset" id="pub-rates-preset" data-pub-preset><option value="official">Government worked example</option><option value="smaller">Smaller pub · illustrative</option><option value="threshold">Crossing £51,000 · illustrative</option><option value="custom">Your own values</option></select><span class="explorer-status" data-pub-status>Official worked example · 2025/26 → 2026/27</span></div>
    <p class="explorer-note pub-scope">For an occupied, eligible pub outside London, with 40% RHL relief in 2025/26 and no other reliefs. Values £15,000–£200,000. <a href="#pub-model-method">Check the assumptions</a>.</p>
    <div class="explorer-grid">
      <div class="pub-mobile-overview" data-pub-mobile aria-label="Live bill overview">${mobileOverviewMarkup(result)}</div>
      <div class="explorer-controls">
        ${renderRange({ key: 'oldRv', label: 'Previous rateable value', value: result.oldRv, min: 15000, max: 200000, step: 1, unit: '£', help: '2023 rating list · before the April 2026 revaluation.' })}
        ${renderRange({ key: 'newRv', label: 'New rateable value', value: result.newRv, min: 15000, max: 200000, step: 1, unit: '£', help: 'Value at 1 April 2026. Drag or type your own amount.' })}
        <div class="pub-derived"><span>2026/27 RHL multiplier</span><strong data-pub-multiplier>38.2p per £1</strong><small>Changes at a £51,000 valuation.</small></div>
        <fieldset class="pub-policy-switches"><legend>Try a policy change</legend><label><input type="checkbox" data-pub-protection checked> Apply increase protection</label><label><input type="checkbox" data-pub-relief checked> Apply 15% pub relief</label><p class="explorer-help">Switching either off creates a hypothetical policy experiment.</p></fieldset>
        <div class="explorer-actions"><button type="button" data-pub-raise>Try a 30% valuation rise</button><button type="button" data-pub-reset>Reset example</button></div>
      </div>
      <div class="explorer-visual"><h3>Follow the money</h3><div data-pub-waterfall>${waterfallMarkup(result)}</div><div class="explorer-results" data-pub-results>${resultMarkup(result)}</div><p class="explorer-insight" data-pub-insight>${insightMarkup(result)}</p><p class="explorer-note">The supplement is included before protection is tested. It is not added on top of a protected bill. Amounts are shown to the nearest pound.</p><p class="pub-live-summary" data-pub-live aria-live="polite" aria-atomic="true"></p></div>
    </div>
    <details class="explorer-method" id="pub-model-method"><summary>How this model works · rules, eligibility and sources</summary>
      <p>This is an annual illustration for one continuously occupied pub in England outside London, including no local business-rates supplement. Both valuations must be between £15,000 and £200,000. It assumes full 40% retail, hospitality and leisure (RHL) relief on 31 March 2026, eligibility for the 2026/27 pub scheme, sufficient subsidy-control headroom, and no other reliefs, valuation certificates or changes during the year. The council determines eligibility; this is not a council bill.</p>
      <ol><li>Previous bill: old valuation × the 2025/26 multiplier × 60%. The multiplier is 49.9p below £51,000 and 55.5p from £51,000.</li><li>Normal new charge: new valuation × the 2026/27 RHL multiplier, plus the 1p transitional supplement. The RHL multiplier is 38.2p below £51,000 and 43p from £51,000.</li><li>Apply transitional protection, then Supporting Small Business (SSB) protection. The SSB ceiling is the previous bill plus the larger of £800 or the relevant percentage increase: 5% up to £20,000, 15% up to £100,000 and 30% above that. The lower applicable charge wins; protection never raises a bill. The chart combines these protection steps.</li><li>Apply the 15% pub relief to the remaining charge. The calculations retain precision; the display rounds to whole pounds.</li></ol>
      <p><strong>Why show the supplement?</strong> The government’s headline pub example quotes £14,898 before relief. Detailed SSB guidance includes the 1p supplement in the normal-charge comparator. Here it appears as a separate step before protection brings the same example to £10,329 and then £8,780.</p>
      <p><strong>What about 2027/28?</strong> The October 2026 package announces 35% relief for eligible pubs, alongside changed multipliers and other support. That is a separate year with interacting rules. This explorer keeps the calculation on the published 2026/27 basis; it does not treat switching off a relief as a future forecast.</p>
      <ul><li><a href="https://www.gov.uk/government/news/pubs-and-live-music-venues-relief">HM Treasury: published pub example</a> (27 January 2026).</li><li><a href="https://www.gov.uk/estimate-your-business-rates">GOV.UK: multipliers and calculation</a>.</li><li><a href="https://www.gov.uk/government/publications/business-rates-relief-2026-supporting-small-business-relief-local-authority-guidance/business-rates-relief-2026-supporting-small-business-relief-local-authority-guidance">MHCLG: SSB eligibility and detailed formula</a>, especially paragraphs 24–25, 32–34 and 41–43 (updated 26 May 2026).</li><li><a href="https://www.gov.uk/guidance/business-rates-pubs-and-live-music-venues-relief-local-authority-guidance">MHCLG: pub eligibility and sequence of reliefs</a> (18 February 2026).</li><li><a href="https://www.gov.uk/government/publications/82026-details-of-the-budget-package-and-the-multipliers-for-20272028/82026-details-of-the-budget-package-and-the-multipliers-for-20272028">MHCLG: announced 2027/28 package</a> (updated 30 October 2026).</li></ul>
      <p>Rules checked 30 November 2026. Read <a href="#worked-result">what the worked example shows</a> and <a href="#next-bills">what changes next</a>.</p>
    </details>
  </section>`;
}

export function initPubRatesExplorer(root) {
  let state = { ...PUB_RATES_DEFAULTS };
  let selectedPreset = 'official';
  let announceTimer;
  const preset = root.querySelector('[data-pub-preset]');
  const protection = root.querySelector('[data-pub-protection]');
  const pubRelief = root.querySelector('[data-pub-relief]');
  const ranges = bindRanges(root, (key, value) => {
    state[key] = value;
    selectedPreset = 'custom';
    preset.value = 'custom';
    update();
  });
  function update() {
    const result = calculatePubRates(state);
    root.querySelector('[data-pub-mobile]').innerHTML = mobileOverviewMarkup(result);
    root.querySelector('[data-pub-waterfall]').innerHTML = waterfallMarkup(result);
    root.querySelector('[data-pub-results]').innerHTML = resultMarkup(result);
    root.querySelector('[data-pub-insight]').innerHTML = insightMarkup(result);
    root.querySelector('[data-pub-multiplier]').textContent = `${(result.multiplier * 100).toFixed(1)}p per £1`;
    root.querySelector('[data-pub-status]').textContent = result.hypothetical ? 'Hypothetical policy · other assumptions unchanged' : selectedPreset === 'official' ? 'Official worked example · 2025/26 → 2026/27' : selectedPreset === 'custom' ? 'Your values · 2026/27 rules and stated assumptions' : 'Illustrative pub · 2026/27 rules and stated assumptions';
    root.dataset.hypothetical = String(result.hypothetical);
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      root.querySelector('[data-pub-live]').textContent = `${result.hypothetical ? 'Hypothetical. ' : ''}Annual bill ${money(result.finalBill)}; ${money(Math.abs(result.billChange))} ${result.billChange < 0 ? 'less' : 'more'} than the previous bill.`;
    }, 450);
  }
  function applyPreset(key) {
    if (!PRESETS[key]) return;
    state = { ...PRESETS[key] };
    selectedPreset = key;
    preset.value = key;
    for (const input of ['oldRv', 'newRv']) ranges.set(input, state[input]);
    protection.checked = state.protection;
    pubRelief.checked = state.pubRelief;
    update();
  }
  preset.addEventListener('change', () => {
    selectedPreset = preset.value;
    if (selectedPreset !== 'custom') applyPreset(selectedPreset);
    else update();
  });
  for (const [control, key] of [[protection, 'protection'], [pubRelief, 'pubRelief']]) control.addEventListener('change', () => { state[key] = control.checked; update(); });
  root.querySelector('[data-pub-reset]').addEventListener('click', () => applyPreset('official'));
  root.querySelector('[data-pub-raise]').addEventListener('click', () => {
    state.newRv = Math.min(PUB_RATES_BOUNDS.max, Math.round(state.oldRv * 1.3));
    ranges.set('newRv', state.newRv);
    selectedPreset = 'custom';
    preset.value = 'custom';
    update();
  });
  update();
}

export const pubRatesStyles = `
.explorer--pub-rates .pub-mobile-overview{display:none}
.explorer--pub-rates .pub-scope{margin:0 0 1.2rem}
.explorer--pub-rates .pub-derived{display:grid;gap:.2rem;border-block:1px solid #dedbd4;padding:.8rem 0;margin:.5rem 0 1rem;font-size:.85rem}
.explorer--pub-rates .pub-derived strong{font-size:1.15rem;color:#203e3c}
.explorer--pub-rates .pub-derived small{color:#586662}
.explorer--pub-rates .pub-policy-switches{border:0;padding:0;margin:0 0 1rem;display:grid;gap:.55rem}
.explorer--pub-rates .pub-policy-switches legend{font-weight:700;font-size:.85rem;margin-bottom:.6rem}
.explorer--pub-rates .pub-policy-switches label{display:flex;align-items:center;gap:.5rem;font-size:.85rem;line-height:1.4}
.explorer--pub-rates .pub-policy-switches input{accent-color:#245b55;width:1.1rem;height:1.1rem;flex:none}
.explorer--pub-rates .pub-valuation{display:flex;align-items:center;justify-content:space-between;gap:.7rem;flex-wrap:wrap;padding:.75rem 1rem;background:#f2eee5;border-radius:8px;font-size:.83rem;margin-bottom:1rem}
.explorer--pub-rates .pub-valuation strong{font-size:1.1rem;font-variant-numeric:tabular-nums;white-space:nowrap}
.explorer--pub-rates .pub-valuation strong span{padding:0 .35rem;color:#697772}
.explorer--pub-rates .pub-waterfall-key{display:flex;align-items:center;gap:.45rem;font-size:.77rem;margin:.2rem 0 .5rem;color:#586662}
.explorer--pub-rates .pub-waterfall-key>span{width:1.3rem;border-top:2px dashed #687570}
.explorer--pub-rates .pub-waterfall{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.55rem;margin:0 0 1.2rem}
.explorer--pub-rates .pub-waterfall-column{min-width:0}
.explorer--pub-rates .pub-bar-track{height:215px;position:relative;border-bottom:1px solid #bfc6bd;background:repeating-linear-gradient(to top,transparent,transparent 53px,#e7e9e0 53px,#e7e9e0 54px)}
.explorer--pub-rates .pub-waterfall-bar{position:absolute;left:12%;right:12%;background:#6e8b86;border-radius:3px 3px 0 0;min-height:3px}
.explorer--pub-rates .pub-waterfall-column--addition .pub-waterfall-bar{background:#b48746}
.explorer--pub-rates .pub-waterfall-column--relief .pub-waterfall-bar{background:#99b4a5;border:1px solid #628d75}
.explorer--pub-rates .pub-waterfall-column--final .pub-waterfall-bar{background:#245b55}
.explorer--pub-rates .pub-waterfall-bar--zero{background:transparent!important;border:0!important;border-top:2px solid #8a9990!important;min-height:0}
.explorer--pub-rates .pub-reference-line{position:absolute;left:0;right:0;border-top:1px dashed #687570;z-index:1}
.explorer--pub-rates .pub-connector{position:absolute;left:-.55rem;width:calc(12% + .55rem);border-top:1px solid #8b978f}
.explorer--pub-rates .pub-step-caption{padding-top:.6rem;display:grid;gap:.2rem;font-size:.74rem;line-height:1.35}
.explorer--pub-rates .pub-step-caption strong{min-height:2.7em;font-size:.76rem}
.explorer--pub-rates .pub-step-number{font-size:.66rem;color:#66786c}
.explorer--pub-rates .pub-step-amount{font-weight:750;font-size:1rem;font-variant-numeric:tabular-nums;white-space:nowrap}
.explorer--pub-rates .pub-step-caption small{font-size:.7rem;color:#586662}
.explorer--pub-rates .pub-final-result{background:#e5eee5}
.explorer--pub-rates .pub-live-summary{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.explorer--pub-rates[data-hypothetical="true"] .explorer-status{background:#fff0d4;color:#694c1d}
@media(max-width:650px){
 .explorer--pub-rates .pub-mobile-overview{display:block;position:sticky;top:.4rem;z-index:5;align-self:start;padding:.8rem .9rem .65rem;border:1px solid #9cb2a1;border-top:3px solid #245b55;border-radius:5px;background:#fcfcf8;box-shadow:0 5px 15px #263c3124}
 .explorer--pub-rates .pub-mobile-head{display:flex;align-items:center;justify-content:space-between;gap:.7rem;margin-bottom:.65rem}
 .explorer--pub-rates .pub-mobile-head>div:first-child{min-width:0}
 .explorer--pub-rates .pub-mobile-head span{display:block;font-size:.72rem;line-height:1.3;color:#53655b}
 .explorer--pub-rates .pub-mobile-head strong{display:block;font:400 1.9rem/1.12 var(--display);letter-spacing:-.03em;font-variant-numeric:tabular-nums;color:#245b55;margin-top:.1rem}
 .explorer--pub-rates .pub-mobile-comparison{text-align:right;flex:none;font-variant-numeric:tabular-nums}
 .explorer--pub-rates .pub-mobile-comparison b{display:block;font-size:1rem;color:#245b55}
 .explorer--pub-rates .pub-mobile-comparison small{display:block;font-size:.65rem;color:#53655b;line-height:1.35;max-width:8rem}
 .explorer--pub-rates .pub-mini-mechanism{display:grid;gap:.45rem}
 .explorer--pub-rates .pub-mini-stage>div:first-child{display:flex;align-items:baseline;justify-content:space-between;gap:.4rem;font-size:.7rem;line-height:1.25;margin-bottom:.2rem}
 .explorer--pub-rates .pub-mini-stage b{font-variant-numeric:tabular-nums;white-space:nowrap}
 .explorer--pub-rates .pub-mini-track{height:8px;border-radius:2px;background:#e4e9df;overflow:hidden}
 .explorer--pub-rates .pub-mini-track>span{display:block;height:100%;background:#76948a}
 .explorer--pub-rates .pub-mini-stage--protected .pub-mini-track>span{background:#a8bdad}
 .explorer--pub-rates .pub-mini-stage--final .pub-mini-track>span{background:#245b55}
 .explorer--pub-rates .pub-mobile-hint{font-size:.68rem;color:#53655b;margin:.55rem 0 0;line-height:1.3}
 .explorer--pub-rates[data-hypothetical="true"] .pub-mobile-overview{border-top-color:#a56c37;background:#fffaf0}
 .explorer--pub-rates .explorer-controls :is(input,button,fieldset){scroll-margin-top:260px}
}
@media(max-width:650px) and (max-height:550px){
 .explorer--pub-rates .pub-mobile-overview{top:.2rem;padding:.5rem .75rem}
 .explorer--pub-rates .pub-mobile-head{margin:0}
 .explorer--pub-rates .pub-mobile-head strong{font-size:1.55rem}
 .explorer--pub-rates .pub-mini-mechanism,.explorer--pub-rates .pub-mobile-hint{display:none}
 .explorer--pub-rates .explorer-controls :is(input,button,fieldset){scroll-margin-top:90px}
}
@media print{.explorer--pub-rates .pub-mobile-overview{display:none}}
@media(max-width:520px){
 .explorer--pub-rates .pub-waterfall{gap:.3rem}
 .explorer--pub-rates .pub-bar-track{height:160px}
 .explorer--pub-rates .pub-step-caption strong{font-size:.68rem;min-height:3.8em}
 .explorer--pub-rates .pub-step-amount{font-size:.8rem}
 .explorer--pub-rates .pub-step-caption small{font-size:.65rem}
 .explorer--pub-rates .pub-valuation{padding:.65rem}
 .explorer--pub-rates .pub-valuation strong{font-size:1rem}
}
`;
