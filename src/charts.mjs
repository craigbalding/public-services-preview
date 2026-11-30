import { dateLabel, escape, number, parseDate, requireCondition } from './html.mjs';

const percent = new Intl.NumberFormat('en-GB', { style: 'percent', maximumFractionDigits: 1 });
const integer = value => Number.isSafeInteger(value) && value >= 0;

export function renderBars(chart, data) {
  const rates = chart.type === 'rates';
  const validValue = rates ? value => Number.isFinite(value) && value >= 0 && value <= 100 : integer;
  requireCondition(data.series.length && data.series.every(({ label, value, annotation }) =>
    typeof label === 'string' && validValue(value) &&
    (annotation === undefined || (typeof annotation === 'string' && annotation.trim()))), `${chart.data}: invalid series`);
  if (rates) requireCondition(typeof data.period === 'string' && data.period.trim(), `${chart.data}: rates need a period`);
  const max = rates ? 100 : Math.max(1, ...data.series.map(row => row.value));
  const rows = data.series.map(({ label, value, annotation }) => `<tr${annotation ? ' class="bar-row--annotated"' : ''}>
    <th scope="row">${escape(label)}${annotation ? `<span class="bar-annotation">${escape(annotation)}</span>` : ''}</th>
    <td><span class="bar-track" aria-hidden="true"><span class="bar" style="--value:${100 * value / max}%"></span></span></td>
    <td>${rates ? percent.format(value / 100) : number.format(value)}</td>
  </tr>`).join('');
  const table = `<table aria-label="${escape(chart.title)}"><thead class="visually-hidden">
    <tr><th scope="col">${escape(data.groupLabel)}</th><th scope="col">Bar</th><th scope="col">${rates ? 'Percent' : escape(data.unit)}</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
  const total = !rates && chart.showTotal
    ? `<div class="chart-total"><strong>${number.format(data.series.reduce((sum, row) => sum + row.value, 0))}</strong> <span>${escape(data.unit)}</span></div>`
    : '';
  return `<p class="chart-date">${rates ? escape(data.period) : `As at ${dateLabel(data.asOf)}`}</p>
    ${total}
    ${chart.details ? `<details class="chart-details"><summary>Breakdown by order type</summary>${table}</details>` : table}`;
}

export function renderDebtBridge(chart, { components, estimates }) {
  requireCondition(Array.isArray(components) && components.length > 0 && components.length <= 4 &&
    components.every(label => typeof label === 'string' && label.trim()) &&
    Array.isArray(estimates) && estimates.length === 2, `${chart.data}: invalid debt comparison`);
  const money = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 });
  const shares = new Intl.NumberFormat('en-GB', { style: 'percent', maximumFractionDigits: 0 });
  const columns = estimates.map(({ label, amounts, startingPercent }) => {
    requireCondition(typeof label === 'string' && label.trim() &&
      Array.isArray(amounts) && amounts.length === components.length && amounts[0] > 0 &&
      amounts.every(amount => Number.isFinite(amount) && amount >= 0) &&
      Number.isFinite(startingPercent) && startingPercent > 0, `${chart.data}: invalid debt estimate`);
    const total = amounts.reduce((sum, amount) => sum + amount, 0);
    const share = total / amounts[0] * startingPercent / 100;
    return { label, amounts, total, startingShare: startingPercent / 100, share };
  });
  const scale = Math.max(...columns.map(column => column.share));
  const bars = columns.map(({ label, amounts, total, share }) => `<div class="debt-bridge-result">
    <div><span>${escape(label)}</span><strong>${shares.format(share)} <small>of GDP</small></strong></div>
    <div class="debt-bridge-track"><div class="status-bar" style="width:${100 * share / scale}%">
      ${amounts.map((amount, index) => `<span class="status-fill stage-${index}" style="flex:${amount / total} 1 0"></span>`).join('')}
    </div></div>
  </div>`).join('');
  const cells = values => values.map(value => `<td>${money.format(value)}</td>`).join('');
  const rows = components.map((label, index) => `<tr>
    <th scope="row"><span class="debt-bridge-key stage-${index}" aria-hidden="true"></span>${escape(label)}</th>
    ${cells(columns.map(column => column.amounts[index]))}
  </tr>`).join('');
  return `<div class="debt-bridge-bars" aria-hidden="true">${bars}</div>
    <table class="debt-bridge-table" aria-label="${escape(chart.title)}">
      <thead><tr><th scope="col">£ billion</th>${columns.map(column => `<th scope="col">${escape(column.label)}</th>`).join('')}</tr></thead>
      <tbody>${rows}<tr><th scope="row">Starting share of GDP</th>${columns.map(column => `<td>${shares.format(column.startingShare)}</td>`).join('')}</tr></tbody>
      <tfoot><tr><th scope="row">Total</th>${cells(columns.map(column => column.total))}</tr>
        <tr><th scope="row">Share of GDP</th>${columns.map(column => `<td>${shares.format(column.share)}</td>`).join('')}</tr></tfoot>
    </table>`;
}

export function renderStatus(chart, data) {
  const { stages, groups } = data;
  requireCondition(Array.isArray(stages) && stages.length >= 2 && stages.length <= 4 &&
    stages.every(stage => typeof stage === 'string' && stage.trim()) && Array.isArray(groups) && groups.length,
    `${chart.data}: status charts need stages and groups`);
  const series = groups.map(group => {
    requireCondition(Array.isArray(group.snapshots) && group.snapshots.length, `${chart.data}: empty status group`);
    let previousDate = '';
    const snapshots = group.snapshots.map(({ asOf, counts }) => {
      requireCondition(Array.isArray(counts) && counts.length === stages.length && counts.every(integer) &&
        asOf > previousDate, `${chart.data}: invalid status counts or date order for ${group.label}`);
      previousDate = asOf;
      const total = counts.reduce((sum, count) => sum + count, 0);
      requireCondition(total > 0 && Number.isSafeInteger(total), `${chart.data}: invalid status denominator`);
      const marks = counts.map((count, index) =>
        `<span class="status-fill stage-${index}" style="flex:${count} 1 0"></span>`).join('');
      const labels = counts.map((count, index) => `<li class="status-value">
        <span class="status-label"><span class="status-fill stage-${index}" aria-hidden="true"></span>${escape(stages[index])}</span>
        <span><strong>${percent.format(count / total)}</strong> <span class="status-count">(${number.format(count)})</span></span>
      </li>`).join('');
      return `<div class="status-snapshot">
        <p class="chart-date">${dateLabel(asOf)} · ${number.format(total)} people</p>
        <div class="status-bar" aria-hidden="true">${marks}</div>
        <ul class="status-values" style="--stages:${stages.length}" aria-label="Share and number of people by status">${labels}</ul>
      </div>`;
    });
    return `<div class="status-group"><h3>${escape(group.label)}</h3>${snapshots.join('')}</div>`;
  });
  return series.join('');
}

export function renderTrend(chart, data, citations) {
  requireCondition(Array.isArray(data.segments) && data.segments.length, `${chart.data}: missing trend segments`);
  const events = data.events ?? [];
  requireCondition(Array.isArray(events), `${chart.data}: invalid trend events`);
  let previous = -Infinity;
  const segments = data.segments.map(segment => {
    requireCondition(Array.isArray(segment.points) && segment.points.length && segment.label && segment.definition,
      `${chart.data}: each trend segment needs observations and a definition`);
    const points = segment.points.map(([asOf, value, status]) => {
      const time = parseDate(asOf).getTime();
      requireCondition(time > previous && (value === null || (Number.isFinite(value) && value >= 0)) &&
        (status === undefined || ['Revised', 'Provisional'].includes(status)),
        `${chart.data}: invalid or out-of-order observation on ${asOf}`);
      previous = time;
      return { asOf, time, value, status };
    });
    requireCondition(points.some(point => point.value !== null), `${chart.data}: trend segment has no values`);
    return { ...segment, points };
  });

  const first = segments[0].points[0].time;
  const last = segments.at(-1).points.at(-1).time;
  const values = segments.flatMap(segment => segment.points.map(point => point.value ?? 0));
  const maximum = Math.max(...values);
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, maximum / 4)));
  const interval = maximum >= 4000
    ? Math.ceil(maximum / 4000) * 1000
    : Math.ceil(Math.max(1, maximum / 4) / magnitude) * magnitude;
  const top = 18;
  const bottom = 181;
  const left = 47;
  const right = 621;
  const x = time => left + (right - left) * (time - first) / Math.max(1, last - first);
  const y = value => bottom - (bottom - top) * value / (4 * interval);
  const num = coordinate => coordinate.toFixed(1);

  const gaps = segments.slice(1).map((segment, index) => {
    const end = segments[index].points.at(-1).time;
    const start = segment.points[0].time;
    return `<rect class="trend-gap" x="${num(x(end))}" y="${top}" width="${num(x(start) - x(end))}" height="${bottom - top}"/>`;
  });
  const rules = Array.from({ length: 5 }, (_, i) => {
    const value = i * interval;
    return `<line class="trend-gridline" x1="${left}" x2="${right}" y1="${num(y(value))}" y2="${num(y(value))}"/>
      <text x="${left - 8}" y="${num(y(value) + 4)}" text-anchor="end">${value >= 1000 ? `${value / 1000}k` : number.format(value)}</text>`;
  });
  const firstYear = new Date(first).getUTCFullYear();
  const lastYear = new Date(last).getUTCFullYear();
  const yearStep = Math.max(1, Math.ceil((lastYear - firstYear) / 6));
  const years = [];
  for (let year = firstYear + 1; year <= lastYear; year += yearStep) {
    years.push(`<text x="${num(x(Date.UTC(year, 0, 1)))}" y="205" text-anchor="middle">${year}</text>`);
  }
  if (lastYear === firstYear && last > first) {
    const axisDates = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    for (const time of [first, last]) {
      years.push(`<text x="${num(x(time))}" y="205" text-anchor="middle">${axisDates.format(time)}</text>`);
    }
  }
  const policyLines = events.filter(event => event.kind === 'policy').map(event => {
    const time = parseDate(event.date).getTime();
    if (time < first || time > last) return '';
    return `<line class="trend-policy" x1="${num(x(time))}" x2="${num(x(time))}" y1="${top}" y2="${bottom}"/>`;
  });
  const marks = segments.map(({ points }, index) => {
    let path = '';
    let continuing = false;
    for (const point of points) {
      if (point.value === null) {
        continuing = false;
        continue;
      }
      path += `${continuing ? 'L' : 'M'}${num(x(point.time))} ${num(y(point.value))} `;
      continuing = true;
    }
    const dots = points.flatMap((point, pointIndex) => {
      if (point.value === null || (points[pointIndex - 1]?.value != null && points[pointIndex + 1]?.value != null)) return [];
      return `<circle cx="${num(x(point.time))}" cy="${num(y(point.value))}" r="2.8"/>`;
    });
    return `<g class="trend-series ${index % 2 ? 'trend-current' : 'trend-earlier'}"><path d="${path.trim()}"/>${dots.join('')}</g>`;
  });
  const legend = segments.map((segment, index) => `<li><span class="trend-key ${index % 2 ? 'trend-current' : 'trend-earlier'}" aria-hidden="true"></span>${escape(segment.label)}</li>`);
  if (gaps.length) legend.push('<li><span class="trend-key trend-gap" aria-hidden="true"></span>Break in the series</li>');
  if (policyLines.some(Boolean)) legend.push('<li><span class="trend-key trend-policy" aria-hidden="true"></span>Policy change</li>');
  const eventLabels = { collection: 'Collection change', policy: 'Policy change' };
  const notes = events.map(event => {
    requireCondition(Object.hasOwn(eventLabels, event.kind) && event.text, `${chart.data}: invalid trend event`);
    return `<li><strong>${eventLabels[event.kind]}</strong> · ${dateLabel(event.date)}. ${escape(event.text)} ${citations(event.citations)}</li>`;
  });
  const tables = segments.map(segment => `<p><strong>${escape(segment.label)}.</strong> ${escape(segment.definition)} ${citations(segment.citations)}</p>
    <table aria-label="${escape(segment.label)}">
      <thead><tr><th scope="col">${escape(data.dateHeading ?? 'Month ending')}</th><th scope="col">${escape(data.valueHeading ?? 'People')}</th><th scope="col">Publication status</th></tr></thead>
      <tbody>${segment.points.map(point => `<tr><th scope="row">${dateLabel(point.asOf)}</th><td>${point.value === null ? 'Unavailable' : number.format(point.value)}</td><td>${point.status ?? '—'}</td></tr>`).join('')}</tbody>
    </table>`);
  return `<ul class="chart-legend" aria-label="Trend legend">${legend.join('')}</ul>
    <svg class="trend-plot" viewBox="0 0 640 215" aria-hidden="true" focusable="false">
      ${gaps.join('')}${rules.join('')}${years.join('')}${policyLines.join('')}${marks.join('')}
    </svg>
    ${notes.length ? `<ul class="trend-events">${notes.join('')}</ul>` : ''}
    <details class="chart-details"><summary>View ${data.dateHeading ? '' : 'monthly '}figures and definitions</summary>${tables.join('')}</details>`;
}
