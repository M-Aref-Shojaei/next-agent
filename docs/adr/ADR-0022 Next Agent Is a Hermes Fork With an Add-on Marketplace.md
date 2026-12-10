---
title: ADR-0022 Next Agent Is a Hermes Fork With an Add-on Marketplace
tags: [adr, architecture, hermes, scope, marketplace]
status: accepted
---

# ADR-0022 Next Agent is a Hermes fork with an add-on marketplace

- **Status:** accepted (owner approved the wording on 2026-12-09) · **Date:** 2026-12-09
- **Supersedes:** decisions 1, 2 and 3 of [[ADR-0019 Next Agent Is Hermes Plus On-Demand Feature Packs]]. ADR-0019 decisions 4, 5 and 6 still hold. **Background:** [[ADR-0020 Extending Hermes for Next Agent (HB-01-A)]], which describes the plugin route this decision replaces.

## Context
- ADR-0019 kept Hermes Agent unchanged and connected each app through a plugin. The plugin would download each app and run it as a separate program shown in a panel.
- On 2026-12-09 the owner rejected that shape. Their words: "a fork of the Hermes agent and in this fork we have some sort of marketplace … that app and that code … have a perfect connection into the Hermes agent in the core of the Hermes agent. Without any connection, without any login, without any extra information. Just the installation … not an outsource app, not an outside app … when the developer install[s] the Hermes agent all he or she need is next agent, nothing more."
- The repository already holds an earlier Next Agent app (Rust and Tauri). The owner says it "is not what I wanted".

## Decision
1. **Next Agent is a fork of Hermes Agent.** It is Hermes's code under the Next Agent name, kept in our own repository. It is the only thing a developer installs.
2. **The fork has a marketplace.** It lists Next Agent add-ons. The owner presses Install, or Add, and the add-on is ready to use.
3. **An add-on is code inside Next Agent, not an outside app.** Installing it adds its code to the running product and wires it into Hermes's core: its tools, its screens, its settings and its data. It does not start a separate program, it needs no sign-in, no key and no setup questions, and it uses the models and accounts Next Agent already has.
4. **Add-ons are built from upstream code.** For each app the owner names, we start from its licensed source (the reuse rule in `AGENTS.md`), take the parts we need, and port them into an add-on. We record the repository, pinned revision, licence and our changes.
5. **The old app is audited before anything is reused.** Each feature of the repository's earlier app is checked against this definition. A feature is kept only if it exists, works, and fits the goal. Everything else is deleted, and that part starts from scratch.
6. **Still true from ADR-0019:** add-ons can also be proposed during project definition (decision 4); everything opens in one window (decision 5); functionality first and the interface last (decision 6).

## Add-ons (first list)
| Add-on | What the owner wants | Starting code |
|---|---|---|
| Design | Like Figma, with a design system, a design specialist, and running prototypes | OpenPencil (MIT), Open Design (Apache-2.0) |
| Notes | Logseq | Logseq (AGPL-3.0) |
| Sources | Like NotebookLM | Open Notebook, to be confirmed |
| Workflows | Like n8n | n8n if its licence allows, otherwise Activepieces |
| Voice | Speech to text and text to speech in English and Persian | Hermes's built-in voice, Hex (MIT), small Hugging Face models |
| Assistant | Always on, like OpenAI's Dots or Meta's Muse, able to run on the home lab and reach Next Agent on the Mac | Hermes's gateway, scheduled jobs, memory, task board, API server |

## Consequences
- **We own the fork's upkeep.** Hermes changed about 15,800 times in the 30 days before this decision. The fork needs a written way to take Hermes updates, and a test run on every update. Keeping our changes in clearly separated folders makes that cheaper.
- **Licences now combine.** Add-on code ships inside Next Agent with Hermes's MIT code. A copyleft add-on changes what we must publish: Logseq's AGPL-3.0 code inside Next Agent would make the combined program subject to AGPL terms. n8n's licence may not allow this use at all. Each add-on's first task settles its licence before any code is ported.
- **The plugin route is set aside.** The plugin cards in the task tracker (HB-02 and the "connect a pack" cards) are replaced. ADR-0020's findings stay useful: Hermes's extension points, its projects, its sandboxed frame and its local engine supervisor are parts the fork can use directly.
- **The old app may lose most of its code.** The audit decides. Nothing is deleted before the owner approves the audit.
- **Safeguards still apply.** Approvals, permissions, project isolation and logs follow [Architecture and safeguards](../architecture/Architecture.md). HB-01-C compares Hermes with them.

## Owner's answers (2026-12-09)
1. **Where the fork lives:** in this repository. The old app is reviewed first (NA-02-A); the parts the owner rejects are deleted (NA-03-A), and the fork goes in after that.
2. **Taking Hermes updates:** a watcher checks Hermes's releases and reports whether each one is stable and fits our goal. The fork takes an update only after that check and the owner's approval, perhaps weekly, perhaps monthly, depending on how Hermes's maintainers work. For reference: Hermes published a stable release every three to seven days from October to December 2026, with test builds in between, and released v1.0.0 on 2026-12-08.
3. **Who publishes add-ons:** others can too. The owner does not want a monopoly. Because an add-on's code runs inside Next Agent's core, a third-party add-on needs a review, a signature and limited permissions before it can be installed. NA-05-A designs this.
