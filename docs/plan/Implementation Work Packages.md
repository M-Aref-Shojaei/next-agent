---
title: Implementation Work Packages
tags: [plan, implementation, hermes]
status: planned
---

# Implementation work packages

This handoff defines the work to implement the [approved product scope](../Product.md) through small, independently verifiable changes. The [Task Tracker](Task%20Tracker.md) owns parent outcomes and approvals. The package dependencies below govern when a specialist can start. The earlier implementation record is available in [Repository Reference](../reference/Repository%20Reference.md).

## Start and coordination

1. Start **V1-01-A**. It records the baseline and decisions about the runtime, reusable code, and project contracts. Keep implementation work dependent on the resulting approval.
2. **MOB-01-A** can run as a separate read-only feasibility investigation while V1-01-A is in progress. Its scope is the first-party phone connection and operating-system notifications. Give neither spike production coding work.
3. Once **V1-01-B** is independently verified, specialists can start Notes, Design, Sources, and Workflows in separate worktrees. Keep one owner for shared project contracts and navigation. Agent execution and phone task submission also require the task and permission contracts identified on their cards.
4. Open one focused review per card. Record specialist, branch, expected result, tests, and blockers in the [execution queue](Task%20Tracker.md#execution-queue). Resolve scope changes before parallel work moves onto shared files.

For implementation, identify the existing implementation or licensed upstream source first. Record its pin, license, attribution, and local changes in the normal repo records. Give the owner the alternatives when available implementations do not fit. Keep the product to the five first-party capabilities and mobile access under Agent. Push notifications may use the approved operating-system delivery path. Historic external app or adapter plans provide context only.

## Hermes specialist roster

If the curated Hermes specialist catalog is installed, use the matching aliases for actual delegation. The catalog belongs to the Hermes environment that runs these cards. The product’s own pilot catalog is tracked under AGT-01-A.

| Work | Hermes aliases |
|---|---|
| Planning and implementation | `project-planner`, `software-architect`, `software-engineer`, `workflow-designer`, `devops` |
| Evidence and review | `research-synthesist`, `code-reviewer` for independent or defensive review, `qa` |
| Design and communication | `product-designer`, `communications`, `support` |
| Subject specialties | `accounting`, `seo`, `geo`, `teacher`, `instructor` |

## Foundation and task lifecycle

### V1-01-A — Agree on the implementation baseline

- **Specialists** — Project planner and software engineer. Use a code reviewer for the final recommendation. **Depends on** — None.
- **Deliverable** — A decision record that inventories existing project storage, task lifecycle, permissions, lead-agent execution, and UI boundaries. Identify what can be reused, what needs adaptation, who owns each contract, and what decision still needs approval. Provide expected tests and the baseline results that can be reproduced.
- **Done when** — The owner approves a named baseline and the scope boundaries in [Architecture and safeguards](../architecture/Architecture.md). The record includes the inspected revision, implementation choices and alternatives, pin and attribution where applicable, and a verification plan. This spike changes documentation only.

### V1-01-B — Establish project ownership and isolation

- **Specialists** — Software engineer and code reviewer. **Depends on** — V1-01-A.
- **Deliverable** — One project identity and authorization boundary for client requests. Define artifact ownership and stable references consumed by Notes, Design, Sources, and Workflows.
- **Done when** — Two projects can use the same local names while each request reads only authorized data. Deny a mismatched project identifier and an unauthorized cross-project link. Existing approved read and save paths still work.

### V1-01-C — Record tasks once and track their lifecycle

- **Specialists** — Software engineer and QA specialist. **Depends on** — V1-01-B.
- **Deliverable** — Desktop task submission, durable acceptance, task state and cancellation using the approved contract. Record the project and source client for each accepted request.
- **Done when** — A retry returns the existing task ID, a rejected request creates no task, and a restart reloads the accepted task state. Cancelling an active task updates its state, and a completion racing with cancellation retains the actual terminal outcome.

### V1-01-D — Enforce scoped permissions and approvals

- **Specialists** — Software engineer and independent code reviewer. **Depends on** — V1-01-C.
- **Deliverable** — One permission and approval boundary for desktop requests, paired-phone requests, and delegated work. Connect decisions to task history.
- **Done when** — An allowed action succeeds, a denied action causes no change, and a child cannot exceed the parent or project scope. Tool parameters and notification or diagnostic records contain only the authorized minimal data.

## Agent and specialists

### AGT-01-A — Define the pilot catalog

- **Specialists** — Project planner, communications specialist, and code reviewer. **Depends on** — V1-01-A.
- **Deliverable** — A small catalog for the pilot with named planning, evidence review, design, coding, and review roles. Give each role a purpose, example requests, tool scope, expected work output, and a stable identifier.
- **Done when** — Each profile passes schema validation and a reviewer can map pilot requests to one or more distinct specialists. Overlap, unavailable skills, and ambiguous requests have a documented handling rule.

### AGT-01-B — Route and delegate requests on demand

- **Specialists** — Software engineer and project planner. **Depends on** — AGT-01-A, V1-01-D.
- **Deliverable** — Connect the lead agent to the pilot catalog and task boundary. Load selected role instructions only. Support one direct assignment, grouped independent work, and handoff from a completed prerequisite to a downstream specialist.
- **Done when** — Fixture-based requests select the intended roles. A dependent child receives the relevant evidence, irrelevant role instructions remain unloaded, unavailable tools and failed specialists are surfaced, and a denied action stays denied.

### AGT-01-C — Show task progress and combine results

- **Specialists** — Software engineer, designer, and code reviewer. **Depends on** — AGT-01-B.
- **Deliverable** — Show contributors, handoffs, approvals, cancellation, partial failure, and the final joined result in the project task history.
- **Done when** — The desktop shows a successful multi-step task and a partial-failure task accurately. Reopening retains the result and supporting evidence. Keyboard users can review contributors and status, and a repeated event does not duplicate entries.

### AGT-01-D — Connect specialists to pilot project artifacts

- **Specialists** — Software engineer, research specialist, designer, and code reviewer. **Depends on** — AGT-01-C, NOTE-01-B, DSN-01-B, SRC-01-C.
- **Deliverable** — Connect the lead and relevant specialists to authorized first-party Sources passages, Design prototype actions, and Notes references for the pilot. Use the same permission boundary and stable artifact references as the desktop.
- **Done when** — An authorized agent request cites actual passages and produces or updates a reviewable prototype. The user can open both artifacts and link the decision in Notes. A denied or cross-project operation leaves the project unchanged. A missing artifact or unavailable tool is shown as a concrete failure.

## Notes

### NOTE-01-A — Save and reopen project notes

- **Specialists** — Software engineer. **Depends on** — V1-01-B.
- **Deliverable** — A project-scoped note creation, editing, and persistence path using the approved storage decision. Handle unsaved or conflicting edits explicitly.
- **Done when** — A note preserves content across reopen, a failed save keeps the draft recoverable, and identically named notes from two projects remain separate.

### NOTE-01-B — Add note links, backlinks, and graph navigation

- **Specialists** — Software engineer and designer. **Depends on** — NOTE-01-A.
- **Deliverable** — Search, stable artifact links, backlinks, and a graph or equivalent navigable view. Expose useful states for empty searches and missing links.
- **Done when** — Renaming a linked note preserves its reference, a broken link is reported, and a note can point to an authorized project artifact. Search and graph results stay scoped to the current project.

## Design

### DSN-01-A — Save screens and edit prototype links

- **Specialists** — Product designer and software engineer. **Depends on** — V1-01-B.
- **Deliverable** — A saved prototype with screens and connections. Reuse shared design components and tokens while keeping artifact identifiers stable.
- **Done when** — Edit, save, and reopen a three-screen prototype with two different destinations and recover its interactions, screen content, and layout. Cross-project references are refused.

### DSN-01-B — Play prototypes and report broken connections

- **Specialists** — Product designer, QA specialist, and code reviewer. **Depends on** — DSN-01-A.
- **Deliverable** — Keyboard-operable playback, broken-link and unreachable-screen feedback, and a place to record review findings.
- **Done when** — Exercise both branches, identify and repair a missing destination, recover from an unreachable screen, and walk the prototype using keyboard navigation. Capture the UI evidence in the repo’s review record.

## Sources

### SRC-01-A — Add and track evidence in a project

- **Specialists** — Software engineer and research specialist. **Depends on** — V1-01-B.
- **Deliverable** — Local file or pasted-text ingestion with processing status, stable references, revision and removal behavior, and explicit error reporting for unsupported material.
- **Done when** — Two sources can be added, opened, revised, and removed in their project. An unreadable or unsupported source has a useful error. Another project cannot retrieve the sources.

### SRC-01-B — Retrieve evidence and build cited answers

- **Specialists** — Software engineer and research specialist. **Depends on** — SRC-01-A.
- **Deliverable** — Evidence retrieval and a response that links material claims to identifiable passages. Reflect conflicting evidence and insufficient evidence in the output.
- **Done when** — A known supported question cites the correct passages, conflicting sources appear with both citations, and a question with no supporting passage is flagged. Similar evidence from a second project never appears in the response.

### SRC-01-C — Let people verify and revisit citations

- **Specialists** — Designer, QA specialist, and SEO or generative-search specialist for source-quality review. **Depends on** — SRC-01-B.
- **Deliverable** — Display evidence state, open cited passages from the answer, and distinguish previous evidence after revisions or removal.
- **Done when** — Open each cited passage from the answer using keyboard navigation. After revising or removing a source, a new answer uses the current evidence and the old citation displays its stale or removed state.

## Workflows

### WF-01-A — Save and edit a branched workflow

- **Specialists** — Software engineer and product designer. **Depends on** — V1-01-B.
- **Deliverable** — An editable visual workflow with a stable saved format for steps, connections, conditions, and layout.
- **Done when** — Create, save, reopen, and edit a three-step branched workflow. Its steps and layout are unchanged on reopen and another project cannot access it.

### WF-01-B — Validate structure before execution

- **Specialists** — Software engineer and QA specialist. **Depends on** — WF-01-A.
- **Deliverable** — Validation feedback located on the affected step or connection. Use the same validation contract for the editor and runner.
- **Done when** — Separate fixtures catch a missing input, broken connection, unreachable step, and invalid cycle. A valid branch passes. Invalid workflows remain editable and cannot start executing.

### WF-02-A — Run a controlled workflow with traceable results

- **Specialists** — Software engineer, DevOps specialist, and code reviewer. **Depends on** — WF-01-B, AGT-01-C.
- **Deliverable** — Run one controlled project workflow with an authorized specialist, step and branch status, retained results, human approval where needed, and visible cancellation and failure.
- **Done when** — One run takes the correct branch and completes, another pauses for approval, and cancelled and failed runs retain their existing evidence. Unsupported retry cases are visible and do not repeat actions silently.

## Phone access under Agent

### MOB-01-A — Choose the phone connection and notification pilot

- **Specialists** — DevOps specialist, software engineer, and security reviewer. **Depends on** — None for this read-only spike.
- **Deliverable** — A decision record comparing a same-network pilot with later remote access. Document supported devices, paired access and revocation, how platform background notifications would be delivered, privacy constraints, and operating assumptions. Include an authorized test-device plan.
- **Done when** — The owner approves the pilot transport and platform notification route. The record distinguishes supported reachability and background behavior from deferred support. The spike changes documentation only.

### MOB-01-B — Pair and revoke devices

- **Specialists** — Software engineer, DevOps specialist, and independent code reviewer. **Depends on** — MOB-01-A, V1-01-D.
- **Deliverable** — Desktop-confirmed, time-limited pairing on the approved transport. Store revocable device access and expose which devices are paired.
- **Done when** — An authorized phone pairs after desktop confirmation. Expired and unconfirmed requests fail. A revoked device loses access and cannot use its prior pairing credential. Check the behavior on a supported test device.

### MOB-01-C — Submit, observe, and cancel a task from a phone

- **Specialists** — Software engineer, product designer, and support specialist. **Depends on** — MOB-01-B, AGT-01-C.
- **Deliverable** — A paired phone selects an authorized project and submits work to the same lead agent. Show acknowledgment, last known state, explicit retry, and cancellation acknowledgment. Desktop retains execution and approval.
- **Done when** — Drop the connection before and after acknowledgment. A lost response cannot create two accepted tasks, work can continue on a running desktop, and the phone reconciles on reconnect. An expired or revoked device cannot submit or view projects.

### MOB-02-A — Produce minimal notification events

- **Specialists** — Software engineer and independent code reviewer. **Depends on** — MOB-01-C.
- **Deliverable** — Emit task-finished, task-failed, and needs-attention events containing the minimum data needed for delivery and authorized navigation.
- **Done when** — Each transition yields the expected minimal event once. Payloads omit private task details and project content. Revoked devices receive no new events. Opening a task from an event requires authorization.

### MOB-02-B — Deliver and verify notifications on a phone

- **Specialists** — DevOps specialist, QA specialist, and support specialist. **Depends on** — MOB-02-A.
- **Deliverable** — Implement approved operating-system notification delivery, deep navigation to the task, and handling for denied permission and delivery failure.
- **Done when** — On a supported device, demonstrate foreground and background updates, safe lock-screen content, correct task navigation, permission-denied behavior, and revoked-device exclusion. Document what happens when the desktop cannot be reached.

## Pilot, rollout, and catalog expansion

### V1-02-A — Prepare a repeatable pilot walkthrough

- **Specialists** — Project planner, instructor, teacher, and support specialist. **Depends on** — AGT-01-D, WF-02-A, MOB-02-B.
- **Deliverable** — A sample project with safe synthetic evidence and an operator walkthrough for the [first workflow](../Product.md#a-complete-first-workflow). Include expected outputs, recovery points, and the criteria for a successful run.
- **Done when** — A second person can follow the steps and identify the expected cited evidence, linked note, prototype branch, workflow result, and phone update. The walkthrough includes an offline or disconnected step and its expected state.

### V1-02-B — Run independent end-to-end acceptance

- **Specialists** — QA specialist, code reviewer, and DevOps specialist. **Depends on** — V1-02-A.
- **Deliverable** — Execute the walkthrough in the actual desktop and phone UIs. Record revision, commands, results, accessibility observations, device coverage, remaining gaps, and release decision needed.
- **Done when** — Evidence covers all five capabilities and phone access. Each supporting check is reported as passed, failed, or blocked. The owner can review the approval decision against that evidence.

### AGT-02-A — Expand and review the specialist catalog

- **Specialists** — Project planner and communications specialist. Compare role briefs with accounting, SEO, generative-search optimization, coding, review, design, teaching, instruction, DevOps, and support specialists. **Depends on** — V1-02-B.
- **Deliverable** — At least 80 distinct named profiles with scope, representative requests, review status, and applicable provenance. Include escalation boundaries where a role needs judgment beyond its task scope.
- **Done when** — Catalog validation rejects duplicates and incomplete profiles. Role reviewers check realistic synthetic requests. The large catalog remains discoverable while only selected bodies are loaded.

### AGT-02-B — Measure routing quality and dispatch time

- **Specialists** — QA specialist, DevOps specialist, and code reviewer. **Depends on** — AGT-02-A.
- **Deliverable** — Compare the pilot and expanded catalogs on the same recorded request set. Record expected and actual role selection, ambiguous cases, dispatch and completion timing, and failure handling.
- **Done when** — Evidence covers representative specialties, multi-role requests, missing tools, and ambiguous requests. Report any scope mistake or routing regression with a reproducible case and review disposition.

## Verification and handoff

Start with the exact package fixture. For changes in the current repository, use `pnpm verify` and `make check`, and run the test suite for each affected layer. Where applicable, use `pnpm --filter @next-agent/desktop check`, `pnpm --filter @next-agent/desktop build`, and `pnpm test:rust`. Record focused UI acceptance in [UI test history](UiTestResults.md). Record the real device and transport used for mobile checks. Update expectations from an approved implementation baseline before using different commands.

**Copy into Hermes**

> Start package **V1-01-A** in `docs/plan/Implementation Work Packages.md`. Read `AGENTS.md`, the product white paper, architecture safeguards, and the active task tracker. Use the `project-planner` and `software-engineer` specialist agents to inspect the approved documentation branch and current checkout. Identify reusable project, task, permission, and lead-agent boundaries. Return a decision record with candidate implementations, provenance, scope, risks, and focused verification commands. Have `code-reviewer` check the recommendation independently. Treat this first package as a read-only implementation investigation and submit its decision record for approval. Report the work package ID, reviewed revision, evidence, and exact next unblocker.
