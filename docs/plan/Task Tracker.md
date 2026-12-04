---
title: Task Tracker
tags: [plan, tracking]
status: live
---

# Task Tracker

Track delivery of the [approved product scope](../Product.md). Each row describes target behavior. Record implementation evidence and a reviewer’s decision before changing a product task to verified.

| ID | Task | Depends on | Status | Acceptance evidence | Approved |
|---|---|---|---|---|---|
| DOC-01 | Publish the approved documentation rewrite | — | In review | Owner approved groups A–E. Independent review and documentation link checks passed. `pnpm verify` passed 514 tests with 7 skipped. `make check`, desktop type check, and frontend build passed. | Scope approved |
| DOC-02 | Prepare the [Hermes implementation work packages](Implementation%20Work%20Packages.md) | DOC-01 | In review | Every delivery item has a specialist, prerequisite, bounded deliverable, and acceptance evidence. Verify package links and dependencies before handoff. | ☐ |
| V1-01 | Define project, task, and permission boundaries | — | Planned | Two projects remain isolated. Accepted tasks are recorded once. Approvals and cancellation follow an observable lifecycle. | ☐ |
| AGT-01 | Route ordinary requests to named specialists | V1-01 | Planned | One request selects the correct specialist. A multi-step request hands off evidence and returns combined results. Unavailable tools and child failures are visible. Authorized specialists can work with pilot project sources and designs. | ☐ |
| AGT-02 | Expand the specialist catalog | AGT-01, V1-02 | Planned | At least 80 reviewed profiles. Compare routing and dispatch timing with the smaller catalog. Load only selected specialist bodies. | ☐ |
| NOTE-01 | Deliver linked project notes | V1-01 | Planned | Search, note links, and graph are scoped to a project. Saved edits reopen consistently. | ☐ |
| DSN-01 | Deliver screens and clickable prototypes | V1-01 | Planned | A saved branched prototype reopens, works by keyboard, and identifies broken connections. | ☐ |
| SRC-01 | Deliver evidence-grounded answers | V1-01 | Planned | Cite supporting passages, present contradictory evidence, flag unsupported claims, and demonstrate project isolation. | ☐ |
| WF-01 | Deliver visual workflow editing and validation | V1-01 | Planned | Save and reopen a branched workflow and show validation problems at the affected steps. | ☐ |
| WF-02 | Verify workflow execution | WF-01, AGT-01 | Planned | A controlled run records results and pauses for approvals. Cancellation and failure states are observable. | ☐ |
| MOB-01 | Pair a phone and manage tasks | V1-01, AGT-01 | Planned | Pair, revoke, submit a task once, recover from disconnect, and confirm cancellation or the actual final state. | ☐ |
| MOB-02 | Deliver phone notifications | MOB-01 | Planned | On supported devices, verify foreground and background task updates, denied notification permission, and safe lock-screen content. | ☐ |
| V1-02 | Verify the complete first workflow | AGT-01, NOTE-01, DSN-01, SRC-01, WF-02, MOB-02 | Planned | Verify the end-to-end sequence in the white paper with the actual UI. Record checks and known gaps for release review. | ☐ |

Start with the [implementation work packages](Implementation%20Work%20Packages.md) to assign work to Hermes specialists. See the [roadmap](Roadmap.md) for sequencing and the [previous tracker](Previous%20Task%20Tracker.md) for earlier task IDs, verification evidence, and dispositions.

## Execution queue

Claim a ready card by recording the assignee and changing its status to In progress. Use the card’s acceptance criteria to close it. The mobile feasibility spike is read-only and can start before its parent delivery dependencies.

