---
title: Next Agent Product White Paper
tags: [product, scope]
---

# Next Agent product white paper

Next Agent is a fork of Hermes Agent with a marketplace of add-ons. A developer installs Next Agent and nothing else; each add-on installs with one press, inside Next Agent, with no sign-in and no setup ([decision record](adr/ADR-0022%20Next%20Agent%20Is%20a%20Hermes%20Fork%20With%20an%20Add-on%20Marketplace.md)).

Opening Next Agent with no project goes straight to defining one. From the definition, the agent works out which capabilities the project needs. For each one that is not installed yet, it asks you to press Install, and the capability's apps download and load inside Next Agent. You can add or remove capabilities per project.

Next Agent brings work and the material needed for that work into one project. A person can give the lead agent a goal, get help from the relevant specialists, and review the result alongside the notes, designs, sources, and workflows that informed it.

| Capability | What a person can do |
|---|---|
| Agent | Ask for an outcome, see which specialists were assigned, review their combined output, and follow the task on the desktop. |
| Notes | Write, link, and find project knowledge. Open related notes and inspect their relationships. |
| Design | Build screens and clickable prototypes. Review the intended flow and record design decisions. |
| Sources | Add supporting material, ask a question, and inspect citations for the answer. |
| Workflows | Define repeatable steps, connect branches, validate the workflow, and follow the status of a run. |

These are first-party product capabilities. External product integrations are outside the current product scope. [Mobile access](capabilities/Mobile%20Access.md) is planned for a later release. See the [scope decisions of 2026-12-08](adr/ADR-0017%20Scope%20Decisions%202026-12-08.md).

## A complete first workflow

1. Open a project and add a brief and supporting documents to Sources.
2. Ask the lead agent for a plan and a prototype. It delegates evidence review, planning, and design to the relevant specialists.
3. Review the cited findings, record decisions in Notes, and walk through the prototype in Design.
4. Save the repeatable steps as a visual Workflow.

The first release proves a representative set of specialists in that workflow. The target catalog has at least 80 named specialists as routing and review mature.
