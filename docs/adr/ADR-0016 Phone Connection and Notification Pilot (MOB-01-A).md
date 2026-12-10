---
title: ADR-0016 Phone Connection and Notification Pilot (MOB-01-A)
tags: [adr, mobile]
status: deferred
---

# ADR-0016 Phone connection and notification pilot (work package MOB-01-A)

- **Status:** deferred. The owner moved phone access to a future release on 2026-12-08 ([[ADR-0017 Scope Decisions 2026-12-08]]). Nothing below is scheduled. · **Date:** 2026-12-04 · **Owner direction:** no Telegram, no Coucou

## Starting point for later (discussed 2026-12-08, not tested)
The owner wants no paid server. A design that costs nothing to run:
- The desktop app is the server.
- The phone page is a static web app on free hosting. No request or project content passes through the host.
- Phone and desktop connect directly, peer to peer (WebRTC), paired by a QR code on the desktop.
- Notifications use Web Push through the phone browser's own push service. On iPhone this needs iOS 16.4 or later and the page added to the home screen.
- Limits: the desktop must be on; some networks block direct connections, where a free mesh VPN is the fallback.

This replaces the local WebSocket transport below as the first thing to test, because a phone browser needs a trusted HTTPS origin for installable apps and notifications.

## Context
MOB-01-A asks for a decision record choosing the phone-connection pilot and the
notification route. Architecture.md fixes the boundary: pairing grants revocable
device access; requests/updates protected in transit; minimal event details in
notifications, open the task for the full result; credentials and private project
content stay out of diagnostics and notifications. Product.md leaves the transport
choice open. The owner rejected reusing the two existing phone paths (see Decision).

## Decision
- **Rejected (owner direction):** the existing Telegram channel gateway
  (`crates/channels`) and the vendored Coucou phone link / overlay
  (`apps/desktop/coucou`, `src-tauri/src/phone_link`). The pilot is first-party.
- **Pilot transport (recommended):** a first-party local server on the desktop
  (WebSocket over TLS; loopback + LAN) exposing the existing task/event API
  (`spawn_task`, `TaskHandle.events()`, `cancel`, `respond`). The phone connects
  over the **same network** (same-network / LAN pilot). This reuses the Rust core's
  task + event pipeline and the permission boundary — **no new task store**.
- **Phone client (decision needed):** **PWA first** (any phone browser, installable,
  no app store), native app later. Owner to confirm PWA-first before MOB-01-B.
- **Notifications (pilot):** in-band real-time task-state events over the same
  WebSocket — `task-finished` / `task-failed` / `needs-attention` with a **minimal
  payload** (task id + status only; no project content). Opening a task requires the
  same authorization as the desktop. **OS background push (APNs/FCM) = deferred.**
- **Pairing and revocation:** first-party desktop-confirmed, time-limited pairing that
  issues a **revocable device credential**; the desktop lists paired devices and can
  revoke. A revoked device loses access and its prior credential is invalid.
- **Supported vs deferred:**
  - **Supported (pilot):** same-network/LAN reachability; foreground task
    submit/observe/cancel; in-band state events; revocable pairing.
  - **Deferred:** cross-network / remote access (needs a public TLS-terminated route);
    OS background push on the phone; lock-screen safe-content push.

## Consequences
- Reuses the existing task/event/permission seams (no new task store). New surface is
  limited to: the local WebSocket server, the phone client, and a revocable
  `device_credentials` store (never emitted in notifications or diagnostics).
- In-band notifications avoid a new upstream (no APNs/FCM provider) and make the
  minimal-payload rule trivial to enforce.
- **This is new work** (the two existing implementations the owner rejected are not
  reused). Per AGENTS.md, the client choice (PWA vs native) and the LAN-only scope
  need owner confirmation before implementation (MOB-01-B).
- In-transit protection = TLS on the WebSocket; in LAN mode the same-network
  assumption holds. Desktop-unreachable case: the phone shows last-known state +
  explicit retry (aligns MOB-01-C).

## Alternatives considered
- **Telegram channel gateway (`crates/channels`):** rejected by owner.
- **Coucou phone link / Android relay (`apps/desktop/coucou`):** rejected by owner.
- **OS push (APNs/FCM) as the primary notification route:** deferred — new upstream
  provider; needs pairing/revocation (MOB-01-B) + permission boundary (V1-01-D) first;
  iOS background push also requires a native app.
