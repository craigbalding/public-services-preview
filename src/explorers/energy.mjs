import { escape, money, renderRange, bindRanges } from './shared.mjs';
import { ENERGY_PRESETS, ENERGY_SOURCES, RO_COST_PER_KWH } from './energy-data.mjs';

export { ENERGY_PRESETS, RO_COST_PER_KWH } from './energy-data.mjs';

export const DEFAULT_ENERGY_INPUTS = Object.freeze({
  preset: '2027-q1', electricity: 2500, gas: 9500,
  wholesale: 100, network: 100, publicShare: 75,
});

const COMPONENTS = [
  { key: 'wholesale', label: 'Wholesale, including CfD + Capacity Market', short: 'Wholesale', colour: '#35685a' },
  { key: 'network', label: 'Networks: wires and pipes', short: 'Networks', colour: '#76948a' },
  { key: 'policy', label: 'Policy allowance on the bill', short: 'Policy', colour: '#bd784e' },
  { key: 'other', label: 'Supplier costs, margin and other allowances', short: 'Other costs', colour: '#b4a48b' },
  { key: 'vat', label: 'VAT on gas', short: 'VAT', colour: '#77746c' },
];

function bounded(value, fallback, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

export function normaliseEnergyInputs(input = {}) {
  return {
    preset: Object.hasOwn(ENERGY_PRESETS, input.preset) ? input.preset : DEFAULT_ENERGY_INPUTS.preset,
    electricity: bounded(input.electricity ?? 2500, 2500, 0, 20000),
    gas: bounded(input.gas ?? 9500, 9500, 0, 50000),
    wholesale: bounded(input.wholesale ?? 100, 100, 0, 250),
    network: bounded(input.network ?? 100, 100, 0, 200),
    publicShare: bounded(input.publicShare ?? 75, 75, 0, 100),
  };
}

// Interpolate each published allowance between nil and typical annual consumption.
// This reproduces the underlying national mean standing charge and single unit rate.
export function calculateEnergyFuel(preset, fuel, use, { wholesale = 100, network = 100, publicShare = 75 } = {}) {
  const source = preset[fuel];
  const amounts = Object.fromEntries(Object.keys(source.nil).map(key => [key,
    source.nil[key] + (source.typical[key] - source.nil[key]) * use / source.typicalUse,
  ]));
  const underlyingWholesale = amounts.DF + amounts.CM;
  const underlyingNetwork = amounts.NC;
  const roTotal = fuel === 'electricity' ? use * RO_COST_PER_KWH : 0;
  const policy = amounts.PC + roTotal * (0.75 - publicShare / 100);
  const other = Object.entries(amounts).reduce((sum, [key, value]) =>
    sum + (['DF', 'CM', 'NC', 'PC'].includes(key) ? 0 : value), 0);
  const costs = { wholesale: underlyingWholesale * wholesale / 100,
    network: underlyingNetwork * network / 100, policy, other };
  const beforeVat = Object.values(costs).reduce((a, b) => a + b, 0);
  costs.vat = beforeVat * source.vat;
  return { costs, total: beforeVat + costs.vat, beforeVat,
    publicFunding: roTotal * publicShare / 100, roTotal };
}

export function calculateEnergy(input = {}) {
  const values = normaliseEnergyInputs(input);
  const preset = ENERGY_PRESETS[values.preset];
  const electricity = calculateEnergyFuel(preset, 'electricity', values.electricity, values);
  const gas = calculateEnergyFuel(preset, 'gas', values.gas, values);
  const costs = Object.fromEntries(COMPONENTS.map(({key}) => [key, electricity.costs[key] + gas.costs[key]]));
  const total = electricity.total + gas.total;
  const rates = {};
  for (const fuel of ['electricity', 'gas']) {
    const nil = calculateEnergyFuel(preset, fuel, 0, values).total;
    const typical = calculateEnergyFuel(preset, fuel, preset[fuel].typicalUse, values).total;
    rates[fuel] = { standing: nil / 365 * 100, unit: (typical - nil) / preset[fuel].typicalUse * 100 };
  }
  const baselineElectricity = calculateEnergyFuel(preset, 'electricity', 2500);
  const baselineGas = calculateEnergyFuel(preset, 'gas', 9500);
  const baseline = baselineElectricity.total + baselineGas.total;
  const baselineCosts = Object.fromEntries(COMPONENTS.map(({key}) => [key,
    baselineElectricity.costs[key] + baselineGas.costs[key]]));
  const unmodifiedForUse = calculateEnergyFuel(preset, 'electricity', values.electricity).total
    + calculateEnergyFuel(preset, 'gas', values.gas).total;
  return { values, preset, total, costs, electricity, gas, rates, baseline, baselineCosts,
    delta: total - baseline, allowanceDelta: total - unmodifiedForUse,
    useDelta: unmodifiedForUse - baseline, publicFunding: electricity.publicFunding,
    baselinePublicFunding: baselineElectricity.publicFunding,
    modified: values.wholesale !== 100 || values.network !== 100 || values.publicShare !== 75,
  };
}

function deltaMoney(value) {
  if (Math.abs(value) < 0.5) return 'No change';
  return `${value < 0 ? '−' : '+'}${money(Math.abs(value))}`;
}

function stack(costs, total, max, ghost = false) {
  return `<div class="energy-stack ${ghost ? 'energy-stack--ghost' : ''}" style="width:${(total / max * 100).toFixed(3)}%" aria-hidden="true">${COMPONENTS.map(({key, colour}) =>
    `<span style="width:${(costs[key] / total * 100).toFixed(3)}%;--segment:${colour}"></span>`).join('')}</div>`;
}

function renderEnergyResult(model) {
  const { values, total, baseline, costs, baselineCosts, publicFunding, rates } = model;
  const max = Math.max(total, baseline) * 1.04;
  const policyChange = (75 - values.publicShare) / 100 * model.electricity.roTotal;
  let lesson;
  if (values.electricity === 0 && values.gas === 0) {
    lesson = `No energy used; ${money(total)} remains in annual standing charges because both supplies are still connected.`;
  } else if (values.publicShare !== 75) {
    lesson = `Moving the publicly funded share from 75% to ${values.publicShare}% ${policyChange < 0 ? 'takes' : 'puts'} ${money(Math.abs(policyChange))} ${policyChange < 0 ? 'off' : 'onto'} this annual electricity bill. The same amount moves ${policyChange < 0 ? 'into' : 'out of'} the grant: the underlying renewables cost is unchanged.`;
  } else if (values.wholesale !== 100) {
    const originalWholesale = costs.wholesale / (values.wholesale / 100 || 1);
    const original = values.wholesale === 0
      ? calculateEnergyFuel(model.preset, 'electricity', values.electricity).costs.wholesale + calculateEnergyFuel(model.preset, 'gas', values.gas).costs.wholesale
      : originalWholesale;
    lesson = `Wholesale allowances ${values.wholesale < 100 ? 'fall' : 'rise'} by ${Math.abs(values.wholesale - 100)}%. That changes the wholesale block by ${money(Math.abs(costs.wholesale - original))}; networks, policy costs and the other allowances remain unless you change their controls.`;
  } else {
    lesson = `The headline cap uses 2,500 kWh of electricity and 9,500 kWh of gas. Change that usage and the bill moves immediately; standing charges remain. Try halving the wholesale allowance or moving the renewables cost between bills and public funding.`;
  }
  return `<div class="energy-overview"><div class="explorer-results energy-headline">
      <div class="explorer-result"><span>Annual bill at these rates</span><strong>${money(total)}</strong><small>Both fuels · includes VAT</small></div>
      <div class="explorer-result"><span>Versus published typical use</span><strong class="energy-delta">${deltaMoney(model.delta)}</strong><small>${money(baseline)} at ${escape(model.preset.label)} rates</small></div>
    </div>
    <div class="energy-bill-chart" role="img" aria-label="Annual bill ${money(total)} compared with published typical-use baseline ${money(baseline)}. Component values are listed below.">
      <div class="energy-bar-label"><span>Published baseline</span><strong>${money(baseline)}</strong></div>
      ${stack(baselineCosts, baseline, max, true)}
      <div class="energy-bar-label"><span>${model.modified ? 'Your scenario' : 'Your selected usage'}</span><strong>${money(total)}</strong></div>
      ${stack(costs, total, max)}
    </div></div>
    <div class="energy-details"><dl class="energy-components">${COMPONENTS.map(({key, label, colour}) => `<div><dt><i style="background:${colour}" aria-hidden="true"></i>${label}</dt><dd>${money(costs[key])}</dd></div>`).join('')}</dl>
    <div class="energy-funding">
      <div><span class="energy-funding-label">Illustrative public funding</span><strong>${money(publicFunding)}</strong></div>
      <p>Renewables Obligation grant associated with your selected electricity use. <b>This is not your personal tax contribution.</b></p>
      <div class="energy-funding-split" role="img" aria-label="Renewables Obligation: ${values.publicShare}% public funding, ${100-values.publicShare}% on the bill"><span style="width:${100-values.publicShare}%">${100-values.publicShare >= 15 ? `${100-values.publicShare}% bill` : ''}</span><span style="width:${values.publicShare}%">${values.publicShare >= 15 ? `${values.publicShare}% public` : ''}</span></div>
      <p class="energy-funding-caption">${money(model.electricity.roTotal * (1-values.publicShare/100))} through the electricity tariff + ${money(publicFunding)} in grants = ${money(model.electricity.roTotal)} for this renewables obligation.</p>
    </div>
    <p class="explorer-insight">${escape(lesson)}</p>
    <dl class="energy-rates"><div><dt>Electricity</dt><dd>${rates.electricity.unit.toFixed(2)}p/kWh + ${rates.electricity.standing.toFixed(2)}p/day</dd></div><div><dt>Gas</dt><dd>${rates.gas.unit.toFixed(2)}p/kWh + ${rates.gas.standing.toFixed(2)}p/day</dd></div></dl>
    <p class="explorer-note">Annualised at one quarter’s rates, not a forecast of your next 12 months. Great Britain average, Direct Debit, single-rate electricity. Both supplies remain connected.</p></div>`;
}

export function renderEnergyExplorer() {
  const model = calculateEnergy();
  return `<section class="explorer explorer--energy" id="explore-model" data-explorer="energy" aria-labelledby="explorer-title">
    <header class="explorer-header"><p class="explorer-eyebrow">Explore the model</p><h2 id="explorer-title">Take your energy bill apart</h2><p class="explorer-intro">Move a cost. Change your energy use. See what reaches the bill—and what public funding pays alongside it.</p></header>
    <div class="explorer-toolbar"><label class="explorer-preset" for="energy-preset">Start from published rates<select id="energy-preset" data-energy-preset>${Object.entries(ENERGY_PRESETS).map(([key,preset]) => `<option value="${key}"${key === '2027-q1' ? ' selected' : ''}>${escape(preset.label)} · ${escape(preset.status)}</option>`).join('')}</select></label><button type="button" class="explorer-reset" data-energy-reset>Reset</button></div>
    <p class="explorer-status" data-energy-status>Published Jan–Mar 2027 rates · announced 25 November 2026. Adjust a factor to make your own scenario.</p>
    <div class="explorer-grid"><div class="explorer-controls">
      <fieldset><legend>1 · Your annual energy use</legend>
        ${renderRange({key:'electricity',label:'Electricity',value:2500,min:0,max:20000,step:100,unit:'kWh/year',help:'Ofgem’s typical use is 2,500 kWh. Enter your own annual usage.'})}
        ${renderRange({key:'gas',label:'Gas',value:9500,min:0,max:50000,step:100,unit:'kWh/year',help:'Ofgem’s typical use is 9,500 kWh. Zero usage keeps the gas standing charge.'})}
      </fieldset>
      <fieldset><legend>2 · Change the cost allowances</legend>
        ${renderRange({key:'wholesale',label:'Wholesale allowance',value:100,min:0,max:250,step:5,unit:'% of baseline',help:'100% keeps the published allowance; 50% halves it. Includes CfD and Capacity Market.'})}
        ${renderRange({key:'network',label:'Network allowance',value:100,min:0,max:200,step:5,unit:'% of baseline',help:'Changes the allowance for electricity wires and gas pipes, including its fixed part.'})}
      </fieldset>
      <fieldset><legend>3 · Who funds the renewables obligation?</legend>
        ${renderRange({key:'publicShare',label:'Share paid through public funding',value:75,min:0,max:100,step:5,unit:'%',help:'75% is the published scheme. The rest is collected through the electricity tariff.'})}
      </fieldset>
      <div class="explorer-actions"><button type="button" data-energy-example="half">Try: halve wholesale</button><button type="button" data-energy-example="funding">Try: all RO on bills</button></div>
    </div><div class="explorer-visual" data-energy-output>${renderEnergyResult(model)}</div></div>
    <p class="energy-live sr-only" data-energy-live aria-live="polite" aria-atomic="true"></p>
    <details class="explorer-method"><summary>How this model works · sources and assumptions</summary>
      <p><b>Published baselines:</b> exact values from Ofgem’s November 2026 Annex 9 workbook, sheet “1b Historical level tables”, Direct Debit / Other Payment Method. Electricity columns AE/AF and gas CQ/CR; nil-use rows 13–27 and typical-use rows 32–46. At typical use these total £1,723.36 and £2,166.36, matching the published rounded headlines. Values are national regional averages, not a quote for a specific address.</p>
      <p><b>Your usage:</b> each allowance is its nil-use amount plus its usage-related portion multiplied by your consumption. The published benchmarks for both periods are 2,500 kWh electricity and 9,500 kWh gas. There are 365 days of standing charges. Electricity VAT is 0% and gas VAT 5% in both selected periods.</p>
      <p><b>Scenario controls:</b> wholesale and network controls scale those published allowances. Other allowances, including debt costs, margin and headroom, stay fixed at the chosen period’s values; VAT is recalculated. This is a transparent sensitivity model, not a reproduction of every feedback in Ofgem’s model. A daily market-price change is not an immediate change in the cap: forward purchasing and observation windows introduce a lag.</p>
      <p><b>Renewables funding:</b> DESNZ’s 2026/27 formula is £69.34 per certificate × 0.472 certificates/MWh ÷ 1,000 = £0.03272848 per kWh before splitting the funding. The public share starts at 75%. The guidance rounds the resulting support rate to 2.45p/kWh; this illustration retains the unrounded formula to show the transfer continuously. Changing the share adds or subtracts the same amount from the electricity policy allowance and the illustrative public grant, with other costs held fixed. The published baseline already includes the existing 75% reduction; it is never deducted twice. This illustrates the funding transfer without rebuilding all RO reconciliation adjustments. It does not allocate taxes to a household or estimate a national budget from one household.</p>
      <p><b>Reading the cost blocks:</b> the wholesale block is DF + CM in Ofgem’s workbook, including Contracts for Difference and the Capacity Market. “Policy” is its separate PC allowance. Supplier costs, margin and other allowances combine the remaining lines; none is omitted. Figures are rounded only for display.</p>
      <ul><li><a href="${ENERGY_SOURCES.model}">Ofgem: November 2026 cap model (XLSX)</a></li><li><a href="${ENERGY_SOURCES.summary}">Ofgem: January 2027 update and cost breakdown (PDF, 25 Nov 2026)</a></li><li><a href="${ENERGY_SOURCES.renewables}">DESNZ: RO funding guidance, sections 2–4 (updated 2 July 2026)</a></li></ul>
    </details>
    <p class="explorer-note">Read the explanation: <a href="#what-needs-fixing">what drove the price rise</a> · <a href="#cost-and-funding">where the costs go</a> · <a href="#outcomes">what the headline means for a household</a>.</p>
  </section>`;
}

export function initEnergyExplorer(root) {
  let state = { ...DEFAULT_ENERGY_INPUTS };
  let announcement;
  let ranges;
  const output = root.querySelector('[data-energy-output]');
  function syncControls() {
    for (const [key,value] of Object.entries(state)) {
      if (key !== 'preset') ranges.set(key, value);
    }
    root.querySelector('[data-energy-preset]').value = state.preset;
  }
  function update() {
    const model = calculateEnergy(state);
    state = model.values;
    output.innerHTML = renderEnergyResult(model);
    root.querySelector('[data-energy-status]').textContent = model.modified
      ? `Your scenario, based on ${model.preset.label}. Selected allowances change; other allowances stay fixed.`
      : `Published ${model.preset.label} rates · ${state.electricity === 2500 && state.gas === 9500 ? 'typical' : 'custom'} annual usage. Adjust a cost factor to make your own scenario.`;
    clearTimeout(announcement);
    announcement = setTimeout(() => {
      root.querySelector('[data-energy-live]').textContent = `Annual bill ${money(model.total)}. ${deltaMoney(model.delta)} against published typical use. Public renewables grant ${money(model.publicFunding)}.`;
    }, 220);
  }
  ranges = bindRanges(root, (key,value) => { state[key] = value; update(); });
  root.querySelector('[data-energy-preset]').addEventListener('change', event => {
    state = { ...DEFAULT_ENERGY_INPUTS, preset: event.target.value }; syncControls(); update();
  });
  root.querySelector('[data-energy-reset]').addEventListener('click', () => {
    state = { ...DEFAULT_ENERGY_INPUTS, preset: state.preset }; syncControls(); update();
  });
  for (const button of root.querySelectorAll('[data-energy-example]')) button.addEventListener('click', () => {
    state = { ...DEFAULT_ENERGY_INPUTS, preset: state.preset };
    if (button.dataset.energyExample === 'half') state.wholesale = 50;
    else state.publicShare = 0;
    syncControls(); update();
  });
}

export const energyStyles = `
.explorer--energy fieldset {border:0;padding:0;margin:0 0 1.5rem;min-width:0}
.explorer--energy legend {font-weight:750;font-size:.88rem;padding:0 0 .8rem;letter-spacing:.01em}
.explorer--energy .explorer-visual {align-self:stretch}
.energy-overview {position:sticky;top:0;z-index:3;background:#fcfcf8;padding:.4rem 0 .85rem;border-bottom:1px solid #d8d0bf;min-width:0}
.energy-details {min-width:0}
.energy-headline {display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1.6rem}
.energy-headline .explorer-result {min-width:0}
.energy-headline .explorer-result>span,.energy-headline small {display:block}
.energy-headline strong {display:block;font-size:clamp(2rem,3.6vw,3.4rem);line-height:1.15;margin:.3rem 0;font-variant-numeric:tabular-nums}
.energy-headline .energy-delta {font-size:clamp(1.7rem,2.5vw,2.5rem)}
.energy-headline small {font-size:.75rem;color:var(--muted,#625e54)}
.energy-bar-label {display:flex;justify-content:space-between;gap:1rem;font-size:.78rem;margin:1rem 0 .4rem}
.energy-stack {display:flex;height:42px;border-radius:5px;overflow:hidden;min-width:2px;transition:width 90ms linear}
.energy-stack>span {background:var(--segment);height:100%;transition:width 90ms linear}
.energy-stack--ghost {height:20px;opacity:.28;outline:1px solid #766e60}
.energy-components {margin:1.2rem 0;font-size:.8rem}
.energy-components>div {display:flex;justify-content:space-between;gap:1rem;padding:.44rem 0;border-bottom:1px solid #d8d0bf}
.energy-components dt {display:flex;align-items:center;gap:.5rem}
.energy-components dd {margin:0;font-variant-numeric:tabular-nums;font-weight:700;white-space:nowrap}
.energy-components i {display:inline-block;flex:none;width:9px;height:9px;border-radius:2px}
.energy-funding {border:1px solid #bb916e;background:#f5eadc;padding:1rem;margin:1.3rem 0;border-radius:6px}
.energy-funding>div:first-child {display:flex;align-items:baseline;justify-content:space-between;gap:1rem}
.energy-funding-label {font-weight:700;font-size:.85rem}
.energy-funding strong {font-size:1.6rem;font-variant-numeric:tabular-nums}
.energy-funding p {font-size:.75rem;line-height:1.5;margin:.6rem 0}
.energy-funding-split {display:flex;height:28px;overflow:hidden;border-radius:3px;margin:.85rem 0 .4rem;background:#ded3c4}
.energy-funding-split>span {display:flex;align-items:center;justify-content:center;font-size:.68rem;white-space:nowrap;overflow:hidden;color:#fff;background:#b47750;transition:width 90ms linear}
.energy-funding-split>span+span {background:#466a60}
.energy-funding .energy-funding-caption {font-size:.7rem;margin-bottom:0}
.energy-rates {font-size:.75rem;margin:1.2rem 0}
.energy-rates>div {display:flex;justify-content:space-between;gap:.75rem;margin:.4rem 0}
.energy-rates dt {font-weight:700}
.energy-rates dd {margin:0;text-align:right;font-variant-numeric:tabular-nums}
.energy-live {position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media(max-width:650px){
 .explorer--energy .explorer-visual {display:contents}
 .explorer--energy .energy-overview {order:-1;top:0;margin:0 -.35rem;padding:.5rem .35rem .65rem;box-shadow:0 5px 9px -7px #635849}
 .explorer--energy .explorer-controls {order:0}
 .explorer--energy .energy-details {order:1}
 .explorer--energy .energy-headline {gap:.5rem;margin:0 0 .55rem}
 .explorer--energy .energy-headline .explorer-result {padding:.45rem .55rem}
 .explorer--energy .energy-headline .explorer-result>span {font-size:.69rem;line-height:1.25}
 .explorer--energy .energy-headline .explorer-result strong {font-size:1.8rem;margin:.2rem 0;line-height:1.05}
 .explorer--energy .energy-headline .explorer-result .energy-delta {font-size:1.5rem}
 .explorer--energy .energy-headline small {font-size:.64rem;line-height:1.25}
 .explorer--energy .energy-bar-label {margin:.35rem 0 .2rem;font-size:.69rem;line-height:1.25}
 .explorer--energy .energy-stack {height:26px}
 .explorer--energy .energy-stack--ghost {height:13px}
}
@media(max-width:500px){.energy-headline {gap:.75rem}.energy-headline .explorer-result>span{font-size:.75rem}.energy-funding>div:first-child{align-items:center}.energy-funding-label{max-width:70%}.energy-components{font-size:.75rem}.energy-rates>div{display:block}.energy-rates dd{text-align:left}}
@media(prefers-reduced-motion:reduce){.energy-stack,.energy-stack>span,.energy-funding-split>span{transition:none}}
@media print{.energy-overview {position:static;box-shadow:none}.explorer--energy .explorer-visual {display:block}}
`;
