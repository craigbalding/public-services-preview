import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { requireCondition } from './html.mjs';

export const imageWidth = 1200;
export const imageHeight = 630;

const paper = '#f7f6f2';
const accent = '#c3dfc8';
const sans = '"Liberation Sans", sans-serif';
const serif = '"Liberation Serif", serif';

const wideLayout = {
  x: 64,
  photoWidth: 416,
  rightBandWidth: 160,
  fact: { y: 237, maxSize: 132, minSize: 64 },
  label: { y: 308, size: 36, leading: 43, maxLines: 3 },
  credit: { gap: 52, size: 25, leading: 28, maxLines: 2 },
  dividerY: 503,
  question: { y: 548, size: 37, leading: 42, maxLines: 2 },
};

// Keep every text line inside a centred square crop of the wide image.
const squareCropMargin = (imageWidth - imageHeight) / 2;
const openGraphLayout = {
  x: 340,
  width: 520,
  photoWidth: squareCropMargin,
  leftBandWidth: squareCropMargin,
  rightBandWidth: squareCropMargin,
  fact: { y: 198, maxSize: 100, minSize: 50 },
  label: { y: 249, size: 30, leading: 32, maxLines: 5 },
  credit: { gap: 35, size: 23, leading: 26, maxLines: 3 },
  dividerY: 480,
  question: { y: 522, size: 33, leading: 35, maxLines: 3 },
};

function wrap(context, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  return [...lines, line];
}

function drawLines(context, { text, x, y, width, leading, maxLines, font, colour, topicId }) {
  context.font = font;
  context.fillStyle = colour;
  const lines = wrap(context, text, width);
  requireCondition(lines.length <= maxLines && lines.every(line => context.measureText(line).width <= width),
    `${topicId}: shorten the share card copy "${text}"`);
  lines.forEach((line, index) => context.fillText(line, x, y + index * leading));
  return y + (lines.length - 1) * leading;
}

function drawBrand(context, { siteName, x, y, width, topicId }) {
  context.strokeStyle = paper;
  context.lineWidth = 3;
  context.beginPath();
  context.arc(x + 15, y - 10, 14, 0, 2 * Math.PI);
  context.stroke();
  context.fillStyle = paper;
  context.beginPath();
  context.arc(x + 15, y - 10, 5, 0, 2 * Math.PI);
  context.fill();
  drawLines(context, { text: siteName, x: x + 43, y, width: width - 43, leading: 0, maxLines: 1,
    font: `bold 30px ${sans}`, colour: paper, topicId });
}

function renderCard(topicId, siteName, card, credit, photo, layout) {
  const canvas = createCanvas(imageWidth, imageHeight);
  const context = canvas.getContext('2d');
  const { x, photoWidth, leftBandWidth = 0, rightBandWidth, fact, label, credit: creditLayout, dividerY, question } = layout;
  const width = layout.width ?? (photo ? 652 : 936);

  context.fillStyle = '#183e32';
  context.fillRect(0, 0, imageWidth, imageHeight);
  context.fillStyle = '#1e493b';
  context.fillRect(0, 0, leftBandWidth, imageHeight);
  if (photo) {
    const scale = Math.max(photoWidth / photo.width, imageHeight / photo.height);
    const cropWidth = photoWidth / scale;
    const cropHeight = imageHeight / scale;
    context.drawImage(photo, (photo.width - cropWidth) / 2, (photo.height - cropHeight) / 2,
      cropWidth, cropHeight, imageWidth - photoWidth, 0, photoWidth, imageHeight);
  } else {
    context.fillRect(imageWidth - rightBandWidth, 0, rightBandWidth, imageHeight);
  }

  drawBrand(context, { siteName, x, y: 77, width, topicId });

  context.font = `bold ${fact.maxSize}px ${serif}`;
  const size = Math.min(fact.maxSize, Math.floor(fact.maxSize * width / context.measureText(card.fact).width));
  requireCondition(size >= fact.minSize, `${topicId}: shorten the headline share fact`);
  drawLines(context, { text: card.fact, x, y: fact.y, width, leading: 0, maxLines: 1,
    font: `bold ${size}px ${serif}`, colour: paper, topicId });

  const labelEnd = drawLines(context, { ...label, text: card.label, x, width,
    font: `bold ${label.size}px ${sans}`, colour: paper, topicId });
  const creditEnd = drawLines(context, { ...creditLayout, text: credit, x, y: labelEnd + creditLayout.gap, width,
    font: `${creditLayout.size}px ${sans}`, colour: paper, topicId });
  requireCondition(creditEnd <= dividerY - 16, `${topicId}: shorten the share card label or credit`);

  context.strokeStyle = '#66877b';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x, dividerY);
  context.lineTo(x + width, dividerY);
  context.stroke();
  drawLines(context, { ...question, text: card.question, x, width,
    font: `bold ${question.size}px ${sans}`, colour: accent, topicId });
  return canvas.toBuffer('image/png');
}

