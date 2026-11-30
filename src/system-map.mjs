import { escape, requireCondition } from './html.mjs';

const width = 720;
const nodeWidth = 200;
const nodeHeight = 96;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const fragment = /^[a-z0-9]+(?:-+[a-z0-9]+)*$/;
const nodeKinds = {
  input: 'Input',
  delivery: 'Delivery',
  output: 'Output',
  outcome: 'Outcome',
  driver: 'Driver / constraint',
  oversight: 'Oversight',
};
const edgeKinds = {
  flow: 'Transfer / action',
  influence: 'Influence / constraint',
  feedback: 'Feedback / scrutiny',
};
const relationshipPrefixes = { flow: '', influence: 'Influence: ', feedback: 'Feedback: ' };

function nonempty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function sourced(value) {
  return Array.isArray(value) && value.length > 0 &&
    value.every(nonempty) && new Set(value).size === value.length;
}

/** Validate the authored graph before generating any markup. */
export function validateSystemMap(map, topicId) {
  const requireMap = (condition, message) => requireCondition(condition, `${topicId}: system map ${message}`);
  requireMap(map && typeof map === 'object' && !Array.isArray(map), 'must be an object');
  requireMap(typeof topicId === 'string' && slug.test(topicId), 'needs a valid topic ID');
  for (const field of ['title', 'description', 'note']) {
    requireMap(nonempty(map[field]), `needs ${field}`);
  }
  requireMap(map.width === undefined || map.width === width, `width must be ${width}`);
  requireMap(Number.isFinite(map.height) && map.height >= 300 && map.height <= 1600,
    'height must be between 300 and 1600');
  requireMap(Array.isArray(map.nodes) && map.nodes.length >= 2 && map.nodes.length <= 10,
    'needs between 2 and 10 nodes');
  requireMap(Array.isArray(map.edges) && map.edges.length > 0 && map.edges.length <= 14,
    'needs between 1 and 14 relationships');

  const nodes = new Map();
  for (const node of map.nodes) {
    requireMap(node && typeof node.id === 'string' && slug.test(node.id) && !nodes.has(node.id),
      'has an invalid or duplicate node ID');
    requireMap(nonempty(node.label) && nonempty(node.detail), `node ${node.id} needs a label and detail`);
    requireMap(Object.hasOwn(nodeKinds, node.kind), `node ${node.id} has an unknown kind`);
    requireMap(typeof node.target === 'string' && fragment.test(node.target) &&
      node.target !== 'system-map' && !node.target.startsWith('system-map-'),
    `node ${node.id} needs a local explanation target`);
    requireMap(sourced(node.citations), `node ${node.id} needs citations`);
    requireMap(Number.isFinite(node.x) && Number.isFinite(node.y) &&
      node.x >= 0 && node.x + nodeWidth <= width && node.y >= 0 && node.y + nodeHeight <= map.height,
    `node ${node.id} lies outside the drawing`);
    nodes.set(node.id, node);
  }

  const connected = new Map(map.nodes.map(node => [node.id, new Set()]));
  const pointInBounds = point => Array.isArray(point) && point.length === 2 &&
    Number.isFinite(point[0]) && Number.isFinite(point[1]) &&
    point[0] >= 0 && point[0] <= width && point[1] >= 0 && point[1] <= map.height;
  for (const [index, edge] of map.edges.entries()) {
    requireMap(edge && nodes.has(edge.from) && nodes.has(edge.to) && edge.from !== edge.to,
      `relationship ${index + 1} needs two different, existing nodes`);
    requireMap(nonempty(edge.label), `relationship ${index + 1} needs a label`);
    requireMap(Object.hasOwn(edgeKinds, edge.kind), `relationship ${index + 1} has an unknown kind`);
    requireMap(sourced(edge.citations), `relationship ${index + 1} needs citations`);
    requireMap(Array.isArray(edge.points) && edge.points.length >= 2 && edge.points.length <= 12 &&
      edge.points.every(pointInBounds), `relationship ${index + 1} has invalid routing points`);
    requireMap(pointInBounds(edge.labelAt), `relationship ${index + 1} has an invalid label position`);
    connected.get(edge.from).add(edge.to);
    connected.get(edge.to).add(edge.from);
  }

  const visited = new Set();
  const queue = [map.nodes[0].id];
  while (queue.length) {
    const id = queue.pop();
    if (visited.has(id)) continue;
    visited.add(id);
    queue.push(...connected.get(id));
  }
  requireMap(visited.size === nodes.size, 'must connect every node to the same system');
  return nodes;
}

// Labels are authored for the space between cards. A second line keeps ordinary
// relationship names readable without shrinking the diagram's type.
function labelLines(label) {
  // Explicit line breaks keep labels readable in short horizontal handoffs.
  // HTML text alternatives collapse the same breaks back into ordinary spaces.
  if (label.includes('\n')) return label.trim().split(/\s*\n\s*/);
  const words = label.trim().split(/\s+/);
  const lines = [];
  for (const word of words) {
    const last = lines.length - 1;
    if (last < 0 || (lines[last].length + word.length + 1 > 22 && lines.length < 3)) {
      lines.push(word);
    } else {
      lines[last] += ` ${word}`;
    }
  }
  return lines;
}

