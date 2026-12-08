# Solution architecture

Status: design decisions for the first version. See the [requirements](../README.md) and [acceptance criteria](ACCEPTANCE_CRITERIA.md).

**Product language:** ARM means Action Relationship Management. A root action holds a goal and a tree of subactions. Actions can be coarse-grained or fine-grained; the latter cannot usefully be broken down further.

## Decisions

Build `actioncatejackson` as one TypeScript application using React and Next.js on Node.js. Keep the interactive action document in browser memory. Use stateless Next.js routes to save a user-provided OpenAI API key in an HTTP-only browser cookie and relay user-requested generation calls to OpenAI. There is **no application account, login, authentication or session library, server-maintained session, session cookie, database, server-side action store, or server-side user API-key store**. The key cookie is a browser-held credential, not an app login session. The user downloads a JSON document to keep progress and imports that file to continue. This amends the original key-handling decision in [ADR 0001](adr/0001-stateless-local-documents.md); see [ADR 0002](adr/0002-browser-held-api-key-cookie.md).

This avoids database and account infrastructure costs and avoids retaining goals, prompts, and action history on the app server. It does not remove the need to send relevant content to OpenAI when the user requests generation. The app must not log or persist those requests or responses. A ChatGPT subscription is not an app login; generation uses the user's separately supplied API key.

The first external agent interface is a **local CLI**. It reads and writes the same versioned JSON format as the browser and shares action-graph validation code. An MCP adapter may be added later, but neither interface requires an app account or server-held document.

## Data flow

```mermaid
flowchart LR
    User[User] --> Browser[React document in browser memory]
    File[(Local JSON file)] -->|import in browser| Browser
    Browser -->|download JSON| File
    Agent[Local agent] --> CLI[Local CLI]
    CLI <--> File
    Browser -->|save or clear key| KeyRoute[Key route]
    KeyRoute -->|HTTP-only cookie| Cookie[(Browser key cookie)]
    Cookie -->|sent with generation request| Route[Transient Next.js route]
    Browser -->|selected context| Route
    Route -->|generation request| AI[OpenAI API]
    AI -->|proposal| Route
    Route -->|proposal, never key| Browser
```

