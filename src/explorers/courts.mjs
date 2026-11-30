import { escape, integer, renderRange, bindRanges } from './shared.mjs';

export const COURT_SOURCE = 'https://www.gov.uk/government/statistics/criminal-court-statistics-quarterly-april-to-june-2026/criminal-court-statistics-quarterly-april-to-june-2026';
export const COURT_PRESETS = Object.freeze([
  Object.freeze({ id: '2026-q2', label: 'Apr–Jun 2026', end: '2026-06-30', starting: 80829, arrivals: 28234, completions: 27837 }),
  Object.freeze({ id: '2026-q1', label: 'Jan–Mar 2026', end: '2026-03-31', starting: 80437, arrivals: 29532, completions: 29610 }),
]);

function nonNegative(value, name) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be a finite non-negative number`);
  return value;
}

/** Conditional quarterly stock-flow model. Completions cannot exceed available cases. */
export function projectCourtCases({ starting, arrivals, completions, quarters = 20 }) {
  nonNegative(starting, 'starting');
  nonNegative(arrivals, 'arrivals');
  nonNegative(completions, 'completions');
  if (!Number.isInteger(quarters) || quarters < 0 || quarters > 400) throw new RangeError('quarters must be an integer from 0 to 400');
  const points = [{ quarter: 0, open: starting, completed: 0 }];
  for (let quarter = 1; quarter <= quarters; quarter++) {
    const available = points[quarter - 1].open + arrivals;
    const completed = Math.min(available, completions);
    points.push({ quarter, open: available - completed, completed });
  }
  return points;
}

/** Minimum constant completions per quarter to be at or below the target at that date. */
export function requiredCourtCompletions({ starting, target, arrivals, quarters }) {
  nonNegative(starting, 'starting');
  nonNegative(target, 'target');
  nonNegative(arrivals, 'arrivals');
  if (!Number.isFinite(quarters) || quarters <= 0) throw new RangeError('quarters must be positive');
  return Math.max(0, arrivals + (starting - target) / quarters);
}

export function quartersToCourtTarget({ starting, target, arrivals, completions }) {
  for (const [name, value] of Object.entries({ starting, target, arrivals, completions })) nonNegative(value, name);
  if (starting <= target) return 0;
  if (completions <= arrivals) return null;
  return Math.ceil((starting - target) / (completions - arrivals));
}

export function courtHistoricalResidual({ opening, arrivals, completions, closing }) {
  for (const [name, value] of Object.entries({ opening, arrivals, completions, closing })) nonNegative(value, name);
  return closing - (opening + arrivals - completions);
}

function defaultState(preset = COURT_PRESETS[0]) {
  return { starting: preset.starting, arrivals: preset.arrivals, completions: preset.completions, target: 60000, years: 2 };
}

function futureDate(end, quarters) {
  const date = new Date(`${end}T12:00:00Z`);
  // Use the first of the month to avoid overflowing a short quarter-end month.
  const month = date.getUTCMonth() + quarters * 3;
  const result = new Date(Date.UTC(date.getUTCFullYear(), month + 1, 0));
  return new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(result);
}

function yearLabel(years) {
  return `${years} ${years === 1 ? 'year' : 'years'}`;
}

function signed(value) {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${integer(Math.abs(value))}`;
}

function renderCaseTiles(open, starting) {
  const tileValue = Math.max(1000, Math.ceil(Math.max(open, starting) / 96 / 1000) * 1000);
  const number = Math.min(96, Math.ceil(open / tileValue));
  const original = Math.min(96, Math.ceil(starting / tileValue));
  const tiles = Array.from({ length: 96 }, (_, i) => {
    const full = i < number;
    const was = i < original;
    return `<span class="court-case${full ? ' is-open' : ''}${was ? ' was-open' : ''}" aria-hidden="true"></span>`;
  }).join('');
  return `<div class="court-cases" aria-hidden="true">${tiles}</div><p class="court-tile-note">One tile ≈ ${integer(tileValue)} cases. Outlines show the starting caseload.</p>`;
}

