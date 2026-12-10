---
title: ADR-0018 Hermes Model Handling (MDL-01-A)
tags: [adr, model, provider, hermes]
status: proposed
---

# ADR-0018 Hermes model handling (work package MDL-01-A)

- **Status:** proposed (owner approval pending) · **Date:** 2026-12-08 · **Package:** MDL-01-A (read-only, documentation only)
- **Hermes revision inspected:** `a6d60eda2aa6d0bf59189a79647ca8e35600a141` (detached `HEAD` at `~/.hermes/hermes-agent`).
- **Pinned in `upstream.lock.json`:** `main @ fa1aab3187fa9951fa7c3620e0aa6f922d6636f6` (checked 2026-11-15).
- **How the inspected revision differs from the pin:** `fa1aab31` is an **ancestor** of `a6d60eda`; the checkout is **8,135 commits ahead** of the pin (`git rev-list --count fa1aab31..HEAD` = 8135; `git merge-base --is-ancestor fa1aab31 HEAD` → true). Every claim below is from the newer revision, so it is a **superset** of what the pin has for the model path. Treat the pin as stale for model handling; re-pin if the owner wants the lock to match.
- **Method:** source only. No `~/.hermes/auth.json`, `config.yaml` values, or credential material was read or printed. Line counts are estimates (±20%).

## Context
[[ADR-0017 Scope Decisions 2026-12-08]] (decision 2) replaces the 9Router port (`crates/core/src/router`) with Hermes Agent's own model handling. The 9Router port is the only path to a model today, so the order is fixed: (1) record what the pinned Hermes revision provides, (2) build the replacement, (3) remove the port. This record is step 1. The default is to **port** (as skills/memory were) so the app stays one installer with no Python runtime ([[ADR-0015 Implementation Baseline (V1-01-A)]]); any part that only works by running Hermes itself is flagged back to the owner as a separate decision.

The current gateway is a small OpenAI-pivot seam: `CompletionClient` (`crates/core/src/llm.rs:201`) with OpenAI chat types, token usage, and stream accumulation, implemented by the `crates/core/src/router` adapter — **12,327 lines** of Rust across 23 files, or **9,926 lines** excluding the dedicated test file `gateway/tests.rs` (2,401 lines). Files: `providers.rs`, `client.rs`, `combo.rs`, `smart.rs`, `affinity.rs`, `budget.rs`, `breaker.rs`, `cache.rs`, `catalog.rs`, `overflow.rs`, `pricing.rs`, `reasoning.rs`, `settings.rs`, `fetch.rs`, `mod.rs`, `translate/{mod,anthropic,gemini}.rs`, `savers/{mod,prompts,rtk}.rs`, and `gateway/{mod,tests}.rs`. Most files also carry inline `#[cfg(test)]` test modules, not separately measured.

## 1. Local models: how Hermes runs or reaches them
**Plain statement: Hermes has no inference engine of its own.** It installs and supervises an external **llama.cpp** binary and talks to it over an OpenAI-compatible HTTP endpoint; it can also point at other local servers (LM Studio, Ollama, vLLM) the same way.

- **Managed llama.cpp runtime.** A separate, supervised `llama-server` process is the "engine." Hermes downloads a pinned build and GGUF weights, starts the server, and resolves the `llamacpp`/`llama.cpp`/`llama-cpp` provider alias to that managed server (a state file), or to a detected external `llama-server` (rev `a6d60eda`, `hermes_cli/local_runtime/endpoint.py:1-65`, `hermes_cli/local_runtime/bootstrap.py:175-457`).
  - The server is a **router with `--models-autoload`** that loads an unloaded model on first request; status reads pass `autoload=false` so a probe does not load a model (`hermes_cli/local_runtime/endpoint.py:child_query`, `:102-107`).
  - Hardware is probed (GPU/VRAM/RAM) and the catalog is filtered to models that fit; a model that needs more memory or a newer engine is excluded from the recommendation (`hermes_cli/web_routers/local_models.py:338-348`, `hermes_cli/model_setup_flows_local.py:127-153`).
  - The engine tag is pinned per machine ("PM"), CPU on every target that has a build; the exact build is installed on first model download (`hermes_cli/model_setup_flows_local.py:20-28,133-136`, `hermes_cli/local_runtime/binaries.py`).
