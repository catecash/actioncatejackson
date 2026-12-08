# Action field inventory

This inventory follows the [generation workflow](GENERATION_WORKFLOW.md) and its [sample document](../examples/arm-docs-action-document.json). It records the activities that create or change data and defines the action structure fields. A ChatGPT response is a proposal until the user reviews and accepts it. “Creates” below distinguishes proposal data from changes to the open local document.

## Activities and field changes

| Activity | Creates | Changes |
| --- | --- | --- |
| Goal entry | Local document ID, goal text, context, constraints, root action with stable `id`, `parentId: null`, `order`, and `text`, plus optional parsed trunk actions. | Starting a goal can create the root and pasted trunk actions together. Replacing a goal is an explicit edit to `goal` and root `text`; it records history and triggers review of affected actions. |
| Trunk generation | Transient proposal with trunk action text, proposal IDs, `proposedGrain`, estimated minutes, assumptions, dependencies, and possible decisions or issues. On acceptance, creates stable trunk action IDs, parent links, sibling order, and an acceptance history event. | May update the root's model estimate and the document's proposed dependencies or parallel candidates after review. It does not mark work complete. |
| Expansion | Transient proposal for a selected coarse-grained action and its children. On acceptance, creates child actions with stable IDs, parent IDs, order, text, proposed grain, and estimates. | Updates the selected parent's reviewed children and estimate; may revise prerequisites, conditional paths, parallel candidates, and the ready set. Records the accepted expansion in history. |
| Grain override | User choice in `userGrainOverride` and a history event recording the earlier model proposal. | Recomputes `effectiveGrain` and expansion state. A fine-to-coarse change calls for child expansion; a coarse-to-fine change with children requires review of those children before applying. |
| Decision | Decision ID, question, owner, choices, affected action IDs, and condition links. | Answering changes the selected option and decision status, the applicability of conditional actions, waiting reasons, and ready work. It records the answer in history. |
| Dependencies and parallel work | Prerequisite references in `dependsOn`, decision gates, and proposed parallel groups with reasons. | Editing an edge or condition recalculates sequence, parallel eligibility, and readiness. A cycle or a parallel group containing a dependency is rejected. |
| Estimates | ChatGPT proposal of minutes, assumptions, and source for the target and each new action. | A reviewed regeneration can replace an action's estimate while preserving the previous value in history. Estimates do not change measured execution time. |
| Progress | Status or result event with action ID, actor, timestamp, and detail in history. | Changes action progress, parent rollup, ready actions, and any recorded timing measures. Model output cannot mark an action done. |
| Action-text correction | Transient preview containing current and proposed text, provisional children, affected action IDs, and before/after readiness. | Discard changes nothing. Applying a reviewed correction preserves the action ID, changes `text` and accepted children or grain, recalculates affected dependencies, and records a revision. |

## Action structure fields

“Required” means the field must be present in the applicable local JSON object. “Conditional” means it becomes required when the stated event or state applies. A nullable required field is present with `null` until it has a value. “Source” names who supplies the value; the app may assign stable IDs or derive a value from reviewed inputs.

| Field | Type | Required | Source | Creation and change rule |
| --- | --- | --- | --- | --- |
| `id` | String | Yes | App | Assigned when a root, trunk, or child action is accepted; never changes. Model IDs are proposal-local until acceptance. |
| `parentId` | String or `null` | Yes | App | `null` for the root; references an existing action for children. Only an explicit reviewed move changes it; parent cycles are invalid. |
| `order` | Integer | Yes | App, from user or reviewed proposal order | Orders siblings; insertion or explicit reorder can change it. Order alone does not impose a dependency. |
| `text` | Nonempty string | Yes | User or reviewed ChatGPT proposal | Goal entry or accepted generation creates it; a reviewed correction changes it without changing `id`. |
| `context` | String; may be empty | Yes in new exports; absent in older files | User | Background and constraints for this action. The root action holds goal context. The model receives context from the root through the selected action for generation and merging. |
| `modelProposedGrain` | `coarse`, `fine`, or `null` | Yes | ChatGPT; `null` for user-pasted actions; app initializes the root as `coarse` | A reviewed model proposal may update it, with the earlier value retained in history. |
| `userGrainOverride` | `coarse`, `fine`, or `null` | Yes, nullable | User | Starts as `null`; the user can set or clear it. Existing children require review before a coarse-to-fine override. |
| `effectiveGrain` | `coarse` or `fine` | Yes | App | Derived as `userGrainOverride` when set, otherwise `modelProposedGrain`. Recomputed after either input changes. |

