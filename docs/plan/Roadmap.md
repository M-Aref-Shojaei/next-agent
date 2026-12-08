---
title: Roadmap and Acceptance
tags: [plan, acceptance]
---

# Roadmap and acceptance

| Task | Depends on | Acceptance |
|---|---|---|
| Define the project and task boundaries | Scope approval | Two projects remain isolated, requests are recorded once, and task state, approvals, and cancellation are observable. |
| Prove lead-agent routing | Project and task boundaries | Plain language selects a specialist and multiple dependent specialists. An unavailable tool or failed specialist is reported accurately. |
| Prove Notes and Sources | Project boundaries | Notes reopen with intact links. A cited answer can be traced to project material and an unsupported answer is flagged. |
| Confirm how Hermes is extended | ADR-0019 | A record from the Hermes source says how a plugin adds screens, installs apps on demand, and takes part in project creation. |
| Prove one pack end to end | Extension record | The Design pack installs from project definition, opens inside Next Agent, and the agent changes a design. |
| Define projects and install packs on demand | Extension record | With no project, Next Agent opens project definition. It proposes the packs the project needs and installs each one on the owner's click. |
| Connect the remaining packs | One pack proven | Notes, Sources, and Workflows each have a chosen app, connected and tested through Hermes. |
| One installer | All packs connected | A clean machine gets Hermes and the Next Agent plugin from one install on macOS, Windows, and Linux. |
| Interface | Everything above works | The UI and UX of Hermes are changed, by plugin or theme where possible. |
| Prove Design | Project boundaries | A design opens and saves as `.fig`. A saved, clickable prototype reopens, plays, and identifies broken links. |
| Prove Workflows | Project boundaries | Save and reopen a branched workflow. Explain a validation failure and show run status in a controlled task. |
| Verify the first complete workflow | All five capabilities | Verify the workflow in [the white paper](../Product.md) with the actual UI and record the results and remaining gaps. |
| Expand the specialist catalog | Routing and first-workflow evidence | Reach at least 80 reviewed profiles without loading full instructions for unused specialists. Record routing outcomes and timing. |

Phone access is a future feature and has no roadmap row yet.

Track ownership, verification evidence, and approval in the [task tracker](Task%20Tracker.md).