function renderGraph(state, preset) {
  const scenario = projectCourtCases({ ...state, quarters: 20 });
  const baseline = projectCourtCases({ ...preset, quarters: 20 });
  const horizon = Math.round(state.years * 4);
  const allValues = [...scenario, ...baseline].map(point => point.open);
  const top = Math.max(100000, Math.ceil(Math.max(...allValues, state.target) / 20000) * 20000);
  const left = 60, right = 590, upper = 24, bottom = 212;
  const x = quarter => left + quarter / 20 * (right - left);
  const y = open => bottom - open / top * (bottom - upper);
  const path = points => points.map((point, index) => `${index ? 'L' : 'M'}${x(point.quarter).toFixed(1)},${y(point.open).toFixed(1)}`).join(' ');
  const grid = [0, 0.25, 0.5, 0.75, 1].map(fraction => {
    const value = top * fraction;
    const label = value >= 1000000 ? `${(value / 1000000).toFixed(1)}m` : `${integer(value / 1000)}k`;
    return `<line x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}" class="court-gridline"/><text x="${left - 10}" y="${y(value) + 4}" text-anchor="end" class="court-axis-label">${label}</text>`;
  }).join('');
  const labels = [0, 4, 8, 12, 16, 20].map(quarter => `<text x="${x(quarter)}" y="236" text-anchor="middle" class="court-axis-label">${escape(futureDate(preset.end, quarter))}</text>`).join('');
  const point = scenario[horizon];
  const targetX = x(horizon), targetY = y(state.target);
  return `<svg class="court-graph" data-court-axis-max="${top}" viewBox="0 0 638 258" role="group" aria-labelledby="court-graph-title court-graph-desc">
    <title id="court-graph-title">How the open caseload could change</title>
    <desc id="court-graph-desc">Under your constant quarterly assumptions, ${integer(point.open)} cases remain open in ${futureDate(preset.end, horizon)}. The dashed line repeats the selected historical quarter. Neither line is an official forecast.</desc>
    ${grid}
    <line x1="${targetX}" x2="${targetX}" y1="${upper}" y2="${bottom}" class="court-date-line"/>
    <path d="${path(baseline)}" class="court-baseline"/>
    <path d="${path(scenario)}" class="court-scenario"/>
    <line x1="${left}" x2="${targetX}" y1="${targetY}" y2="${targetY}" class="court-target-line"/>
    <g data-court-target-handle tabindex="-1" role="button" aria-disabled="true" aria-label="Target ${integer(state.target)} open cases by ${escape(futureDate(preset.end, horizon))}. Drag to change target and date. Arrow keys change cases and date.">
      <circle cx="${targetX}" cy="${targetY}" r="38" fill="transparent" class="court-target-hit"/>
      <path d="M${targetX},${targetY - 7} l7,7 l-7,7 l-7,-7 Z" class="court-target-dot"/>
    </g>
    <circle cx="${targetX}" cy="${y(point.open)}" r="5" class="court-scenario-dot"/>
    ${labels}
  </svg>
  <div class="court-legend"><span><i class="court-key court-key--scenario"></i>Your assumptions</span><span><i class="court-key court-key--baseline"></i>Repeat ${escape(preset.label)}</span><span><i class="court-key court-key--target"></i>Your target</span></div>
  <p class="court-drag-hint">Drag the diamond to choose a target and date. You can also use the controls.</p>`;
}

function renderVisual(state, preset) {
  const horizon = Math.round(state.years * 4);
  const projection = projectCourtCases({ ...state, quarters: horizon });
  const end = projection[horizon].open;
  return `<div class="court-flow" aria-label="Quarterly case flows">
    <div class="court-flow-end court-flow-end--in"><span>New cases each quarter</span><strong>${integer(state.arrivals)}</strong><span class="court-flow-arrow" aria-hidden="true">→</span></div>
    <div class="court-flow-stock"><span>Open in ${escape(futureDate(preset.end, horizon))}</span><strong>${integer(end)}</strong>${renderCaseTiles(end, state.starting)}</div>
    <div class="court-flow-end court-flow-end--out"><span>Completion capacity each quarter</span><strong>${integer(state.completions)}</strong><span class="court-flow-arrow" aria-hidden="true">→</span></div>
  </div>
  <div class="court-chart-heading"><h3>The next five years, under these assumptions</h3><p>Move the controls. Follow the line.</p></div>
  ${renderGraph(state, preset)}`;
}

