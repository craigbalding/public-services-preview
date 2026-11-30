# Topic system maps

An optional system map gives readers a compact model of how the topic works. It can replace a sequential process visual when its useful details are preserved in the map and linked explanations. Findings and charts provide the supporting evidence. The first pilots are prisoner tagging, ambulance handovers and the household energy price cap.

## What the map should explain

Start with the reader's question. Select the actors, inputs, decisions, outputs and intended outcomes needed to answer it. Include a material constraint, funding route or accountability relationship when the evidence supports it. Use the shape that explains the mechanism: a handoff, a branch, converging inputs or a feedback loop. Do not force every topic into the same sequence.

Keep the first view to roughly 7–10 nodes and at most 14 relationships. Each node should say who does what in a short label and one line of explanation. Each arrow should name what passes or changes, such as a monitoring order, a tariff limit or available capacity. Use the smallest useful model, not an exhaustive organisation chart.

Outputs and outcomes are different. A fitted tag, released ambulance or capped tariff is an operational result; it does not establish less reoffending, safer care or affordable energy. Label intended outcomes explicitly and link to the evidence and its limits. Directional arrows describe the stated relationship; their size and length do not quantify effects.

## Add a map

Set `systemMap` on the topic to a JSON filename in `content/system-maps/`, for example `"systemMap": "prisoner-tagging.json"`. The build inserts it at the start of **How it's meant to work**. Topics without this field retain their existing output.

Each map has a `title`, short `description`, visible qualifying `note`, `height`, `nodes` and `edges`. The three pilot files are worked examples.

| Node field | Meaning |
| --- | --- |
| `id` | A unique short slug within the map. |
| `label`, `detail` | Plain text. Keep both short enough to fit the card. |
| `kind` | `input`, `delivery`, `output`, `outcome`, `driver` or `oversight`. The role is printed, so colour carries no meaning alone. |
| `target` | An existing fragment on this topic, without `#`. Link to the most specific explanation, finding or evidence. |
| `citations` | Source IDs from this topic supporting the node. |
| `x`, `y` | Top-left coordinates in a 720-unit-wide diagram. Each card is 200 × 96 units. |

| Edge field | Meaning |
| --- | --- |
| `from`, `to` | Node IDs. |
| `label` | A short phrase describing the directed relationship. An escaped newline (`\n`) can split a short label into two lines. |
| `kind` | `flow` for an actual handoff or transfer; `influence` for a rule, constraint or intended effect; `feedback` for reporting, scrutiny or correction. |
| `citations` | Existing topic sources supporting this particular relationship. A source for an institution's existence is not necessarily evidence for the arrow. |
| `points` | Ordered `[x, y]` points routing the arrow from its source card to its destination. |
| `labelAt` | `[x, y]` centre for the label. Keep it clear of cards and other labels. |

Place the main mechanism in reading order. Three columns at x = 10, 260 and 510 fit the desktop diagram. Route secondary relationships around the main path. Use the gaps between rows for labels; avoid crossed arrows and shared lines whose direction becomes ambiguous. Coordinates have no quantitative meaning.

The renderer provides ordinary section links, a readable narrow-screen view and a disclosure with all parts, relationships and sources, generated from the same data. Keep the node array in a sensible reading order for that alternative view. No client-side graph library is required.

## Retire a repeated process flow

Compare every flow step and note with the map and the rest of the published page. Move unique facts, qualifications and causal explanations into the appropriate existing passages, retaining their sources. A map can satisfy the template's process-visual requirement in `how-it-works`; remove the repeated `visual` block and its obsolete definition only after that content review.

Findings and scrutiny items can use `"explanation": {"target": "cap-rules", "label": "How the cap applies"}` instead of `step`. Supply exactly one of these reference forms. The target must be a published explanation, not the finding or scrutiny item linking to itself. Point map cards to the most useful surviving passage or model.

The three pilots now use this approach. Tagging retains the home-fitting and notification qualifications; ambulance handovers retain the separate crew-readiness target, escalation mechanism and arrival details; energy retains supplier purchasing and cap scope. All links point directly to the surviving explanations. The retired step fragments have been removed from these pre-production pages.

## Review before publication

Run `node src/build.mjs`. It rejects invalid references, unsupported node or edge types, disconnected nodes, out-of-bounds geometry, duplicate anchors and in-page links that do not resolve to a rendered fragment. A successful build checks structure; it cannot decide whether an arrow is editorially justified.

Check the rendered map at desktop and phone widths. Read every arrow as a sentence: **source → relationship → destination**. Confirm that it means what the source establishes, that the arrows reach the correct cards, and that labels do not overlap. Follow each card link, including links into disclosures, and check keyboard focus. Keep jurisdiction and important exceptions visible. Recheck maps when the underlying process or sources change; avoid embedding a current headline statistic where a stable mechanism will do.

## Pilot review images

These captures record the first desktop trial. The rendered topic pages contain the clickable versions.

- [Prisoner tagging](system-map-previews/prisoner-tagging.jpg)
- [Ambulance handovers](system-map-previews/ambulance-handover-delays.jpg)
- [Household energy price cap](system-map-previews/household-energy-price-cap.jpg)
