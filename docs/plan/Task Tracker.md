---
title: Task Tracker
tags: [plan, tracking]
status: live
---

# Task Tracker

Track delivery of the [approved product scope](../Product.md). Each row describes target behavior. Record implementation evidence and a reviewer’s decision before changing a product task to verified.

Next Agent is built on Hermes Agent with on-demand feature packs ([ADR-0019](../adr/ADR-0019%20Next%20Agent%20Is%20Hermes%20Plus%20On-Demand%20Feature%20Packs.md)). The rows below follow that decision.

| ID | Task | Depends on | Status | Acceptance evidence | Approved |
|---|---|---|---|---|---|
| DOC-03 | Record the decisions of 2026-12-08 in the docs and tasks | — | In review | Product, capability, architecture, roadmap, tracker, and work-package docs match ADR-0017 and ADR-0019. Checks pass. PR #21. | ☐ |
| HB-01 | Confirm how Hermes is extended and what already works | — | Ready | A record from the Hermes source covers plugin screens, on-demand installs, and project creation. A live test shows the agent changing an OpenPencil design. Hermes's approvals are compared with the safeguards. | ☐ |
| HB-02 | Build the Next Agent plugin: project definition and on-demand packs | HB-01 | Planned | With no project, Next Agent opens project definition. It proposes packs, installs one on the owner's click, and reopens the project with the same packs. | ☐ |
| HB-03 | Deliver the Design pack | HB-02 | Planned | OpenPencil opens inside Next Agent and saves `.fig`. A design system feeds its variables. The design specialist reviews a design. A prototype runs as HTML and a broken link is reported. | ☐ |
| HB-04 | Deliver the Notes pack (Logseq) | HB-02 | Planned | Logseq is connected. Linked notes, search, and a graph work per project through Hermes. | ☐ |
| HB-05 | Deliver the Sources pack (something like NotebookLM) | HB-02 | Planned | The app is confirmed. A cited answer traces to project material and an unsupported claim is flagged. | ☐ |
| HB-06 | Deliver the Workflows pack (something like n8n) | HB-02 | Planned | The app is confirmed. A branched workflow saves, validates, and runs with visible status. | ☐ |
| HB-07 | One installer | HB-03 | Planned | A clean macOS, Windows, and Linux machine gets Hermes and the Next Agent plugin from one install. | ☐ |
| HB-10 | Deliver the Voice pack: speech to text and text to speech, English and Persian | HB-01 | Planned | Dictation and spoken replies work in English and in Persian, using Hermes's built-in voice first. Accuracy and speed are measured on the owner's machine, and the chat model stays loaded while voice runs. | ☐ |
| HB-11 | Deliver the Assistant pack (something like OpenAI's Dots or Meta's Muse) | HB-01 | Planned | The assistant keeps working in the background, organises tasks, hands work to specialists, reports back, and asks before anything consequential. It can run on the home lab server and send requests to Hermes on the Mac. | ☐ |
| HB-08 | Verify the complete first workflow | HB-03, HB-04, HB-05, HB-06, HB-10, HB-11 | Planned | The workflow in the [white paper](../Product.md) is run in the actual UI and the results and gaps are recorded. | ☐ |
| HB-09 | Change the interface | HB-08 | Planned | The UI and UX changes are planned from the working product, by plugin or theme where possible. | ☐ |

Cards are in the [implementation work packages](Implementation%20Work%20Packages.md). The [previous tracker](Previous%20Task%20Tracker.md) holds earlier task IDs.

## Execution queue

Cards are passed to the Hermes agent one at a time. The coordinating session reviews each result against the card and records approve or reject here.