function renderEdge(edge, prefix) {
  const path = edge.points.map(([x, y], index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ');
  const lines = labelLines(edge.label);
  const [x, y] = edge.labelAt;
  const firstY = y - (lines.length - 1) * 7;
  return `<g class="system-map-edge system-map-edge--${edge.kind}">
    <path d="${path}" marker-end="url(#${prefix}-arrow-${edge.kind})" />
    <text text-anchor="middle" dominant-baseline="middle">${lines.map((line, index) =>
      `<tspan x="${x}" y="${firstY + index * 14}">${escape(line)}</tspan>`).join('')}</text>
  </g>`;
}

function nodeText(node) {
  return `<span class="system-map-role">${escape(nodeKinds[node.kind])}<span aria-hidden="true">↓</span></span>
    <span class="system-map-node-label">${escape(node.label)}</span>
    <span class="system-map-node-detail">${escape(node.detail)}</span>`;
}

/** Render a static, clickable map plus a readable narrow-screen representation. */
export function renderSystemMap(map, { topicId, citations }) {
  const nodes = validateSystemMap(map, topicId);
  requireCondition(typeof citations === 'function', `${topicId}: system map needs the topic citation renderer`);
  const prefix = `system-map-${topicId}`;
  const nodeSources = new Map(map.nodes.map(node => [node.id, citations(node.citations)]));
  const edgeSources = map.edges.map(edge => citations(edge.citations));
  const markers = Object.keys(edgeKinds).map(kind =>
    `<marker id="${prefix}-arrow-${kind}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path class="system-map-arrow--${kind}" d="M 0 0 L 10 5 L 0 10 z" /></marker>`).join('');
  const cards = map.nodes.map(node => `<a class="system-map-node system-map-node--${node.kind}"
    href="#${escape(node.target)}" style="left:${node.x / width * 100}%;top:${node.y / map.height * 100}%;width:${nodeWidth / width * 100}%;height:${nodeHeight / map.height * 100}%"
    aria-label="${escape(`${node.label}. ${node.detail}. Jump to the explanation.`)}">${nodeText(node)}</a>`).join('');

  const mobile = map.nodes.map(node => {
    const outgoing = map.edges.filter(edge => edge.from === node.id);
    const links = outgoing.length ? `<ul class="system-map-routes">${outgoing.map(edge => {
      const next = nodes.get(edge.to);
      return `<li class="system-map-route--${edge.kind}"><span>${escape(relationshipPrefixes[edge.kind] + edge.label)} <span aria-hidden="true">→</span></span>
        <a href="#${escape(next.target)}">${escape(next.label)}</a></li>`;
    }).join('')}</ul>` : '';
    return `<li class="system-map-mobile-item system-map-mobile-item--${node.kind}">
      <a class="system-map-mobile-node" href="#${escape(node.target)}">${nodeText(node)}</a>${links}</li>`;
  }).join('');

  const legend = Object.entries(edgeKinds).filter(([kind]) => map.edges.some(edge => edge.kind === kind))
    .map(([kind, label]) => `<li><span class="system-map-key system-map-key--${kind}" aria-hidden="true"></span>${escape(label)}</li>`).join('');
  const descriptions = map.nodes.map(node => `<li><a href="#${escape(node.target)}">${escape(node.label)}</a>
    <span>— ${escape(node.detail)}</span> ${nodeSources.get(node.id)}</li>`).join('');
  const relationships = map.edges.map((edge, index) => {
    const from = nodes.get(edge.from);
    const to = nodes.get(edge.to);
    return `<li><a href="#${escape(from.target)}">${escape(from.label)}</a>
      <span>— ${escape(relationshipPrefixes[edge.kind] + edge.label)} →</span> <a href="#${escape(to.target)}">${escape(to.label)}</a> ${edgeSources[index]}</li>`;
  }).join('');

  return `<figure class="system-map" id="system-map" aria-labelledby="${prefix}-title" aria-describedby="${prefix}-description">
    <figcaption id="${prefix}-title">${escape(map.title)}</figcaption>
    <p class="system-map-description" id="${prefix}-description">${escape(map.description)}</p>
    <p class="system-map-help">Select a part to jump to its explanation.</p>
    <div class="system-map-stage" style="aspect-ratio:${width}/${map.height}" role="group" aria-label="Parts of the system">
      <svg class="system-map-connectors" viewBox="0 0 ${width} ${map.height}" aria-hidden="true" focusable="false">
        <defs>${markers}</defs>${map.edges.map(edge => renderEdge(edge, prefix)).join('')}
      </svg>${cards}
    </div>
    <ol class="system-map-mobile" aria-label="Parts of the system and their connections">${mobile}</ol>
    <ul class="system-map-legend" aria-label="Arrow meanings">${legend}</ul>
    <p class="system-map-note">${escape(map.note)}</p>
    <details class="system-map-evidence">
      <summary>Read the connections and sources</summary>
      <h4>Parts of the system</h4><ul>${descriptions}</ul>
      <h4>How they connect</h4><ol>${relationships}</ol>
    </details>
  </figure>`;
}

/** Check real rendered IDs, not hrefs, data attributes or unpublished JSON IDs. */
export function validateSystemMapLinks(map, html, topicId) {
  if (map === undefined) return;
  const counts = new Map();
  for (const match of html.matchAll(/\sid=(["'])(.*?)\1/g)) {
    counts.set(match[2], (counts.get(match[2]) ?? 0) + 1);
  }
  for (const node of map.nodes) {
    requireCondition(counts.get(node.target) === 1,
      `${topicId}: system map node ${node.id} target #${node.target} must identify exactly one rendered explanation`);
  }
}
