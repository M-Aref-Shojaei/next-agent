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
| V1-01 | Define project, task, and permission boundaries | — | Planned | Two projects remain isolated. Accepted tasks are recorded once. Approvals and cancellation follow an observable lifecycle. | ☐ |
| AGT-01 | Route ordinary requests to named specialists | V1-01 | Planned | One request selects the correct specialist. A multi-step request hands off evidence and returns combined results. Unavailable tools and child failures are visible. | ☐ |
| AGT-02 | Expand the specialist catalog | AGT-01, V1-02 | Planned | At least 80 reviewed profiles. Compare routing and dispatch timing with the smaller catalog. Load only selected specialist bodies. | ☐ |
| NOTE-01 | Deliver linked project notes | V1-01 | Planned | Search, note links, and graph are scoped to a project. Saved edits reopen consistently. | ☐ |
| DSN-01 | Deliver screens and clickable prototypes | V1-01 | Planned | A saved branched prototype reopens, works by keyboard, and identifies broken connections. | ☐ |
| SRC-01 | Deliver evidence-grounded answers | V1-01 | Planned | Cite supporting passages, present contradictory evidence, flag unsupported claims, and demonstrate project isolation. | ☐ |
| WF-01 | Deliver visual workflow editing and validation | V1-01 | Planned | Save and reopen a branched workflow and show validation problems at the affected steps. | ☐ |
| WF-02 | Verify workflow execution | WF-01, AGT-01 | Planned | A controlled run records results and pauses for approvals. Cancellation and failure states are observable. | ☐ |
| MOB-01 | Pair a phone and manage tasks | V1-01, AGT-01 | Planned | Pair, revoke, submit a task once, recover from disconnect, and confirm cancellation or the actual final state. | ☐ |
| MOB-02 | Deliver phone notifications | MOB-01 | Planned | On supported devices, verify foreground and background task updates, denied notification permission, and safe lock-screen content. | ☐ |
| V1-02 | Verify the complete first workflow | AGT-01, NOTE-01, DSN-01, SRC-01, WF-02, MOB-02 | Planned | Verify the end-to-end sequence in the white paper with the actual UI. Record checks and known gaps for release review. | ☐ |

See the [roadmap](Roadmap.md) for sequencing and the [previous tracker](Previous%20Task%20Tracker.md) for earlier task IDs, verification evidence, and dispositions.
