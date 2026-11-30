/** Small, dependency-free helpers shared by the rendered and interactive views. */
export function escape(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export const integer = value => new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }).format(value);
export const money = (value, digits = 0) => new Intl.NumberFormat('en-GB', {
  style: 'currency', currency: 'GBP', minimumFractionDigits: digits, maximumFractionDigits: digits,
}).format(value);
export const percent = (value, digits = 1) => `${new Intl.NumberFormat('en-GB', {
  minimumFractionDigits: 0, maximumFractionDigits: digits,
}).format(value)}%`;

export function renderRange({ key, label, value, min, max, step = 1, unit = '', help = '' }) {
  const id = `explorer-${key}`;
  return `<div class="explorer-control" data-control="${escape(key)}">
    <div class="explorer-control-heading">
      <label id="${escape(id)}-label" for="${escape(id)}-number">${escape(label)}</label>
      <span class="explorer-number-wrap"><input type="number" inputmode="decimal" id="${escape(id)}-number" data-number="${escape(key)}" value="${value}" min="${min}" max="${max}" step="${step}" aria-labelledby="${escape(id)}-label"${help ? ` aria-describedby="${escape(id)}-help"` : ''}>${unit ? `<span class="explorer-unit">${escape(unit)}</span>` : ''}</span>
    </div>
    <input type="range" id="${escape(id)}-range" data-range="${escape(key)}" value="${value}" min="${min}" max="${max}" step="${step}" aria-labelledby="${escape(id)}-label"${help ? ` aria-describedby="${escape(id)}-help"` : ''}>
    ${help ? `<p class="explorer-help" id="${escape(id)}-help">${escape(help)}</p>` : ''}
    <span class="explorer-input-error" data-input-error="${escape(key)}" hidden></span>
  </div>`;
}

/** Keep typed values and sliders in step without disrupting an unfinished edit. */
export function bindRanges(root, onChange) {
  const pairs = new Map();
  for (const range of root.querySelectorAll('[data-range]')) {
    const key = range.dataset.range;
    const numeric = [...root.querySelectorAll('[data-number]')].find(node => node.dataset.number === key);
    if (!numeric) throw new Error(`Missing numeric input for ${key}`);
    const error = [...root.querySelectorAll('[data-input-error]')].find(node => node.dataset.inputError === key);
    const min = Number(range.min);
    const max = Number(range.max);
    const clearError = () => { numeric.removeAttribute('aria-invalid'); if (error) error.hidden = true; };
    const set = value => {
      const bounded = Math.min(max, Math.max(min, Number(value)));
      if (!Number.isFinite(bounded)) return;
      range.value = String(bounded);
      numeric.value = String(bounded);
      clearError();
    };
    pairs.set(key, { set });
    range.addEventListener('input', () => {
      const value = Number(range.value);
      numeric.value = range.value;
      clearError();
      onChange(key, value);
    });
    numeric.addEventListener('input', () => {
      const value = numeric.valueAsNumber;
      if (!Number.isFinite(value) || value < min || value > max) {
        numeric.setAttribute('aria-invalid', 'true');
        if (error) { error.textContent = `Enter a value from ${integer(min)} to ${integer(max)}.`; error.hidden = false; }
        return;
      }
      range.value = String(value);
      clearError();
      onChange(key, value);
    });
    numeric.addEventListener('change', () => {
      const value = Number.isFinite(numeric.valueAsNumber) ? numeric.valueAsNumber : Number(range.value);
      set(value);
      onChange(key, Number(numeric.value));
    });
  }
  return { set(key, value) { pairs.get(key)?.set(value); } };
}
