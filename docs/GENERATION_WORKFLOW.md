# Action generation workflow and data contract

This is a reviewable example for the [stateless local-document decision](adr/0001-stateless-local-documents.md) and the [acceptance criteria](ACCEPTANCE_CRITERIA.md). It uses the goal “Publish a usable public documentation site for Action Relationship Management (ARM).” The goal has three trunk actions, eight model responses, and three levels of descendants. The files are examples of the proposed product contract; they do not implement the application or call the OpenAI API.

## Data inventory

The [action field inventory](ACTION_FIELD_INVENTORY.md) maps each activity to the fields it creates or changes and defines the action structure fields.

| Data | Example fields | Owner and purpose |
| --- | --- | --- |
| Goal | Text and constraints | User input that anchors the root action. |
| Action tree | Stable ID, parent ID, order, text, children, coarse or fine grain | Local document structure. A coarse-grained action may contain coarse-grained actions, fine-grained actions, or both. |
| Grain proposal and override | `modelProposedGrain`, `userGrainOverride`, `effectiveGrain` | Preserve what ChatGPT proposed and the user's final classification. A user override wins. |
| Dependencies and parallel work | `dependsOn`, decision gates, conditional paths, parallel candidates | Explain sequence, ready work, and which independent actions may run together. |
| Decisions, errors, and blockers | Question, options, affected actions, type, resolution | Keep forks and stop points visible. A potential error is distinct from an observed failure. |
| Estimates | Minutes, assumptions, source | ChatGPT's approximate completion time for every action. Parent estimates may reflect parallel work and are not automatically the sum of child estimates. |
| Progress and history | Status, result event, actor, time, last visited action | Record user or agent work in the local JSON document. Model output never marks work complete. |
| Correction preview | Current and proposed action text, provisional children, affected dependencies and readiness | Compare a proposed correction without changing the current document. |
| API key and generation request | User key, goal, selected branch, relevant context, response template | The key is saved in an HTTP-only browser cookie and read by the generation route. The goal and context are transient request data. Neither is exported with the document. |
| Generation response | Proposed actions, estimates, decisions, possible errors and blockers, parallel candidates, assumptions | Parse and review before changing the local document. |

## Response template pattern

Every trunk or expansion request supplies the goal, goal context, selected action context, context from each ancestor, relevant sibling structure, and the [generation response schema](../schemas/generation-response.schema.json). Goal context applies throughout the tree; more specific action context guides its branch. The instruction to ChatGPT is:

> Return one JSON object matching schema version 1.0. Do not add Markdown or prose around the JSON. Propose action text, coarse/fine grain, time in whole minutes with assumptions, explicit dependencies, user decisions, possible errors or blockers, and candidates for parallel work. Use empty arrays where none apply. Do not mark work complete or silently choose a user decision.

The parser must reject malformed JSON, missing or extra fields, unknown references, duplicate IDs, cycles, contradictory conditions, and parallel groups containing a dependency. It must present valid output for user review before assigning permanent IDs or changing the document. The example response IDs stand in for proposal-local references; the application will assign or preserve stable document IDs when accepting a proposal. A schema-shaped response is still a proposal, not evidence that the work or estimate is correct.

The [eight sample responses](../examples/arm-docs-generation-responses.json) use the same template in this order:

1. Identify trunk actions A1 documentation, A2 site, and A3 release from goal A0.
2. Expand A1 into content authoring and review; ChatGPT proposes the review as coarse-grained.
3. Expand A1.1 into overview and macOS quickstart.
4. Expand A2 into static-site building and hosting.
5. Expand A2.1 into site skeleton and content integration.
6. Expand A2.2 into access and two conditional hosting actions, with decision D1 and possible blocker B1.
7. Expand A3 into validation, publication, and public-URL check.
8. Expand A3.1 into parallel link and accessibility checks, with possible error E1.

Each response includes a time estimate for its target and for every proposed child. The [assembled local document](../examples/arm-docs-action-document.json) has 20 actions including the root, one open user decision, one possible blocker, and one possible error. It records one illustrative user override: A1.2 was proposed as coarse-grained, but the user classifies that single review pass as fine-grained. If a user changes a fine-grained action to coarse-grained, it needs expansion; changing a coarse-grained action with existing children to fine-grained requires a review of those children before applying the override.

## Dependencies, parallel work, and estimates

The document keeps explicit prerequisites. A1.1.1 and A1.1.2 are independent, and A2.1.1 can start alongside them. A1.2 waits for both drafts. A2.1.2 waits for A1.2 and A2.1.1. Hosting waits for the user's D1 choice. The link and accessibility checks share prerequisites and can run together once the candidate site is available. Publication waits for both checks.

The model proposes parallel candidates; the application validates them against the dependency graph and current conditions before calling them ready. The example has one completed overview action, so the **current** ready fine-grained actions are A1.1.2 and A2.1.1. D1 remains unanswered. ChatGPT's estimates are marked as estimates with assumptions and are kept separate from recorded execution time.

## Progress and correction

The local document records an illustrative user override and a completed overview action in its history. The [action-text correction preview](../examples/arm-docs-correction-preview.json) changes A1.1.2 from “Write the macOS quickstart” to “Write quickstarts for macOS and Linux.” It proposes two fine-grained children, shows that A1.2 would wait for both, and leaves the current document unchanged. Discarding it keeps the original; applying it would preserve A1.1.2's ID, save only reviewed children, record a revision, and recalculate affected dependencies and readiness.

## Validation performed

Run `node scripts/validate-action-fixtures.mjs` from the repository root. The script checks every sample response against the response template, all action and decision references, tree and dependency cycles, grain consistency, estimates, the user override, parallel candidates, current ready actions, progress history, and that the correction preview has not altered the current document. It also checks that the local JSON has no API-key field. Runtime request handling and the final durable-file schema remain application design and implementation work.
