# actioncatejackson

Action Relationship Management (ARM) helps a person turn a goal into a complete, navigable set of actions. The [solution architecture](docs/SOLUTION_ARCHITECTURE.md) records the current design decisions; the [acceptance criteria](docs/ACCEPTANCE_CRITERIA.md) give a sample action graph and expected behavior.

An **action** is the saved goal and its tree. Each child is also an action, or subaction. The tree retains decisions, dependencies, and progress.

## The problem

As a ChatGPT user, I repeatedly ask for the actions needed to achieve a goal, then ask for the subactions of each action. I continue down each branch until the work is detailed enough to do. Today I track the branches with screenshots and remember which part of the action I was exploring. That makes it easy to lose an action, repeat work, or leave a branch unfinished. After completing one detailed set of actions, I need a reliable way to return to the next action in the larger goal.

I also need to know which actions can happen at the same time and which must happen in sequence. A numbered list alone does not tell me the dependencies, the next available work, or the order required to finish the goal.

I do much of the coding through Codex agents. If the action exists only in a browser, an agent cannot reliably read the current branch, find ready work, or record progress in the same action I use. I would still have to copy actions into chats and reconcile the results by hand.

I also cannot easily see how much work I have finished, how deeply an action was broken down, or how long execution took. Screenshots of branches do not provide a reliable history for these measures.

I currently ask ChatGPT to propose each set of actions and subactions in a separate chat, then transfer the useful results into my own record. Without a configured model connection in ARM, I would still repeat that chat and copying process for every branch.

I also want to ask an agent to operate the action for me from inside the app: create or expand actions, inspect what is ready, record progress, and surface decisions or blockers. Without one visible interaction and action history, I would have to direct the agent in a separate chat and reconcile its changes with the app afterward.

Accounts, a database, and server storage would add cost and retain the goals and prompts people enter. I want to provide my own OpenAI API key and goal, work without signing in, download my action tree as a local JSON file, and import that file later to continue. The app must not save my goal, prompts, key, or action history on its server.

## Desired outcome

Enter a goal and an OpenAI API key without an account, expand the goal into actions and subactions, and keep the current tree in the browser while working. At any point I can see the current branch, remaining branches, ready work, and unresolved decisions. I can download a versioned JSON file and import it later to resume; the key is never included in that file. Agents can use the same local document through a CLI. The app server retains no user content.

## Requirements and how they solve the problem

| ID | Requirement | How it helps |
| --- | --- | --- |
| R1 | Start an action from a stated goal and its relevant context. Keep the goal visible as the root of the action. | Every branch stays connected to the outcome I am trying to achieve. |
| R2 | Represent trunk actions, subactions, and deeper subactions at any needed depth. Give each action a stable identity and classify it as coarse-grained or fine-grained. Let me override a generated grain classification while preserving the model's proposal and my choice. | I can drill down branch by branch without losing actions or accepting a decomposition level that does not fit my work. |
| R3 | Let me expand one action at a time, inspect its ancestors and siblings, and return to the broader action or another unfinished branch. Remember my place when I leave and return. | This replaces screenshots and manual tracking while I work down a branch. |
| R4 | Keep the open action document in browser memory. Let me download a versioned JSON file containing the goal, action tree, dependencies, decisions, progress, history, and last visited branch, then import it later. Do not save the document on the server or silently persist it in browser storage. | I can resume a long goal from a file I control without paying for server storage or leaving my prompts there. |
| R5 | Mark actions as unexpanded, ready, in progress, blocked, done, or no longer applicable. Show progress in a parent from the state of its required children, and do not treat an unfinished child as complete. | I can finish a detailed action set and confidently move to the next outstanding action. |
| R6 | Show where decomposition is still needed. Continue expanding known work until leaves are executable or explicitly identify missing information, a decision, or an external condition. Never present an action with unresolved branches as fully specified. | I can tell the difference between a usable action and a gap I still need to explore. |
| R7 | Record explicit dependencies between actions, including dependencies across different branches. Derive which actions are ready, which must run in sequence, and which can run in parallel. Display the prerequisite order and flag unknown or conflicting dependencies for review. | I can see the actual sequence of work and safely identify work that can happen at the same time. |
| R8 | After an action is completed or unblocked, update the ready set and show the next available actions without hiding other unfinished branches. | I do not need to manually search the tree for what to do next. |
| R9 | Identify decisions that need me or another named owner. Record the question, options when known, the chosen answer, and the actions each choice enables or blocks. | The action pauses at real choices instead of silently assuming an answer. |
| R10 | Represent conditional forks, including the condition that selects a path and whether paths are exclusive or all required. | I can follow the right branch when a result changes the required work. |
| R11 | Identify likely error points, validation checks, prerequisites, recovery paths, and stop conditions. State what would unblock a blocked action. | A failed check or missing access has a visible next action instead of becoming a forgotten dead end. |
| R12 | Let the user correct an action's text, simulate and compare the resulting tree without applying it, then apply or discard the correction. If applied, recalculate affected branches while retaining completed work and history. | I can explore a correction safely and keep the tree useful as the goal changes. |
| R13 | Provide a local CLI as the first external agent interface. It must read and update the same versioned JSON document format as the browser app and apply the same action and dependency validation rules. It must not require an account or server-side state. | Codex agents can work from a file I provide and return an updated file without copying branches between chats. |
| R14 | Provide an analytics dashboard for the currently open or imported document. Use its status and timing events for completed actions, deepest tree, and execution times; distinguish elapsed time from measured active work and show missing timing data. Do not imply cross-document totals when only one file is open. | I can inspect progress and effort from my own exported history without a central database. |
| R15 | Require the user to provide an OpenAI API key for requested action generation. Keep it only in browser-page memory, use it only for a self-contained transient API request, and exclude it from JSON exports, browser storage, server storage, sessions, cookies, and logs. Request structured JSON using a response template; validate it before review or use. Ask for estimated completion time and assumptions for each action, including trunk actions. Explain missing or failed credentials and review generated structure before changing the open document. | I can generate parseable actions and inspect their estimates without creating an account or leaving my key and prompts in the app's storage. |
| R16 | Provide an Agent screen for action-scoped instructions against the currently open document. Show proposals, results, questions, errors, and changes in document history; require user answers for decisions and review generated or destructive changes. Use the same domain validation as the UI and local CLI. | I can delegate work and export its history without a separate account or server record. |
| R17 | Show that work exists only in the current browser page until I download JSON. Warn before closing or replacing an unexported document, and validate the format and version on import without sending the file to the app server. | I do not lose progress by assuming the app saved it, and I control which local file becomes the source of truth. |

## Scope for the next pass

The [solution architecture](docs/SOLUTION_ARCHITECTURE.md) records the single-runtime stack, stateless generation boundary, local-file workflow, and screen map. [Screen fields](docs/SCREEN_FIELDS.md) define proposed contents and actions. The [generation workflow](docs/GENERATION_WORKFLOW.md) supplies a response template and reviewed sample graph. The initial decisions are **no accounts, no server sessions, no database, no server-side user-content storage, and local CLI first**. The final durable-file schema, generation prompts, dependency inference method, and executable application tests remain design work. Automatically proposed decomposition and dependencies must remain reviewable.
