---
title: ADR-0019 Next Agent Is Hermes Plus On-Demand Feature Packs
tags: [adr, architecture, hermes, scope]
status: accepted
---

# ADR-0019 Next Agent is Hermes plus on-demand feature packs

- **Status:** accepted (owner decision) · **Date:** 2026-12-08
- **Changed by:** [[ADR-0022 Next Agent Is a Hermes Fork With an Add-on Marketplace]] (2026-12-09), which replaces decisions 1, 2 and 3. Next Agent is now a fork of Hermes with an add-on marketplace, not unchanged Hermes plus a plugin.
- **Supersedes:** [[ADR-0015 Implementation Baseline (V1-01-A)]]. **Changes:** decisions 1, 2, 3 and 6 of [[ADR-0017 Scope Decisions 2026-12-08]]. **Evidence:** [[ADR-0018 Hermes Model Handling (MDL-01-A)]].

## Context
- ADR-0015 made the repository's own Rust and Tauri app the base and ruled out a Python runtime. Hermes features were to be rebuilt inside it.
- Work package MDL-01-A showed the cost of that: the model gateway alone is about 9,900 lines to replace, and Hermes's managed local engine and sign-in flows would each have to be rebuilt.
- The owner already uses Hermes Agent and wants it as the base. Hermes already provides models, sign-ins, skills, memory, scheduled jobs, projects, a task board, a desktop app and a web dashboard, and it can be extended with plugins, skills and tool connections (MCP).
- On the owner's machine, OpenPencil is already connected to Hermes as a tool connection.

## Decision
1. **Hermes Agent is the base.** It is used as it is, not rebuilt and not copied into another runtime.
2. **Each capability is an existing app connected to Hermes.** We clone or install the app and connect the features we need through Hermes's plugin, skill and tool-connection mechanisms. We change Hermes's own code only when no extension point exists, and then as little as possible.
3. **Next Agent is one install.** Installing Next Agent installs Hermes and the Next Agent plugin. Nothing else has to be downloaded by hand.
4. **Feature packs install on demand.** During project definition the agent works out which capabilities the project needs. For each one that is not installed, it asks the owner to press Install. The pack then downloads, installs and loads without further steps.
5. **One environment.** An installed pack's screens open inside Next Agent. The owner does not switch to a separate app window to use it. The pack starts and stops its app itself, so the owner never has to open that app first. The owner confirmed this on 2026-12-08 ("we should somehow build it into the Hermes agent app"), after the HB-01-B test showed that today's OpenPencil connection only works while the separate OpenPencil desktop app is open with a document.
6. **Functionality first, interface last.** Every capability is connected and tested through Hermes before any change to Hermes's UI and UX. The interface work is planned only when the capabilities work.

## Feature packs (first list)
| Pack | Apps | Status |
|---|---|---|
| Design | OpenPencil (editor, `.fig`), Open Design (running HTML prototypes), a design specialist skill | OpenPencil is already connected on the owner's machine |
| Notes | Logseq (AGPL-3.0, open source). The owner chose it over Obsidian on 2026-12-08 because it is easier to integrate and build in | Hermes has an Obsidian skill but no Logseq skill, so the connection has to be found upstream or written |
| Sources | Something like NotebookLM. First candidate: Open Notebook. NotebookLM itself is a cloud service and cannot be installed | Hermes already has a grounded-citations skill |
| Workflows | Something like n8n. First candidate: n8n itself, or Activepieces if n8n's licence does not allow it | Hermes has scheduled jobs and a task board but no visual editor |
| Voice | Speech to text and text to speech for English and Persian. Start with the voice Hermes already has. Add small local models from Hugging Face only where Persian falls short | Built into Hermes: local Whisper for speech to text, and Edge TTS (online, free) by default for speech, with Piper, KittenTTS and NeuTTS as local options. The speech engine is separate from the chat model's engine, so using it does not unload the chat model. Speech to text is pinned to English today. Persian is untested. The owner already uses Hex (MIT, local) for English dictation and rates it highly, so it is a candidate for speech to text |
| Assistant | An always-on personal assistant like OpenAI's Dots or Meta's Muse: it keeps working in the background, organises tasks, hands work to specialists, and checks in before anything consequential. It may run on the owner's home lab server, and it must be able to send requests to Hermes on the Mac | Hermes already runs an always-on gateway with scheduled jobs, memory and a task board. Hermes also has an API server other machines can call. It listens only on the Mac itself by default and needs a key |

The owner named the Notes, Sources, Workflows, Voice and Assistant needs on 2026-12-08 as "some sort of" each product. The candidates are starting points, except Notes, where the owner chose Logseq. Each pack's first card confirms the licence, and whether the app may be downloaded on demand, before it is connected.

Running prototypes use Open Design's approach: the agent writes real HTML and it runs in a sandboxed preview. This replaces the click-through player in ADR-0017 decision 3.

## Consequences
- **No longer needed:** replacing the 9Router port (MDL-01-B, MDL-01-C), and removing the Coucou overlay and Telegram channels from the repository's app (CLN-01, CLN-02). They are simply not connected.
- **Set aside:** the repository's Rust core, permission engine, worktree review, audit log and diagnostics log. They stay in the repository as reference and as a source of parts. Each needs comparing with what Hermes provides before anything is reused or dropped. Approvals and permissions are the most important comparison.
- **Harder:** one installer now has to carry Hermes (Python) and install packs that have their own runtimes. That is solved after the capabilities work.
- **Risk:** changing Hermes's interface could mean maintaining a fork of a fast-moving project. Prefer a plugin or theme. HB-01-A checks what is possible.
- **Licences:** Hermes Agent is MIT, OpenPencil is MIT, Open Design is Apache-2.0. Each pack records its app's licence and pin before it ships.

## Not yet verified
- Whether a Hermes plugin can show another app's screen inside the Hermes desktop app or dashboard.
- Whether a plugin can download and install an app on demand, and on which platforms.
- Whether a plugin can take part in project creation.

HB-01-A answers these from the Hermes source before anything is built. **Answered on 2026-12-08 in [[ADR-0020 Extending Hermes for Next Agent (HB-01-A)]]:** yes to all three. A plugin shows a local app in the desktop app's sandboxed frame, can download, verify and start an app, and can call project creation. Hermes gives no ready-made call for supervising an outside app and no signal when a project is created, so the plugin writes those parts.