function renderResults(state, preset) {
  const horizon = Math.round(state.years * 4);
  const projection = projectCourtCases({ ...state, quarters: horizon });
  const end = projection[horizon].open;
  const change = state.arrivals - state.completions;
  const required = Math.ceil(requiredCourtCompletions({ ...state, quarters: horizon }));
  return `<div class="explorer-result"><span>Arrivals minus completion capacity</span><strong>${signed(change)}</strong><span>cases each quarter</span></div>
    <div class="explorer-result"><span>Open after ${escape(yearLabel(state.years))}</span><strong>${integer(end)}</strong><span>${escape(futureDate(preset.end, horizon))} · ${signed(end - state.starting)} from the start</span></div>
    <div class="explorer-result"><span>Completions needed for your target</span><strong>${integer(required)}</strong><span>each quarter to reach ${integer(state.target)}</span></div>`;
}

function insight(state) {
  const difference = state.completions - state.arrivals;
  const targetQuarters = quartersToCourtTarget(state);
  if (difference === 0) return 'You are keeping up with new work. The existing caseload stays exactly where it started. To reduce it, completions must exceed arrivals.';
  if (difference < 0) return `The queue grows by ${integer(-difference)} cases each quarter. Finishing many cases is not enough to shrink the caseload while more are arriving.`;
  if (targetQuarters === 0) return 'Your starting caseload is already at or below your chosen target. Keep completions at least level with arrivals to avoid building it back up.';
  const available = state.starting + state.arrivals;
  if (state.completions > available) return 'Your completion capacity exceeds all the cases available in the first quarter. The arithmetic stops at zero; actual completions cannot exceed available cases. A real court always has work in progress.';
  return `You have capacity for ${integer(difference)} more completions than arrivals each quarter. At that pace, your target is reached in ${integer(targetQuarters)} ${targetQuarters === 1 ? 'quarter' : 'quarters'} (${yearLabel(targetQuarters / 4)}). This assumes the same flows continue.`;
}