## Document and planning fields

| Field | Type | Required | Source | Meaning |
| --- | --- | --- | --- | --- |
| `schemaVersion` | String | Yes | App | Version used to validate an imported local document. |
| `documentId` | String | Yes | App | Stable identity for the local document; it is not an account ID. |
| `goal` | Nonempty string | Yes | User | The goal from which trunk actions are identified. |
| `constraints` | Array of strings | Yes; may be empty | User | Goal limits and context supplied for generation. |
| `actions` | Array of action objects | Yes | App, after user review | Root and accepted trunk or descendant actions. |
| `decisions` | Array of decision objects | Yes; may be empty | App, after user review | Open and answered choices affecting conditional paths. |
| `parallelCandidates` | Array of group objects | Yes; may be empty | ChatGPT or user, validated by app | Suggested groups; current readiness remains derived. |
| `dependsOn` | Array of action IDs | Yes; may be empty | User or reviewed ChatGPT proposal | Prerequisites that must complete before this action is ready. |
| `waitsForDecisionIds` | Array of decision IDs | Yes; may be empty | User or reviewed ChatGPT proposal | Unanswered decisions that prevent readiness. |
| `condition` | Decision ID and option ID, or `null` | Yes, nullable | User or reviewed ChatGPT proposal | Selects an action only when the named decision option applies. |
| `parallelCandidates[].actionIds` | Array of two or more action IDs | Conditional on a proposed group | ChatGPT; app validates | Actions suggested to run together; the dependency graph and current status determine actual readiness. |
| `parallelCandidates[].reason` | Nonempty string | Conditional on a proposed group | ChatGPT or user | Why the actions appear independent. |
| `estimate.minutes` | Positive integer | Yes for each accepted action | ChatGPT | Estimated completion time in minutes, including the root and coarse-grained actions. |
| `estimate.assumptions` | Nonempty string | Yes with estimate | ChatGPT | Conditions under which the estimate was made. |
| `estimate.source` | `chatgpt` | Yes with estimate | App | Marks model estimates separately from actual execution time. |
| `decisions[].id` | String | Conditional on a decision | App | Stable reference for the question and its paths. |
| `decisions[].question` | Nonempty string | Conditional on a decision | User or reviewed ChatGPT proposal | Choice the named owner must answer. |
| `decisions[].owner` | Actor label | Conditional on a decision | User or reviewed ChatGPT proposal | Person or role responsible for the answer; no account is implied. |
| `decisions[].options[].id` | String | Conditional on an option | App | Stable option reference used by action conditions. |
| `decisions[].options[].text` | Nonempty string | Conditional on an option | User or reviewed ChatGPT proposal | Human-readable choice. |
| `decisions[].options[].actionIds` | Array of action IDs | Conditional on an option | User or reviewed ChatGPT proposal | Actions selected by that option. |
| `decisions[].selectedOptionId` | Option ID or `null` | Yes for each decision; nullable | User | Remains `null` until the user answers. |
| `decisions[].status` | `open` or `resolved` | Yes for each decision | App | Derived from the saved answer and any later reopening. |

Dependency and parallel information can change after an action-text correction or grain override. The app validates references and cycles before saving reviewed changes. A coarse-grained estimate may include overlapping child work, so it is not automatically the sum of child estimates.

## Execution and history fields

