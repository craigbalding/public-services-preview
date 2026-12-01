import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderBars, renderDebtBridge, renderStatus, renderTrend } from './charts.mjs';
import { dateLabel, escape, number, requireCondition } from './html.mjs';
import { imageHeight, imageWidth, prepareHomeShare, prepareTopicShare } from './share-cards.mjs';
import { shareControl } from './share-controls.mjs';
import { renderSystemMap, validateSystemMapLinks } from './system-map.mjs';
import { explorerStyles, renderExplorer, validateExplorerLinks } from './explorers.mjs';
import { validateFragmentLinks } from './topic-links.mjs';

const root = new URL('../', import.meta.url);
const content = new URL('content/', root);
const dist = new URL('dist/', root);
const publisherPortrait = 'assets/craig-balding.jpg';

const readJson = async (base, path) => JSON.parse(await readFile(new URL(path, base), 'utf8'));
const site = await readJson(root, 'site.json');
const nameBreak = site.name.indexOf(' ');
const wordmark = nameBreak > 0
  ? `<span class="wordmark-accent">${escape(site.name.slice(0, nameBreak))}</span>${escape(site.name.slice(nameBreak))}`
  : escape(site.name);
const actors = await readJson(content, 'actors.json');
const shareCards = await readJson(content, 'share-cards.json');
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const publicBase = URL.parse(site.publicBaseUrl);
requireCondition(publicBase?.protocol === 'https:' && publicBase.pathname.endsWith('/') &&
  !publicBase.search && !publicBase.hash && !publicBase.username && !publicBase.password,
  'site.json: publicBaseUrl must be an HTTPS URL ending in a slash');
const correctionsFormId = site.correctionsFormId ?? null;
requireCondition(correctionsFormId === null ||
  (typeof correctionsFormId === 'string' && /^[a-z0-9]+$/i.test(correctionsFormId)),
  'site.json: correctionsFormId must be a published Tally form ID or null');
const newTopicLimit = site.newTopicLimit ?? 10;
requireCondition(Number.isSafeInteger(newTopicLimit) && newTopicLimit > 0,
  'site.json: newTopicLimit must be a positive integer');

function contentBlocks(blocks) {
  return blocks.flatMap(block => block.details ? [block, ...contentBlocks(block.details.blocks)] : [block]);
}

function permalink(id, label) {
  return `<a class="permalink" href="#${escape(id)}" aria-label="Link to ${escape(label)}" title="Link to this passage">#</a>`;
}

function shareMetadata(share) {
  const { type = 'article', title, description, url, image, twitterImage = image } = share;
  return `<link rel="canonical" href="${escape(url)}">
  <meta property="og:type" content="${escape(type)}">
  <meta property="og:site_name" content="${escape(site.name)}">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(description)}">
  <meta property="og:url" content="${escape(url)}">
  <meta name="twitter:title" content="${escape(title)}">
  <meta name="twitter:description" content="${escape(description)}">
  <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">${image ? `
  <meta property="og:image" content="${escape(image.url)}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="${imageWidth}">
  <meta property="og:image:height" content="${imageHeight}">
  <meta property="og:image:alt" content="${escape(image.alt)}">
  <meta name="twitter:image" content="${escape(twitterImage.url)}">
  <meta name="twitter:image:alt" content="${escape(twitterImage.alt)}">` : ''}`;
}

function correctionsPath(prefix, guideId) {
  return guideId
    ? `${prefix}corrections/?guide=${encodeURIComponent(guideId)}`
    : `${prefix}corrections/?enquiry=correction`;
}

function page({ title, description, prefix, body, guideId, share, isNewTopics = false, systemMap = false, explorer = false }) {
  const fullTitle = title ? `${title} | ${site.name}` : site.name;
  const contactPath = `${prefix}corrections/`;
  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escape(description)}">
  ${site.indexable ? '' : '<meta name="robots" content="noindex, nofollow">'}
  ${share ? shareMetadata(share) : ''}
  <title>${escape(fullTitle)}</title>
  <link rel="stylesheet" href="${prefix}assets/site.css?v=11">${systemMap ? `\n  <link rel="stylesheet" href="${prefix}assets/system-map.css?v=1">` : ''}${explorer ? `\n  <link rel="stylesheet" href="${prefix}assets/explorers.css?v=1">` : ''}
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="masthead">
    <div class="wrap masthead-inner">
      <a class="brand" href="${prefix}">${wordmark}</a>
      <nav aria-label="Main navigation">
        <a href="${prefix}#topics">All topics</a>
        <a href="${prefix}new/"${isNewTopics ? ' aria-current="page"' : ''}>New topics</a>
      </nav>
    </div>
  </header>
  <main id="main">${body}</main>
  <footer class="footer">
    <div class="wrap footer-inner">
      <a class="brand" href="${prefix}">${wordmark}</a>
      <p>Independent explainers on how the state works in practice.</p>
      ${correctionsFormId ? `<div class="footer-corrections">
        <a href="${correctionsPath(prefix, guideId)}">Send a correction or update</a> <span aria-hidden="true">·</span>
        <a href="${contactPath}?enquiry=suggestion">Suggest a topic</a> <span aria-hidden="true">·</span>
        <a href="${contactPath}">Contact</a> <span aria-hidden="true">·</span>
        <a href="${prefix}privacy/">Privacy</a>
      </div>` : ''}
    </div>
  </footer>