- **Other local servers** are ordinary `custom`/OpenAI-compatible endpoints: LM Studio (`plugins/model-providers/lmstudio/`), Ollama / Ollama-Cloud (`plugins/model-providers/ollama-cloud/`, `auth.py:1453-1560` treats `vllm`/`llamacpp`/`ollama` as `custom`), vLLM (`hermes_cli/cli_agent_setup_mixin.py:95`).

**Implication:** "reach a local model" is an HTTP client to a separate process. The **process supervision** (install pinned binary, download weights, start/stop/bounce the server, liveness via `psutil`, ownership guards) is Hermes-runtime machinery and is **not** portable as data; it is a porting target or must be dropped.

## 2. Hosted providers: API key vs sign-in
Hermes declares every provider once as a `ProviderProfile` with an `auth_type` (rev `a6d60eda`, `providers/base.py:199`, `providers/README.md`). Observed `auth_type` values: `api_key` (default), `oauth_device_code`, `oauth_external`, `external_process`, `aws_sdk`, `vertex`, and plugin-defined.

**By API key** (static bearer from env or the credential pool) — the large majority, each a `ProviderProfile` under `plugins/model-providers/<name>/` (rev `a6d60eda`):
- `anthropic` (`anthropic/__init__.py:56`, `auth_type="api_key"`), `xai` (`xai/__init__.py:9`), `meta-ai` (`meta-ai/__init__.py:63`), `fireworks` (`:33`), `deepinfra` (`:57`), `novita` (`:11`), `gmi` (`:11`), `upstage` (`:53`), `nebius-token-factory` (`:41`), `alibaba`/`alibaba-coding-plan` (`:40/:49`, `:28/:37`), `actual` (`:91`), `minimax` API-key rows (`minimax/__init__.py:42,47`), `azure-foundry` (`:12`), `router` (`:296`), `openrouter` (`plugins/model-providers/openrouter/`).
- `bedrock` uses `aws_sdk` (a SigV4/SDK credential, not a static key — `bedrock/__init__.py:14`). `vertex` mints a service-account token passed as the key (`vertex/__init__.py:32`, `auth_type="vertex"`).

**By sign-in** (OAuth / browser / device code) — each with its own auth flow module (rev `a6d60eda`):
- **Device-code login** (`auth_type="oauth_device_code"`): `nous` (`nous/__init__.py:75`, flow `auth_nous.py`), `xai-oauth` (`auth.py:2024`, flow `auth_xai.py`). The user gets a `user_code` + `verification_url`, Hermes polls for the token (`providers/base.py:start_device_login/poll_device_login/save_device_login`, `auth_device_flow.py`).
- **OAuth sign-in** (`auth_type="oauth_external"` / `"oauth_device_code"`), described as each flow actually is (rev `a6d60eda`):
  - `openai-codex` (`openai-codex/__init__.py:9`): default is a **device-code** login (`auth_codex.py`); an **opt-in authorization-code + PKCE flow on a loopback listener** also exists (`auth_codex_browser.py:1-12`, redirect `http://localhost:1455/auth/callback`, device-code is the fallback when that port is taken). Hermes keeps its **own** Codex session, separate from Codex CLI / VS Code (`auth_codex.py:1-8`). The `auth_mode: "chatgpt"` label (`auth_codex_browser.py:168`) is only the backend host (`chatgpt.com`), **not** a browser session.
  - `minimax` OAuth row (`minimax/__init__.py:56`): a **user-code grant with PKCE** (`auth_minimax.py:61-210` — `_minimax_pkce_pair` yields `user_code` + `verification_uri`, then `_minimax_poll_token` polls with the `code_verifier`).
  - `qwen-oauth` (`qwen-oauth/__init__.py:69`): **reads a token file** written by the Qwen CLI (`~/.qwen/oauth_creds.json`, `auth_qwen.py:29-33`). **Qwen OAuth was discontinued 2026-04-15** and the current Qwen CLI no longer creates that file, so Hermes steers the user to an API-key provider instead (`auth_qwen.py:22-26`).

