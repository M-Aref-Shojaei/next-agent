---
title: Mobile Access
tags: [agent, mobile]
---

# Mobile access

**Product target. Delivery status is tracked separately.**

A first-party phone companion connects to the same lead agent and task history as the desktop. It supports pairing, project selection, task submission, status, cancellation, and notifications. The desktop executes the work and handles approvals.

| Situation | Expected behavior |
|---|---|
| Pairing a phone | Show a time-limited pairing request on the desktop. Require confirmation and allow removal of an individual paired device. |
| Submitting work | Show the selected project. Confirm submission after the desktop accepts it. Give an accepted request one task record across retries. |
| Connection drops | Show disconnected status and label the last known task state. Require an explicit retry for unsent requests. Accepted work may continue while the desktop is running. |
| Requesting cancellation | Show cancellation as requested until the desktop confirms it. Display the actual final state if the task finishes first. |
| Task finishes, fails, or needs attention | Send a notification when delivery is available. Open the corresponding task on tap. Keep sensitive task and project content off the lock screen. |
| Pairing is revoked | Reject future requests for that device and stop its task notifications. |

The release plan must identify which connections are supported, what happens when the phone app is in the background, and how the product reports notification permission or delivery problems. Connection transport and notification delivery design remain open.
