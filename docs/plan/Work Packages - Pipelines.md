---
title: Work Packages - Pipelines (n8n)
tags: [plan, tracking, pipelines, n8n, desktop]
---

# Pipelines (n8n) work packages

> **Historical reference.** See the [product documentation](../Home.md) for the approved target.

Add the **n8n** capability: a **graphical pipeline builder** where a pipeline is **nodes (stages) + connections (edges)** on a canvas, plus a live **flow view** that shows how the pipeline works (stage order, connections, branches) and **graph validation**. Storage reuses the existing project-scoped, vault-backed, safe-write boundary (atomic, symlink-checked, size-bounded, project-isolated). No network; no heavy new dependency (reuse existing canvas/DOM primitives). Each card is one checkpoint, typically one focused session. An independent reviewer owns validation and isolation evidence.

## PIPE-01 · Graphical pipeline builder and flow view

### PIPE-01-A — Pipeline data model and safe storage

- Depends on [UP-01-C](Work%20Packages%20-%20Upstream%20Integration.md#up-01-c--choose-an-existing-pipeline-implementation).
- Work Define a project-scoped pipeline record: nodes (id, kind, label, config, x, y) and edges (from-node, to-node, optional label). Persist project-relative through the existing safe-write boundary and project-isolation rules. No network.
- Done when a reviewer can create a pipeline with nodes and edges, persist it, and reopen it unchanged; a path outside the project and a second project's pipeline are rejected/invisible; and the model round-trips through JSON without loss.

### PIPE-01-B — Graph validation

- Depends on PIPE-01-A.
- Work Validate a pipeline graph: detect orphan nodes (no connections), a missing start (no entry node), a missing end (no terminal node), disconnected components, and edges referencing unknown nodes. Emit readable, actionable errors that name the offending node/edge, plus a valid/invalid status.
- Done when fixtures distinguish a valid pipeline, an orphan node, a missing start, a disconnected component, and a bad edge; an invalid pipeline stays editable and cannot be marked ready; and every error names the offending node or edge.

### PIPE-01-C — Builder canvas

- Depends on PIPE-01-B.
- Work Build a visual editor: add, move, and delete stage nodes; connect nodes with edges (output→input); edit a node's label and config. Use the existing design system; keyboard-accessible; bounded and offline (no network). Reuse existing canvas primitives where they fit; do not add a heavy new dependency.
- Done when a Playwright scenario adds three or more nodes, connects them including one branch, edits a node label, and the canvas reflects each action; and keyboard access to add, connect, and edit works.

### PIPE-01-D — Flow view (how the pipeline works)

- Depends on PIPE-01-B.
- Work Render the pipeline as a read-only flow: stage order, all connections, and branches — a clear start → stages → end. Show the specific validation errors for invalid pipelines.
- Done when a three-or-more-stage branched pipeline renders in correct order with every connection visible; an invalid pipeline shows the specific validation errors; and the flow view is read-only and keyboard-navigable.

### PIPE-01-E — Save and reopen, full verification

- Depends on PIPE-01-C, PIPE-01-D.
- Work Persist the built pipeline (all nodes, edges, config, positions) and reopen it with nothing lost. Add focused tests for storage, validation, the builder, and the flow view. Delete or update any orphaned test. Run the repository checks.
- Done when a built pipeline saves and reopens with all nodes/edges/config intact, and `node scripts/test.mjs`, `pnpm verify`, desktop `svelte-check` + `tsc --noEmit` + `build`, and — for Rust changes — `cargo test --workspace` are all green.
