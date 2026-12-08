---
title: Agent Design Skills
tags: [reference, design, skills]
status: current
---

# Agent Design Skills

> **Historical reference.** See the [product documentation](../Home.md) for the approved target.

Third-party UI/UX skills for coding agents, ranked by adoption, and how to install the same one into Claude Code, Codex, Cursor, Copilot, Gemini CLI and [[Hermes Agent]].

All four candidates ship as `SKILL.md` packages following the [agentskills.io](https://agentskills.io) spec. That is the same format [[Hermes Agent]] reads (`<root>/<name>/SKILL.md`, see the Skills section there), so a single skill directory is portable across harnesses. The difference is only in the installer and the per-harness glue (hooks, slash commands, plugin manifests).

## Ranking

| Skill | Repo | Adoption | Scope |
|---|---|---|---|
| `frontend-design` | `anthropics/skills` | 974K installs; 784,427 all-time on skills.sh, #1 of 1,922 Design & UI skills (Aug 2026) | Aesthetic direction for front-end output. The default "don't build ugly UI" skill. |
| `web-design-guidelines` | `vercel-labs/agent-skills` | 277K+ installs (Mar 2026); 133K weekly | Review/audit pass: accessibility, focus, forms, motion, performance. Finds issues by file and line. |
| `impeccable` | `pbakaus/impeccable` | 112.3K (agentlist) | Design vocabulary: `polish`, `bolder`, `critique`, `audit`, plus a 62-rule deterministic checker. |
| `ui-ux-pro-max-skill` | `nextlevelbuilder/ui-ux-pro-max-skill` | ~40K GitHub stars (stars, not installs) | Design intelligence for web, mobile and desktop: layout, colour, type, UX rules. |

Numbers move; the ordering has been stable. `frontend-design` wins on raw installs, `web-design-guidelines` is the audit layer, `impeccable` is the only one with a documented Hermes path.

## Cross-harness support

| Harness | `frontend-design` | `web-design-guidelines` | `impeccable` | `ui-ux-pro-max` |
|---|---|---|---|---|
| Claude Code | yes (`/plugin`) | yes | yes (plugin + skill) | yes (marketplace) |
| Codex CLI | yes | yes | yes | yes |
| Hermes Agent | yes (plain `SKILL.md`) | yes (plain `SKILL.md`) | **yes, native** (`hermes plugins enable impeccable-design-hook`) | yes (plain `SKILL.md`) |
| Cursor / Copilot / Gemini / OpenCode | yes | yes | yes | partial |

`impeccable` is the only candidate that names Hermes in its own installer and ships a Hermes plugin for its design hook. Everything else is portable by copying the folder, but you wire it yourself.

## Install

One command, pick your harness from the prompt:

```
npx impeccable install
```

Scripted, for CI or repeatable setup:

```
npx impeccable install --providers=claude,codex,cursor --scope=project
```

Other entry points:

- Claude Code: `/plugin` → Discover → Impeccable.
- Any agentskills harness: `npx skills add pbakaus/impeccable`.
- Hermes: install the skill, then `hermes plugins enable impeccable-design-hook` and allow the hook in the harness.
- Update: `npx impeccable update`.

The alternatives:

```
npx skills add anthropics/skills --skill frontend-design
npx skills add vercel-labs/agent-skills --skill web-design-guidelines
npx ui-ux-pro-max-cli init --ai claude
```

## For this project

- **Pick `impeccable`.** It is the only one with first-class Hermes support, and Hermes is a harness we already embed ([[Hermes Agent]]). It also ships a deterministic rule set, which is testable.
- **Vendor it, do not install it globally.** `git submodule add https://github.com/pbakaus/impeccable vendor/impeccable`, then `npx impeccable link --source=vendor/impeccable --providers=claude,codex`. This is the [[ADR-0008 Modular Boundaries For Upstream Sync]] pattern: the pin lives in `upstream.lock.json`, upstream updates are a submodule bump, and nothing else in the tree moves.
- **Keep it out of the runtime.** The skill is authoring-time guidance for agents working on our UI ([[Desktop UI]], [[Design Studio]]). It is not a dependency of the app and must not be imported by `apps/desktop` or any crate.
- **Do not let it override [[ADR-0012 One Design System]].** The skill suggests aesthetics; our tokens and components still win. Any conflict resolves in favour of `DESIGN.md` and `tokens.css`.
- **Consider `web-design-guidelines` as a review-only add-on.** It is an audit pass, not a generator, so it complements `impeccable` without competing. Add it later if the review loop needs an accessibility checklist.

## Status

Researched 2026-11-25. **Not installed.** This environment has no outbound network (`registry.npmjs.org` does not resolve), so the `npx` commands above were not run. Run them from a machine with network, then record the pinned commit in `upstream.lock.json`.

## Sources

- https://www.paralect.com/skills/top-design-skills
- https://www.firecrawl.dev/blog/best-claude-code-skills
- https://ruoqijin.com/blog/frontend-design-skills-ai-agents
- https://github.com/pbakaus/impeccable
- https://impeccable.style/tutorials/getting-started/
- https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines
- https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- https://hermes-agent.nousresearch.com/docs/user-guide/features/skills
