import { requireCondition } from './html.mjs';

// Build output uses quoted attributes. Inspect tags so prose and data-id values
// cannot masquerade as destinations.
const openingTags = /<[a-z][^>]*>/gi;
const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}=(["'])(.*?)\\1`))?.[2];

function renderedIds(html) {
  const ids = new Map();
  for (const [tag] of html.matchAll(openingTags)) {
    const id = attribute(tag, 'id');
    if (id !== undefined) ids.set(id, (ids.get(id) ?? 0) + 1);
  }
  return ids;
}

/** Validate every in-page jump, not just links from system-map cards. */
export function validateFragmentLinks(html, topicId) {
  const ids = renderedIds(html);
  for (const [id, count] of ids) {
    requireCondition(count === 1, `${topicId}: duplicate rendered anchor #${id}`);
  }
  for (const [tag] of html.matchAll(openingTags)) {
    const href = attribute(tag, 'href');
    if (!href?.startsWith('#')) continue;
    requireCondition(ids.get(href.slice(1)) === 1,
      `${topicId}: link ${href} needs exactly one rendered destination`);
  }
}
