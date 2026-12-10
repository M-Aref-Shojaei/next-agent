---
title: Task Tracker
tags: [plan, tracking]
status: live
---

# Task Tracker

Track delivery of the [approved product scope](../Product.md). Each row describes target behavior. Record implementation evidence and a reviewer’s decision before changing a product task to verified.

Next Agent is a fork of Hermes Agent with an add-on marketplace ([ADR-0022](../adr/ADR-0022%20Next%20Agent%20Is%20a%20Hermes%20Fork%20With%20an%20Add-on%20Marketplace.md), 2026-12-09). It changes the plugin route of [ADR-0019](../adr/ADR-0019%20Next%20Agent%20Is%20Hermes%20Plus%20On-Demand%20Feature%20Packs.md). The old Next Agent app is audited first; only what works and fits is kept.

| ID | Task | Depends on | Status | Acceptance evidence | Approved |
|---|---|---|---|---|---|
| DOC-03 | Record the decisions of 2026-12-08 in the docs and tasks | — | In review | Product, capability, architecture, roadmap, tracker, and work-package docs match ADR-0017 and ADR-0019. Checks pass. PR #21. | ☐ |
| NA-01 | Define the new Next Agent: a Hermes fork with an add-on marketplace | — | Done | ADR-0022 is accepted by the owner, with its open questions answered. | ☐ |
| NA-02 | Audit the old app and delete what does not fit | NA-01 | Paused (owner, 2026-12-10: design app first; parts 1–2 reviewed) | Every part of the old app has a verdict with evidence; the owner approves; rejected parts are deleted and the rest still builds. | ☐ |
| NA-03 | Create the fork, its marketplace, and its update watcher | NA-02 | Planned | Next Agent runs from the fork, takes a Hermes update by written steps, and installs a sample add-on with one press and no sign-in. | ☐ |
| HB-01 | Confirm how Hermes is extended and what already works | — | In progress | A record from the Hermes source covers plugin screens, on-demand installs, and project creation. A live test shows the agent changing an OpenPencil design. Hermes's approvals are compared with the safeguards. | ☐ |
| HB-02 | Build the Next Agent plugin: project definition and on-demand packs | HB-01 | Planned | With no project, Next Agent opens project definition. It proposes packs, installs one on the owner's click, and reopens the project with the same packs. | ☐ |
| HB-03 | Deliver the Design pack | HB-02 | Planned | OpenPencil opens inside Next Agent and saves `.fig`. A design system feeds its variables. The design specialist reviews a design. A prototype runs as HTML and a broken link is reported. | ☐ |
| HB-04 | Deliver the Notes pack (Logseq) | HB-02 | Planned | Logseq is connected. Linked notes, search, and a graph work per project through Hermes. | ☐ |
| HB-05 | Deliver the Sources pack (something like NotebookLM) | HB-02 | Planned | The app is confirmed. A cited answer traces to project material and an unsupported claim is flagged. | ☐ |
| HB-06 | Deliver the Workflows pack (something like n8n) | HB-02 | Planned | The app is confirmed. A branched workflow saves, validates, and runs with visible status. | ☐ |
| HB-07 | One installer | HB-02 | Planned | A clean macOS, Windows, and Linux machine gets Hermes and the Next Agent plugin from one install. | ☐ |
| HB-10 | Deliver the Voice pack: speech to text and text to speech, English and Persian | HB-01 | Planned | Dictation and spoken replies work in English and in Persian, using Hermes's built-in voice first. Accuracy and speed are measured on the owner's machine, and the chat model stays loaded while voice runs. | ☐ |
| HB-11 | Deliver the Assistant pack (something like OpenAI's Dots or Meta's Muse) | HB-01 | Planned | The assistant keeps working in the background, organises tasks, hands work to specialists, reports back, and asks before anything consequential. It can run on the home lab server and send requests to Hermes on the Mac. | ☐ |
| HB-08 | Verify the complete first workflow | HB-03, HB-04, HB-05, HB-06, HB-10, HB-11 | Planned | The workflow in the [white paper](../Product.md) is run in the actual UI and the results and gaps are recorded. | ☐ |
| HB-09 | Change the interface | HB-08 | Planned | The UI and UX changes are planned from the working product, by plugin or theme where possible. | ☐ |

Cards are in the [implementation work packages](Implementation%20Work%20Packages.md). The [previous tracker](Previous%20Task%20Tracker.md) holds earlier task IDs.

## Design app (P-001, due 2026-12-11 morning)