export function renderCourtExplorer() {
  const preset = COURT_PRESETS[0];
  const state = defaultState(preset);
  return `<section class="explorer explorer--courts" id="explore-model" data-explorer="courts" aria-labelledby="explorer-title">
  <header class="explorer-header"><p class="explorer-eyebrow">Try the machinery · England and Wales</p><h2 id="explorer-title">What would it take to shrink the court queue?</h2><p class="explorer-intro">Cases arrive. Cases finish. The difference changes how much work remains. Move a control and watch the caseload respond.</p></header>
  <div class="explorer-toolbar"><label for="court-quarter">Start from a real quarter</label><select id="court-quarter" data-court-quarter>${COURT_PRESETS.map(item => `<option value="${item.id}">${item.label}</option>`).join('')}</select><span class="explorer-status" data-court-status>Historical starting point · conditional projection</span></div>
  <div class="explorer-grid"><div class="explorer-controls">
    ${renderRange({ key: 'starting', label: 'Cases open at the start', value: state.starting, min: 10000, max: 160000, unit: 'cases', help: 'The selected quarter’s closing caseload becomes your starting point.' })}
    ${renderRange({ key: 'arrivals', label: 'New cases arriving', value: state.arrivals, min: 0, max: 60000, unit: 'per quarter' })}
    ${renderRange({ key: 'completions', label: 'Cases that can be completed', value: state.completions, min: 0, max: 100000, unit: 'per quarter', help: 'Capacity measured as cases completed, including outcomes that do not need a trial.' })}
    <div class="explorer-actions court-experiments"><button type="button" class="explorer-preset" data-court-match>Match incoming work</button><button type="button" class="explorer-preset" data-court-more>10% more than this quarter</button></div>
    <fieldset class="court-target-controls"><legend>Set a target and work backwards</legend>
      ${renderRange({ key: 'target', label: 'Your target caseload', value: state.target, min: 10000, max: 120000, unit: 'open cases' })}
      ${renderRange({ key: 'years', label: 'Time to reach it', value: state.years, min: 1, max: 5, step: 0.25, unit: 'years' })}
      <button type="button" class="explorer-preset court-solve" data-court-solve>Apply the completions needed</button>
    </fieldset>
    <button type="button" class="explorer-reset" data-court-reset>Reset to this quarter</button>
  </div><div class="explorer-visual" data-court-visual>${renderVisual(state, preset)}</div></div>
  <div class="explorer-results" data-court-results aria-live="off">${renderResults(state, preset)}</div>
  <p class="explorer-insight" data-court-insight role="status" aria-live="polite" aria-atomic="true">${escape(insight(state))}</p>
  <p class="explorer-note">This is a model of open cases, including normal work in progress. It does not predict any person’s waiting time or estimate the minimum workable caseload. Future lines assume constant quarterly flows.</p>
  <details class="explorer-method"><summary>Sources, assumptions and the calculation</summary>
    <p><strong>Starting data:</strong> <a href="${COURT_SOURCE}">Ministry of Justice, criminal court statistics, April–June 2026</a>, published 24 September 2026. Both presets use figures in that release, for England and Wales.</p>
    <table><caption>Historical inputs used by this model</caption><thead><tr><th>Quarter</th><th>Open at end</th><th>Arrivals</th><th>Completions</th></tr></thead><tbody>${COURT_PRESETS.map(item => `<tr><th scope="row">${item.label}</th><td>${integer(item.starting)}</td><td>${integer(item.arrivals)}</td><td>${integer(item.completions)}</td></tr>`).join('')}</tbody></table>
    <p><strong>Working:</strong> next quarter’s open cases = this quarter’s open cases + arrivals − completions. Completions cannot exceed the cases available. For a target, required quarterly completions = arrivals + (starting cases − target cases) ÷ number of quarters, rounded up to a whole case.</p>
    <p><strong>Historical reconciliation:</strong> Q2’s published opening and closing stocks are 80,437 and 80,829. The published flows give 80,437 + 28,234 − 27,837 = 80,834. That leaves a residual of −5 cases against the published closing stock. We retain the published stock; we do not repeat this historical residual in future quarters. MoJ notes ongoing data revisions.</p>
    <p><strong>What is held constant:</strong> arrivals and completion capacity. The model does not estimate the effects of court days, case complexity, staffing, trial effectiveness or policy reforms. Ten per cent more completions is an assumption you can test, not an estimate of what ten per cent more funding or court days would achieve.</p>
    <p><strong>Official projections:</strong> the <a href="https://committees.parliament.uk/publications/56028/standard/pdf/">MoJ letter of 24 November 2026</a> contains government projections with different investment and reform assumptions. Those projections are a separate reference; neither line here reproduces them.</p>
    <p>Explore <a href="#how-it-works">how a case moves through court</a> and <a href="#what-needs-fixing">why trial dates can be lost</a>.</p>
  </details>
  <noscript><p class="explorer-note">JavaScript enables the controls. The figures above show the unmodified April–June 2026 starting point and a projection that repeats that quarter’s flows.</p></noscript>
  </section>`;
}

