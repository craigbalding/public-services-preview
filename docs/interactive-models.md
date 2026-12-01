# Interactive topic models

Three topic pages contain small explorable models. They use the site's existing static build, with no framework, external runtime dependency or server calculation. The starting example is rendered into HTML; browser modules update its numbers, diagrams and explanation on input.

| Topic | Model | Reader's experiment |
| --- | --- | --- |
| Household energy price cap | Ofgem cost allowances and household use | Change a cost or usage level and see which parts of the bill change. Move the Renewables Obligation funding share between bills and public funding. |
| Crown Court waits | Open caseload, receipts and completions | Change arrivals or completions and see how the caseload responds. Choose a caseload target and date to calculate the completions needed. |
| Pub business rates | Valuation, multiplier and ordered reliefs | Change the valuation or reliefs and see how the bill is calculated. |

## Integration

The topic's optional `explorer` field selects `energy`, `courts` or `pub-rates`. The registry in `src/explorers.mjs` binds each to its topic and renderer. The build places it before **How it's meant to work**, adds navigation and a direct hero link, and validates local links and unique element IDs. Other topic content and system maps are retained.

`src/explorers/` contains isomorphic renderers and pure calculation functions, plus the small browser loader and shared input helpers. Browser modules load only on the three selected pages. Shared styles are in `src/explorers.css`; model-specific styles are exported by each model and combined at build time.

Controls are disabled in the generated example and enabled when its browser module has mounted. If JavaScript is unavailable, the worked example and its sources remain readable. All range controls have a labelled numeric alternative. Keyboard controls, visible focus and reduced-motion preferences are supported. Calculations are local to the page; input values are not submitted or stored.

## Editorial contract

- Apply the playbook’s [neutral title rule](topic-playbook.md#keep-interactive-model-titles-neutral). Name the quantity or calculation and let readers decide which outcomes they consider desirable. Check the visible heading, accessible name, introduction, preset labels and feedback when inputs change.
- Give the reader a meaningful starting example, a short experiment to try and a visible explanation of the result.
- Update the visual mechanism and its consequences during input. Retain a baseline and display differences.
- Label historical observations, announced future rates and hypothetical scenarios separately. A projection made by extending current flows is a conditional estimate.
- Keep each preset's date, jurisdiction, definitions and rules together. Do not silently apply today's tax or consumption assumptions to historical rates.
- Show the formula, source and material assumptions in the model's working disclosure. Link to the relevant explanation on the topic page.
- Keep forecasts within the model's capabilities. An allowance adjustment is not a forecast from spot energy prices; aggregate case counts do not establish an individual's waiting time; one business-rates cohort does not cover every property.

## Source and calculation boundaries

### Energy

The data come from Ofgem's dated levelised cap model and the DESNZ Renewables Obligation funding guidance. The pilot uses the national mean Direct Debit profile and keeps nil-consumption and consumption-dependent allowances separate. Scenario changes hold the unselected allowances fixed; the UI explains this assumption. The displayed public grant is associated with the modelled electricity supply and does not allocate personal taxes.

### Crown Court

Historical presets use the same Ministry of Justice September 2026 publication. The scenario starts at the selected quarter end and applies assumed quarterly arrivals and completions. Historical stock revisions and reconciliation differences are described separately. The target is the maximum open caseload the reader selects for a given date. The starting example uses 60,000 open cases. The official government projection uses separate investment and reform assumptions.

### Pub business rates

The pilot reproduces the government’s 2025/26 to 2026/27 worked example. Its scope is stated beside the model. The calculation applies the applicable multiplier, transitional supplement and supporting-small-business protection before pub relief. User overrides that remove a policy are hypothetical. Future announced support is distinguished from the implemented billing-year rules.

## Verification and updates

Run `npm test` for source-anchored numerical examples, thresholds and model identities, then `npm run build` for the full topic build and link validation. Both run in the GitHub Pages workflow. When changing a preset or rule, update its source provenance and the relevant numerical assertion together.

For UI review, check each page at desktop and phone widths. Change inputs by slider and typing; check a preset, reset, a deliberate edge case and the sources disclosure. Verify that the displayed formula, visual and headline result agree. Use the managed preview workflow when available; `.openai/` remains ignored and is only local preview configuration for this GitHub Pages repository.
