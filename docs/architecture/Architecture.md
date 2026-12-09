---
title: Architecture and Safeguards
tags: [architecture, safeguards]
---

# Architecture and safeguards

Next Agent is a fork of Hermes Agent, and each capability is an add-on built into it from upstream code ([ADR-0022](../adr/ADR-0022%20Next%20Agent%20Is%20a%20Hermes%20Fork%20With%20an%20Add-on%20Marketplace.md)). The boundaries below are requirements. How Hermes meets each one is checked by work package HB-01-C before an add-on relies on it.

| Boundary | Product requirement |
|---|---|
| Project | Notes, designs, sources, workflows, and task records belong to one project. Each client request selects an authorized project. A project's definition records which capabilities it uses. |
| Agent and tool access | The lead delegates narrowly scoped work. Specialist access inherits the parent limits. Tool actions and required approvals go through the same permission boundary wherever the work starts. |
| Task state | The desktop records accepted requests and task transitions. Reconnection, duplicate requests, and cancellation reconcile against that task record. |
| Phone (future) | Pairing grants revocable device access. Protect requests and updates in transit. Put minimal event details in notifications and open the task for the full result. |
| Evidence and diagnostics | Record enough task evidence to review results and approval decisions. Keep credentials and private project content out of diagnostic records and notifications. |
| Workflow execution | Validate before running. Each step receives the inputs and permissions it needs. Preserve which steps ran and where an approval or failure interrupted the process. |

Decisions still needed include storage and import formats for Sources and Workflows, and whether a failed audit-log write stops a task. Phone decisions wait until that feature is scheduled. Document evidence and tradeoffs when choosing them.