</body>
</html>
`;
}

function renderTopicCard(topic, prefix, publishedDate) {
  const published = publishedDate ? ` <span aria-hidden="true">·</span> ${dateLabel(publishedDate)}` : '';
  return `<a class="topic-card" href="${prefix}topics/${topic.id}/">
      <span class="meta">${escape(topic.category)} <span aria-hidden="true">·</span> ${escape(topic.scope)}${published}</span>
      <span class="card-title">${escape(topic.title)}</span>
      <span class="card-summary">${escape(topic.listingSummary ?? topic.summary)}</span>
      <span class="card-arrow" aria-hidden="true">↗</span>
    </a>`;
}

function renderIndex(topics, share) {
  const cards = topics.map(topic => {
    const primary = [topic.title, ...(topic.searchTerms ?? [])].join(' ');
    const searchable = [primary, topic.listingSummary, topic.summary, topic.category, topic.scope].join(' ');
    return `<li data-topic-search="${escape(searchable)}" data-topic-search-primary="${escape(primary)}">
      ${renderTopicCard(topic, '')}
    </li>`;
  }).join('');
  return page({
    description: site.description,
    prefix: './',
    share,
    body: `<div class="home-hero">
      <div class="wrap home-hero-inner">
        <h1>How the UK state works in practice</h1>
        <div>
          <p class="home-description">From care to courts, housing to hospitals, potholes to regulation.</p>
          ${shareControl(share, 'site')}
        </div>
      </div>
    </div>
    <section class="wrap topics" id="topics">
      <h2>Explore topics</h2>
      <div class="topic-search" hidden>
        <label for="topic-query">Search topics</label>
        <input id="topic-query" type="search" aria-controls="topic-results" placeholder="For example, potholes or Delay Repay">
        <p class="search-status" role="status"></p>
      </div>
      <ul class="topic-list" id="topic-results">${cards}</ul>
    </section>
    <script src="./assets/topic-search.js?v=2" defer></script>
    <script type="module" src="./assets/share.js?v=2"></script>`,
  });
}

function renderNewTopics(topics) {
  const cards = topics.toSorted((a, b) => b.publishedAt - a.publishedAt || a.id.localeCompare(b.id))
    .slice(0, newTopicLimit)
    .map(topic => `<li>${renderTopicCard(topic, '../', topic.published.slice(0, 10))}</li>`)
    .join('');
  return page({
    title: 'New topics',
    description: `The latest topics published by ${site.name}.`,
    prefix: '../',
    isNewTopics: true,
    body: `<header class="article-hero article-hero--compact">
      <div class="wrap">
        <h1>New topics</h1>
      </div>
    </header>
    <div class="wrap topics">
      <ol class="topic-list">${cards}</ol>
    </div>`,
  });
}

function renderCorrections(formId, topics) {
  const embed = new URL(`https://tally.so/embed/${formId}`);
  embed.search = new URLSearchParams({
    alignLeft: '1',
    hideTitle: '1',
    transparentBackground: '1',
    dynamicHeight: '1',
  });
  const guideTitles = Object.fromEntries(topics.map(({ id, title }) => [id, title]));
  const prompt = 'Send a correction, suggest a topic or share a source that could help update a guide.';

  return page({
    title: 'Contact',
    description: prompt,
    prefix: '../',
    body: `<header class="article-hero article-hero--compact">
      <div class="wrap">
        <h1>Contact</h1>
      </div>
    </header>
    <div class="wrap corrections-form" data-guide-titles="${escape(JSON.stringify(guideTitles))}">
      <div class="contact-intro">
        <img src="../${publisherPortrait}" width="372" height="372" alt="Craig Balding">
        <div>
          <p>I’m Craig Balding. I started Proper State to fill the gap between a news story and a three-hour select committee hearing. The guides aim to join the dots between what the state says it does, what happens in practice and how it’s held to account. I hope they help us all get a bit savvier about what to expect, what to question and where to look for answers.</p>
          <p>I publish the site in a personal capacity. The guides take a non-partisan approach and link to sources so you can check the facts for yourself.</p>
          <p>I’ve been putting AI to work since the early days, and it’s improved enough to make a project this size possible for me. Keeping each topic’s <strong>What we’re tracking</strong> section up to date with new figures, reports and decisions would be a full-time job on its own, before writing a single guide. I use AI to find sources, write and check the guides, and I review a sample myself.</p>
        </div>
      </div>
      <section class="contact-report" id="report-an-error">
        <h2>Found something wrong?</h2>
        <p>Send me the page link and tell me what’s wrong. If you have a source, send that too. I’ll correct factual errors I can verify.</p>
        <p>If you’re the first to flag an error I can verify that changes what a reader would take away from the guide, I’ll buy you a coffee. You know those <strong>Buy me a coffee</strong> buttons? This one works the other way round.</p>
        <p>On the form below, use <strong>Correction</strong> for an error or source update. To suggest a topic, use <strong>Question</strong> and enter the proposed topic in <strong>Page or topic</strong>. You can change any prefilled answers.</p>
        <p>This form uses Tally to email me your message. Please leave out sensitive personal information. Read the <a href="../privacy/">Proper State privacy notice</a> and <a href="https://tally.so/help/privacy-policy">Tally’s privacy policy</a>.</p>
        <p><a id="tally-form-link" href="https://tally.so/r/${escape(formId)}">Open the form on Tally</a></p>
        <iframe id="tally-form" title="Contact form" src="${escape(embed.href)}" height="720" loading="lazy" referrerpolicy="no-referrer"></iframe>
      </section>
    </div>
    <script src="../assets/contact-prefill.js?v=2" defer></script>
    <script src="https://tally.so/widgets/embed.js" defer></script>`,
  });
}