export function initCourtExplorer(root) {
  if (!root || root.dataset.courtReady) return;
  root.dataset.courtReady = 'true';
  let preset = COURT_PRESETS[0];
  let state = defaultState(preset);
  const visual = root.querySelector('[data-court-visual]');
  const results = root.querySelector('[data-court-results]');
  const message = root.querySelector('[data-court-insight]');
  const status = root.querySelector('[data-court-status]');
  const syncControls = () => { for (const [key, value] of Object.entries(state)) controls.set(key, value); };
  const update = () => {
    const restoreHandleFocus = root.ownerDocument.activeElement?.hasAttribute('data-court-target-handle');
    visual.innerHTML = renderVisual(state, preset);
    const handle = visual.querySelector('[data-court-target-handle]');
    handle.setAttribute('tabindex', '0');
    handle.removeAttribute('aria-disabled');
    if (restoreHandleFocus) handle.focus({ preventScroll: true });
    results.innerHTML = renderResults(state, preset);
    message.textContent = insight(state);
    const changed = ['starting', 'arrivals', 'completions'].some(key => state[key] !== preset[key]);
    status.textContent = `${changed ? 'Your assumptions' : 'Historical starting point'} · conditional projection`;
  };
  const controls = bindRanges(root, (key, value) => {
    if (!(key in state) || !Number.isFinite(value)) return;
    state[key] = key === 'years' ? Math.round(value * 4) / 4 : Math.round(value);
    if (state[key] !== value) controls.set(key, state[key]);
    update();
  });
  root.querySelector('[data-court-quarter]').addEventListener('change', event => {
    preset = COURT_PRESETS.find(item => item.id === event.target.value) || COURT_PRESETS[0];
    state = defaultState(preset);
    syncControls(); update();
  });
  root.querySelector('[data-court-reset]').addEventListener('click', () => { state = defaultState(preset); syncControls(); update(); });
  root.querySelector('[data-court-match]').addEventListener('click', () => { state.completions = state.arrivals; syncControls(); update(); });
  root.querySelector('[data-court-more]').addEventListener('click', () => { state.completions = Math.round(preset.completions * 1.1); syncControls(); update(); });
  root.querySelector('[data-court-solve]').addEventListener('click', () => {
    state.completions = Math.ceil(requiredCourtCompletions({ ...state, quarters: Math.round(state.years * 4) }));
    syncControls(); update();
  });
  let drag = null;
  const clamp = (number, min, max) => Math.min(max, Math.max(min, number));
  const moveTarget = event => {
    if (!drag) return;
    const x = (event.clientX - drag.rect.left) / drag.rect.width * 638;
    const y = (event.clientY - drag.rect.top) / drag.rect.height * 258;
    const quarters = clamp(Math.round((x - 60) / (590 - 60) * 20), 4, 20);
    state.years = quarters / 4;
    state.target = clamp(Math.round(((212 - y) / (212 - 24) * drag.top) / 1000) * 1000, 10000, 120000);
    syncControls(); update();
  };
  root.addEventListener('pointerdown', event => {
    const handle = event.target.closest('[data-court-target-handle]');
    if (!handle || (event.button !== 0 && event.pointerType !== 'touch')) return;
    event.preventDefault();
    const graph = handle.closest('svg');
    drag = { rect: graph.getBoundingClientRect(), top: Number(graph.dataset.courtAxisMax), pointer: event.pointerId };
    root.setPointerCapture(event.pointerId);
  });
  root.addEventListener('pointermove', event => { if (drag && event.pointerId === drag.pointer) moveTarget(event); });
  const finishDrag = event => {
    if (!drag || event.pointerId !== drag.pointer) return;
    drag = null;
    if (root.hasPointerCapture(event.pointerId)) root.releasePointerCapture(event.pointerId);
  };
  root.addEventListener('pointerup', finishDrag);
  root.addEventListener('pointercancel', finishDrag);
  root.addEventListener('lostpointercapture', () => { drag = null; });
  root.addEventListener('keydown', event => {
    if (!event.target.closest('[data-court-target-handle]')) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'ArrowLeft') state.years = clamp(state.years - 0.25, 1, 5);
    if (event.key === 'ArrowRight') state.years = clamp(state.years + 0.25, 1, 5);
    if (event.key === 'ArrowUp') state.target = clamp(state.target + 1000, 10000, 120000);
    if (event.key === 'ArrowDown') state.target = clamp(state.target - 1000, 10000, 120000);
    syncControls(); update();
  });
  update();
}