**Plain statement (section 2):** **No model provider in Hermes signs in with browser cookies or a browser session.** Every sign-in in this revision is a standard OAuth grant — device-code, authorization-code + PKCE on a loopback listener, or a token file produced by an external CLI — where the user approves in their own browser and Hermes only opens an authorize URL and listens on loopback. A cookie-style / browser-session sign-in is **not** available in this revision.
- **PKCE browser sign-in**: the `PKCESession`/`PKCEStartResult` protocol binds a loopback listener, the UI opens the authorize URL, and `on_complete` saves the credential (rev `a6d60eda`, `providers/base.py:28-61,328-332`; `web_routers/oauth_pkce.py`, `auth_oauth_pkce_plugin.py`).
- **External-process providers** (`auth_type="external_process"`): an agent CLI driven over stdio (ACP) rather than HTTP, e.g. `kimi-coding`; the profile declares `process_command`/`process_args`/`login_args` (rev `a6d60eda`, `providers/base.py:261-275,584-592`).

**How each is implemented:** all sign-in paths exchange tokens at a provider token endpoint and hand the rotated fields (`access_token`, `refresh_token`, `expires_at_ms`) to the credential pool; the profile's `refresh_credential` / `start_*_login` / `save_*_login` hooks own the token endpoints, and Hermes "passes no secrets beyond the pooled row itself" (rev `a6d60eda`, `providers/base.py:207-219,320-337`).

## 3. Where credentials are stored and how they are protected
- **Store:** `~/.hermes/auth.json` holds per-provider state, the **credential pool**, and suppression markers (rev `a6d60eda`, `hermes_cli/auth.py:1-13,479-503`). In profile mode a profile `auth.json` is primary and the global-root `auth.json` is a read-only per-provider fallback (`hermes_cli/auth.py:818-939`).
- **Protection:** the only I/O primitives are `_auth_store_lock` / `_load_auth_store` / `_save_auth_store` — a **cross-process `flock`** around each read/write transaction and **atomic `0o600` writes** (rev `a6d60eda`, `hermes_cli/auth.py:4-6,711`). A single-use-refresh-token policy quarantines/clones single-use OAuth grants so one session cannot replay another's grant (`auth_oauth_grants.py`, `hermes_cli/auth.py:50-53,1887-1912`).
- **Env-var keys** are also accepted (`env_vars` per profile, e.g. `ANTHROPIC_API_KEY`); provider `secret_env_vars` are **stripped from every spawned subprocess** while the profile is registered (`providers/base.py:338-340`).
- **Contrast with this repo:** the 9Router port keeps keys in the **OS keychain** (`provider:<id>`) with rows in `llm_connections` (`docs/upstream/9Router.md`). Hermes does **not** use the OS keychain — it uses a `0o600` JSON file. Our MDL-01-B requirement ("secrets stay in the OS keychain") is therefore **our** constraint, not a Hermes behavior to copy.

