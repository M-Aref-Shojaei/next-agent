---
title: HB-01-B OpenPencil Connection Test
tags: [hb, hb-01-b, open-pencil, design, test, qa]
status: skipped by the owner on 2026-12-08 — no design was created; the connection needs the desktop app with a document open
package: HB-01-B
date: 2026-12-08
---

# HB-01-B — OpenPencil connection test (hands-on)

## Run 2

Re-run after the orchestrator saw the OpenPencil desktop app process running, using a scratch folder
inside the allowed root (`/Users/aref`): `/Users/aref/Library/Caches/next-agent/hb-01-b/`.
Rule: call tools one at a time; if step 1 or 2 answers "not connected", stop there — no retry,
no app start, no workaround.

| # | Step | Tool called | Worked? | Exact error / answer | ~Time |
|---|---|---|---|---|---|
| 1 | Check connection | `list_documents` | ❌ | `{"error":{"error":"OpenPencil app is not connected. STOP and tell the user: \"The OpenPencil desktop app is not running or no document is open. Please start the app and open a document, then try again.\" Do NOT attempt to start the app yourself or retry automatically."}}` | <1s |
| 2–6 | Create / edit / read back / export | — | ⛔ not run | Stopped per the task rule after step 1's "not connected" answer. No `create_document`, `create_shape`, `update_node`, `set_fill`, `set_text`, `get_node`, or `export_image` call was issued. | — |

**Files created:** none. No `.fig` document, frame, or PNG was created anywhere (no write call
was issued). The scratch folder `/Users/aref/Library/Caches/next-agent/hb-01-b/` was not touched.

**Updated bottom line.** The connection is **still not functional** in Run 2. Even with a
scratch path now inside the allowed root (`/Users/aref`) and the app reported running, the first
connection check (`list_documents`) answered *"OpenPencil app is not connected"* — i.e. the app is
not running **or no document is open**. Per the rules I stopped at step 1: I did not retry, did not
start/restart the app, and did not attempt to work around it. Steps 2–6 were therefore not run and
are not verified. The only remaining unblocker is the owner actually opening a document in the
running OpenPencil app (so the connection reports "connected"), after which this test can proceed.

**Scope.** Test the existing `open-pencil` MCP tool connection in Hermes. Create a small
design (frame + title text + button), change it (rename frame, change button fill, change
title text), read it back, and export an image — all inside one scratch folder only.
Record, per step: the tool called, whether it worked, the exact error if it failed, and
rough timing. Report only what was actually done and seen.

**Honest bottom line.** The connection is configured and the `open-pencil` MCP server is
reachable, but it is **not functional today**: the OpenPencil **desktop app is not running**
(no document open), so every editor tool returns *"OpenPencil app is not connected."*
Separately, `create_document` refused the mandated scratch path as **"outside the allowed
root: `/Users/aref`"** — the scratch folder (`/private/tmp/claude-501/...`) is not writable
by OpenPencil. No design was created, changed, or exported, and **no file was written** to
the scratch folder. I did not start the app, work around the root restriction, or repeat
rejected calls.

---

## Step-by-step results

