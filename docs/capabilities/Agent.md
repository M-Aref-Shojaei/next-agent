---
title: Agent
tags: [capability, agent]
---

# Agent

The Hermes-style lead agent is the single point of contact for project work. Give it a goal in ordinary language. It identifies the needed expertise, assigns named specialists, and returns one response with the deliverables, evidence, and unresolved items.

## Delegation

- Start with a representative roster covering coding, review, planning, design, sources, DevOps, SEO, accounting, teaching, instruction, communications, and support. Grow to 80 or more distinct profiles with machine-readable role descriptions and reviewed routing examples.
- A specialist has a defined role, task brief, and tool scope. It may use relevant approved skills during the task. The person interacts with the lead and can see the specialists that contributed.
- Load selected specialist instructions on demand. Route independent work together and pass only the necessary findings into dependent work. Compare first-dispatch and completion timings as the roster grows.
- Track dispatch, task progress, approvals, cancellation, and partial failures in the project timeline. Show where a task needs input or access to continue.

## Review and reachability

The desktop executes tasks and handles approvals. The task record identifies the project and the client that submitted it. Specialist actions stay within the permissions of the parent task. Reaching the agent from a phone is a [future feature](Mobile%20Access.md).

## Models

The agent is Hermes Agent, with its own model handling: a managed local engine, and providers connected by API key or sign-in. [ADR-0018](../adr/ADR-0018%20Hermes%20Model%20Handling%20%28MDL-01-A%29.md) records what it provides. No provider signs in with browser cookies.