function renderPrivacyNotice() {
  return page({
    title: 'Privacy notice',
    description: 'How Proper State handles personal data when you visit the site, send a message or appear in a guide.',
    prefix: '../',
    body: `<header class="article-hero article-hero--compact">
      <div class="wrap">
        <h1>Privacy notice</h1>
        <p class="review-date">Last updated <time datetime="2026-11-29">29 November 2026</time></p>
      </div>
    </header>
    <div class="wrap privacy-notice">
      <section class="article-section">
        <h2>Who I am</h2>
        <p>I’m Craig Balding. I publish Proper State in a personal capacity from Budapest, Hungary, and I’m responsible for how I handle personal data. To contact me about privacy, use the <a href="../corrections/">Contact form</a> and choose <strong>Question</strong>.</p>
      </section>
      <section class="article-section">
        <h2>Visiting the site</h2>
        <p>GitHub Pages hosts Proper State. GitHub records visitors’ IP addresses for security. When the embedded form on the Contact page loads, Tally and its service providers may receive technical information, such as your IP address and browser details, to display the form and monitor errors. My legitimate interest is in keeping the site and form available and working. <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub privacy statement</a> · <a href="https://tally.so/help/privacy-policy">Tally privacy policy</a></p>
      </section>
      <section class="article-section">
        <h2>Sending a message</h2>
        <p>If you submit the form, I receive your enquiry type, page or topic, message and any name and email address you provide. Name and email are optional. Leave an email address if you’d like a reply.</p>
        <p>To limit spam and duplicate submissions, I’ve set Tally to allow one submission per IP address. Tally says it stores a hashed value derived from the IP address for this check. People on the same network may share an IP address. <a href="https://tally.so/help/prevent-duplicate-submissions">How Tally checks for duplicates</a></p>
        <p>I use messages to answer questions, check corrections, consider suggestions and arrange the coffee offer when it applies. My legal basis is my legitimate interest in hearing from readers and keeping the guides accurate.</p>
        <p>Tally stores submissions on my behalf in Europe and sends a full copy through SendGrid to my Gmail inbox, which is provided by Google. Tally uses Sentry for error monitoring. SendGrid and Sentry are based in the United States. <a href="https://tally.so/help/gdpr">Tally’s list of providers</a> · <a href="https://policies.google.com/privacy">Google privacy policy</a></p>
        <p>Some providers process data outside the European Economic Area. Tally’s agreement describes the use of standard contractual clauses where applicable. Google and GitHub describe their participation in the EU–US Data Privacy Framework and how they protect international transfers. You can contact me for further details or a copy of the relevant safeguards. <a href="https://tally.so/help/data-processing-agreement">Tally’s data-processing agreement</a> · <a href="https://policies.google.com/privacy/frameworks">Google’s transfer safeguards</a> · <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub’s transfer safeguards</a></p>
      </section>
      <section class="article-section">
        <h2>How long I keep messages</h2>
        <p>I keep routine messages for six months after I finish dealing with them. Then I delete the original submission in Tally and the email and any replies in Gmail. Deleted items may remain in Tally’s Trash for up to 90 days and in Gmail’s Trash for up to 30 days. <a href="https://tally.so/help/how-to-delete-and-recover-form-data">Tally deletion</a> · <a href="https://support.google.com/mail/answer/7401">Gmail deletion</a></p>
        <p>I keep messages longer when I need them for an open complaint or a legal claim. I keep the facts and sources needed to explain a published correction while they remain relevant to the guide.</p>
      </section>
      <section class="article-section">
        <h2>Personal information in guides</h2>
        <p>I sometimes name people in public or official roles and describe what they said or did in those roles. I use public sources such as parliamentary transcripts and official reports. My legitimate interest is in explaining how public services work and how decisions are scrutinised. This information is visible to readers and stays in a guide while it remains relevant.</p>
      </section>
      <section class="article-section">
        <h2>Your rights</h2>
        <p>You can ask for access to your personal data, correction, deletion or restriction of its use. Where applicable, you can ask for a portable copy.</p>
        <p><strong>You have the right to object to the use of your personal data based on legitimate interests on grounds relating to your particular situation.</strong></p>
        <p>You can contact me through the <a href="../corrections/">Contact form</a> or complain to a data protection authority. Hungary’s authority is the National Authority for Data Protection and Freedom of Information (NAIH). <a href="https://www.naih.hu/about-the-authority/how-to-make-a-complaint">How to complain to NAIH</a></p>
      </section>
    </div>`,
  });
}

async function loadTopic(filename) {
  const topic = await readJson(content, `topics/${filename}`);
  for (const [kind, value] of [['topic ID', topic.id], ['template', topic.template]]) {
    requireCondition(typeof value === 'string' && slug.test(value), `${filename}: invalid ${kind}`);
  }
  requireCondition(basename(filename, '.json') === topic.id, `${filename}: filename must match topic ID`);
  requireCondition(topic.listingSummary === undefined ||
    (typeof topic.listingSummary === 'string' && topic.listingSummary.trim()),
    `${filename}: listingSummary must be non-empty text when supplied`);
  const publishedAt = typeof topic.published === 'string' ? Date.parse(topic.published) : NaN;
  requireCondition(
    Number.isFinite(publishedAt) && /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}Z)?$/.test(topic.published) &&
      new Date(publishedAt).toISOString().startsWith(topic.published.replace(/Z$/, '')),
    `${filename}: published must be an ISO date or a UTC timestamp`,
  );
  const template = await readJson(content, `templates/${topic.template}.json`);
  for (const field of ['searchTerms', 'related']) {
    requireCondition(topic[field] === undefined || (Array.isArray(topic[field]) &&
      topic[field].every(value => typeof value === 'string' && value.trim()) &&
      new Set(topic[field]).size === topic[field].length), `${filename}: invalid ${field}`);
  }
  const sectionIds = template.sections.map(section => section.id);
  requireCondition(new Set(sectionIds).size === sectionIds.length, `${filename}: duplicate template section`);
  const sectionOrder = template.sections.filter(({ id, optional }) => !optional || Object.hasOwn(topic.sections, id));
  requireCondition(
    Object.keys(topic.sections).length === sectionOrder.length &&
      sectionOrder.every(({ id, allowEmpty }) => Array.isArray(topic.sections[id]) && (allowEmpty || topic.sections[id].length)),
    `${filename}: sections must match the template and required sections must have content`,
  );
  for (const { id, requiredBlock } of sectionOrder) {
    if (requiredBlock) {
      requireCondition(
        contentBlocks(topic.sections[id]).some(block => Object.hasOwn(block, requiredBlock)) ||
          (id === 'how-it-works' && requiredBlock === 'visual' && typeof topic.systemMap === 'string'),
        `${filename}: ${id} requires a ${requiredBlock} block`,
      );
    }
  }
  for (const { id } of template.mobileLinks ?? []) {
    requireCondition(sectionOrder.some(section => section.id === id), `${filename}: unknown mobile link ${id}`);
  }
  return {
    ...topic,
    publishedAt,
    sectionOrder,
    mobileLinks: template.mobileLinks ?? [],
    requiredMetricFields: template.requiredMetricFields ?? [],
    requireConsequences: template.requireConsequences ?? false,
    requireImprovement: template.requireImprovement ?? true,
    inlineIssueEvidence: template.inlineIssueEvidence ?? false,
  };
}