## 4. How tokens and cost are reported
- **Per response:** `record_response_usage` normalizes `response.usage` into input/output/cache-read/cache-write/reasoning, folds it into the context compressor, the usage anchor, and the running **session** token totals, then estimates cost and enqueues a token delta (rev `a6d60eda`, `agent/turn_usage.py:25-37,143-376`). No-usage responses are still counted as an API call for observability (`agent/turn_usage.py:152-169`).
- **Cost estimate:** `estimate_usage_cost(...)` in `agent/usage_pricing.py` produces `amount_usd`, `status`, `source`; subscription-included spend is flagged `billing_mode="subscription_included"` (rev `a6d60eda`, `agent/turn_usage.py:305-354`). Pricing data comes from **models.dev** (`agent/models_dev.py`) and the billing-route resolver (`agent/usage_pricing.py:resolve_billing_route`, `get_pricing_entry`).
- **Account-level usage:** `AccountUsageSnapshot` / `render_account_usage_lines` render provider usage windows (e.g. Codex rate-limit resets) (rev `a6d60eda`, `agent/account_usage.py:27-140,330-390`).
- **Cost guardrail (soft):** `expensive_model_warning` confirms a model only when **known** pricing exceeds **$20/M input** or **$100/M output** (never fires on unknown pricing) (rev `a6d60eda`, `hermes_cli/model_cost_guard.py:12-15,73-132`).
- **What Hermes does NOT report:** there is **no hard daily/monthly spend cap** and **no "Usage page"** equivalent to ours. The word "budget" in the Hermes source refers to iteration/thinking/context budgets, not money (verified: no monetary cap in `agent/`, `hermes_cli/`).

## 5. Mapping each part onto the current gateway interface
"Portable to Rust" = the logic can be re-implemented against the `CompletionClient` seam without a Python runtime. "Needs the Hermes runtime" = it is process supervision / a Python flow / a live dependency that only works by running Hermes. Size = estimate of Rust lines for a port (±20%); "—" = no Rust work (data/config) or not ported.

| Hermes part (rev `a6d60eda`) | Current gateway part | Disposition | Est. size |
|---|---|---|---|
| `ProviderProfile` registry + `auth_type` (`providers/base.py:175-350`, `plugins/model-providers/*`) | `router/providers.rs` presets | **Portable to Rust** (declarative profile table) | ~300–500 |
| OpenAI-compatible chat wire + `usage` parsing | `llm.rs` `TokenUsage`/`StreamAccumulator` | **Portable to Rust** (already present) | — (exists) |
| Native adapters (Anthropic Messages, Gemini, Responses) | `router/translate/{anthropic,gemini}.rs` | **Portable to Rust** (already present) | — (exists) |
| Per-response usage normalize + session totals (`agent/turn_usage.py:25-37`) | `llm.rs` `TokenUsage`, `router/pricing.rs` | **Portable to Rust** (add reasoning/cache buckets we already parse) | ~100–200 |
| Cost estimate from models.dev (`agent/usage_pricing.py`, `agent/models_dev.py`) | `router/pricing.rs` + `pricing.json` | **Portable to Rust** (port the price table + resolver) | ~300–500 |
| Credential pool read/write, `0o600`+flock (`hermes_cli/auth.py:936-1089`) | OS keychain `provider:<id>` | **Needs the Hermes runtime** if copied verbatim; **Portable** as "use OS keychain" (our rule) | — (keep keychain) |
| API-key provider auth (`auth.py:1296,1593`) | `router/providers.rs` keys | **Portable to Rust** | — (exists) |
| Device-code sign-in (`auth_device_flow.py`, `auth_nous.py`, `auth_xai.py`) | *none* | **Portable to Rust** (loopback + poll) but non-trivial | ~400–700 / provider |
| PKCE browser sign-in (`providers/base.py:28-61`, `oauth_pkce.py`) | *none* | **Portable to Rust** (loopback listener) | ~300–500 |
| OAuth sign-in flows (Codex device-code + loopback-PKCE; MiniMax user-code + PKCE; Qwen token-file) (`auth_codex.py`, `auth_codex_browser.py:1-12`, `auth_minimax.py:61-210`, `auth_qwen.py`) | *none* | **Portable to Rust** (standard OAuth grants over HTTP + a loopback listener; per-provider token endpoints/refresh quirks need care) | ~300–600 / provider |
| External-process / ACP providers (`providers/base.py:261-275`) | *none* | **Needs the Hermes runtime** (spawns a CLI over stdio) | n/a |
| Managed llama.cpp runtime (install/start/supervise) (`hermes_cli/local_runtime/*`) | Ollama/LM Studio presets in `router/providers.rs` | **Needs the Hermes runtime** for the managed path; **Portable** if we only talk to an *external* `llama-server`/Ollama/LM Studio over HTTP | ~600–1,000 (managed) / — (external) |
| Provider fallback chain (`agent/agent_init_fallback.py`, `walk_init_fallback_chain`) | `router/combo.rs` fallback + `client.rs` | **Portable to Rust** (we already have fallback) | — (exists) |
| Soft cost guard (`hermes_cli/model_cost_guard.py`) | `router/budget.rs` | **Portable to Rust** (port the threshold) | ~50–100 |

