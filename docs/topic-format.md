# Topic format

New topics use the [v7 template](../content/templates/topic-v7.json). Each topic records its template in `content/topics/<topic-id>.json`. Keep the stable topic ID and existing fragments on updates. The [tagging topic JSON](../content/topics/prisoner-tagging.json) shows these fields in use.

## Where to put the material

| Material | Location and references |
|---|---|
| Title and scope | `id`, `title`, `category`, `scope`, `summary`, `published`, `reviewed`, `citations`. Use `summary` for a direct answer with its most important qualification. |
| Material terms | Optional `termLinks` maps a word or phrase to an existing block or section ID, for example `"eligible": "what-is-app"`. It links whole-word matches, ignoring case, in the opening summary, takeaways, process-step text and text blocks. Keep the explanation visible and apply the playbook’s [scenario check](topic-playbook.md#make-material-terms-usable). The build rejects missing targets; text remains escaped. |
| Topic cards | Optional `listingSummary` invites the reader to open the guide with a specific finding and a question the guide can help answer. The listings use `summary` when this field is absent. The guide should cite the evidence for the card’s claim. |
| Finding other guides | Optional `searchTerms` lists terms readers may use that the title or summary does not contain. Optional `related` lists the IDs of live guides that answer a natural follow-up. |
| Source record | `sources` keyed by source ID, with `title`, `publisher`, HTTPS `url` and available `date` and `reference`. Keep published source ordering stable so numbered references retain their targets. |
| People and organisations | Shared display names in `content/actors.json`. Topic-specific roles and citations in the topic’s `actors`. |
| Process | Use `visual` in `how-it-works` (“How it’s meant to work”) to show the intended process, or use a `systemMap` with linked explanations. Give flow steps IDs and sources. Use a `note` for a sourced design explanation, and identify any examples of observed practice as such. |
| System overview | Optional `systemMap` names a JSON file in `content/system-maps/`. It adds a clickable overview of actors, inputs, constraints and outcomes and can replace a repeated flow once unique details and links have been relocated. See [system map authoring](system-maps.md). |
| Findings | `issues` records with either `step.visual`/`step.id` or `explanation.target`/`explanation.label`, plus `title`, `text`, `citations`, cited `consequences`, and a `measure` of progress. Publish the IDs in an `issues` block under `what-needs-fixing`. Explanation links must resolve to a published passage and must not link to the finding itself. |
| Figures | Define `metrics` and `charts` on the topic, with chart inputs in `content/data/`. Attach IDs to the finding to display them beside its claims. Label metric `population`, `period`, `type` and `basis`. Use an `evidenceGap` on the finding when the right figure is unavailable. |
| Cost and funding | Add `cost-and-funding` with cited text when the cost or funding helps explain delivery. State the period, scope and basis for each figure, who pays and any parts of the journey without a published cost. |
| Response | Add `improvement` to a finding when there is a sourced response. Give `owner`, `title`, `status` and `citations`, then publish the finding ID in an `improvements` block under `whats-changing`. |
| Scrutiny | `scrutiny` records give either `step` or `explanation`, `question`, `answer`, `citations`, `watch` and a `record` for a written source or `recording` for a source with a timestamp in `reference`. Write `watch` as Proper State’s follow-up. Publish IDs in a `scrutiny` block under `whats-changing`. A string in `collapseExchanges` supplies a disclosure title. |
| Supporting material | Use `details` with a `title` and nested `blocks` for supplementary history or methods. Give a standalone text passage a short `heading` and stable `id` when readers are likely to cite it. `sources` may be an empty block list. The build appends the references. |
| Link integrity | The build requires every in-page link to resolve to one rendered destination and rejects duplicate IDs. Update map, finding and scrutiny links when moving or removing passages. |

Use the six required section IDs from the template. Add three entries to the `takeaways` block. Summarise outcome evidence or its limits in `outcomes`. Use cited text in `whats-changing` (“What we’re tracking”) to say what we know, what we’ll follow up and what evidence would show progress. A finding with only qualitative evidence still needs a source, consequence, evidence gap and measure of progress. An unannounced response needs no `improvement` object or link.

Set `published` to the first publication date (`YYYY-MM-DD`) or UTC timestamp (`YYYY-MM-DDTHH:mm:ssZ`). The New topics page sorts by this value. Set `reviewed` to the evidence review date and update it on refresh while preserving `published`.

## Follow-up records

Give each requested, promised or formally ordered item a `followUp.title` and a `followUp.history` array. Entries use `date` in `YYYY-MM-DD` format, `status`, `text` and `citations`. Use `requested`, `promised`, `ordered`, `overdue`, `partial` and `provided`. Preserve earlier entries and append dated updates in order. Describe the expected timing in `text` using the source’s precision. A publication fulfilling a request belongs in the history. Subsequent service performance belongs alongside the finding’s measure.

## Check the output

Run `node src/build.mjs` from the repository root. It writes `dist/` and validates section structure, evidence references, citations and other template requirements. Open the rendered topic under `dist/topics/<topic-id>/index.html` or serve `dist/` with `python3 -m http.server 3000 --directory dist`. Check the content in the reading order, follow links to figure and source anchors and expand supplementary sections. See the [editorial playbook](topic-playbook.md) for the evidence checks.
