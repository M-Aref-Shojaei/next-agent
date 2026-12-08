---
title: Work Packages - Sources (NotebookLM)
tags: [plan, tracking, sources, rag, desktop]
---

# Sources (NotebookLM) work packages

> **Historical reference.** See the [product documentation](../Home.md) for the approved target.

Add the **NotebookLM** capability: attach sources to a project, index them, and answer questions **grounded only in those sources** with per-claim citations; refuse or flag when the added context does not support an answer. All AI routes through the existing model backbone (a `sources` role, falling back to `chat`) — **no new provider** and **no network when offline** (mock-model path). Storage reuses the existing project-scoped, vault-backed, safe-write boundary (atomic, symlink-checked, size-bounded, project-isolated) — the same rules boards and design directions already follow. Each card is one checkpoint, typically one focused session. An independent reviewer owns grounding and isolation evidence.

## NB-01 · Grounded answers from project sources

### NB-01-A — Source model and safe storage

- Depends on [UP-01-B](Work%20Packages%20-%20Upstream%20Integration.md#up-01-b--choose-an-existing-source-grounding-implementation).
- Work Define a project-scoped source record: id, kind (file / url / text), title, content, added timestamp, and project id. Persist sources project-relative through the existing safe-write boundary and the existing project-isolation rules. Read project files safely (no path traversal, no symlink follow, bounded size). Keep source content out of the diagnostics log and out of any echoed API response.
- Done when a reviewer can add a file source, a pasted-text source, and a URL source to one project; all three persist and reopen unchanged; a path outside the project, a symlink, and an oversized file are each rejected with a readable error; and a second project cannot read the first project's sources.

### NB-01-B — Chunk sources and retrieve the relevant segments

- Depends on NB-01-A.
- Work Split each source into searchable segments (bounded size, stable ids). Build a retrieval step that, given a question, returns the top-k most relevant segments across the project's sources. Reuse the existing search/index path where it fits; keep retrieval local and offline. No cross-project retrieval.
- Done when a question returns the most relevant segments from the added sources, an empty-source project returns none, and a query never returns another project's segments. Fixtures cover a clear hit, a near-miss, and an empty set.

### NB-01-C — Grounded answer with citations, refusal otherwise

- Depends on NB-01-B.
- Work Add a Tauri command `sources_answer(project_id, question)` that retrieves the top segments and asks the model (via the `sources` role, or `chat` when absent) to answer **only** from those segments, attaching a citation (source title + segment) to each claim. When the context does not support an answer, return a refusal/flag instead of an invented answer. No network when offline (mock-model path).
- Done when, with a mock model, a supported question is answered citing only the added sources, an unsupported question is refused/flagged rather than invented, and the offline path returns the mock refusal with no network call. The diagnostics log never contains source content.

### NB-01-D — Sources UI (add, list, ask, see cited answer)

- Depends on NB-01-C.
- Work Add a Sources view (route or panel) to add sources (file picker, URL, pasted text), list and remove them, ask a question, and show the grounded answer with per-claim citations. Use the existing design system; keyboard-accessible; clear empty, loading, and error states.
- Done when a Playwright scenario adds two sources, asks a question, and shows a cited answer; removing a source updates the list; the empty state and an error state are reachable and readable; the keyboard flow works.

### NB-01-E — Focused tests and full verification

- Depends on NB-01-D.
- Work Add focused tests for storage and isolation (NB-01-A), retrieval isolation (NB-01-B), grounding and refusal (NB-01-C), and the UI (NB-01-D). Delete or update any orphaned test. Run the repository checks.
- Done when `node scripts/test.mjs`, `pnpm verify`, desktop `svelte-check` + `tsc --noEmit` + `build`, and — for the Rust command — `cargo test --workspace` are all green, and no test asserts invented or removed behavior.
