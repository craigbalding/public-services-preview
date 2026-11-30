const input = document.getElementById('topic-query');
const list = document.getElementById('topic-results');
const search = input.closest('.topic-search');
const status = search.querySelector('[role="status"]');
const words = text => text.toLowerCase().replace(/[’']/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];
const topics = Array.from(list.querySelectorAll('[data-topic-search]'), item => ({
  item,
  terms: words(item.dataset.topicSearch),
  primary: words(item.dataset.topicSearchPrimary ?? ''),
}));

input.addEventListener('input', () => {
  const query = [...new Set(words(input.value))];
  const results = [];
  for (const { item, terms, primary } of topics) {
    const matches = query.every(word => terms.some(term => term.startsWith(word)));
    item.hidden = !matches;
    if (!matches) continue;
    results.push({
      item,
      exact: query.filter(word => terms.includes(word)).length,
      primaryExact: query.filter(word => primary.includes(word)).length,
      primaryPrefix: query.filter(word => primary.some(term => term.startsWith(word))).length,
    });
  }
  results.sort((a, b) => b.exact - a.exact || b.primaryExact - a.primaryExact || b.primaryPrefix - a.primaryPrefix);
  list.append(...results.map(result => result.item));
  const count = results.length;
  status.textContent = !query.length ? '' : count === 0 ? 'No topics found.' : `${count} ${count === 1 ? 'topic' : 'topics'} found.`;
});

search.hidden = false;