- **Current document:** The browser holds the goal, context on the root and each action, action tree, dependencies, decisions, progress, revision history, and view position in memory. No localStorage, IndexedDB, cookie, or server database silently becomes a second copy of the document.
- **Export:** Download a versioned JSON file containing the document and its history. The file excludes the API key. Show the filename and export time; warn when changes have not been exported before closing, replacing, or reloading the document.
- **Import:** Read the selected JSON file in the browser, validate its format and version, show a summary before replacing the current document, and never upload that file to the app server. Preserve stable action IDs and the saved last-visited branch. Invalid or unsupported files leave the current document intact.
- **CLI:** Read a user-provided JSON path, validate it with the shared domain rules, perform requested local action operations, and write an updated JSON file safely. The CLI does not call an app account or database. When it uses generation, the key comes from the agent's local environment for that invocation and is never written to JSON.
- **Key configuration:** A top-level control sends the user-entered key once to a key route, which sets an HTTP-only, same-site cookie with a 30-day maximum age. HTTPS deployments set the Secure attribute. The route can report only whether the cookie exists, replace it, or clear it. The server does not maintain a credential record or session.
- **Generation:** The browser sends the goal context and the context path from the root through the selected action with the key cookie for an immediate API call. ChatGPT merge uses the same path and existing children's context. Each request is self-contained: the route reads the cookie and request body, returns a proposal, and does not retain the key, prompt, response, or document. The response follows a versioned JSON template and is checked for shape and graph consistency before review. It proposes coarse/fine grain and estimated minutes with assumptions for each action; the user may override grain. Missing or rejected credentials leave the document unchanged. See the [generation workflow](GENERATION_WORKFLOW.md).
- **Operational logging:** Do not log request bodies, keys, prompts, response content, or imported/exported documents in the app, reverse proxy, traces, analytics, or error reports. Avoid background queues or request replay that would retain them. Log only non-content operational data needed to run the service.
- **Key exposure:** The key entry is briefly available to client code until the save request succeeds, then the input is cleared. The HTTP-only cookie is not readable by client JavaScript, but possession of the browser profile can still allow API use until the cookie expires or is cleared. Scope it to app API routes, use same-site protection, require HTTPS in deployment, and do not embed a shared key or add third-party scripts to the key-entry page. The key never appears in a URL or action export. See [OpenAI's API key safety guidance](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety).

The browser and CLI use the same plain TypeScript domain modules for tree operations, dependency cycles, ready-action calculation, conditional paths, correction previews, and JSON validation. The browser document and an exported file are two versions of the same user-controlled work; external edits become visible only after an explicit import.

## Proposed screens

These are user-facing places, not final routes or layouts. See [screen fields](SCREEN_FIELDS.md) for proposed controls.

| Screen | Main purpose | Requirements |
| --- | --- | --- |
| Start or import | Enter a goal and start a new in-memory document, or import a local JSON file. Show that progress is retained only after download. | R1, R4, R17 |
| Action authoring | Expand and revise the tree, dependencies, decisions, conditional paths, errors, and blockers; review generated proposals and corrected action text. | R2, R6, R7, R9–R12, R15 |
| Action workspace | Navigate the current tree, ancestors, siblings, and unfinished branches; resume the imported last-visited branch. | R3–R5, R8 |
| Action detail | Inspect status, prerequisites, results, blockers, and history; mark work complete or return to authoring. | R2, R5–R8, R11–R12 |
| Execution view | Show ready actions, required sequence, parallel groups, and reasons for waiting. | R7–R8 |
| Decisions, errors, and blockers | Answer questions, select paths, inspect errors, and record recovery or stop conditions. | R9–R11 |
| Analytics dashboard | Calculate completion counts, depth, and timing from the currently open document only. | R14 |
| Configuration | Save, replace, or clear the browser-held OpenAI API key from the top of the app and inspect generation errors without displaying the key. | R15 |
| Agent | Instruct an agent against the current document, review proposed changes, and keep its action history in the exportable document. | R13, R16 |

Export and import controls must remain reachable from the working views. There is no sign-in screen or server-saved list of user documents. The start screen may show a file picker, but it cannot list documents from a server.

## Status and analytics

Actions can be unexpanded, ready, in progress, blocked, done, or not applicable. A coarse-grained parent is complete only when its required applicable children are complete. Dependency edges can connect branches; reject cycles and show uncertain edges for review. A corrected action text can be simulated and compared without changing the current document; applying it records a revision and recalculates affected branches.

Analytics use only the open/imported document. Count completed root actions and subactions separately, show the deepest branch with root depth zero, and calculate elapsed time from recorded start and completion events. Show active time only when recorded work sessions or explicit entries support it. Do not imply account-wide or cross-file totals without multiple imported files and an explicit aggregation design.

## Deployment and data handling

Package the Next.js application as a container. Do not provision a database, persistent server volume, account service, session store, session signing secret, or server-held OpenAI credential. The key route sets a browser-held credential cookie; the generation route reads it and handles each request independently in memory. Neither route writes credentials or user content to server storage. Disable content logging and avoid temporary files. Uploaded JSON is read by the browser and is not sent to the route. Exported JSON is created in the browser and downloaded locally. The user can reopen the page while the key cookie is valid; the key is never included in an export.

## Remaining design work

- Define the versioned JSON schema, migration policy for older files, and safe-write behavior for the CLI.
- Define the exact local CLI commands and how an agent receives the path and API key for a single invocation.
- Define generation prompts, model selection, usage limits, and proposal review.
- Add executable tests for import/export round trips, key exclusion, cookie save/status/clear, stateless generation, no server retention, dependency order, decisions, correction preview, and error recovery.

## References

- [Next.js App Router](https://nextjs.org/docs/app)
- [Next.js backend guidance](https://nextjs.org/docs/app/guides/backend-for-frontend)
