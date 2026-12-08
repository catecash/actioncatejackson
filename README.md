# utility-step-manager

Requirements for an app that helps a person turn a goal into a complete, navigable set of steps. The initial stack decision is in the [solution architecture](docs/SOLUTION_ARCHITECTURE.md); detailed product and technical design will follow.

The [acceptance criteria](docs/ACCEPTANCE_CRITERIA.md) provide a sample action tree and expected behavior for dependencies, decisions, text corrections, errors, blockers, and completion.

The saved item is a **task**: it holds the goal, its steps and substeps, decisions, dependencies, and progress.

## The problem

As a ChatGPT user, I repeatedly ask for the steps needed to achieve a goal, then ask for the substeps of each step. I continue down each branch until the work is detailed enough to do. Today I track the branches with screenshots and remember which part of the task I was exploring. That makes it easy to lose a step, repeat work, or leave a branch unfinished. After completing one detailed set of steps, I need a reliable way to return to the next step in the larger goal.

I also need to know which steps can happen at the same time and which must happen in sequence. A numbered list alone does not tell me the dependencies, the next available work, or the order required to finish the goal.

I do much of the coding through Codex agents. If the task exists only in a browser, an agent cannot reliably read the current branch, find ready work, or record progress in the same task I use. I would still have to copy steps into chats and reconcile the results by hand.

I also cannot easily see how much work I have finished, how deeply a task was broken down, or how long execution took. Screenshots of branches do not provide a reliable history for these measures.

I currently ask ChatGPT to propose each set of steps and substeps in a separate chat, then transfer the useful results into my own record. Without a configured model connection in the app, I would still repeat that chat and copying process for every branch.

I also want to ask an agent to operate the task for me from inside the app: create or expand tasks, inspect what is ready, record progress, and surface decisions or blockers. Without one visible interaction and action history, I would have to direct the agent in a separate chat and reconcile its changes with the app afterward.

## Desired outcome

Enter a goal, expand it into steps and substeps as deeply as needed, and keep the whole task in one place. At any point I can see the branch I am working on, what remains in other branches, what is ready to do now, and what is waiting on another step or a decision. Finishing a step leads me to the next available work without losing the larger goal. Authorized agents can use the same saved task when they do the coding.

## Requirements and how they solve the problem

| ID | Requirement | How it helps |
| --- | --- | --- |
| R1 | Start a task from a stated goal and its relevant context. Keep the goal visible as the root of the task. | Every branch stays connected to the outcome I am trying to achieve. |
| R2 | Represent steps, substeps, and deeper substeps at any needed depth. Give each step a stable identity, a clear outcome, and a way to tell when it is done. | I can drill down branch by branch without losing or confusing steps. |
| R3 | Let me expand one step at a time, inspect its ancestors and siblings, and return to the broader task or another unfinished branch. Remember my place when I leave and return. | This replaces screenshots and manual tracking while I work down a branch. |
| R4 | Save the task and progress so I can reopen them later. Preserve edits, completed steps, decisions, and unresolved questions. | I can continue a long goal across multiple sessions without reconstructing the tree. |
| R5 | Mark steps as unexpanded, ready, in progress, blocked, done, or no longer applicable. Show progress in a parent from the state of its required children, and do not treat an unfinished child as complete. | I can finish a detailed step set and confidently move to the next outstanding step. |
| R6 | Show where decomposition is still needed. Continue expanding known work until leaves are executable or explicitly identify missing information, a decision, or an external condition. Never present a task with unresolved branches as fully specified. | I can tell the difference between a usable step and a gap I still need to explore. |
| R7 | Record explicit dependencies between steps, including dependencies across different branches. Derive which steps are ready, which must run in sequence, and which can run in parallel. Display the prerequisite order and flag unknown or conflicting dependencies for review. | I can see the actual sequence of work and safely identify work that can happen at the same time. |
| R8 | After a step is completed or unblocked, update the ready set and show the next available steps without hiding other unfinished branches. | I do not need to manually search the tree for what to do next. |
| R9 | Identify decisions that need me or another named owner. Record the question, options when known, the chosen answer, and the steps each choice enables or blocks. | The task pauses at real choices instead of silently assuming an answer. |
| R10 | Represent conditional forks, including the condition that selects a path and whether paths are exclusive or all required. | I can follow the right branch when a result changes the required work. |
| R11 | Identify likely error points, validation checks, prerequisites, recovery paths, and stop conditions. State what would unblock a blocked step. | A failed check or missing access has a visible next action instead of becoming a forgotten dead end. |
| R12 | Allow the task to be revised as new facts, results, and decisions arrive while retaining completed work and the relationship of each step to the goal. | The tree can stay useful as a real task changes without making me start over. |
| R13 | Provide an agent-accessible CLI or MCP interface to the same saved tasks. Authorized agents must be able to read goals, steps, dependencies, decisions, and ready work, and record step progress or blockers through the same validation and access rules as the app. | Codex agents can take work from the current task and report results without me copying steps between chats or reconciling separate records. |
| R14 | Provide an analytics dashboard for completed tasks, the deepest task tree, and execution times. Record the status and timing events needed for these measures, let me choose a time period, and distinguish elapsed time from measured active work time. Show missing timing data rather than inventing a duration. | I can see progress and the effort tasks actually took, instead of reconstructing it from screenshots or chat history. |
| R15 | Provide a Configuration screen where each user can add, replace, and remove their own OpenAI API key. Use that key for user-requested generation of task steps and substeps, including deeper expansion of a selected branch. Show whether a key is configured and explain missing or failed credentials. Keep the key secret from other users, agents, browser storage, logs, and generated task content. Present generated structure for review before it changes the saved task. | I can generate the next level inside the task I am authoring, without repeatedly switching to ChatGPT and copying results between chats. |
| R16 | Provide an Agent screen where I can give an authorized agent a task-scoped instruction to use the same functions available through the app screens. Show the agent's proposed actions, results, questions, errors, and saved changes in an inspectable history. Require my answer for unresolved user decisions and review generated or destructive changes before applying them. Use the same authorization and validation rules as direct UI and CLI or MCP actions. | I can delegate task work without moving to a separate chat or losing track of what the agent changed. |

## Scope for the next pass

This document states the user problem and required behavior. The [solution architecture](docs/SOLUTION_ARCHITECTURE.md) records the single-runtime stack and screen map; [screen fields](docs/SCREEN_FIELDS.md) define the proposed contents and actions of each screen. Layouts, choice of CLI or MCP, persistence format, generation prompts and review flow, dependency inference method, execution features, and acceptance tests remain design decisions. Any automatically proposed decomposition or dependency should be reviewable; the app must make uncertainty visible rather than claim it knows every step or dependency.