## 6. Current features with no Hermes equivalent
These exist in `crates/core/src/router` today and have **no** counterpart in the inspected Hermes revision. Removing the 9Router port (MDL-01-C) drops them unless we re-add them deliberately:
- **Budget caps** — daily/monthly per-role or overall, warn at 80%, block with HTTP 402 or steer to the cheapest priced model (`router/budget.rs`). Hermes only has a soft expensive-model confirmation, no hard cap.
- **Circuit breaker** — per provider, opens after 3 failures (transport/5xx), 60 s doubling to 30 min, one probe in flight (`router/breaker.rs`). Hermes has no provider cooldown/breaker (its "breaker" references are tool-loop/kanban/stale-call, not provider failover).
- **Usage page** — per-request rows, daily rollups, by-provider/model/account/endpoint breakdowns, hourly/daily chart, 20 most recent (`router/pricing.rs`, `docs/upstream/9Router.md`). Hermes renders account-usage lines and session totals in the TUI, not a dashboard.
- **Combos / smart / round-robin / capability reorder** — user-defined multi-model groups with strategies and sticky quality-switching (`router/combo.rs`, `router/smart.rs`, `router/affinity.rs`, `router/overflow.rs`). Hermes has a single fallback chain, not multi-model combos.
- **Token savers** — Caveman/Ponytail/custom-prompt injection, RTK tool-output compression, prompt-cache `cache_control` placement (`router/savers/*`). Not present in the inspected Hermes source.
- **Response cache (exact), catalog import, cache-aware cost, reasoning replay, overflow switch** (`router/cache.rs`, `router/catalog.rs`, `router/pricing.rs`, `router/reasoning.rs`, `router/overflow.rs`). No Hermes equivalent.

## 7. Licences of every part proposed to reuse
- **Hermes Agent** — **MIT** © 2025 Nous Research (`~/.hermes/hermes-agent/LICENSE`). Covers all Python files cited above (`providers/*`, `hermes_cli/auth*.py`, `agent/turn_usage.py`, `agent/usage_pricing.py`, `agent/models_dev.py`, `agent/account_usage.py`, `hermes_cli/model_cost_guard.py`, `hermes_cli/local_runtime/*`).
- **models.dev** pricing data — the price table Hermes reads (`agent/models_dev.py`). This is third-party data, **not** Hermes code; its license must be confirmed separately before we ship a ported price table. (Not verified in this pass — see "Could not verify.")
- **llama.cpp** (the local engine binary) — separate upstream (llama.cpp project), MIT; we would not bundle it, only supervise an install. License to be re-confirmed at the pin used.
- **This repo** workspace license is AGPL-3.0-or-later (`upstream.lock.json`, ADR-0009); reusing MIT code is compatible.

