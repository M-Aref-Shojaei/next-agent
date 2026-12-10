---
title: Work Packages - Upstream Integration
tags: [plan, tracking, agents, upstream]
---

# Upstream integration work packages

> **Historical reference.** See the [product documentation](../Home.md) for the approved target.

The target is one place in Next Agent to ask for work, with Hermes as the foundation. The lead interprets the request, delegates to named specialists, and returns a combined result. Specialists run as agents and use relevant skills and connected tools during their work. Users can describe the outcome they want without knowing specialist or skill names.

The project-wide rule is in [AGENTS.md](../../AGENTS.md). Use a licensed upstream implementation or an existing Next Agent component as the foundation for every capability. Preserve upstream attribution and document the pin and local changes. If no suitable implementation can be reused, bring the decision back to the owner before building a replacement.

## What exists today

Next Agent already has Hermes-derived delegation, learning tools, and a Rust broker. The standalone [Hermes adapter](../../services/hermes-adapter/README.md) is a stub. Agency Agents ships a [Hermes router](https://github.com/msitarzewski/agency-agents/tree/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/integrations/hermes) that searches for specialists and loads the selected profiles on demand. The [owner’s Agency Agents fork](https://github.com/M-Aref-Shojaei/agency-agents) is available. Use the reviewed MIT upstream revision `dca2ec4dfad654e7e0b355786aa79566ecdeb7d1` as the initial comparison point.

## UP-01 · Choose upstream bases for the capability gaps

### UP-01-A — Verify the notes and design bases

- **Depends on** — none.
- **Assign to** — architecture and design integration agent.
- **Work** — Audit the existing Logseq-derived file graph and the vault work under CL-03 for Obsidian-compatible notes. Audit the existing design ports and OpenPencil evaluation under DW-01 for Figma-compatible prototypes and flows. Identify what the project can reuse and what connectors are needed for direct interoperability.
- **Done when** — The decision identifies an existing base, its revision, license, local adapter, file compatibility, and remaining gaps for each capability. Existing CL-03 and DW cards reference the decision. There is one plan for each capability.

### UP-01-B — Choose an existing source-grounding implementation

- **Depends on** — none. Complete before NB-01-A.
- **Assign to** — research and retrieval agent.
- **Work** — Compare licensed implementations for source ingestion, retrieval, and citation grounding against NB-01. Include the current project index as a reuse candidate. Distinguish a direct NotebookLM connection from providing the equivalent grounded workflow.
- **Done when** — A pinned choice identifies reusable components, citation provenance, offline behavior, project isolation, and the changes required to NB-01. Record a blocker if no candidate meets the requirements.

### UP-01-C — Choose an existing pipeline implementation

- **Depends on** — none. Complete before PIPE-01-A.
- **Assign to** — workflow integration agent.
- **Work** — Compare connecting to n8n with reusing eligible workflow and graph-editor components. Check sharing and distribution terms, saved workflow format, existing adapter code, and offline behavior. Carry forward the three-stage branched workflow and graph validation acceptance criteria.
- **Done when** — A pinned choice identifies what is reused for editing, validation, and interchange, plus any service requirements. Existing PIPE-01 cards reference the decision.

## AGENT-01 · Launch the specialist team inside Next Agent

### AGENT-01-A — Prove the Hermes integration path

- **Depends on** — none. Can run alongside AGENT-01-B and UP-01.
- **Assign to** — Hermes integration agent.
- **Work** — Compare retaining the supported Hermes delegation and plugin lifecycle behind the executor seam with porting the necessary behavior into the existing runtime. Reuse an existing implementation for either route. Run a small local spike against the Agency Agents Hermes router. Trace task events, cancellation, credentials, worktree isolation, and approval enforcement through Next Agent.
- **Done when** — A short decision record names the chosen route, shows a specialist report returning through a prototype or fixture, and identifies how every tool action reaches the existing permission boundary. Verify version and packaging requirements.

### AGENT-01-B — Curate and pin the upstream roster

- **Depends on** — none. Can run alongside AGENT-01-A.
- **Assign to** — upstream roster agent.
- **Work** — Select 80 or more useful agents from the fork. Start with accounting, SEO, design, coding, review, planning, teaching, instruction, DevOps, communications, and support. Add relevant roles for notes, sources, and workflows. Use the upstream orchestrator and routing metadata, and record any compatibility changes. Evaluate generative search as a separate role from SEO.
- **Done when** — A catalog lists a stable identifier, trigger, source path, pin, and tool scope for each agent. Duplicate or overlapping roles are resolved, license and notice text are retained, and the agents are suitable for automatic dispatch. Review source prompts and required tools before selecting them.

### AGENT-01-C — Route ordinary requests from the lead agent

- **Depends on** — AGENT-01-A and AGENT-01-B.
- **Assign to** — orchestration agent.
- **Work** — Integrate the upstream lead and lazy routing behind the normal Next Agent chat. Keep a lightweight searchable roster. Load only selected specialist bodies. Support one specialist, independent work, and dependent handoffs, and return a combined report. Expose status and errors through the existing task timeline.
- **Done when** — Scripted tests cover single-role, multi-role, dependency, ambiguous request, missing specialist, cancellation, and partial failure. The default flow uses ordinary language and finds the roster across two projects while keeping each project’s context scoped.

### AGENT-01-D — Wire skills and connectors through permissions

- **Depends on** — AGENT-01-C. Can start a connector inventory during AGENT-01-A.
- **Assign to** — tools and permissions agent.
- **Work** — Map selected specialists to existing skills and available approved connectors. Reuse the broker and traceability. Begin with a local project skill and a supported connector. Record which of the four capability surfaces can already be invoked and which depend on UP-01 or existing implementation cards.
- **Done when** — A delegated specialist uses a relevant skill and a connector through the normal permission path. Tests cover a disabled connector, an approval denial, restricted child access, and cross-project isolation. The lead identifies unavailable tools accurately.

### AGENT-01-E — Run independent release acceptance

- **Depends on** — AGENT-01-D.
- **Assign to** — independent reviewer.
- **Work** — Verify upstream provenance, profile count, routing accuracy, tool scoping, and usability. Run a mixed pilot with development and business work. Compare first dispatch and completion latency with a small roster and the full roster using the same model and inputs. Collect local and live-model evidence separately.
- **Done when** — A reviewer can submit plain-language tasks in Next Agent, see the assigned specialists and approvals, and receive a combined result. The report includes routing outcomes, timing, supported integrations, remaining gaps, and repository check results. Record the owner’s approval before any release.

## First assignments

Start **AGENT-01-A**, **AGENT-01-B**, and the three **UP-01** investigations in parallel where agent capacity allows. Give the Hermes and orchestration work one integration owner. Keep candidate experiments isolated from shared production files. Carry selected upstream decisions into the existing Sources, Pipelines, and Design cards before their implementation starts.