async function renderTopic(topic, topicsById, share) {
  const explorer = topic.explorer ? renderExplorer(topic.explorer, topic.id) : '';
  requireCondition(topic.systemMap === undefined || (typeof topic.systemMap === 'string' &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(topic.systemMap)), `${topic.id}: invalid system map filename`);
  const systemMap = topic.systemMap ? await readJson(content, `system-maps/${topic.systemMap}`) : null;
  requireCondition(topic.systemMap === undefined ||
    (systemMap !== null && typeof systemMap === 'object' && !Array.isArray(systemMap)),
    `${topic.id}: systemMap must contain a map object`);
  requireCondition(!systemMap || topic.sectionOrder.some(({ id }) => id === 'how-it-works'),
    `${topic.id}: a system map needs a published how-it-works section`);
  const allBlocks = contentBlocks(Object.values(topic.sections).flat());
  const listed = kind => allBlocks.flatMap(block => block[kind] ?? []);
  const visualIds = listed('visual');
  const issueIds = listed('issues');
  const inlineIssues = topic.inlineIssueEvidence ? issueIds :
    allBlocks.filter(block => block.issues && block.inlineEvidence).flatMap(block => block.issues);
  const chartIds = [...listed('chart'), ...inlineIssues.flatMap(id => topic.issues?.[id]?.charts ?? [])];
  const metricIds = [...listed('metrics'), ...inlineIssues.flatMap(id => topic.issues?.[id]?.metrics ?? [])];
  const improvementIds = listed('improvements');
  const scrutinyIds = listed('scrutiny');
  for (const ids of [visualIds, chartIds, metricIds, issueIds, improvementIds, scrutinyIds]) {
    requireCondition(
      ids.every(id => typeof id === 'string' && slug.test(id)) && new Set(ids).size === ids.length,
      `${topic.id}: invalid or duplicate reference in the topic sections`,
    );
  }
  requireCondition(
    improvementIds.every(id => issueIds.includes(id)),
    `${topic.id}: each published improvement needs a published issue`,
  );
  requireCondition(
    !topic.requireImprovement || issueIds.length === improvementIds.length,
    `${topic.id}: each issue needs a published improvement`,
  );

  const sourceIds = Object.keys(topic.sources);
  const citations = ids => {
    requireCondition(Array.isArray(ids) && ids.length, `${topic.id}: missing citation`);
    return `<sup class="citations">${ids.map(id => {
      requireCondition(sourceIds.includes(id), `${topic.id}: unknown source ${id}`);
      const index = sourceIds.indexOf(id) + 1;
      return `<a href="#source-${index}" aria-label="Source ${index}">[${index}]</a>`;
    }).join(' ')}</sup>`;
  };

  const getActor = id => {
    requireCondition(Object.hasOwn(actors, id) && Object.hasOwn(topic.actors, id), `${topic.id}: unknown actor ${id}`);
    return topic.actors[id];
  };

  const stepAnchor = (visual, step) => `step-${visual}--${step}`;

  const blockIds = allBlocks.flatMap(block => block.id === undefined ? [] : [block.id]);
  const anchors = [...blockIds, ...topic.sectionOrder.map(section => section.id)];
  requireCondition(anchors.every(id => typeof id === 'string' && slug.test(id)) && new Set(anchors).size === anchors.length,
    `${topic.id}: invalid or duplicate block or section anchor`);

  const termLinks = topic.termLinks ?? {};
  requireCondition(typeof termLinks === 'object' && !Array.isArray(termLinks), `${topic.id}: invalid term links`);
  const terms = Object.keys(termLinks);
  requireCondition(terms.every(term => term.trim() === term && term.length && anchors.includes(termLinks[term])) &&
    new Set(terms.map(term => term.toLowerCase())).size === terms.length,
    `${topic.id}: term links need unique terms and published block or section targets`);
  const termTargets = new Map(terms.map(term => [term.toLowerCase(), termLinks[term]]));
  const termPattern = terms.length ? new RegExp(`\\b(${terms.sort((a, b) => b.length - a.length)
    .map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'gi') : null;

  function linkedText(value) {
    const text = String(value);
    if (!termPattern) return escape(text);
    let html = '';
    let cursor = 0;
    for (const match of text.matchAll(termPattern)) {
      html += escape(text.slice(cursor, match.index)) +
        `<a href="#${escape(termTargets.get(match[0].toLowerCase()))}">${escape(match[0])}</a>`;
      cursor = match.index + match[0].length;
    }
    return html + escape(text.slice(cursor));
  }

  function disclosure(title, body) {
    return `<details class="article-details"><summary>${escape(title)}</summary>${body}</details>`;
  }

  function processLink(reference, label) {
    const visual = reference?.visual;
    const step = visualIds.includes(visual)
      ? topic.visuals[visual]?.steps.find(step => step.id && step.id === reference.id)
      : undefined;
    requireCondition(step, `${topic.id}: ${label} needs a published process step`);
    return `<a href="#${stepAnchor(visual, step.id)}">${escape(step.label)}</a>`;
  }

  function explanationLink(record, label, ownAnchor) {
    requireCondition(Boolean(record.step) !== Boolean(record.explanation),
      `${topic.id}: ${label} needs either a process step or an explanation`);
    if (record.step) return processLink(record.step, label);
    const { target, label: linkLabel } = record.explanation;
    requireCondition(typeof target === 'string' && slug.test(target) &&
      typeof linkLabel === 'string' && linkLabel.trim(),
      `${topic.id}: ${label} needs an explanation target and label`);
    requireCondition(target !== ownAnchor,
      `${topic.id}: ${label} explanation must not link to itself`);
    return `<a href="#${escape(target)}">${escape(linkLabel)}</a>`;
  }

  function evidenceLinks({ charts = [], metrics = [] }) {
    requireCondition(Array.isArray(charts) && Array.isArray(metrics), `${topic.id}: invalid evidence references`);
    const links = [
      ...charts.map(id => {
        requireCondition(chartIds.includes(id) && Object.hasOwn(topic.charts ?? {}, id),
          `${topic.id}: evidence links to an unpublished chart ${id}`);
        return `<li><a href="#chart-${id}">${escape(topic.charts[id].title)}</a></li>`;
      }),
      ...metrics.map(id => {
        requireCondition(metricIds.includes(id) && Object.hasOwn(topic.metrics ?? {}, id),
          `${topic.id}: evidence links to an unpublished metric ${id}`);
        return `<li><a href="#metric-${id}">${escape(topic.metrics[id].label)}</a></li>`;
      }),
    ];
    return links.length ? `<ul class="evidence-links" aria-label="Related figures">${links.join('')}</ul>` : '';
  }

  function renderFlow(id) {
    requireCondition(Object.hasOwn(topic.visuals, id), `${topic.id}: unknown visual ${id}`);
    const visual = topic.visuals[id];
    const stepIds = visual.steps.flatMap(step => step.id === undefined ? [] : [step.id]);
    requireCondition(
      stepIds.every(id => typeof id === 'string' && slug.test(id)) && new Set(stepIds).size === stepIds.length,
      `${topic.id}: invalid or duplicate step ID in ${id}`,
    );
    const steps = visual.steps.map((step, index) => {
      const labels = (step.actors ?? []).map(id => {
        getActor(id);
        return escape(actors[id]);
      });
      const anchor = step.id ? ` id="${stepAnchor(id, step.id)}"` : '';
      const note = step.note ? `<div class="flow-note"><strong>${escape(step.note.heading)}</strong>
        <p>${escape(step.note.text)} ${citations(step.note.citations)}</p></div>` : '';
      return `<li${anchor}><span class="flow-number" aria-hidden="true">${index + 1}</span><strong>${escape(step.label)}</strong>${labels.length ? `<span class="step-actors">${labels.join(' · ')}</span>` : ''}
        <p>${linkedText(step.text)} ${citations(step.citations)}</p>${note}${evidenceLinks(step)}</li>`;
    });
    return `<figure class="figure process"><figcaption>${escape(visual.title)}</figcaption>
      <ol class="flow">${steps.join('')}</ol></figure>`;
  }

  async function renderChart(id) {
    requireCondition(Object.hasOwn(topic.charts, id), `${topic.id}: unknown chart ${id}`);
    const chart = topic.charts[id];
    requireCondition(/^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(chart.data), `${topic.id}: invalid chart filename`);
    const data = await readJson(content, `data/${chart.data}`);
    let body;
    switch (chart.type ?? 'bars') {
      case 'bars':
      case 'rates':
        body = renderBars(chart, data);
        break;
      case 'status':
        body = renderStatus(chart, data);
        break;
      case 'debt-bridge':
        body = renderDebtBridge(chart, data);
        break;
      case 'trend':
        body = renderTrend(chart, data, citations);
        break;
      default:
        throw new Error(`${topic.id}: unknown chart type ${chart.type}`);
    }
    return `<figure class="figure chart${chart.type === 'rates' ? ' rate-chart' : ''}" id="chart-${id}">
      <figcaption>${escape(chart.title)} ${citations(chart.citations)} ${permalink(`chart-${id}`, chart.title)}</figcaption>
      ${chart.description ? `<p class="chart-description">${escape(chart.description)}</p>` : ''}
      ${body}
      ${chart.note ? `<p class="chart-note">${escape(chart.note)}</p>` : ''}
    </figure>`;
  }

  function renderMetrics(ids) {
    requireCondition(Array.isArray(ids) && ids.length, `${topic.id}: metrics block is empty`);
    const cards = ids.map(id => {
      requireCondition(Object.hasOwn(topic.metrics ?? {}, id), `${topic.id}: unknown metric ${id}`);
      const metric = topic.metrics[id];
      const { percentage, count, denominator } = metric;
      const reportedPercentage = percentage !== undefined;
      requireCondition(
        reportedPercentage
          ? Number.isFinite(percentage) && percentage >= 0 && percentage <= 100 && count === undefined && denominator === undefined
          : Number.isSafeInteger(count) && Number.isSafeInteger(denominator) && count >= 0 && denominator > 0 && count <= denominator,
        `${topic.id}: invalid value or denominator for metric ${id}`,
      );
      for (const field of ['label', 'basis', 'type', ...topic.requiredMetricFields]) {
        requireCondition(typeof metric[field] === 'string' && metric[field].trim(), `${topic.id}: metric ${id} needs ${field}`);
      }
      const value = reportedPercentage ? `${number.format(percentage)}%` : `${number.format(count)} of ${number.format(denominator)}`;
      return `<div class="metric" id="metric-${id}">
        <dt>${escape(metric.label)} ${permalink(`metric-${id}`, metric.label)}</dt>
        <dd><strong class="metric-value">${value}</strong>
          <p class="metric-source">${escape(metric.type)}${metric.asOf ? ` · ${dateLabel(metric.asOf)}` : ''}${metric.period ? ` · ${escape(metric.period)}` : ''} ${citations(metric.citations)}</p>
          ${metric.population ? `<p class="metric-population">${escape(metric.population)}.</p>` : ''}
          <p>${escape(metric.basis)}</p>
        </dd>
      </div>`;
    });
    return `<dl class="metric-grid">${cards.join('')}</dl>`;
  }

  async function renderIssues(ids) {
    requireCondition(Array.isArray(ids) && ids.length, `${topic.id}: issues block is empty`);
    const findings = await Promise.all(ids.map(async id => {
      requireCondition(Object.hasOwn(topic.issues ?? {}, id), `${topic.id}: unknown issue ${id}`);
      const issue = topic.issues[id];
      const step = explanationLink(issue, `issue ${id}`, `finding-${id}`);
      const links = evidenceLinks(issue);
      const hasResponse = improvementIds.includes(id);
      requireCondition(
        links || issue.evidenceGap?.trim() || (hasResponse && issue.improvement?.evidenceGap?.trim()),
        `${topic.id}: issue ${id} needs a figure or an explicit evidence gap`,
      );
      const inline = inlineIssues.includes(id);
      const fix = hasResponse
        ? `<p class="finding-next"><a href="#improvement-${id}">${inline ? 'See the response and timeline' : 'Response and progress measures'}</a></p>`
        : '';
      requireCondition(issue.title?.trim() && issue.text?.trim(), `${topic.id}: issue ${id} needs a title and finding`);
      const consequences = issue.consequences ?? [];
      requireCondition(Array.isArray(consequences) && (!topic.requireConsequences || consequences.length),
        `${topic.id}: issue ${id} needs a consequence`);
      const effects = consequences.map(consequence => {
        requireCondition(typeof consequence.text === 'string' && consequence.text.trim(),
          `${topic.id}: issue ${id} has an empty consequence`);
        return `<p>${escape(consequence.text)} ${citations(consequence.citations)}</p>`;
      });
      const metrics = inline && issue.metrics?.length ? renderMetrics(issue.metrics) : '';
      const charts = inline && issue.charts?.length ? (await Promise.all(issue.charts.map(renderChart))).join('') : '';
      const chartEvidence = charts && issue.chartDisclosure ? disclosure(issue.chartDisclosure, charts) : charts;
      const measure = issue.measure ?? issue.improvement?.measure;
      requireCondition(!inline || (typeof measure === 'string' && measure.trim()), `${topic.id}: issue ${id} needs a measure of progress`);
      const progress = inline ? `<p class="finding-measure"><strong>What would show progress.</strong> ${escape(measure)}</p>` : '';
      return `<div class="finding"${inline ? ` id="finding-${id}"` : ''}>
        <h3>${escape(issue.title)}${inline ? ` ${permalink(`finding-${id}`, issue.title)}` : ''}</h3>
        <p class="finding-step">${step}</p>
        <p>${escape(issue.text)} ${citations(issue.citations)}</p>
        ${metrics}
        ${effects.length ? `<div class="consequences"><h4>Why it matters</h4>${effects.join('')}</div>` : ''}
        ${issue.evidenceGap ? `<p class="evidence-gap">${escape(issue.evidenceGap)}</p>` : ''}${progress}
        ${inline ? chartEvidence : links}
        ${fix}
      </div>`;
    }));
    return findings.join('');
  }

  function renderImprovements(ids) {
    requireCondition(Array.isArray(ids) && ids.length, `${topic.id}: improvements block is empty`);
    return ids.map(id => {
      const issue = topic.issues?.[id];
      const improvement = issue?.improvement;
      for (const field of ['title', 'status']) {
        requireCondition(typeof improvement?.[field] === 'string' && improvement[field].trim(), `${topic.id}: improvement ${id} needs ${field}`);
      }
      const measure = issue.measure ?? improvement.measure;
      requireCondition(typeof measure === 'string' && measure.trim(), `${topic.id}: improvement ${id} needs a measure of progress`);
      getActor(improvement.owner);
      return `<div class="finding" id="improvement-${id}">
        <h3>${escape(improvement.title)} ${permalink(`improvement-${id}`, improvement.title)}</h3>
        <p><strong>${escape(actors[improvement.owner])}.</strong> ${escape(improvement.status)} ${citations(improvement.citations)}</p>
        ${inlineIssues.includes(id)
          ? `<p class="finding-next"><a href="#finding-${id}">How we’ll assess progress</a></p>`
          : `<p><strong>Progress measures.</strong> ${escape(measure)}</p>`}
        ${improvement.evidenceGap ? `<p class="evidence-gap">${escape(improvement.evidenceGap)}</p>` : ''}
      </div>`;
    }).join('');
  }

  function renderScrutiny(ids, collapseExchanges) {
    requireCondition(Array.isArray(ids) && ids.length, `${topic.id}: scrutiny block is empty`);
    const statusLabels = {
      requested: 'Requested by the committee',
      ordered: 'Ordered',
      promised: 'Promised by officials',
      overdue: 'Overdue',
      partial: 'Partly provided',
      provided: 'Provided',
    };
    const followUps = [];
    const exchanges = ids.map(id => {
      requireCondition(Object.hasOwn(topic.scrutiny ?? {}, id), `${topic.id}: unknown scrutiny exchange ${id}`);
      const exchange = topic.scrutiny[id];
      for (const field of ['question', 'answer', 'watch']) {
        requireCondition(typeof exchange[field] === 'string' && exchange[field].trim(),
          `${topic.id}: scrutiny exchange ${id} needs ${field}`);
      }
      const step = explanationLink(exchange, `scrutiny exchange ${id}`, `scrutiny-${id}`);
      const recordId = exchange.recording ?? exchange.record;
      const record = topic.sources[recordId];
      requireCondition(Object.hasOwn(topic.sources, recordId) && (!exchange.recording || record.reference?.trim()),
        `${topic.id}: scrutiny exchange ${id} needs a written record or a recording with a timestamp`);
      const recordLabel = exchange.recording ? `Watch from ${record.reference}` : 'Read the official record';
      const followUp = exchange.followUp;
      if (followUp) {
        requireCondition(followUp.title?.trim() && Array.isArray(followUp.history) && followUp.history.length,
          `${topic.id}: scrutiny follow-up ${id} needs a title and dated history`);
        const history = followUp.history.map((event, index) => {
          requireCondition(Object.hasOwn(statusLabels, event.status) && event.text?.trim(),
            `${topic.id}: invalid follow-up entry for ${id}`);
          requireCondition((index === 0 || followUp.history[index - 1].date <= event.date) && event.date <= topic.reviewed,
            `${topic.id}: follow-up dates for ${id} must be ordered and within the review date`);
          const status = event.status === 'requested' && !exchange.recording ? 'Requested' : statusLabels[event.status];
          return `<li>${dateLabel(event.date)} · <strong>${status}</strong>. ${escape(event.text)} ${citations(event.citations)}</li>`;
        });
        followUps.push(`<li id="follow-up-${id}"><h4>${escape(followUp.title)} ${permalink(`follow-up-${id}`, followUp.title)}</h4>
          <ol class="follow-up-history">${history.join('')}</ol>
          <p class="finding-next"><a href="#scrutiny-${id}">Read the exchange</a></p></li>`);
      }
      return `<div class="finding" id="scrutiny-${id}">
        <h3>${escape(exchange.question)} ${permalink(`scrutiny-${id}`, exchange.question)}</h3>
        <p class="finding-step">${step} <span aria-hidden="true">·</span> <a href="${escape(record.url)}">${escape(recordLabel)}</a></p>
        <p>${escape(exchange.answer)} ${citations(exchange.citations)}</p>
        <p><strong>Our follow-up.</strong> ${escape(exchange.watch)}</p>
        ${evidenceLinks(exchange)}
        ${followUp ? `<p class="finding-next"><a href="#follow-up-${id}">View the follow-up record</a></p>` : ''}
      </div>`;
    });
    const tracker = followUps.length ? `<div class="figure follow-ups" id="scrutiny-follow-up">
      <h3>Follow-up record</h3><ul>${followUps.join('')}</ul></div>` : '';
    const summary = typeof collapseExchanges === 'string' ? collapseExchanges : 'Questions and answers from the hearing';
    return tracker + (collapseExchanges ? disclosure(summary, exchanges.join('')) : exchanges.join(''));
  }

  async function renderBlock(block) {
    const blockKinds = ['text', 'visual', 'actors', 'chart', 'metrics', 'issues', 'improvements', 'scrutiny', 'takeaways', 'details']
      .filter(kind => Object.hasOwn(block, kind));
    requireCondition(blockKinds.length === 1, `${topic.id}: each block needs one content type`);
    const anchor = block.id ? ` id="${escape(block.id)}"` : '';
    switch (blockKinds[0]) {
      case 'text':
        return `${block.heading ? `<h3${anchor}>${escape(block.heading)}${block.id ? ` ${permalink(block.id, block.heading)}` : ''}</h3>` : ''}<p${block.heading ? '' : anchor}>${linkedText(block.text)} ${citations(block.citations)}</p>`;
      case 'visual':
        return renderFlow(block.visual);
      case 'chart':
        return renderChart(block.chart);
      case 'metrics':
        return renderMetrics(block.metrics);
      case 'issues':
        return renderIssues(block.issues);
      case 'improvements':
        return renderImprovements(block.improvements);
      case 'scrutiny':
        return renderScrutiny(block.scrutiny, block.collapseExchanges);
      case 'takeaways':
        requireCondition(Array.isArray(block.takeaways) && block.takeaways.length === 3, `${topic.id}: provide three takeaways`);
        return `<ul class="takeaways"${anchor}>${block.takeaways.map(item => {
          requireCondition(item.label?.trim() && item.text?.trim(), `${topic.id}: each takeaway needs a label and text`);
          return `<li><strong>${escape(item.label)}.</strong> ${linkedText(item.text)} ${citations(item.citations)}</li>`;
        }).join('')}</ul>`;
      case 'details': {
        const { title, blocks } = block.details;
        requireCondition(title?.trim() && blocks.length, `${topic.id}: details need a title and content`);
        const body = await Promise.all(blocks.map(renderBlock));
        return disclosure(title, `<div${anchor}>${body.join('')}</div>`);
      }
      case 'actors':
        return `<dl class="actors">${block.actors.map(id => {
          const actor = getActor(id);
          return `<div><dt>${escape(actors[id])}</dt><dd>${escape(actor.role)} ${citations(actor.citations)}</dd></div>`;
        }).join('')}</dl>`;
    }
  }

  const sources = Object.values(topic.sources).map((source, index) => {
    requireCondition(new URL(source.url).protocol === 'https:', `${topic.id}: source URLs must use HTTPS`);
    return `<li id="source-${index + 1}">
      <a href="${escape(source.url)}">${escape(source.title)}</a>
      <div class="source-detail">${escape(source.publisher)}${source.date ? ` · ${dateLabel(source.date)}` : ''}${source.reference ? ` · ${escape(source.reference)}` : ''}</div>
    </li>`;
  });
  const sourceList = `<ol>${sources.join('')}</ol>`;
  const includesSources = topic.sectionOrder.some(section => section.id === 'sources');
  const hasTakeaways = topic.sectionOrder.some(section => section.id === 'at-a-glance');
  const shareLinks = shareControl(share);
  const sections = await Promise.all(topic.sectionOrder.map(async ({ id, title }) => {
    const blocks = await Promise.all(topic.sections[id].map(renderBlock));
    const machinery = id === 'how-it-works' && systemMap
      ? renderSystemMap(systemMap, { topicId: topic.id, citations }) : '';
    const references = id === 'sources' ? `<div class="sources"><h3>References</h3>${sourceList}</div>` : '';
    const sharing = id === 'at-a-glance' ? shareLinks : '';
    return `<section class="article-section" id="${escape(id)}"><h2>${escape(title)} ${permalink(id, title)}</h2>${machinery}${blocks.join('')}${references}${sharing}</section>`;
  }));
  const navigationLinks = entries => entries.map(({ id, title }) =>
    `<li><a href="#${escape(id)}">${escape(title)}</a></li>`).join('');
  const navigationEntries = [...topic.sectionOrder];
  if (explorer) {
    const howIndex = topic.sectionOrder.findIndex(({ id }) => id === 'how-it-works');
    const insertAt = howIndex >= 0 ? howIndex : 0;
    sections.splice(insertAt, 0, `<section class="article-section" id="explore"><h2>Explore the numbers ${permalink('explore', 'Explore the numbers')}</h2>${explorer}</section>`);
    navigationEntries.splice(insertAt, 0, { id: 'explore', title: 'Try the model' });
  }
  const links = navigationLinks(navigationEntries);
  const mobileLinks = topic.mobileLinks.length ? `<nav class="mobile-contents" aria-label="Jump to a section">
    <ul>${navigationLinks(topic.mobileLinks)}</ul></nav>` : '';
  const relatedLinks = (topic.related ?? []).map(id => {
    requireCondition(id !== topic.id && topicsById.has(id), `${topic.id}: invalid related topic ${id}`);
    return `<li><a href="../${escape(id)}/">${escape(topicsById.get(id).title)}</a></li>`;
  });

  const html = page({
    title: topic.title,
    description: topic.summary,
    prefix: '../../',
    guideId: topic.id,
    share,
    systemMap: Boolean(systemMap),
    explorer: Boolean(explorer),
    body: `<header class="article-hero article-hero--topic${mobileLinks ? ' article-hero--compact' : ''}">
      <div class="wrap">
        <a class="back" href="../../#topics"><span aria-hidden="true">←</span> All topics</a>
        <p class="meta">${escape(topic.category)} <span aria-hidden="true">·</span> ${escape(topic.scope)}</p>
        <h1>${escape(topic.title)}</h1>
        <p class="ai-disclosure">I trained AI to write this.${correctionsFormId ? ` <a href="${correctionsPath('../../', topic.id)}">Spot an error that matters</a> and the coffee’s on me.` : ''}</p>
        <p class="article-summary">${linkedText(topic.summary)} ${citations(topic.citations)}</p>
        <p class="review-date">Reviewed ${dateLabel(topic.reviewed)}</p>
        ${explorer ? '<a class="explorer-jump" href="#explore-model">Try the interactive model <span aria-hidden="true">↓</span></a>' : ''}
        ${hasTakeaways ? '' : shareLinks}
      </div>
    </header>
    <div class="wrap article-layout${mobileLinks ? ' has-mobile-contents' : ''}">
      <aside><nav class="contents" aria-label="On this page">
        <p>On this page</p><ul>${links}${includesSources ? '' : '<li><a href="#sources">Sources</a></li>'}</ul>
      </nav>${mobileLinks}</aside>
      <article>
        ${sections.join('')}
        ${includesSources ? '' : `<section class="article-section sources" id="sources"><h2>Sources</h2>${sourceList}</section>`}
        ${relatedLinks.length ? `<nav class="article-section related-topics" aria-label="Related topics"><h2>Related topics</h2><ul>${relatedLinks.join('')}</ul></nav>` : ''}
      </article>
    </div>
    <script type="module" src="../../assets/share.js?v=2"></script>${explorer ? '\n    <script type="module" src="../../assets/explorers/boot.mjs?v=1"></script>' : ''}`,
  });
  requireCondition(!share.answerAt || html.includes(` id="${share.answerAt}"`),
    `${topic.id}: share card answer anchor #${share.answerAt} is missing`);
  if (systemMap) validateSystemMapLinks(systemMap, html, topic.id);
  if (explorer) validateExplorerLinks(explorer, html, topic.id);
  validateFragmentLinks(html, topic.id);
  return html;
}

const files = (await readdir(new URL('topics/', content))).filter(file => file.endsWith('.json')).sort();
requireCondition(files.length, 'Add at least one topic in content/topics');
const topics = await Promise.all(files.map(loadTopic));
const topicsById = new Map(topics.map(topic => [topic.id, topic]));
requireCondition(shareCards && typeof shareCards === 'object' && !Array.isArray(shareCards),
  'share-cards.json must contain an object keyed by topic ID');
for (const id of Object.keys(shareCards)) {
  requireCondition(topicsById.has(id), `share-cards.json: unknown topic ${id}`);
}
const imageDirectory = new URL('share-images/', content);
const homeShare = prepareHomeShare(site);
const shares = await Promise.all(topics.map(topic => prepareTopicShare(topic, shareCards[topic.id], site, imageDirectory)));
const topicPages = await Promise.all(topics.map((topic, index) => renderTopic(topic, topicsById, shares[index])));

await rm(dist, { recursive: true, force: true });
await mkdir(new URL('assets/share/og/', dist), { recursive: true });
await copyFile(new URL('src/site.css', root), new URL('assets/site.css', dist));
await copyFile(new URL('src/system-map.css', root), new URL('assets/system-map.css', dist));
await mkdir(new URL('assets/explorers/', dist), { recursive: true });
const baseExplorerStyles = await readFile(new URL('src/explorers.css', root), 'utf8');
await writeFile(new URL('assets/explorers.css', dist), `${baseExplorerStyles}\n${explorerStyles}`);
for (const file of (await readdir(new URL('src/explorers/', root))).filter(file => file.endsWith('.mjs'))) {
  await copyFile(new URL(`src/explorers/${file}`, root), new URL(`assets/explorers/${file}`, dist));
}
await copyFile(new URL('src/topic-search.js', root), new URL('assets/topic-search.js', dist));
await copyFile(new URL('src/share.js', root), new URL('assets/share.js', dist));
const topicShareImages = shares.filter(share => share.image).flatMap(share => [share.image, share.twitterImage]);
const shareImages = [homeShare.image, ...topicShareImages];
await Promise.all(shareImages.map(image => writeFile(new URL(`assets/share/${image.filename}`, dist), image.png)));
await writeFile(new URL('.nojekyll', dist), '');
await writeFile(new URL('index.html', dist), renderIndex(topics, homeShare));
await mkdir(new URL('new/', dist), { recursive: true });
await writeFile(new URL('new/index.html', dist), renderNewTopics(topics));
if (correctionsFormId) {
  const directory = new URL('corrections/', dist);
  await mkdir(directory, { recursive: true });
  await copyFile(new URL('content/craig-balding.jpg', root), new URL(publisherPortrait, dist));
  await copyFile(new URL('src/contact-prefill.js', root), new URL('assets/contact-prefill.js', dist));
  await writeFile(new URL('index.html', directory), renderCorrections(correctionsFormId, topics));
  const privacyDirectory = new URL('privacy/', dist);
  await mkdir(privacyDirectory, { recursive: true });
  await writeFile(new URL('index.html', privacyDirectory), renderPrivacyNotice());
}
for (const [index, topic] of topics.entries()) {
  const directory = new URL(`topics/${topic.id}/`, dist);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL('index.html', directory), topicPages[index]);
}
console.log(`Built ${topics.length} topic page(s) in ${fileURLToPath(dist)}`);
