---
title: ADR-0017 Scope Decisions 2026-12-08
tags: [adr, scope, design, agent]
status: accepted
---

# ADR-0017 Scope decisions, 2026-12-08

- **Status:** accepted (owner decisions, taken one at a time in a review session) · **Date:** 2026-12-08
- Builds on [[ADR-0015 Implementation Baseline (V1-01-A)]]. Changes [[ADR-0014 Design Spec v0.2 Without Storybook, Radix or Tailwind]] and [[ADR-0016 Phone Connection and Notification Pilot (MOB-01-A)]]. Tasks: [Task Tracker](../plan/Task%20Tracker.md).

> **Changed the same day by [[ADR-0019 Next Agent Is Hermes Plus On-Demand Feature Packs]].** Hermes Agent became the base. Decisions 1 and 2 are no longer needed, decision 3 keeps its apps but runs prototypes the Open Design way, and decision 6 moves into the Next Agent plugin. Decisions 4, 5 and 7 stand.

## Context
The approved product is five capabilities in one project: Agent, Notes, Design, Sources and Workflows ([Product white paper](../Product.md)). The repository still held code and plans from before that scope. The owner went through the open questions and decided each one.

## Decisions

### 1. Remove the Coucou overlay and the Telegram channels
- Both are outside the five capabilities. Remove the vendored Coucou code (`apps/desktop/coucou`, `crates/macos-panel`, the overlay settings pages) and the channel gateway (`crates/channels`, the Channels settings page, the channel task path).
- An unfinished Coucou removal exists in the worktree for `codex/cleanup-overlay`. Finish that work instead of starting again.
- This reverses the earlier "channels remain" disposition (CLEAN-04 in the previous tracker).

### 2. Replace the 9Router port with Hermes's model handling
- The owner wants Hermes Agent's own model handling: its support for local models and its provider connections by API key or sign-in.
- The 9Router port (`crates/core/src/router`) is the only path to a model today. So the order is fixed: verify what the pinned Hermes revision provides, build the replacement, then remove the port.
- **Default:** the replacement is ported into the Rust core, as skills and memory were, so the app stays one installer with no Python runtime (ADR-0015). If the check shows a part only works by running Hermes itself, that goes back to the owner as a separate decision.
- **Not yet verified:** the exact Hermes features. MDL-01-A records them from the source before anything is built.

### 3. Design is built around OpenPencil
The owner's requirements for Design:
1. A Figma-like editor that opens and saves those files, so designs can be shared.
2. Help creating a design system.
3. Changing a design with AI.
4. UI and UX judgement that improves the owner's designs.
5. Running a prototype, and seeing the real frontend work.

The solution:

| Need | Component |
|---|---|
| Editor and `.fig` files | [OpenPencil](https://github.com/open-pencil/open-pencil) (MIT), embedded in the Design page |
| Design system | The existing design-system builder from the Design Studio (`crates/design`), feeding OpenPencil variables |
| AI editing | The lead agent using OpenPencil's design tools |
| UI and UX judgement | A design specialist in the Hermes-style catalog, with a review step that scores a design and proposes changes |
| Prototype | Our own link format and click-through player, plus the existing live preview of the running frontend |

- **Removed once the editor lands:** Boards (Excalidraw) and the Design Studio's generate-directions flow.
- **Kept from the Design Studio:** the design-system builder, the live preview and edit of the running app, and the Svelte export.
- **Known limits (OpenPencil's compatibility page, updated 2026-11-28):**
  - Every prototyping feature is marked "not supported yet", so the player is ours. If a later OpenPencil version adds one, use theirs.
  - A `.fig` round trip can lose detail. The app reports what did not transfer.
- **Main risk:** OpenPencil's SDK is for Vue and the app is Svelte. DSN-00-A tests the embed before any production work.

### 4. Phone access is a future feature
- Mobile access leaves the first release. MOB-01 and MOB-02 move to a Future section.
- ADR-0016 is marked deferred. Its notes keep a zero-cost design to start from later: the desktop is the server, a static phone page, a direct peer-to-peer connection paired by QR code, and Web Push for notifications.

### 5. The look is parked
- The current design system stays as it is. No visual redesign is scheduled.
- The v0.2 specification stays retired. ADR-0014's tooling choices still hold: no Storybook, Radix or Tailwind.

### 6. Navigation adapts to the project
- The sidebar shows the features a project needs, taken from its definition. The owner can add or remove features per project. The choice is saved with the project.
- With no project open, or on New project, the app goes straight to project definition.
- The command palette (`feat/command-palette`) is kept, so any feature is reachable even when it is not in the sidebar.

### 7. Pull requests
- Closed: #10 (9Router setup), #12 (narrow-window navigation) and #15 (first-launch actions), each replaced by a decision above.
- #13 and #14 were stacked on #12 and never reached `main`. Their two fixes are carried in #20.
- #19 is replaced by the pull request that carries this record.

## Consequences
- Less code to maintain and sign: no vendored overlay, no channel gateway, no second canvas editor.
- Until the Hermes model work lands, nothing that needs a model can be finished: AI editing in Design, the design specialist, and cited answers in Sources.
- Earlier open questions that no longer apply: channel dedupe on storage errors, the Gemini budget default, and the logo mark on the island.
- Still open: whether a failed audit-log write stops the task (affects V1-01-D), and the storage formats for Sources and Workflows.
