---
title: ADR-0015 Implementation Baseline (V1-01-A)
tags: [adr, baseline]
status: superseded
---

# ADR-0015 Implementation baseline (work package V1-01-A)

- **Status:** superseded by [[ADR-0019 Next Agent Is Hermes Plus On-Demand Feature Packs]] on 2026-12-08. Hermes Agent is now the base. The inventory below stays as a description of the repository's own app. Previously: accepted (owner approved) · **Date:** 2026-12-04 · **Baseline revision:** `ce4a54d`

## Context
V1-01-A asks for a decision record that inventories the existing project storage, task
lifecycle, permissions, lead-agent execution, and UI boundaries, and names what is
reused vs adapted, who owns each contract, and which decisions still need approval.
The approved scope (Product.md) is five first-party capabilities with mobile access
under Agent; Architecture.md fixes the boundaries (project isolation, scoped
permissions, task-state recording, revocable pairing, minimal notification payload).

## Decision
- **Baseline = the current Rust core + JS contracts, not a new engine.** Reuse:
  - **Storage:** SQLite (WAL) in `crates/core/src/store.rs` — `workspaces`, `vaults`,
    `sessions`, `tasks`, `events`, `permission_rules`, `audit_log` (append-only,
    hash-chained), `agent_sessions/messages/system_prompts`, `channels`, `cron_jobs`,
    `design_directions`, `agent_step_snapshots`, `llm_*`.
  - **Task lifecycle:** `AgentExecutor` (`crates/core/src/agent.rs`),
    `spawn_task -> TaskHandle` (events / cancel / respond), one `Emitter`
    (monotonic `seq`, `StoreSink` first → UI), event kinds per Event Contracts
    (Envelope `v:1` in `packages/contracts`).
  - **Permissions:** `crates/permission-engine` `evaluate(req, mode, rules, ctx) ->
    Decision`; modes `plan/manual/auto/bypass`; fixtures `policy-cases.json`,
    `command-corpus.json`, `path-corpus.json` run in both Rust and `packages/policy`.
  - **Lead agent:** `ToolBroker` (`runner.rs`), profiles `build/plan/general/explore`,
    subagents (depth ≤ 1), context compaction, prompt-cache invariants.
  - **UI:** SvelteKit + Vite in Tauri; design system `apps/desktop/src/lib/ds`;
    components `packages/ui`; state reconciled by `(task_id, seq)`.
- **Project identity = the existing `workspace` (+ `vault`) identity.** One project =
  one workspace; its `vault` holds Notes/Sources. V1-01-B makes the authorization
  boundary explicit on top of this; no new storage table unless 1:1 breaks.
- **Adopt the existing events/envelope + permission engine as the single source of
  truth** for task state and approvals. "Recorded once" (V1-01-C) = one write path
  into `tasks`+`events`; the vault-Markdown `TaskRecorder` becomes an export only.
- **Provenance (pins/licenses):** opencode (MIT `cbe71595`), Hermes Agent (MIT
  `fa1aab31`/`a9ee443d`), OpenClaw (MIT `1ac07b3`), Logseq (AGPL-3.0 `0.10.9`),
  9Router (MIT `v0.5.119`), Excalidraw (MIT `0.18.1`), Open Design/Onlook/OpenUI
  (Apache-2.0) — all in `upstream.lock.json`, attributed in `NOTICE.md`. Workspace
  license AGPL-3.0-or-later.

## Consequences
- Fast: the five capabilities and phone access build on seams that already exist and
  are table-tested (`make check` policy-parity, `pnpm verify` 514 tests / 7 skipped,
  `pnpm test:rust`, `make lint`).
- V1-01-B/C/D are deltas on these seams (authorization boundary, task-once, scoped
  approvals), not new subsystems.
- Residual: M1 permission enforcement is tool-broker level only (no OS sandbox) — a
  permitted process can act outside the workspace (ADR-0004, M2).
- The working tree was committed as `ce4a54d` to pin this baseline.

## Alternatives considered
- **Build a fresh task/permission store:** rejected — violates "reuse existing/upstream
  first" (AGENTS.md) and discards table-tested code.
- **New `project` table separate from `workspace`:** deferred — only if V1-01-B shows
  `workspace` is not a 1:1 project identity.
