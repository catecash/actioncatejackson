# Screen fields

Status: proposed controls for the [local-file architecture](SOLUTION_ARCHITECTURE.md). An action is the goal or a descendant in its tree. The current document exists in browser memory until the user downloads JSON; importing that file restores it. None of these screens requires an account.

Every working view should show the current root goal, selected action path, document change state, and a visible **Download JSON** control. A change survives closing the browser page only when the user exports and keeps the file. The app warns before discarding unexported changes.

## 1. Start or import

| Field or control | Purpose |
| --- | --- |
| Goal and context | Start a new in-memory action document without calling ChatGPT. |
| Optional numbered trunk list and preview | Parse user-provided trunk actions before starting the goal; create them with the root in one step without calling ChatGPT. Ignore prose around the list and require a valid numbered list if text was entered. |
| Create goal without ChatGPT | Create the goal alone or with pasted actions. Generation stays optional and starts only when the user requests a proposal for a branch. |
| Import JSON file | Read a local file in the browser, validate its format and version, and preview what will be opened. The file is not sent to the app server. |
| Replace-current-document confirmation | Prevent an import or new goal from silently discarding unexported work. |
| Import error | Explain invalid, unsupported, or damaged JSON while leaving the current document intact. |
| Storage notice | State that the app has no account or server save and that the user must download JSON to resume later. |

## 2. Action authoring

| Field or control | Purpose |
| --- | --- |
| Root goal, title, and context | Keep the requested outcome and constraints visible during decomposition. |
| Selected action path and tree | Edit a branch while seeing ancestors and siblings. |
| Action text, context, description, result, and completion check | Define what the action means, pass relevant background into generation and merging, and recognize its work. |
| Model grain, user override, and expansion state | Show ChatGPT's coarse/fine proposal, let the user override it, and show where further expansion or child review is needed. |
| Estimated completion time and assumptions | Show ChatGPT's estimate for each action separately from measured execution time. |
| Parent, order, and child actions | Add, move, reorder, or remove actions at any depth; review removal of completed work. |
| Prerequisites and dependency uncertainty | Record order across branches and flag cycles or unresolved links. |
| Decision question, choices, owner, and affected actions | Capture user choices that select conditional paths. |
| Error point, validation check, recovery, and stop condition | Record expected failures and what allows progress to resume. |
| Correct action text and simulate | Preview a proposed text correction, affected subtree, and readiness changes without changing the current document. Compare and then apply or discard. |
| Generate actions or subactions and review | Request structured JSON through the transient route, validate the response template and references, then accept selected changes into memory only after review. |
| Download JSON | Export the complete current document, excluding the API key. |

## 3. Action workspace

| Field or control | Purpose |
| --- | --- |
| Root goal and breadcrumb | Keep the selected branch connected to the outcome. |
| Expandable tree and current selection | Navigate parents, children, and unfinished siblings. |
| Status and completion progress | See what is done, blocked, not applicable, or still unexpanded. |
| Ready actions and waiting reasons | Move to available work without searching the tree. |
| Last-visited action | Resume the branch recorded in the imported JSON. |
| Document change indicator | Show whether the current changes have been included in a downloaded file. |

## 4. Action detail

| Field or control | Purpose |
| --- | --- |
| Action text, path, grain, status, and history | Explain the selected action and its changes. |
| Prerequisites and dependents | Show what prevents work and what completion unlocks. |
| Required children and conditional applicability | Prevent a parent from completing while required children remain unfinished. |
| Result, check, and evidence note | Record what happened and why the action is done. |
| Error, blocker, recovery, and stop reason | Make paused work actionable. |
| Start, pause, resume, and complete | Record timing events in the current document for later export. |

## 5. Execution view

| Field or control | Purpose |
| --- | --- |
| Scope | Choose the full current document or one branch. |
| Ready-now list and parallel groups | Show fine-grained actions whose prerequisites are met and which may run together. |
| Required sequence and prerequisite links | Explain dependency order. |
| Waiting reason and conflict alert | Show unfinished prerequisites, decisions, blockers, errors, or dependency cycles. |

## 6. Decisions, errors, and blockers

| Field or control | Purpose |
| --- | --- |
| Affected action and item type | Locate each decision, error, blocker, or stop condition. |
| Question or problem, owner, and status | Show what needs resolution and by whom. |
| Decision options and selected answer | Choose the applicable conditional path. |
| Failed check, observed error, and recovery | Record what happened and how it was resolved. |
| Unblock condition and affected actions | Show what a resolution will make ready. |

## 7. Analytics dashboard

| Field or control | Purpose |
| --- | --- |
| Current-document scope and date range | Make clear that measures come from the open/imported JSON, not an account-wide database. |
| Completed root and subaction counts | Separate goal completion from descendant completion. |
| Deepest branch | Show its depth and a link into the current tree. |
| Elapsed and measured active time | Use recorded events; show unavailable when active-time data is missing. |
| Underlying actions and timestamps | Let the user inspect each measure. |

## 8. Configuration

| Field or control | Purpose |
| --- | --- |
| OpenAI API key entry | Provide one top-level control to save a key in an HTTP-only, same-site browser cookie. Never save it in the JSON document or on the server. |
| Configured state and validation error | Show whether generation can be attempted without displaying the key. |
| Replace and clear key | Replace the browser cookie with a new key or delete it. Reopening the page retains a saved key until it expires or is cleared. |

The browser sends the key to the app's key route when saving it and sends its HTTP-only cookie to app API routes. The generation route reads that cookie for each independent request. The server maintains no account or session and does not retain or log the key, prompt, or response. The browser never exports the key.

## 9. Agent

The prototype provides an Agent view tab with the action tree on the left and agent controls and conversation on the right. Selecting an action in the tree sets the branch the agent will update. The right panel includes a branch selector, instruction field, model choice, reviewable operations, questions, and an Apply button. Agent conversation entries are included in the downloaded document's history. The first implementation proposes child creation and changes to action text, context, grain, progress, estimates, and prerequisites; the rest of the controls below remain design requirements.

| Field or control | Purpose |
| --- | --- |
| Root and optional branch scope | Keep the agent focused on the open document. |
| Instruction and document history | Record the conversation and resulting actions in exportable local data. |
| Proposed actions and affected IDs | Let the user review edits before applying them. |
| Approve, revise, reject, and answer controls | Resolve user decisions and review generated or destructive changes. |
| Result, error, and timestamps | Show what changed or failed and include the history in the next JSON download. |
| Stop current run | Halt further operations while preserving already accepted changes in memory. |

The first external agent interface is a local CLI that reads and writes the same JSON format. The browser Agent screen operates on the currently open document. Moving changes between browser and CLI requires an explicit download and import; there is no hidden server synchronization.