| # | Step (task) | Tool(s) called | Worked? | Exact error / result | ~Time |
|---|---|---|---|---|---|
| 0 | Discover tools | `tool_search` (Hermes) + deferred catalog | ✅ | 127 `mcp__open_pencil__*` tools visible (list below) | <1s |
| 1 | Understand env / read state | `get_settings` | ❌ | `"OpenPencil app is not connected. STOP and tell the user: \"The OpenPencil desktop app is not running or no document is open. Please start the app and open a document, then try again.\" Do NOT attempt to start the app yourself or retry automatically."` | <1s |
| 1 | Understand env / read state | `list_documents` | ❌ | Same "app is not connected" error as `get_settings`. | <1s |
| 2 | Create scratch file | `create_document` (kind=design, path=`.../scratchpad/hb-01-b-scratch/hb-01-b-scratch.fig`) | ❌ | `"Path is outside the allowed root: /Users/aref"` — no file created. | <1s |
| 3 | Create frame | `create_shape` (type=FRAME, 400×300, name="HB-01-B Test Frame") | ❌ | Same "app is not connected" error. | <1s |
| 4 | Rename frame | `update_node` (name="Renamed Frame") | ❌ (blocked) | Not processed by OpenPencil. Hermes MCP guardrail: `"MCP server 'open-pencil' rejected the last 4 calls (it is reachable; see the error text those calls returned). Paused for ~59s. Do NOT repeat the same call — fix the arguments/URL/target or use a different approach."` | ~59s pause, then rejected |
| 4 | Change button fill | `set_fill` (color="#1E66F5") | ❌ (blocked) | Same guardrail rejection. | ~59s pause, then rejected |
| 4 | Change title text | `set_text` (text="HB-01-B Title") | ❌ (blocked) | Same guardrail rejection. | ~59s pause, then rejected |
| 5 | Read back | `get_node` (depth=1) | ❌ (blocked) | Same guardrail rejection. | ~59s pause, then rejected |
| 6 | Export image | `export_image` (format=PNG) | ❌ (blocked) | Same guardrail rejection. | ~59s pause, then rejected |

**Notes on step 4–6.** Steps 4–6 were issued in one batch after step 3. The first editor
failure (step 3) already returned the "app is not connected" error; the remaining queued
calls were then **rejected by the Hermes MCP guardrail** (a rate/repeat limit, ~59s pause)
rather than reaching OpenPencil. They therefore never produced an OpenPencil response of
their own. All of them would return the same "app is not connected" error if the app were
running a document — but that was **not** verified, and I did not retry.

---

## What actually worked vs. failed

**Worked (server responded):**
- `tool_search` / deferred catalog — the full 127-tool list is visible (names below).
- `create_document` — the MCP server **is up and did path validation** (it returned a
  specific "outside the allowed root" error, proving the server is reachable and the
  allowed root is `/Users/aref`).

**Failed — "OpenPencil app is not connected" (app not running / no document open):**
- `get_settings`, `list_documents`, `create_shape`.

**Blocked — Hermes MCP guardrail (repeat/rejection limit, ~59s pause), never reached OpenPencil:**
- `update_node`, `set_fill`, `set_text`, `get_node`, `export_image`.

**No file was created anywhere** (create_document was refused; nothing else could run).

---

## Does the OpenPencil app have to be running? What does the owner see?

- **Yes, the OpenPencil desktop app must be running (with a document open)** for the
  connection to do anything. The server is a live bridge to the running editor, not a
  headless file API: every editor tool (`get_settings`, `list_documents`, `create_shape`)
  returns *"The OpenPencil desktop app is not running or no document is open. Please start
  the app and open a document."* The one exception is `create_document`, which does
  server-side path validation even with the app down.