export const courtStyles = `
.explorer--courts .court-flow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.8fr) minmax(0,1fr);gap:12px;align-items:center;padding:12px 0 20px}
.explorer--courts .court-flow-end{display:flex;flex-direction:column;gap:7px;font-size:12px;line-height:1.35;color:var(--muted,#5a6670)}
.explorer--courts .court-flow-end strong{font-size:clamp(18px,2vw,26px);color:var(--ink,#172b3a);font-variant-numeric:tabular-nums}
.explorer--courts .court-flow-arrow{font-size:32px;color:#698899;line-height:1}
.explorer--courts .court-flow-end--out .court-flow-arrow{order:-1}
.explorer--courts .court-flow-stock>span{display:block;font-size:12px;font-weight:600;color:var(--muted,#5a6670)}
.explorer--courts .court-flow-stock>strong{display:block;font-size:36px;font-variant-numeric:tabular-nums;line-height:1.2;letter-spacing:-.04em;margin:5px 0 10px;color:#136c70}
.explorer--courts .court-cases{display:grid;grid-template-columns:repeat(12,1fr);gap:3px;max-width:220px}
.explorer--courts .court-case{height:8px;border:1px solid transparent;border-radius:1px;background:transparent}
.explorer--courts .court-case.was-open{border-color:#a5b2bd}
.explorer--courts .court-case.is-open{border-color:#247c80;background:#247c80}
.explorer--courts .court-tile-note{font-size:10px;line-height:1.4;color:var(--muted,#5a6670);margin:6px 0 0;max-width:220px}
.explorer--courts .court-chart-heading{border-top:1px solid #dfe6e8;padding-top:20px}
.explorer--courts .court-chart-heading h3{font:650 15px/1.3 var(--sans,sans-serif);letter-spacing:0;margin:0 0 4px}
.explorer--courts .court-chart-heading p{font-size:12px;color:var(--muted,#5a6670);margin:0}
.explorer--courts .court-graph{display:block;width:100%;height:auto;overflow:visible}
.explorer--courts .court-gridline{stroke:#e0e7e9;stroke-width:1}
.explorer--courts .court-axis-label{font-family:inherit;font-size:21px;fill:#60707b}
.explorer--courts .court-baseline{fill:none;stroke:#7d8c98;stroke-width:2;stroke-dasharray:6 5}
.explorer--courts .court-scenario{fill:none;stroke:#136c70;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.explorer--courts .court-date-line{stroke:#d5dfe2;stroke-width:1;stroke-dasharray:3 4}
.explorer--courts .court-target-line{stroke:#b56927;stroke-width:1.5;stroke-dasharray:2 4}
.explorer--courts .court-target-dot{fill:#fff;stroke:#b56927;stroke-width:2}
.explorer--courts [data-court-target-handle]{cursor:grab;touch-action:none;outline:none}
.explorer--courts [data-court-target-handle]:focus-visible .court-target-dot{stroke-width:4;fill:#f7dfba}
.explorer--courts [data-court-target-handle]:active{cursor:grabbing}
.explorer--courts .court-target-hit{pointer-events:all;touch-action:none}
.explorer--courts .court-drag-hint{font-size:11px;color:#796247;line-height:1.4;margin:9px 0 0}
.explorer--courts .court-scenario-dot{fill:#136c70;stroke:#fff;stroke-width:2}
.explorer--courts .court-legend{display:flex;flex-wrap:wrap;gap:10px 18px;font-size:11px;color:var(--muted,#5a6670)}
.explorer--courts .court-legend>span{display:flex;align-items:center;gap:6px}
.explorer--courts .court-key{display:inline-block;width:20px;border-top:3px solid #136c70}
.explorer--courts .court-key--baseline{border-top:2px dashed #7d8c98}
.explorer--courts .court-key--target{border-top:2px dotted #b56927}
.explorer--courts .court-target-controls{border:0;border-top:1px solid #dfe6e8;padding:20px 0 0;margin:22px 0 16px;min-width:0}
.explorer--courts .court-target-controls legend{font-size:13px;font-weight:700;padding:0 5px 0 0}
.explorer--courts .court-experiments{display:flex;flex-wrap:wrap;gap:7px}
.explorer--courts .court-solve{width:100%}
@media(max-width:650px){.explorer--courts .explorer-visual{order:-1;position:sticky;top:0;z-index:2;background:#fcfcf8;border-bottom:1px solid #dfe6e8;padding-bottom:7px}.explorer--courts .court-flow{gap:10px;padding:5px 0 6px}.explorer--courts .court-flow-stock>strong{font-size:26px;margin:3px 0 4px}.explorer--courts .court-flow-end{font-size:10px;gap:3px}.explorer--courts .court-flow-arrow{display:none}.explorer--courts .court-cases{gap:2px;grid-template-columns:repeat(24,1fr)}.explorer--courts .court-case{height:3px}.explorer--courts .court-axis-label{font-size:22px}.explorer--courts .court-tile-note{display:none}.explorer--courts .court-chart-heading{padding-top:6px}.explorer--courts .court-chart-heading h3{font-size:12px}.explorer--courts .court-chart-heading p{display:none}.explorer--courts .court-legend{font-size:9px;gap:5px 8px}.explorer--courts .court-drag-hint{font-size:10px;margin-top:5px}}
@media(max-width:650px) and (max-height:650px){.explorer--courts .explorer-visual{position:static}}
`;
