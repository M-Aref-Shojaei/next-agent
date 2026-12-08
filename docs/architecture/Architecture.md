---
title: Architecture and Safeguards
tags: [architecture, safeguards]
---

# Architecture and safeguards

Hermes Agent is the base, and each capability is an existing app connected to it as an on-demand feature pack ([ADR-0019](../adr/ADR-0019%20Next%20Agent%20Is%20Hermes%20Plus%20On-Demand%20Feature%20Packs.md)). The boundaries below are requirements. How Hermes meets each one is checked by work package HB-01-C before a pack relies on it.

| Boundary | Product requirement |
|---|---|
| Project | Notes, designs, sources, workflows, and task records belong to one project. Each client request selects an authorized project. A project's definition records which capabilities it uses. |
| Agent and tool access | The lead delegates narrowly scoped work. Specialist access inherits the parent limits. Tool actions and required approvals go through the same permission boundary wherever the work starts. |
| Task state | The desktop records accepted requests and task transitions. Reconnection, duplicate requests, and cancellation reconcile against that task record. |
| Phone (future) | Pairing grants revocable device access. Protect requests and updates in transit. Put minimal event details in notifications and open the task for the full result. |
| Evidence and diagnostics | Record enough task evidence to review results and approval decisions. Keep credentials and private project content out of diagnostic records and notifications. |
| Workflow execution | Validate before running. Each step receives the inputs and permissions it needs. Preserve which steps ran and where an approval or failure interrupted the process. |

Decisions still needed include storage and import formats for Sources and Workflows, and whether a failed audit-log write stops a task. Phone decisions wait until that feature is scheduled. Document evidence and tradeoffs when choosing them.