| Package | Depends on | Suggested lead | Status | Assignee and evidence |
|---|---|---|---|---|
| [V1-01-A](Implementation%20Work%20Packages.md#v1-01-a--agree-on-the-implementation-baseline) | — | Project planner | Ready | — |
| [V1-01-B](Implementation%20Work%20Packages.md#v1-01-b--establish-project-ownership-and-isolation) | V1-01-A | Software engineer | Planned | — |
| [V1-01-C](Implementation%20Work%20Packages.md#v1-01-c--record-tasks-once-and-track-their-lifecycle) | V1-01-B | Software engineer | Planned | — |
| [V1-01-D](Implementation%20Work%20Packages.md#v1-01-d--enforce-scoped-permissions-and-approvals) | V1-01-C | Software engineer | Planned | — |
| [AGT-01-A](Implementation%20Work%20Packages.md#agt-01-a--define-the-pilot-catalog) | V1-01-A | Project planner | Planned | — |
| [AGT-01-B](Implementation%20Work%20Packages.md#agt-01-b--route-and-delegate-requests-on-demand) | AGT-01-A, V1-01-D | Software engineer | Planned | — |
| [AGT-01-C](Implementation%20Work%20Packages.md#agt-01-c--show-task-progress-and-combine-results) | AGT-01-B | Software engineer | Planned | — |
| [AGT-01-D](Implementation%20Work%20Packages.md#agt-01-d--connect-specialists-to-pilot-project-artifacts) | AGT-01-C, NOTE-01-B, DSN-01-B, SRC-01-C | Software engineer | Planned | — |
| [NOTE-01-A](Implementation%20Work%20Packages.md#note-01-a--save-and-reopen-project-notes) | V1-01-B | Software engineer | Planned | — |
| [NOTE-01-B](Implementation%20Work%20Packages.md#note-01-b--add-note-links-backlinks-and-graph-navigation) | NOTE-01-A | Software engineer | Planned | — |
| [DSN-01-A](Implementation%20Work%20Packages.md#dsn-01-a--save-screens-and-edit-prototype-links) | V1-01-B | Product designer | Planned | — |
| [DSN-01-B](Implementation%20Work%20Packages.md#dsn-01-b--play-prototypes-and-report-broken-connections) | DSN-01-A | Product designer | Planned | — |
| [SRC-01-A](Implementation%20Work%20Packages.md#src-01-a--add-and-track-evidence-in-a-project) | V1-01-B | Software engineer | Planned | — |
| [SRC-01-B](Implementation%20Work%20Packages.md#src-01-b--retrieve-evidence-and-build-cited-answers) | SRC-01-A | Research specialist | Planned | — |
| [SRC-01-C](Implementation%20Work%20Packages.md#src-01-c--let-people-verify-and-revisit-citations) | SRC-01-B | QA specialist | Planned | — |
| [WF-01-A](Implementation%20Work%20Packages.md#wf-01-a--save-and-edit-a-branched-workflow) | V1-01-B | Software engineer | Planned | — |
| [WF-01-B](Implementation%20Work%20Packages.md#wf-01-b--validate-structure-before-execution) | WF-01-A | QA specialist | Planned | — |
| [WF-02-A](Implementation%20Work%20Packages.md#wf-02-a--run-a-controlled-workflow-with-traceable-results) | WF-01-B, AGT-01-C | Software engineer | Planned | — |
| [MOB-01-A](Implementation%20Work%20Packages.md#mob-01-a--choose-the-phone-connection-and-notification-pilot) | — | DevOps specialist | Ready | — |
| [MOB-01-B](Implementation%20Work%20Packages.md#mob-01-b--pair-and-revoke-devices) | MOB-01-A, V1-01-D | Software engineer | Planned | — |
| [MOB-01-C](Implementation%20Work%20Packages.md#mob-01-c--submit-observe-and-cancel-a-task-from-a-phone) | MOB-01-B, AGT-01-C | Software engineer | Planned | — |
| [MOB-02-A](Implementation%20Work%20Packages.md#mob-02-a--produce-minimal-notification-events) | MOB-01-C | Software engineer | Planned | — |
| [MOB-02-B](Implementation%20Work%20Packages.md#mob-02-b--deliver-and-verify-notifications-on-a-phone) | MOB-02-A | DevOps specialist | Planned | — |
| [V1-02-A](Implementation%20Work%20Packages.md#v1-02-a--prepare-a-repeatable-pilot-walkthrough) | AGT-01-D, WF-02-A, MOB-02-B | Project planner | Planned | — |
| [V1-02-B](Implementation%20Work%20Packages.md#v1-02-b--run-independent-end-to-end-acceptance) | V1-02-A | QA specialist | Planned | — |
| [AGT-02-A](Implementation%20Work%20Packages.md#agt-02-a--expand-and-review-the-specialist-catalog) | V1-02-B | Project planner | Planned | — |
| [AGT-02-B](Implementation%20Work%20Packages.md#agt-02-b--measure-routing-quality-and-dispatch-time) | AGT-02-A | QA specialist | Planned | — |