The owner paused the Next Agent fork on 2026-12-10 and asked for one design app first. Cards: [Work Packages - Design App](Work%20Packages%20-%20Design%20App.md).

| ID | Task | Depends on | Status | Acceptance evidence | Approved |
|---|---|---|---|---|---|
| [DSG-01](Work%20Packages%20-%20Design%20App.md) | Bring OpenPencil into `apps/design` and run it | — | In review | Built, tested and reviewed; PR #22. | ☐ |
| [DSG-02](Work%20Packages%20-%20Design%20App.md) | Add Open Design as a local server the app starts | — | In review | Built, tested and reviewed; PR #22. | ☐ |
| [DSG-03](Work%20Packages%20-%20Design%20App.md) | AI directions panel: prompt → 3–5 critiqued designs → editable layers | DSG-01, DSG-02 | In review | Built, tested and reviewed; PR #22. | ☐ |
| [DSG-04](Work%20Packages%20-%20Design%20App.md) | Design system panel: scan a project or pick a brand → variables | DSG-01, DSG-02 | In review | Built, tested and reviewed; PR #22. | ☐ |
| [DSG-05](Work%20Packages%20-%20Design%20App.md) | Clickable app prototypes played and imported in the app | DSG-02, DSG-03 | In review | Built, tested and reviewed; PR #22. | ☐ |
| [DSG-06](Work%20Packages%20-%20Design%20App.md) | One-command start, docs, review, PR | DSG-03, DSG-04, DSG-05 | In review | Built, tested and reviewed; PR #22. | ☐ |

## Execution queue

Cards are passed to the Hermes agent one at a time. The coordinating session reviews each result against the card and records approve or reject here.

Since 2026-12-09 the order is: approve the new definition, audit the old app, create the fork and its marketplace, then build each add-on. The HB rows on hold followed the plugin route; each becomes an add-on card after the audit. HB-01-C, HB-01-D, HB-10-A and HB-11-A still apply.

