import { renderEnergyExplorer, energyStyles } from './explorers/energy.mjs';
import { renderCourtExplorer, courtStyles } from './explorers/courts.mjs';
import { renderPubRatesExplorer, pubRatesStyles } from './explorers/pub-rates.mjs';
import { requireCondition } from './html.mjs';

const explorers = {
  energy: { topic: 'household-energy-price-cap', render: renderEnergyExplorer },
  courts: { topic: 'crown-court-waits', render: renderCourtExplorer },
  'pub-rates': { topic: 'pub-business-rates', render: renderPubRatesExplorer },
};

export const explorerStyles = [energyStyles, courtStyles, pubRatesStyles].filter(Boolean).join('\n');

export function renderExplorer(id, topicId) {
  const explorer = explorers[id];
  requireCondition(explorer?.topic === topicId, `${topicId}: invalid interactive model ${id}`);
  // The published example is rendered at build time. Controls become usable only
  // after the matching browser module has mounted successfully.
  return explorer.render().replace(/<(input|button|select)\b([^>]*)>/g, (tag, type, attrs) => {
    if (/\bdisabled\b/.test(attrs)) return tag;
    return `<${type}${attrs} disabled data-explorer-enable>`;
  }).replace('</section>', '<noscript><p class="explorer-noscript">This is the published worked example. Enable JavaScript to change the inputs and explore your own scenario.</p></noscript></section>');
}

export function validateExplorerLinks(fragment, html, topicId) {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const unique = new Set(ids);
  requireCondition(unique.size === ids.length, `${topicId}: interactive model introduced duplicate element IDs`);
  for (const [, anchor] of fragment.matchAll(/href="#([^"]+)"/g)) {
    requireCondition(unique.has(anchor), `${topicId}: interactive model links to missing #${anchor}`);
  }
  requireCondition(fragment.includes('data-explorer='), `${topicId}: interactive model has no mount point`);
  requireCondition(fragment.includes('explorer-method'), `${topicId}: interactive model needs its working and sources`);
}