- **What the owner sees today:** nothing — the app is not running, so there is no OpenPencil
  window. I could not verify the live on-screen editing behavior (canvas updating as tools
  run) because the app was not running. Based on the tool design (it operates on the running
  editor's active document), **when the app is running the owner would see the OpenPencil
  desktop window with the canvas/frames updating live** — but that specific observation was
  **not** made in this test.

---

## Where are the scratch file and image?

- **Scratch file:** does **not** exist. The mandated folder
  `/private/tmp/claude-501/-Users-aref-vscode-next-agent/fac1b329-fc25-40dc-a0e3-925bc864e96b/scratchpad/hb-01-b-scratch/`
  exists and is empty. `create_document` refused to write there ("Path is outside the allowed
  root: `/Users/aref`"). I did not write a design file elsewhere (that would violate the
  "files inside the scratch folder only" rule).
- **Image / screenshot:** does **not** exist. `export_image` was blocked before it ran.

**Conflict to flag:** OpenPencil's allowed root is **`/Users/aref`** (the home directory),
but the mandated scratch folder is under **`/private/tmp/...`**, which is outside it. So even
with the app running, OpenPencil would **refuse to create or save a file in the mandated
scratch location**. This needs a decision (see "Missing for the Design pack").

---

## What is missing / blocking for the Design pack (HB-03)

1. **OpenPencil must be running.** The connection only works against the live desktop app.
   The Design pack's "OpenPencil opens inside Next Agent" (HB-03 acceptance) therefore depends
   on the app actually running and having a document open. Unverified end-to-end today.
2. **Root mismatch.** OpenPencil's allowed root is `/Users/aref`; the test's required scratch
   location (`/private/tmp/...`) is outside it, so file creation there is refused. The Design
   pack needs an allowed-root that covers the real project/scratch locations (or a
   documented convention for where `.fig` files live) before agent-created designs can be
   saved where Next Agent expects them.
3. **No headless mode verified.** `create_document` appears to do server-side work (path
   check) even with the app down, but the actual file creation was never observed because the
   path was outside the root and the app is down. Whether designs can be created/edited without
   the desktop app open is **unverified**.
4. **Repeat-call guardrail.** Repeated failing editor calls trigger a ~59s Hermes MCP pause
   and batch rejection. Not a blocker for normal use, but a test/retry workflow must avoid
   hammering the same failing call.

**Unblocker (next action):** Start the OpenPencil desktop app, open a document, and re-run this
test — with the scratch `.fig` path inside the allowed root (`/Users/aref`) or after the allowed
root is widened to include the real project/scratch folder. Then steps 2–6 (create frame/title/
button, rename, recolor, change text, read back, export PNG) can be verified end-to-end.

---

## Appendix — the 127 `open-pencil` tools I can see (by name)

`activate_document`, `add_comment`, `analyze_clusters`, `analyze_colors`, `analyze_overlaps`,
`analyze_spacing`, `analyze_typography`, `apply_patch`, `arrange`, `batch_update`,
`bind_variable`, `boolean`, `clone_nodes`, `close_document`, `combine_as_variants`,
`convert_to_components`, `create_collection`, `create_connector`, `create_document`,
`create_instance`, `create_page`, `create_shape`, `create_slice`, `create_slot`,
`create_spec`, `create_variable`, `create_vector`, `delete_collection`, `delete_nodes`,
`delete_variable`, `describe`, `diff_nodes`, `diff_pixels`, `edit_spec`, `export_code`,
`export_component_map`, `export_design_tokens`, `export_image`, `export_pdf`, `export_svg`,
`expose_instance_swap`, `find_nodes`, `flatten_nodes`, `generate_image`, `generate_vector`,
`get_ancestors`, `get_authoring_reference`, `get_behaviour`, `get_bindings`, `get_bounds`,
`get_codegen_prompt`, `get_collection`, `get_current_page`, `get_document_info`,
`get_font_status`, `get_icons`, `get_jsx`, `get_node`, `get_page_tree`, `get_path`,
`get_selection`, `get_settings`, `get_spec`, `get_variable`, `get_variable_modes`,
`get_viewport`, `group_nodes`, `import_design_tokens`, `import_mermaid`, `import_svg`,
`insert_icon`, `insert_library_component`, `lint`, `lint_fix`, `list_available_fonts`,
`list_collections`, `list_comments`, `list_components`, `list_documents`, `list_libraries`,
`list_pages`, `list_recent_documents`, `list_statuses`, `list_variables`, `open_document`,
`preview_patch`, `query_nodes`, `redo`, `render`, `reparent_node`, `replace_node`,
`reply_to_comment`, `resolve_comment`, `save_document`, `search_icons`, `search_stock_photos`,
`search_web`, `set_behaviour`, `set_blend_mode`, `set_constraints`, `set_effects`, `set_fill`,
`set_font`, `set_image_fill`, `set_layout`, `set_layout_child`, `set_listing_role`, `set_path`,
`set_radius`, `set_selection`, `set_size_limits`, `set_spec`, `set_status`, `set_stroke`,
`set_text`, `set_text_properties`, `set_text_range`, `set_variable`, `set_variable_mode`,
`set_viewport`, `switch_page`, `transform_path`, `undo`, `ungroup_nodes`, `update_node`,
`update_settings`, `zoom_to_fit`.

**What I did NOT do (per rules):** did not start the OpenPencil app, did not install or
change any settings, did not open/change/delete any design file, did not write anything
outside this report, did not commit or push, and did not edit the task tracker.
