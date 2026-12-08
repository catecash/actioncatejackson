# Acceptance criteria: sample action graph

This document supplies a concrete example for [set acceptance criteria](https://github.com/catecash/actioncatejackson/issues/1). It describes expected product behavior; it is not an implementation or a claim that generated actions are always exhaustive. The examples correspond to sub-issues [1.1–1.8](https://github.com/catecash/actioncatejackson/issues/1).

Under the [local-file architecture](SOLUTION_ARCHITECTURE.md), “save” while the page is open means changing the in-memory document. Durable progress requires downloading JSON; “reopen” means importing that file. No app account, server session, or server-side document store exists.

## 1.1–1.2 Sample goal and action tree

**Goal:** Publish a usable public documentation site for Action Relationship Management (ARM). The site must contain an overview and a macOS quickstart, pass link and accessibility checks, and have a working public URL. The sample starts with no content, site, or hosting configuration. A person with repository access can do the writing and site work; the user must choose the hosting route.

The root is depth 0. The tree reaches depth 3 and includes coarse-grained actions containing coarse-grained actions, fine-grained actions, or both. IDs stay stable when text or order changes.

| ID | Parent | Grain | Action text |
| --- | --- | --- | --- |
| A0 | — | Coarse | Publish the public ARM documentation site. |
| A1 | A0 | Coarse | Prepare documentation. |
| A1.1 | A1 | Coarse | Author reader content. |
| A1.1.1 | A1.1 | Fine | Write the overview. |
| A1.1.2 | A1.1 | Fine | Write the macOS quickstart. |
| A1.2 | A1 | Fine | Review the overview and quickstart. |
| A2 | A0 | Coarse | Prepare the site. |
| A2.1 | A2 | Coarse | Build the static site. |
| A2.1.1 | A2.1 | Fine | Create the site skeleton. |
| A2.1.2 | A2.1 | Fine | Integrate the reviewed content. |
| A2.2 | A2 | Coarse | Configure hosting. |
| A2.2.1 | A2.2 | Fine | Obtain access to the chosen host. |
| A2.2.2 | A2.2 | Fine | Configure GitHub Pages. |
| A2.2.3 | A2.2 | Fine | Configure the managed host. |
| A3 | A0 | Coarse | Validate and release the site. |
| A3.1 | A3 | Coarse | Validate the release candidate. |
| A3.1.1 | A3.1 | Fine | Check all links on the candidate site. |
| A3.1.2 | A3.1 | Fine | Run the accessibility check. |
| A3.2 | A3 | Fine | Publish the site publicly. |
| A3.3 | A3 | Fine | Check the published URL. |

The host-specific actions are **exclusive alternatives**. Only the selected one is required. An action marked fine-grained is executable as written when ready; breaking it down further would not help this example. The labels describe useful decomposition, not estimated effort or a fixed maximum tree depth.

## 1.3 Sequence and parallel work

An edge `X → Y` means **Y requires X to be complete**. Parentage alone does not impose order on siblings.

| Prerequisite | Dependent action | Reason |
| --- | --- | --- |
| A1.1.1 and A1.1.2 | A1.2 | Both documents must exist before review. |
| A1.2 and A2.1.1 | A2.1.2 | Integration needs reviewed content and a site skeleton. |
| Hosting decision D1 | A2.2.1 | Access must be requested for the chosen route. |
| A2.2.1 | Selected A2.2.2 or A2.2.3 | Configuration requires host access. |
| A2.1.2 and selected hosting action | A3.1.1 and A3.1.2 | The candidate site must be available for checks. |
| A3.1.1 and A3.1.2 | A3.2 | Publication waits for both checks. |
| A3.2 | A3.3 | The public URL cannot be checked before publication. |

Initially, A1.1.1, A1.1.2, and A2.1.1 are ready together and can run in parallel. After the user answers D1, A2.2.1 may run alongside unfinished content or skeleton work. A3.1.1 and A3.1.2 can run in parallel after their shared prerequisites complete. The product must show prerequisite reasons for waiting actions and must not infer an order between independent siblings. Completing or blocking an action recalculates the ready set without hiding other branches.

## 1.4 User decision and conditional paths

**D1: Where should the public documentation site be hosted?** The user owns this decision. The options are **GitHub Pages** and **managed host**. Until the user chooses, A2.2.1, A2.2.2, and A2.2.3 wait for the decision; content and site-skeleton work remain available.

- If the user chooses GitHub Pages, A2.2.2 becomes the required configuration action and A2.2.3 becomes not applicable.
- If the user chooses the managed host, A2.2.3 becomes required and A2.2.2 becomes not applicable.
- Changing the answer re-evaluates the selected path and its dependents. Existing completed work and the earlier answer remain in history; the product flags any conflicting completed host work for review instead of silently deleting it.

The decision record shows the question, owner, options, answer, affected actions, and time answered. The parent A2.2 cannot complete while D1 is unanswered or its selected child is unfinished. An unselected alternative is not counted as unfinished required work.

## 1.5 Correction to action text, simulation, comparison, and apply

The user proposes changing the **text of A1.1.2** from “Write the macOS quickstart” to “Write quickstarts for macOS and Linux.” This is a correction to an existing action, not a new unrelated instruction.

The user can simulate that text correction without saving it. The preview retains A1.1.2's identity and proposes changing it to coarse-grained with two fine-grained children: “Write the macOS quickstart” and “Write the Linux quickstart.” It shows a before/after comparison of the action text, grain, children, A1.2's prerequisites, and affected readiness. The preview identifies new IDs as provisional. Unaffected branches, including A2.1.1 and hosting, remain unchanged.

Discarding the preview leaves the saved text, tree, statuses, decision, and ready set unchanged. Applying the correction saves the revised text and only the child changes the user accepted, records a new revision, and reruns expansion and dependency/readiness analysis for the affected branch. A1.2 now waits for both quickstarts and the overview. Completed macOS work is retained as history or reusable evidence; it does not silently complete the new parent or Linux child. If the user applies only the text and declines the proposed children, A1.1.2 needs expansion. Simulation and application do not execute publication or any other external action.

## 1.6 Errors and blockers

| Case | Detection and display | Resolution and effect |
| --- | --- | --- |
| **E1: broken link** during A3.1.1 | The link check reports a 404, identifies the URL and affected action, and records the failed check as an error. A3.1.1 cannot complete, so A3.2 waits. A3.1.2 may continue independently. | Correct the link or site base path and rerun the check. Clear the error only after the check passes; then recalculate readiness. |
| **B1: missing host permission** during A2.2.1 | The user or agent records the missing permission, owner, affected host action, and unblock condition. A2.2.1 is blocked; the selected host configuration and release wait. Documentation work remains available. | A repository or host administrator grants access and the permission is verified. Resolve the blocker, then recalculate readiness. If access cannot be obtained, stop the release path or return D1 to the user for another hosting choice. |

An error is an observed failed operation or check; a blocker is a condition preventing progress. Either may cause an action to wait, but neither is silently treated as completed. Each record remains visible in the action history after resolution.

## 1.7 Granularity, expansion, readiness, and completion

- **Coarse-grained:** The action contains other coarse-grained actions, fine-grained actions, or both. A1 is an example with coarse child A1.1 and fine child A1.2. A coarse-grained action may be fully expanded even while its children are unfinished.
- **Fine-grained:** The action cannot usefully be broken down further. A1.1.1 is an example. Being fine-grained does not mean it is ready or complete.
- **Needs expansion:** The action's text or known work is too broad to execute confidently, its required children are incomplete as a description of the work, or an applied correction introduces work that has not been decomposed. This is an expansion state, separate from waiting on a known dependency or decision. A1.1.2 needs expansion if the user applies the macOS-and-Linux text without accepting children.
- **Ready:** The action is fine-grained, lies on an applicable path, has all required prerequisites complete, has no unanswered decision affecting it, and has no unresolved error or blocker preventing it. A1.1.1 is initially ready; A2.2.2 is not ready while D1 is unanswered. A coarse-grained parent can show that it contains ready descendants, but is not itself an executable leaf.
- **Complete:** The required work has a recorded result and its relevant check has passed. A coarse-grained action is complete only when all applicable required children are complete, with its decisions resolved and no blocking error; an excluded conditional child does not prevent completion. A0 cannot be complete before A3.3 confirms the public URL.

An action can move from ready to blocked or back when facts change. A correction or changed decision can reopen a previously completed parent for review without erasing its history. The product must distinguish “not applicable” from “done.”

## 1.8 Expected product results for later acceptance tests

| Scenario | Input or event | Expected observable result |
| --- | --- | --- |
| AC-01 Tree depth and navigation | Create A0 and its sample descendants, download JSON, then import it and reopen A1.1.2. | Stable IDs and parent paths remain intact through depth 3. The user sees A0 → A1 → A1.1 → A1.1.2 and can return to unfinished siblings without screenshots. |
| AC-02 Dependencies | Save the prerequisite edges, then complete A1.1.1, A1.1.2, and A1.2 in turn. | The ready list initially includes A1.1.1, A1.1.2, and A2.1.1. A1.2 appears only after both documents complete; A2.1.2 appears only after A1.2 and A2.1.1 complete. Waiting reasons name unmet prerequisites. |
| AC-03 Parallel work | Leave A1.1.1, A1.1.2, and A2.1.1 unfinished with no edges between them. | The execution view groups them as concurrently available and does not invent a sequence. |
| AC-04 Decision and fork | Leave D1 unanswered, then choose GitHub Pages. | Host actions wait while D1 is open. After the answer, A2.2.2 is the required path and A2.2.3 is not applicable; the latter does not block A2.2 or A0 completion. |
| AC-05 Correction preview | Propose the macOS-and-Linux text for A1.1.2, preview it, then discard it. | The comparison shows the proposed children and affected prerequisites. No saved text, child, status, or readiness change occurs after discard. |
| AC-06 Correction apply | Propose the same text and apply it with both reviewed children. | A new revision preserves A1.1.2's identity, adds the accepted children, re-evaluates A1.2, and leaves unrelated branches unchanged. Applying only the text marks A1.1.2 as needing expansion. |
| AC-07 Error and blocker | Record E1's 404 and B1's missing permission, then resolve each with its stated evidence. | Affected actions show the error or blocker and waiting reason; independent actions remain ready. Release stays unavailable until the link check passes and hosting access is verified. Resolution remains in history and triggers a ready-set recalculation. |
| AC-08 Grain and completion | Mark A1.1.1 done while A1.1.2 is unfinished; later complete all required children and A3.3. | A1 remains coarse-grained and unfinished while a required child is unfinished. Fine-grained actions can be ready independently. Required parents roll up to complete only after applicable children and checks are complete; unselected hosting work is excluded. |
| AC-09 Local round trip | Download the current document as JSON, close the page, and import it after reopening the app. Also try an invalid or unsupported file. | The valid file restores the tree, IDs, decisions, statuses, history, and last-visited branch. An invalid file leaves the current document unchanged. No file content is uploaded to the app server, and unexported changes trigger a warning. |
| AC-10 Saved key and stateless generation | Save an OpenAI API key at the top, request generation on two branches, download JSON, and reopen the page. Then clear the key. | Each generation request uses the HTTP-only key cookie without a server session. The saved-key indicator returns after reopening; the key is absent from JSON, action-document storage, server storage, and logs. Clearing the key removes the cookie and blocks further generation until another key is saved. A missing or rejected key leaves the document unchanged and shows an error. |
| AC-11 Grain override | ChatGPT proposes A1.2 as coarse-grained; the user changes it to fine-grained. | The tree retains both the model proposal and the user's effective classification. A1.2 is treated as a fine-grained action with no required child expansion. Changing an action with existing children to fine-grained prompts a child review. |
| AC-12 Structured response and estimate | Generate trunk actions and expand each coarse-grained branch using the versioned JSON response template. Submit a malformed response and a response with a dependency cycle. | Every accepted action has an estimated time in minutes with assumptions and stable relationships. Valid responses are reviewed before import; malformed or contradictory responses are rejected without changing the document. Estimates remain distinct from measured execution time. |

These scenarios define expected behavior for later executable tests. They do not assert that the application or tests have been implemented.