| Field | Type | Required | Source | Meaning |
| --- | --- | --- | --- | --- |
| `progress` | Status enum | Yes for each action | User or agent action, validated by app | Recorded work state such as `not_started`, `in_progress`, `blocked`, `done`, or `not_applicable`. Ready work is calculated from this state and prerequisites. |
| `issues` | Array of issue objects | Yes; may be empty | App, from user, agent, or reviewed ChatGPT input | Potential and observed errors or blockers attached to actions. |
| `history` | Array of event objects | Yes; may be empty | App | Ordered record of accepted changes, decisions, progress, and timing. |
| `result` | Text or structured result | Conditional on completion | User or agent | What the action produced; the sample document does not yet have a separate field. |
| `completionCheck` | Nonempty string | Conditional on a checkable action | User or reviewed ChatGPT proposal | How completion will be judged; proposed in the Action authoring screen. |
| `evidenceNote` | String | Optional on completion | User or agent | Link or explanation supporting the recorded result. |
| `completedAt` | ISO 8601 timestamp or `null` | Conditional when done | App | Completion time, derived from or synchronized with a completion history event. |
| `issues[].id` | String | Conditional on an issue | App | Stable reference to a possible or observed error or blocker. |
| `issues[].type` | `error` or `blocker` | Conditional on an issue | User or reviewed ChatGPT proposal | Distinguishes failed work from a condition preventing work. |
| `issues[].actionId` | Action ID | Conditional on an issue | App | Affected action. |
| `issues[].description` | Nonempty string | Conditional on an issue | User, agent, or reviewed ChatGPT proposal | What may fail or has failed. |
| `issues[].resolution` | Nonempty string | Conditional on an issue | User, agent, or reviewed ChatGPT proposal | Recovery or unblock condition. |
| `issues[].status` | `potential`, `open`, or `resolved` | Conditional on an issue | App | Separates a forecast risk from an observed active issue and a resolved one. |
| `history[].id` | String | Conditional on an event | App | Stable event identity. |
| `history[].type` | Event type | Conditional on an event | App | Includes creation, override, start, pause, resume, completion, decision, error, blocker, and correction events as applicable. |
| `history[].actor` | Actor label | Conditional on an event | App from user or agent action | Identifies who initiated the event without an account requirement. |
| `history[].at` | ISO 8601 timestamp | Conditional on an event | App | Time the event occurred. Start, pause, resume, and complete events support measured duration. |
| `history[].actionId` | Action ID | Conditional on an action event | App | Action affected by the event. |
| `history[].detail` | String | Conditional on an event | User, agent, or app | Result, explanation, or previous value needed to understand the change. |
| `lastVisitedActionId` | Action ID or `null` | Yes, nullable | App from user navigation | Branch restored after importing the local JSON document. |

## Transient request and preview fields

These fields exist only while generating or comparing a proposal. They are not part of the durable action document unless the user accepts the relevant proposal.

| Field | Type | Required | Source | Meaning |
| --- | --- | --- | --- | --- |
| Request API key | Secret string | Conditional on generation | User | Saved in a persistent HTTP-only browser cookie and read for each OpenAI request; never exported, logged, or held in a server session. |
| Request goal and constraints | String and array of strings | Conditional on generation | User, from open document | Grounds the proposal in the current goal. |
| Request target action ID and branch context | Action ID and relevant action objects | Conditional on generation or merge | App from user selection | Includes goal context and the context of each ancestor through the target action, alongside relevant structure. |
| Request response template | Versioned JSON schema | Conditional on generation | App | Defines the expected fields before parsing a model response. |
| Response `schemaVersion` | String | Yes in every response | ChatGPT, checked by app | Must match the requested response version. |
| Response `requestKind` | `trunk` or `expand` | Yes in every response | ChatGPT, checked against app request | Identifies the generation operation. |
| Response `targetActionId` | Action ID | Yes in every response | ChatGPT, checked against app request | Binds the proposal to the selected action. |
| Response `targetEstimate` | Minutes and assumption string | Yes in every response | ChatGPT | Proposed estimate for the selected action. |
| Response `actions` | Array of proposed action objects | Yes; at least one | ChatGPT | Text, proposal IDs, grain, estimates, dependencies, and optional conditions for children. |
| Response `decisions`, `issues`, `parallelCandidates`, `assumptions` | Arrays | Yes; may be empty | ChatGPT | Proposed choices, failure points, parallel groups, and general assumptions. |
| Preview `current` and `proposed` | Action snapshots | Conditional on text correction | App from current document and reviewed ChatGPT proposal | Values compared without changing the current document. |
| Preview `schemaVersion`, `documentId`, and `targetActionId` | Version string and IDs | Conditional on text correction | App | Validate the preview and bind it to the current document and action. |
| Preview `comparison` | Changed and affected ID lists plus readiness explanation | Conditional on text correction | App | Shows the impact of applying the correction. |
| Preview `state` | `preview_only` until accepted or discarded | Conditional on text correction | App | Prevents a simulated correction from being mistaken for a saved change. |
| Preview `discardResult` and `applyResult` | Explanatory strings | Conditional on text correction | App | Explain what each user choice would do. |