| Package | Depends on | Suggested lead | Status | Assignee and evidence |
|---|---|---|---|---|
| [MDL-01-A](Implementation%20Work%20Packages.md#mdl-01-a--record-what-hermes-provides-for-models) | — | Software architect | Done | Hermes agent, 2026-12-08. [ADR-0018](../adr/ADR-0018%20Hermes%20Model%20Handling%20%28MDL-01-A%29.md), from Hermes revision `a6d60eda`. First pass rejected for a wrong sign-in description, a wrong gateway size, and one wrong path. Second pass approved after checking citations against the source. Its owner decisions are closed by ADR-0019: Hermes's own model handling is used as it is. |
| [HB-01-A](Implementation%20Work%20Packages.md#hb-01-a--record-how-hermes-can-be-extended) | — | Software architect | Done | Hermes agent, 2026-12-08. [ADR-0020](../adr/ADR-0020%20Extending%20Hermes%20for%20Next%20Agent%20%28HB-01-A%29.md), from Hermes revision `a6d60eda`. First pass rejected: it said a catalog setting installs our plugin with no change to Hermes, when only Hermes's maintainers can list a plugin that way; it described the installer as Windows only; and five smaller points. Second and third passes approved after about 130 citations were checked against the source. Findings: a plugin can show a local app's screen, install an app on demand, and act on project creation; our plugin installs from our own repository, pinned, with no fork. Notes for readers: its list of owner decisions predates the Logseq choice, and catalog rules 12 and 13 bind catalog-listed plugins only. |
| [HB-01-B](Implementation%20Work%20Packages.md#hb-01-b--test-the-openpencil-connection-that-exists) | — | Product designer | Skipped | Hermes agent, 2026-12-08. [Report](HB-01-B%20OpenPencil%20Connection%20Test.md). The "done when" was not met: no design was created in two runs. Findings: Hermes sees 127 OpenPencil tools; the tools only work while the OpenPencil desktop app is open with a document; OpenPencil writes only inside its allowed root folder. Run 1 also used a scratch folder outside that root, which was the orchestrator's mistake. The owner skipped the rest, because ADR-0019 decision 5 replaces this dependency: HB-03-A builds the editor into Hermes and retests there. |
| [HB-01-C](Implementation%20Work%20Packages.md#hb-01-c--compare-hermes-approvals-with-the-safeguards) | — | Security reviewer | Ready | — |
| [HB-02-A](Implementation%20Work%20Packages.md#hb-02-a--define-a-project-and-propose-packs) | HB-01-A | Software engineer | Planned | — |
| [HB-02-B](Implementation%20Work%20Packages.md#hb-02-b--install-a-pack-on-demand) | HB-02-A | Software engineer | Planned | — |
| [HB-03-A](Implementation%20Work%20Packages.md#hb-03-a--open-openpencil-inside-next-agent) | HB-02-B | Software engineer | Planned | — |
| [HB-03-B](Implementation%20Work%20Packages.md#hb-03-b--design-system-and-design-specialist) | HB-03-A | Product designer | Planned | — |
| [HB-03-C](Implementation%20Work%20Packages.md#hb-03-c--run-html-prototypes) | HB-03-A | Software engineer | Planned | — |
| [HB-04-A](Implementation%20Work%20Packages.md#hb-04-a--connect-logseq-as-the-notes-app) | HB-02-B | Research specialist | Planned | — |
| [HB-05-A](Implementation%20Work%20Packages.md#hb-05-a--choose-and-connect-the-sources-app) | HB-02-B | Research specialist | Planned | — |
| [HB-06-A](Implementation%20Work%20Packages.md#hb-06-a--choose-and-connect-the-workflows-app) | HB-02-B | Research specialist | Planned | — |
| [HB-10-A](Implementation%20Work%20Packages.md#hb-10-a--choose-and-test-english-and-persian-voice-models) | HB-01-A | Research specialist | Planned | — |
| [HB-11-A](Implementation%20Work%20Packages.md#hb-11-a--define-the-always-on-assistant) | HB-01-A, HB-01-C | Project planner | Planned | — |
| [HB-07-A](Implementation%20Work%20Packages.md#hb-07-a--one-installer) | HB-03-C | DevOps specialist | Planned | — |

## Superseded by ADR-0019

These rows planned the same product on the repository's own Rust and Tauri app. They are kept for their acceptance criteria, which the packs above reuse. None is scheduled.

| ID | Task | Depends on | Status | Acceptance evidence | Approved |
|---|---|---|---|---|---|
| DOC-01 | Publish the approved documentation rewrite | — | Landed locally as `ce4a54d`; goes to GitHub with DOC-03 | Owner approved groups A–E. Independent review and documentation link checks passed. `pnpm verify` passed 514 tests with 7 skipped. `make check`, desktop type check, and frontend build passed. | Scope approved |
| DOC-02 | Prepare the [Hermes implementation work packages](Implementation%20Work%20Packages.md) | DOC-01 | In review | Every delivery item has a specialist, prerequisite, bounded deliverable, and acceptance evidence. Verify package links and dependencies before handoff. | ☐ |
| DOC-03 | Record the [scope decisions of 2026-12-08](../adr/ADR-0017%20Scope%20Decisions%202026-12-08.md) in the docs and tasks | DOC-01 | In review | Product, capability, architecture, roadmap, tracker, and work-package docs match ADR-0017. Link and capability checks pass. Replaces PR #19. | ☐ |
| CLN-01 | Remove the Coucou overlay | — | Ready | The vendored overlay, its panel crate, and its settings pages are gone. Build, lint, and all tests pass on the three platforms. Notices and the upstream lock are updated. | ☐ |
| CLN-02 | Remove the Telegram channels | CLN-01 | Planned | The channel crate, settings page, and channel task path are gone. Stored channel data is handled safely. All checks pass. | ☐ |
| MDL-01 | Replace the 9Router port with Hermes's model handling | — | Ready | A task runs against a local model and a hosted provider through the new layer. Keys stay in the OS keychain. The 9Router port is removed afterwards. | ☐ |
| V1-01 | Define project, task, and permission boundaries | — | Planned | Two projects remain isolated. Accepted tasks are recorded once. Approvals and cancellation follow an observable lifecycle. | ☐ |
| AGT-01 | Route ordinary requests to named specialists | V1-01 | Planned | One request selects the correct specialist. A multi-step request hands off evidence and returns combined results. Unavailable tools and child failures are visible. Authorized specialists can work with pilot project sources and designs. | ☐ |
| AGT-02 | Expand the specialist catalog | AGT-01, V1-02 | Planned | At least 80 reviewed profiles. Compare routing and dispatch timing with the smaller catalog. Load only selected specialist bodies. | ☐ |
| PRJ-01 | Define projects and adapt the sidebar | V1-01 | Planned | With no project, the app opens project definition. Each project shows its chosen capabilities, lets the owner add or remove them, and reopens the same way. The command palette reaches every capability. | ☐ |
| NOTE-01 | Deliver linked project notes | V1-01 | Planned | Search, note links, and graph are scoped to a project. Saved edits reopen consistently. | ☐ |
| DSN-01 | Deliver screens and clickable prototypes | V1-01 | Planned | A design opens and saves as `.fig` in the embedded OpenPencil editor. A saved branched prototype reopens, works by keyboard, and identifies broken connections. | ☐ |
| DSN-02 | Deliver the design system, AI editing, and design review | DSN-01, MDL-01, AGT-01 | Planned | A design system built from a project feeds the editor's variables. The agent changes an open design on request. The design specialist's review proposes changes that can be accepted or rejected. Boards and the generate-directions flow are removed. | ☐ |
| SRC-01 | Deliver evidence-grounded answers | V1-01 | Planned | Cite supporting passages, present contradictory evidence, flag unsupported claims, and demonstrate project isolation. | ☐ |
| WF-01 | Deliver visual workflow editing and validation | V1-01 | Planned | Save and reopen a branched workflow and show validation problems at the affected steps. | ☐ |
| WF-02 | Verify workflow execution | WF-01, AGT-01 | Planned | A controlled run records results and pauses for approvals. Cancellation and failure states are observable. | ☐ |
| V1-02 | Verify the complete first workflow | AGT-01, NOTE-01, DSN-01, DSN-02, SRC-01, WF-02, PRJ-01 | Planned | Verify the end-to-end sequence in the white paper with the actual UI. Record checks and known gaps for release review. | ☐ |

| Package | Depends on | Suggested lead | Status | Assignee and evidence |
|---|---|---|---|---|
| [V1-01-A](Implementation%20Work%20Packages.md#v1-01-a--agree-on-the-implementation-baseline) | — | Project planner | Approved | Owner approved 2026-12-04. Baseline = existing Rust core + contracts (ADR-0015 accepted). Pinned at `ce4a54d`. Delegation was broken, so run inline (planner + engineer + reviewer lenses). |
| [MDL-01-A](Implementation%20Work%20Packages.md#mdl-01-a--record-what-hermes-provides-for-models) | — | Software architect | Ready | — |
| [MDL-01-B](Implementation%20Work%20Packages.md#mdl-01-b--build-the-hermes-derived-model-layer) | MDL-01-A | Software engineer | Planned | — |
| [MDL-01-C](Implementation%20Work%20Packages.md#mdl-01-c--remove-the-9router-port) | MDL-01-B | Software engineer | Planned | — |
| [CLN-01-A](Implementation%20Work%20Packages.md#cln-01-a--finish-removing-the-coucou-overlay) | — | Software engineer | Ready | — |
| [CLN-02-A](Implementation%20Work%20Packages.md#cln-02-a--remove-the-telegram-channels) | CLN-01-A | Software engineer | Planned | — |
| [V1-01-B](Implementation%20Work%20Packages.md#v1-01-b--establish-project-ownership-and-isolation) | V1-01-A | Software engineer | Ready | — |
| [V1-01-C](Implementation%20Work%20Packages.md#v1-01-c--record-tasks-once-and-track-their-lifecycle) | V1-01-B | Software engineer | Planned | — |
| [V1-01-D](Implementation%20Work%20Packages.md#v1-01-d--enforce-scoped-permissions-and-approvals) | V1-01-C | Software engineer | Planned | — |
| [AGT-01-A](Implementation%20Work%20Packages.md#agt-01-a--define-the-pilot-catalog) | V1-01-A | Project planner | Planned | — |
| [AGT-01-B](Implementation%20Work%20Packages.md#agt-01-b--route-and-delegate-requests-on-demand) | AGT-01-A, V1-01-D | Software engineer | Planned | — |
| [AGT-01-C](Implementation%20Work%20Packages.md#agt-01-c--show-task-progress-and-combine-results) | AGT-01-B | Software engineer | Planned | — |
| [AGT-01-D](Implementation%20Work%20Packages.md#agt-01-d--connect-specialists-to-pilot-project-artifacts) | AGT-01-C, NOTE-01-B, DSN-01-B, SRC-01-C, MDL-01-B | Software engineer | Planned | — |
| [PRJ-01-A](Implementation%20Work%20Packages.md#prj-01-a--define-a-project-and-store-its-capabilities) | V1-01-B | Product designer | Planned | — |
| [PRJ-01-B](Implementation%20Work%20Packages.md#prj-01-b--adapt-the-sidebar-to-the-project) | PRJ-01-A, CLN-01-A | Software engineer | Planned | — |
| [PRJ-01-C](Implementation%20Work%20Packages.md#prj-01-c--land-the-command-palette) | PRJ-01-B | Software engineer | Planned | — |
| [NOTE-01-A](Implementation%20Work%20Packages.md#note-01-a--save-and-reopen-project-notes) | V1-01-B | Software engineer | Planned | — |
| [NOTE-01-B](Implementation%20Work%20Packages.md#note-01-b--add-note-links-backlinks-and-graph-navigation) | NOTE-01-A | Software engineer | Planned | — |
| [DSN-00-A](Implementation%20Work%20Packages.md#dsn-00-a--test-embedding-openpencil) | — | Software architect | Ready | — |
| [DSN-01-A](Implementation%20Work%20Packages.md#dsn-01-a--save-screens-and-edit-prototype-links) | V1-01-B, DSN-00-A | Product designer | Planned | — |
| [DSN-01-B](Implementation%20Work%20Packages.md#dsn-01-b--play-prototypes-and-report-broken-connections) | DSN-01-A | Product designer | Planned | — |
| [DSN-02-A](Implementation%20Work%20Packages.md#dsn-02-a--feed-the-design-system-into-the-editor) | DSN-01-A | Software engineer | Planned | — |
| [DSN-02-B](Implementation%20Work%20Packages.md#dsn-02-b--let-the-agent-edit-and-review-designs) | DSN-02-A, MDL-01-B, AGT-01-B | Software engineer | Planned | — |
| [DSN-02-C](Implementation%20Work%20Packages.md#dsn-02-c--remove-boards-and-the-generate-directions-flow) | DSN-01-B | Software engineer | Planned | — |
| [SRC-01-A](Implementation%20Work%20Packages.md#src-01-a--add-and-track-evidence-in-a-project) | V1-01-B | Software engineer | Planned | — |
| [SRC-01-B](Implementation%20Work%20Packages.md#src-01-b--retrieve-evidence-and-build-cited-answers) | SRC-01-A | Research specialist | Planned | — |
| [SRC-01-C](Implementation%20Work%20Packages.md#src-01-c--let-people-verify-and-revisit-citations) | SRC-01-B | QA specialist | Planned | — |
| [WF-01-A](Implementation%20Work%20Packages.md#wf-01-a--save-and-edit-a-branched-workflow) | V1-01-B | Software engineer | Planned | — |
| [WF-01-B](Implementation%20Work%20Packages.md#wf-01-b--validate-structure-before-execution) | WF-01-A | QA specialist | Planned | — |
| [WF-02-A](Implementation%20Work%20Packages.md#wf-02-a--run-a-controlled-workflow-with-traceable-results) | WF-01-B, AGT-01-C | Software engineer | Planned | — |
| [V1-02-A](Implementation%20Work%20Packages.md#v1-02-a--prepare-a-repeatable-pilot-walkthrough) | AGT-01-D, WF-02-A, DSN-02-B, PRJ-01-C | Project planner | Planned | — |
| [V1-02-B](Implementation%20Work%20Packages.md#v1-02-b--run-independent-end-to-end-acceptance) | V1-02-A | QA specialist | Planned | — |
| [AGT-02-A](Implementation%20Work%20Packages.md#agt-02-a--expand-and-review-the-specialist-catalog) | V1-02-B | Project planner | Planned | — |
| [AGT-02-B](Implementation%20Work%20Packages.md#agt-02-b--measure-routing-quality-and-dispatch-time) | AGT-02-A | QA specialist | Planned | — |

## Future

Not scheduled. Phone access left the first release on 2026-12-08 ([ADR-0017](../adr/ADR-0017%20Scope%20Decisions%202026-12-08.md)).

| ID | Task | Acceptance evidence when scheduled |
|---|---|---|
| MOB-01 | Pair a phone and manage tasks | Pair, revoke, submit a task once, recover from disconnect, and confirm cancellation or the actual final state. |
| MOB-02 | Deliver phone notifications | On supported devices, verify foreground and background task updates, denied notification permission, and safe lock-screen content. |

| Package | Depends on | Suggested lead | Status | Notes |
|---|---|---|---|---|
| [MOB-01-A](Implementation%20Work%20Packages.md#mob-01-a--choose-the-phone-connection-and-notification-pilot) | — | DevOps specialist | Future | Deferred by the owner on 2026-12-08. ADR-0016 keeps the earlier investigation and a zero-cost starting design. |
| [MOB-01-B](Implementation%20Work%20Packages.md#mob-01-b--pair-and-revoke-devices) | MOB-01-A, V1-01-D | Software engineer | Future | — |
| [MOB-01-C](Implementation%20Work%20Packages.md#mob-01-c--submit-observe-and-cancel-a-task-from-a-phone) | MOB-01-B, AGT-01-C | Software engineer | Future | — |
| [MOB-02-A](Implementation%20Work%20Packages.md#mob-02-a--produce-minimal-notification-events) | MOB-01-C | Software engineer | Future | — |
| [MOB-02-B](Implementation%20Work%20Packages.md#mob-02-b--deliver-and-verify-notifications-on-a-phone) | MOB-02-A | DevOps specialist | Future | — |