| Package | Stage | What it delivers | Depends on | Suggested lead | Status | Assignee and evidence |
|---|---|---|---|---|---|---|
| [NA-01-A](Implementation%20Work%20Packages.md#na-01-a--approve-the-new-definition) | Next Agent fork | The owner's approved definition of the new Next Agent | — | Owner | Done | Owner approved ADR-0022 on 2026-12-09 and answered its three questions: the fork lives in this repository after the audit; a watcher checks Hermes releases and the owner approves each update; others can publish add-ons. |
| [NA-02-A](Implementation%20Work%20Packages.md#na-02-a--audit-the-old-next-agent-app-against-the-new-definition) | Next Agent fork | A keep or delete verdict, with evidence, for every part of the old app | NA-01-A | Software architect | Planned | — |
| [NA-03-A](Implementation%20Work%20Packages.md#na-03-a--delete-what-the-audit-rejects) | Next Agent fork | The old app's rejected parts removed | NA-02-A | Software engineer | Planned | — |
| [NA-04-A](Implementation%20Work%20Packages.md#na-04-a--create-the-next-agent-fork-of-hermes) | Next Agent fork | Next Agent running from its own fork of Hermes | NA-03-A | DevOps specialist | Planned | — |
| [NA-05-A](Implementation%20Work%20Packages.md#na-05-a--build-the-add-on-marketplace-into-the-fork) | Next Agent fork | The marketplace: one-press add-ons inside Next Agent | NA-04-A | Software architect | Planned | — |
| [NA-06-A](Implementation%20Work%20Packages.md#na-06-a--watch-hermes-releases-and-take-updates) | Next Agent fork | A watcher that reports on each Hermes release; updates only with the owner's approval | NA-04-A | DevOps specialist | Planned | — |
| [MDL-01-A](Implementation%20Work%20Packages.md#mdl-01-a--record-what-hermes-provides-for-models) | 0 Foundation | What Hermes provides for models | — | Software architect | Done | Hermes agent, 2026-12-08. [ADR-0018](../adr/ADR-0018%20Hermes%20Model%20Handling%20%28MDL-01-A%29.md), from Hermes revision `a6d60eda`. First pass rejected for a wrong sign-in description, a wrong gateway size, and one wrong path. Second pass approved after checking citations against the source. Its owner decisions are closed by ADR-0019: Hermes's own model handling is used as it is. |
| [HB-01-A](Implementation%20Work%20Packages.md#hb-01-a--record-how-hermes-can-be-extended) | 0 Foundation | How Hermes can be extended | — | Software architect | Done | Hermes agent, 2026-12-08. [ADR-0020](../adr/ADR-0020%20Extending%20Hermes%20for%20Next%20Agent%20%28HB-01-A%29.md), from Hermes revision `a6d60eda`. First pass rejected: it said a catalog setting installs our plugin with no change to Hermes, when only Hermes's maintainers can list a plugin that way; it described the installer as Windows only; and five smaller points. Second and third passes approved after about 130 citations were checked against the source. Findings: a plugin can show a local app's screen, install an app on demand, and act on project creation; our plugin installs from our own repository, pinned, with no fork. Notes for readers: its list of owner decisions predates the Logseq choice, and catalog rules 12 and 13 bind catalog-listed plugins only. |
| [HB-01-B](Implementation%20Work%20Packages.md#hb-01-b--test-the-openpencil-connection-that-exists) | 0 Foundation | A live test of today's OpenPencil connection | — | Product designer | Skipped | Hermes agent, 2026-12-08. [Report](HB-01-B%20OpenPencil%20Connection%20Test.md). The "done when" was not met: no design was created in two runs. Findings: Hermes sees 127 OpenPencil tools; the tools only work while the OpenPencil desktop app is open with a document; OpenPencil writes only inside its allowed root folder. Run 1 also used a scratch folder outside that root, which was the orchestrator's mistake. The owner skipped the rest, because ADR-0019 decision 5 replaces this dependency: HB-03-A builds the editor into Hermes and retests there. |
| [HB-01-C](Implementation%20Work%20Packages.md#hb-01-c--compare-hermes-approvals-with-the-safeguards) | 0 Foundation | Hermes's approvals compared with our safeguards | — | Security reviewer | In progress | Hermes agent, started 2026-12-08. |
| [HB-01-D](Implementation%20Work%20Packages.md#hb-01-d--close-the-safeguard-gaps) | 0 Foundation | Every safeguard Hermes does not meet is fixed or accepted by the owner | HB-01-C | Security reviewer | Planned | — |
| [HB-02-A](Implementation%20Work%20Packages.md#hb-02-a--create-the-next-agent-plugin) | 1 Plugin | An empty Next Agent plugin that installs into Hermes from our repository | HB-01-A | Software engineer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-02-B](Implementation%20Work%20Packages.md#hb-02-b--define-the-pack-format-and-the-pack-list) | 1 Plugin | One file format that describes a pack, and the list of packs | HB-02-A | Software architect | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-02-C](Implementation%20Work%20Packages.md#hb-02-c--install-start-and-stop-a-packs-app) | 1 Plugin | Press Install and the app downloads, is verified, runs, and stops cleanly | HB-02-B | Software engineer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-02-D](Implementation%20Work%20Packages.md#hb-02-d--show-a-packs-app-in-a-hermes-panel) | 1 Plugin | A running pack app appears as a panel inside the Hermes window | HB-02-C | Software engineer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-02-E](Implementation%20Work%20Packages.md#hb-02-e--define-a-project-and-propose-packs) | 1 Plugin | With no project, Next Agent opens project definition and proposes the packs it needs | HB-02-B | Software engineer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-02-F](Implementation%20Work%20Packages.md#hb-02-f--install-packs-from-project-definition-and-list-them-per-project) | 1 Plugin | Install button in project definition; the project's packs sit in the left sidebar | HB-02-C, HB-02-D, HB-02-E | Software engineer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-03-A](Implementation%20Work%20Packages.md#hb-03-a--build-openpencil-into-next-agent) | 2 Design | The OpenPencil editor runs inside Next Agent without the separate app | HB-02-F | Software engineer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-03-B](Implementation%20Work%20Packages.md#hb-03-b--design-system-and-design-specialist) | 2 Design | A design system feeds the editor; a specialist reviews designs | HB-03-A | Product designer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-03-C](Implementation%20Work%20Packages.md#hb-03-c--run-html-prototypes) | 2 Design | The agent turns a design into real HTML that runs in a safe preview | HB-03-A | Software engineer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-03-D](Implementation%20Work%20Packages.md#hb-03-d--verify-the-design-pack) | 2 Design | The Design acceptance test passes, run by someone other than the builder | HB-03-B, HB-03-C | QA specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-04-A](Implementation%20Work%20Packages.md#hb-04-a--confirm-logseq-and-choose-how-it-runs-inside-next-agent) | 3 Notes | Logseq's licence duties are known and one way of running it inside Next Agent is proven | HB-02-D | Research specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-04-B](Implementation%20Work%20Packages.md#hb-04-b--connect-logseq-as-the-notes-pack) | 3 Notes | Notes work per project: write, link, search, and graph, by hand and through the agent | HB-04-A, HB-02-F | Software engineer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-04-C](Implementation%20Work%20Packages.md#hb-04-c--verify-the-notes-pack) | 3 Notes | The Notes acceptance test passes | HB-04-B | QA specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-05-A](Implementation%20Work%20Packages.md#hb-05-a--choose-the-sources-app-and-how-it-runs-inside-next-agent) | 4 Sources | One NotebookLM-like app is chosen, with its licence, and proven to run inside Next Agent | HB-02-D | Research specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-05-B](Implementation%20Work%20Packages.md#hb-05-b--connect-the-sources-pack) | 4 Sources | Add material to a project and get answers with citations that trace back to it | HB-05-A, HB-02-F | Software engineer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-05-C](Implementation%20Work%20Packages.md#hb-05-c--verify-the-sources-pack) | 4 Sources | The Sources acceptance test passes | HB-05-B | QA specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-06-A](Implementation%20Work%20Packages.md#hb-06-a--choose-the-workflows-app-and-how-it-runs-inside-next-agent) | 5 Workflows | n8n or an alternative is chosen on its licence and proven to run inside Next Agent | HB-02-D | Research specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-06-B](Implementation%20Work%20Packages.md#hb-06-b--connect-the-workflows-pack) | 5 Workflows | Hermes starts a workflow, and a workflow can ask Hermes to do something | HB-06-A, HB-02-F | Software engineer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-06-C](Implementation%20Work%20Packages.md#hb-06-c--verify-the-workflows-pack) | 5 Workflows | The Workflows acceptance test passes | HB-06-B | QA specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-10-A](Implementation%20Work%20Packages.md#hb-10-a--choose-and-test-english-and-persian-voice-models) | 6 Voice | Measured results for Hermes's built-in voice, Hex, and small models, in English and Persian | HB-01-A | Research specialist | Planned | — |
| [HB-10-B](Implementation%20Work%20Packages.md#hb-10-b--set-up-the-voice-pack) | 6 Voice | Dictation and spoken replies work in English and Persian | HB-10-A, HB-02-C | Software engineer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-10-C](Implementation%20Work%20Packages.md#hb-10-c--verify-the-voice-pack) | 6 Voice | The Voice acceptance test passes | HB-10-B | QA specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-11-A](Implementation%20Work%20Packages.md#hb-11-a--define-the-always-on-assistant) | 7 Assistant | What the assistant does, what Hermes already has for it, and how the home lab reaches the Mac | HB-01-A, HB-01-C | Project planner | Planned | — |
| [HB-11-B](Implementation%20Work%20Packages.md#hb-11-b--connect-the-home-lab-server-to-hermes-on-the-mac) | 7 Assistant | The home lab sends a request to Hermes on the Mac over the private network | HB-11-A, HB-01-D | DevOps specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-11-C](Implementation%20Work%20Packages.md#hb-11-c--build-the-always-on-behaviours) | 7 Assistant | The assistant keeps working in the background, reports back, and asks before anything consequential | HB-11-B | Software engineer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-11-D](Implementation%20Work%20Packages.md#hb-11-d--verify-the-assistant-pack) | 7 Assistant | The Assistant acceptance test passes | HB-11-C | QA specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-07-A](Implementation%20Work%20Packages.md#hb-07-a--one-installer-for-macos) | 8 Install | One install on a clean Mac ends with Next Agent open at project definition | HB-02-F | DevOps specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-07-B](Implementation%20Work%20Packages.md#hb-07-b--one-installer-for-windows-and-linux) | 8 Install | The same one install on clean Windows and Linux machines | HB-07-A | DevOps specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-07-C](Implementation%20Work%20Packages.md#hb-07-c--updates) | 8 Install | Hermes, the plugin, and each pack update safely | HB-07-A | DevOps specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-08-A](Implementation%20Work%20Packages.md#hb-08-a--run-the-complete-first-workflow) | 9 Whole product | The whole product is used end to end and the gaps are listed | HB-03-D, HB-04-C, HB-05-C, HB-06-C, HB-10-C, HB-11-D, HB-01-D, HB-07-A | QA specialist | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |
| [HB-09-A](Implementation%20Work%20Packages.md#hb-09-a--plan-the-interface-change) | 9 Whole product | A plan for Hermes's look and feel, made from the working product | HB-08-A | Product designer | On hold | Replaced by ADR-0022; rewritten as an add-on card after NA-02-A. |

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