function shareImage(png, filename, alt, publicBaseUrl) {
  const url = new URL(`assets/share/${filename}`, publicBaseUrl);
  url.searchParams.set('v', createHash('sha256').update(png).digest('hex').slice(0, 12));
  return { url: url.href, filename, png, alt };
}

export function prepareHomeShare(site) {
  const { name, sharePromise, publicBaseUrl } = site;
  requireCondition(typeof sharePromise === 'string' && sharePromise.trim(), 'site.json: sharePromise must be a non-empty string');
  const message = `${name}. ${sharePromise}`;
  const canvas = createCanvas(imageWidth, imageHeight);
  const context = canvas.getContext('2d');
  const { x, width } = openGraphLayout;

  context.fillStyle = '#1e493b';
  context.fillRect(0, 0, imageWidth, imageHeight);
  context.fillStyle = '#183e32';
  context.fillRect(squareCropMargin, 0, imageHeight, imageHeight);
  drawBrand(context, { siteName: name, x, y: 180, width, topicId: 'Home page' });
  drawLines(context, { text: sharePromise, x, y: 295, width, leading: 68, maxLines: 4,
    font: `bold 62px ${serif}`, colour: accent, topicId: 'Home page' });

  const png = canvas.toBuffer('image/png');
  return {
    type: 'website',
    title: name,
    description: sharePromise,
    message,
    url: publicBaseUrl,
    image: shareImage(png, 'og/_home.png', message, publicBaseUrl),
  };
}

export async function prepareTopicShare(topic, card, site, imageDirectory) {
  const url = new URL(`topics/${topic.id}/`, site.publicBaseUrl).href;
  const share = { title: topic.title, url, description: topic.summary };
  if (card === undefined) return share;

  requireCondition(card && typeof card === 'object' && !Array.isArray(card), `${topic.id}: invalid share card`);
  for (const field of ['fact', 'label', 'period', 'source', 'credit', 'question', 'answerAt']) {
    requireCondition(typeof card[field] === 'string' && card[field].trim(), `${topic.id}: share card needs ${field}`);
  }
  requireCondition(Object.hasOwn(topic.sources, card.source), `${topic.id}: unknown share card source ${card.source}`);
  requireCondition(card.question.endsWith('?') && /^[a-z0-9-]+$/.test(card.answerAt),
    `${topic.id}: share card needs a question and answer anchor`);
  requireCondition(card.scope === undefined || (typeof card.scope === 'string' && card.scope.trim()),
    `${topic.id}: invalid share card scope`);
  requireCondition(card.image === undefined ||
    (typeof card.image === 'string' && /^[a-z0-9-]+\.jpg$/.test(card.image)),
    `${topic.id}: invalid share card image`);

  const scope = card.scope ?? topic.scope;
  const credit = [card.credit, scope, card.period].join(' · ');
  const fact = `${card.fact} ${card.label}.`;
  const alt = `${fact} ${credit}. ${card.question}`;
  const photo = card.image ? await loadImage(await readFile(new URL(card.image, imageDirectory))) : undefined;
  const openGraphPng = renderCard(topic.id, site.name, card, credit, photo, openGraphLayout);
  const twitterPng = renderCard(topic.id, site.name, card, credit, photo, wideLayout);
  return {
    ...share,
    description: `${fact} ${scope}, ${card.period}. ${card.question}`,
    image: shareImage(openGraphPng, `og/${topic.id}.png`, alt, site.publicBaseUrl),
    twitterImage: shareImage(twitterPng, `${topic.id}.png`, alt, site.publicBaseUrl),
    answerAt: card.answerAt,
  };
}