## 8. Recommendation per part, and the decisions the owner still has to make
**Recommendation (port the model path, not the runtime):**
- **Port to Rust** (matches ADR-0015's no-Python default): the `ProviderProfile` table, API-key auth, OpenAI wire + usage parsing (already present), per-response token accounting, cost estimate from a price table, the soft cost guard, and **talking to an external local server** (`llama-server`/Ollama/LM Studio) over HTTP.
- **Do NOT port the managed llama.cpp runtime** (install pinned binary, download weights, supervise/bounce the server, `psutil` liveness, ownership guards) — that is the one large block that is genuinely "needs the Hermes runtime." Either (a) keep it out and require the owner to run their own local server, or (b) scope a Rust supervisor as separate work.
- **Do NOT copy the `auth.json` `0o600` file store.** Keep the existing OS-keychain rule (MDL-01-B). Port only the *shape* of the credential pool (multiple rows per provider, single-use-refresh handling) into keychain rows.
- **Sign-in providers:** every sign-in in this revision is a standard OAuth grant (device-code; authorization-code + PKCE on a loopback listener; or a token file from an external CLI) — **none use browser cookies or a browser session**. All are **portable to Rust** (HTTP + a small loopback listener + token polling); the remaining work is per-provider token endpoints and refresh quirks. External-process/ACP providers are out of scope for a desktop model gateway.
- **Re-add, do not assume:** budget caps, the circuit breaker, the Usage page, and combos are **ours** and have no Hermes source. If the owner wants them after the swap, they must be re-implemented (they are small-to-medium ports).

**Decisions the owner still has to make:**
1. **Local models:** require an owner-run server (Ollama/LM Studio/external `llama-server`) and drop Hermes's managed runtime — **or** commission a Rust supervisor for the managed llama.cpp path? (The default per ADR-0017 is "port, no Python runtime," which pushes toward requiring an owner-run server.)
2. **Which sign-in providers** to support in MDL-01-B: device-code (Nous, xAI) only, or also the other OAuth flows (Codex device-code + loopback-PKCE, MiniMax user-code + PKCE)? Note: **no Hermes provider signs in with browser cookies or a browser session** — if the owner expects a cookie-style sign-in, that is **not** available in this revision and would be net-new work, not a port.
3. **Budget caps / circuit breaker / Usage page / combos:** keep (re-implement in Rust) or drop with the 9Router port?
4. **Re-pin `upstream.lock.json`** from `fa1aab31` to the inspected `a6d60eda` (or the revision MDL-01-B builds against), and confirm the models.dev price-table license before porting it.
5. **Credential store:** confirm the OS-keychain rule stands (reject Hermes's `auth.json` file store).

## Consequences
- Positive: a single model path with provider profiles in one place; local + hosted + sign-in all described from source; no Python runtime required for the ported subset; the "what Hermes does not provide" list is explicit so the owner can re-add what matters.
- Negative: the managed local runtime and external-OAuth flows are the two blocks that do not port cleanly; dropping the 9Router port without re-adding it loses budget caps, the circuit breaker, the Usage page, and combos.
- Follow-ups: MDL-01-B builds the approved subset behind `CompletionClient`; MDL-01-C removes the port and migrates saved connections (re-enter or keychain-migrate).

## Alternatives considered
- **Bundle the Hermes Python runtime** for the managed llama.cpp + external-OAuth blocks: rejected by default (ADR-0015 one-installer, no Python); would need an explicit owner decision.
- **Keep 9Router and add Hermes providers on top:** rejected — ADR-0017 fixes the order (replace, then remove), and two model paths would fight over the `CompletionClient` seam.
- **Port everything 1:1:** rejected — the managed runtime and provider-quirky OAuth are disproportionate to the value; the mapping above sizes them so the owner can choose.

## Could not verify (for the report)
- **models.dev price-table license** — not confirmed in this pass; must be checked before shipping a ported price table.
- **Exact llama.cpp build tag / license at the pinned revision** — the pin is dynamic ("PM"); the specific build and its MIT attribution should be re-confirmed at MDL-01-B.
- **Per-provider OAuth token endpoints / refresh quirks** (Codex device-code + loopback-PKCE, MiniMax user-code + PKCE, Qwen token-file — Qwen discontinued) — the flow mechanics are described, but each provider's token endpoint and refresh edge cases were not traced end-to-end; a port would need per-provider verification.

## Next unblocker
Owner decision #1 (local-models: owner-run server vs Rust-managed llama.cpp) and #2 (which sign-in providers) unblock MDL-01-B; the lock re-pin (#4) should land with MDL-01-A's approval.