All nested response values come from ChatGPT and are checked against the [generation response schema](../schemas/generation-response.schema.json), which records their types and requiredness. The [preview example](../examples/arm-docs-correction-preview.json) shows proposed text, provisional children, comparison, and affected action IDs. Its `example: true` flag and the same flag in the sample document identify illustrative fixtures; `example` is not a required product field. The API key never becomes a local-document field.

## Comparison with the sample document and screens

The [sample JSON document](../examples/arm-docs-action-document.json) contains the action structure fields, prerequisites, decision gates and paths, parallel candidates, estimates, progress, issues, history, and last-visited action. The [screen definitions](SCREEN_FIELDS.md) call for additional information or derived views. The following gaps need a data-model decision before those screens can be implemented:

| Gap | Evidence | Needed decision |
| --- | --- | --- |
| Action description, result, completion check, and evidence | Action authoring and Action detail show these, but the sample action object has none. The sample marks A1.1.1 done with only a history detail. | Add explicit fields or define which values are derived from history; require a checkable result before an action becomes done. |
| Expansion state | Action authoring and Workspace show where more decomposition is needed, but the sample stores only grain and children. | Define a derived rule or an explicit state for coarse-grained actions that are not fully expanded and for a corrected fine-grained action that becomes coarse-grained. |
| Dependency uncertainty and waiting reason | Action authoring and Execution view expose uncertain edges and why work waits; the sample stores confirmed `dependsOn` edges only. | Store an uncertainty marker and review state if an edge is not confirmed; derive waiting reasons from dependencies, decisions, and issues. |
| Observed error, failed check, and recovery history | Decisions, errors, and blockers screen shows actual failures; the sample issues B1 and E1 are only potential. | Define how a potential issue becomes observed, how a failed check is recorded, and which event proves resolution. |
| Start, pause, resume, completion time, and measured active time | Action detail and Analytics show timing; the sample has one completion event but no work-session events or explicit `completedAt`. | Define timing event payloads and whether `completedAt` is stored or derived; never infer active time from a single completion event. |
| Decision answer time | Decisions screen and acceptance criteria expect an answer history; D1 is open in the sample. | Record the answer as a history event and decide whether a direct answered-at field is needed. |
| Agent instruction and conversation | Agent screen shows instruction, proposal, review, result, and error history; the sample history contains only document/action events. | Define exportable agent conversation records and their links to affected action IDs. |
| Download state | Working views show whether changes have been exported; the sample has no export marker. | Track the current change state in browser memory and decide whether an export revision ID belongs in JSON. The API key remains excluded. |

Ready actions, applicable conditional paths, parent completion, and current parallel groups can be calculated from saved fields. They should not become independent stored values unless a later requirement needs a historical snapshot.

The [sample generation responses](../examples/arm-docs-generation-responses.json) demonstrate the model proposal. The [local document](../examples/arm-docs-action-document.json) demonstrates stable IDs and an illustrative override on A1.2 from coarse-grained to fine-grained. The [correction preview](../examples/arm-docs-correction-preview.json) demonstrates that action text can be compared without changing the current document.
