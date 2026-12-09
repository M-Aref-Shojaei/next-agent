---
title: Implementation Work Packages
tags: [plan, implementation, hermes]
status: planned
---

# Implementation work packages

This handoff defines the work to implement the [approved product scope](../Product.md) through small, independently verifiable changes. The [Task Tracker](Task%20Tracker.md) owns parent outcomes and approvals. The package dependencies below govern when a specialist can start. The earlier implementation record is available in [Repository Reference](../reference/Repository%20Reference.md).

## Start and coordination

1. Hermes Agent is the base, and each capability is an existing app connected to it as an on-demand feature pack ([ADR-0019](../adr/ADR-0019%20Next%20Agent%20Is%20Hermes%20Plus%20On-Demand%20Feature%20Packs.md)).
2. Next Agent is now a fork of Hermes with an add-on marketplace ([ADR-0022](../adr/ADR-0022%20Next%20Agent%20Is%20a%20Hermes%20Fork%20With%20an%20Add-on%20Marketplace.md)). Start with the NA cards. Pass cards to the Hermes agent one at a time. The coordinating session reviews each result against its card and approves or rejects it.
3. Connect through Hermes's plugin, skill, and tool-connection mechanisms. Change Hermes's own code only when no extension point exists, and say so in the report.
4. Record each connected app's repository, pinned revision, license, and local changes.
5. Functionality first. No card changes Hermes's interface until HB-09.

## Hermes specialist roster

If the curated Hermes specialist catalog is installed, use the matching aliases for actual delegation. The catalog belongs to the Hermes environment that runs these cards. The product’s own pilot catalog is tracked under AGT-01-A.

| Work | Hermes aliases |
|---|---|
| Planning and implementation | `project-planner`, `software-architect`, `software-engineer`, `workflow-designer`, `devops` |
| Evidence and review | `research-synthesist`, `code-reviewer` for independent or defensive review, `qa` |
| Design and communication | `product-designer`, `communications`, `support` |
| Subject specialties | `accounting`, `seo`, `geo`, `teacher`, `instructor` |

## Next Agent fork (ADR-0022)

These cards come first. The add-on cards are written after the audit (NA-02-A), one add-on at a time, starting from each app's licensed code.

### NA-01-A — Approve the new definition

- **Specialists** — Owner and project planner. **Depends on** — —.
- **Deliverable** — The owner reads [ADR-0022](../adr/ADR-0022%20Next%20Agent%20Is%20a%20Hermes%20Fork%20With%20an%20Add-on%20Marketplace.md) and approves or corrects it, and answers its three open questions: where the fork lives, how often it takes Hermes updates, and who may publish add-ons.
- **Done when** — ADR-0022 is marked accepted, with the owner's answers recorded in it.

### NA-02-A — Audit the old Next Agent app against the new definition

- **Specialists** — Software architect and independent code reviewer. **Depends on** — NA-01-A.
- **Deliverable** — List every feature of the earlier Next Agent app in this repository: the desktop app under `apps/desktop`, the Rust crates under `crates/`, the packages under `packages/`, and the services under `services/`. For each one record: what it does; whether it works today, by running its tests and naming the command and result; whether Hermes already provides the same thing (cite the Hermes file); and whether it fits [ADR-0022](../adr/ADR-0022%20Next%20Agent%20Is%20a%20Hermes%20Fork%20With%20an%20Add-on%20Marketplace.md). Give each a verdict: keep, keep as a source of parts for an add-on, or delete. Read-only; this card deletes nothing.
- **Done when** — One table covers every crate, package, service and app screen, with evidence for each verdict. The total size marked for deletion is stated. Nothing is deleted. The owner can approve or change each verdict line by line.

### NA-03-A — Delete what the audit rejects

- **Specialists** — Software engineer and independent code reviewer. **Depends on** — NA-02-A.
- **Deliverable** — Remove the code, tests, scripts and docs whose verdict the owner approved as delete. Keep upstream notices for anything kept.
- **Done when** — The repository builds and its remaining tests pass. Nothing the owner marked keep was removed. The removed size matches the audit.

### NA-04-A — Create the Next Agent fork of Hermes

- **Specialists** — DevOps specialist and software architect. **Depends on** — NA-03-A.
- **Deliverable** — Create the fork in this repository, after the old app's rejected parts are deleted (NA-03-A). Start from Hermes's latest stable release, not a test build. It builds and runs from source on the owner's Mac under the Next Agent name. Hermes's own tests run in CI. Write down how the fork takes Hermes updates, and keep Next Agent's own changes in clearly separated folders so updates stay cheap.
- **Done when** — Next Agent starts from the fork and passes Hermes's test suite. One Hermes update is taken by following the written steps, and the time it took is recorded. The licence and attribution for Hermes are in place.

### NA-05-A — Build the add-on marketplace into the fork

- **Specialists** — Software architect, software engineer, and independent security reviewer. **Depends on** — NA-04-A.
- **Deliverable** — A marketplace screen inside Next Agent, and the add-on system behind it. An add-on is a folder of code with a manifest: name, version, licence, upstream source and pin, the tools, screens, settings and data it adds. Install adds it to the running product and wires it into Hermes's core; Remove takes it out cleanly. No add-on asks for a sign-in, a key or setup answers. Use Hermes's own extension points where they fit ([ADR-0020](../adr/ADR-0020%20Extending%20Hermes%20for%20Next%20Agent%20%28HB-01-A%29.md)).
- **Done when** — A sample add-on installs with one press, adds a tool the agent can use and a screen in the same window, survives a restart, and removes cleanly. A damaged or unsigned add-on is refused with a clear message. Others can publish add-ons too, so the card also defines how a third-party add-on is reviewed, signed, and limited to the permissions it declares, and the owner approves that design. The security review has no open finding.

### NA-06-A — Watch Hermes releases and take updates

- **Specialists** — DevOps specialist and independent code reviewer. **Depends on** — NA-04-A.
- **Deliverable** — A watcher that checks Hermes's new stable releases on a schedule. For each one it reports what changed, whether it is stable (no follow-up fix release within a few days, no open regression reports it can find), whether it touches the parts Next Agent changed, and whether Next Agent's tests pass on it. The owner decides whether to take it.
- **Done when** — The watcher reports on one real Hermes release with those four answers. Taking an approved update follows the written steps from NA-04-A and leaves Next Agent working. Nothing is updated without the owner's approval.

## Hermes-based packages (on hold)

ADR-0022 replaced the plugin route these cards follow. HB-01-C, HB-01-D, HB-10-A and HB-11-A still apply. The rest are kept for their acceptance criteria and will be rewritten as add-on cards after the audit.

### HB-01-A — Record how Hermes can be extended

- **Specialists** — Software architect. Use a code reviewer for the recommendation. **Depends on** — None. Read-only.
- **Deliverable** — A decision record from the Hermes Agent source that answers: how a plugin adds a screen to the desktop app and to the dashboard, and whether that screen can show another local app; how a plugin, skill, or tool connection is installed, and whether one can download and install an external app on demand; how a plugin can take part in creating or opening a project; what a plugin may not do; and how Hermes itself is installed by its bootstrap installer.
- **Done when** — Every claim quotes the revision and file. The record says plainly what is not possible without changing Hermes. It recommends how the Next Agent plugin should be built and lists the owner's decisions. This package changes documentation only.

### HB-01-B — Test the OpenPencil connection that exists

- **Specialists** — Product designer and QA specialist. **Depends on** — None.
- **Deliverable** — With the OpenPencil connection already configured in Hermes, ask the agent to create a small design, change it, and read it back. Record which tools worked, which failed, and how long each step took. Use a new scratch file only.
- **Done when** — The report lists each step with its result, and attaches the resulting file or a screenshot. It says whether OpenPencil has to be running, and what the owner sees. Nothing outside the scratch file changes.

### HB-01-C — Compare Hermes approvals with the safeguards

- **Specialists** — Security reviewer and software architect. **Depends on** — None. Read-only.
- **Deliverable** — A comparison of Hermes's approval, permission, and audit behaviour with the boundaries in [Architecture and safeguards](../architecture/Architecture.md) and with the repository's own permission engine. Cover project isolation, scoped permissions for delegated work, the record of approvals, and what reaches logs.
- **Done when** — Each boundary is marked met, partly met, or not met by Hermes, with the source file quoted. Gaps have a proposed fix by configuration, plugin, or reuse of repository code. This package changes documentation only.

The cards from here are the full build, in order. Each pack follows the same four steps: confirm the app and its licence and prove it runs inside Next Agent; connect it as a pack; verify it; then it joins the whole-product test.

### HB-01-D — Close the safeguard gaps

- **Specialists** — Security reviewer and software engineer. **Depends on** — HB-01-C.
- **Deliverable** — Take each boundary HB-01-C marks "partly met" or "not met". Fix it by Hermes configuration first, then by the Next Agent plugin, then by reusing repository code. Bring anything that would need a change to Hermes itself to the owner.
- **Done when** — Each gap is fixed with a test that shows it, or is listed as accepted by the owner with the reason. No gap is left unrecorded.

### HB-02-A — Create the Next Agent plugin

- **Specialists** — Software engineer and independent code reviewer. **Depends on** — HB-01-A.
- **Deliverable** — A plugin in this repository with the two halves Hermes expects: an agent half and a desktop half ([ADR-0020](../adr/ADR-0020%20Extending%20Hermes%20for%20Next%20Agent%20%28HB-01-A%29.md) section 7). It is installed with Hermes's own command, from our repository, pinned to one commit, as ADR-0020 section 5 recommends. It adds one "Next Agent" screen and one `/nextagent` command and nothing else. It stays inside Hermes's public plugin surface and changes no Hermes file. Upstream notices are recorded.
- **Done when** — On the owner's Mac, a pinned install passes Hermes's security scan with no finding that needs confirmation. The screen opens and the command answers. Removing the plugin leaves nothing behind. The plugin's tests run in CI.

### HB-02-B — Define the pack format and the pack list

- **Specialists** — Software architect and software engineer. **Depends on** — HB-02-A.
- **Deliverable** — A pack file states: the pack's name; each app with its official source, pinned version, checksum, licence, and notices; how the app is started and stopped; the local address its screen is shown from; which tools and skills connect it to Hermes; and where it keeps each project's data. A pack list names Design, Notes, Sources, Workflows, Voice, and Assistant with their status. A check refuses an incomplete pack file.
- **Done when** — A pack file without a pin, a checksum, or a licence is refused with a clear message. The pack list shows on the Next Agent screen. The format is documented with one worked example.

### HB-02-C — Install, start, and stop a pack's app

- **Specialists** — Software engineer, DevOps specialist, and independent security reviewer. **Depends on** — HB-02-B.
- **Deliverable** — Hermes has no ready-made call for running an outside app ([ADR-0020](../adr/ADR-0020%20Extending%20Hermes%20for%20Next%20Agent%20%28HB-01-A%29.md) section 2), so the plugin provides it, modelled on how Hermes manages its own local model engine. It downloads from the official source, verifies the checksum, stages and then publishes the files, starts the app as a child process that listens only on the owner's computer, checks it is healthy, and stops it when Hermes quits or the pack is removed. The owner is asked once per install.
- **Done when** — With a small sample app: Install ends with the app running. A failed download or a checksum mismatch stops with a clear message and leaves nothing half-installed. No process is left running after Hermes quits. Nothing listens beyond the computer itself. It works on macOS, and the report says what differs on Windows and Linux. The security review has no open finding.

### HB-02-D — Show a pack's app in a Hermes panel

- **Specialists** — Software engineer and product designer. **Depends on** — HB-02-C.
- **Deliverable** — A panel in the Hermes desktop app that shows a running pack app through Hermes's sandboxed frame ([ADR-0020](../adr/ADR-0020%20Extending%20Hermes%20for%20Next%20Agent%20%28HB-01-A%29.md) section 1). That frame gives the page no storage of its own and no access to the rest of Hermes. Test with the sample app what works inside it: saving state, clipboard, opening and saving files, keyboard focus, and resizing. For each thing that does not work, record the approved way around it or name the change that would be needed.
- **Done when** — The sample app opens in a panel, survives switching away and back, and closes when its pack stops. A table lists what works and what does not inside the frame. No Hermes file is changed, or the one change needed is named and brought to the owner before anything else is built on it.

### HB-02-E — Define a project and propose packs

- **Specialists** — Software engineer and product designer. **Depends on** — HB-02-B.
- **Deliverable** — The Next Agent plugin, with a project-definition flow: what the project is, where its files are, and what the owner wants to do. From the answers, the agent proposes which packs the project needs. The list is saved with the project. Hermes already has projects with create and list calls, but no signal when one is created ([ADR-0020](../adr/ADR-0020%20Extending%20Hermes%20for%20Next%20Agent%20%28HB-01-A%29.md) section 3), so the plugin checks at session start.
- **Done when** — With no project, Next Agent shows project definition. The saved pack list reloads after a restart. Two projects keep separate lists. The flow works by keyboard.

### HB-02-F — Install packs from project definition and list them per project

- **Specialists** — Software engineer, product designer, and QA specialist. **Depends on** — HB-02-C, HB-02-D, HB-02-E.
- **Deliverable** — During project definition, each proposed pack that is not installed shows an Install button. The packs a project uses are listed in the left sidebar and open in the panel. The owner can add or remove a pack for a project. Reopening a project brings back the same packs.
- **Done when** — A missing pack shows Install; pressing it ends with the pack open in a panel. Two projects keep different pack lists. Adding and removing a pack works. Nothing installs without the owner's click. The flow works by keyboard.

### HB-03-A — Build OpenPencil into Next Agent

- **Specialists** — Software engineer and product designer. **Depends on** — HB-02-F.
- **Deliverable** — The Design pack installs OpenPencil and its tool connection, and its editor opens inside Next Agent, scoped to the project. The owner must not have to open the separate OpenPencil desktop app (ADR-0019 decision 5). OpenPencil's README lists three routes to try, in this order: its web build (it "runs in the browser as a PWA") served locally by the pack and shown in Hermes's sandboxed frame; its Vue SDK for embedding the editor in another app; and its command-line tool, which works on files without the app. Check two things before choosing: whether the web build works inside the sandboxed frame, which gives the page no storage of its own ([ADR-0020](../adr/ADR-0020%20Extending%20Hermes%20for%20Next%20Agent%20%28HB-01-A%29.md) section 1), and whether the agent's tool connection can reach the editor when it runs that way rather than as the desktop app.
- **Done when** — A design is created, saved, reopened, and exported as `.fig` without leaving Next Agent. The agent changes the open design on request. The report says what a `.fig` export could not carry.

### HB-03-B — Design system and design specialist

- **Specialists** — Product designer and software engineer. **Depends on** — HB-03-A.
- **Deliverable** — A way to create a design system from a brief or a project's styles and load it as OpenPencil variables. A design specialist for Hermes that reviews hierarchy, spacing, contrast, consistency, and accessibility, and proposes changes.
- **Done when** — A project produces variables the editor uses. A review lists findings with the affected element, and each proposed change can be accepted or rejected.

### HB-03-C — Run HTML prototypes

- **Specialists** — Software engineer and QA specialist. **Depends on** — HB-03-A.
- **Deliverable** — Connect Open Design, or its prototype mechanism, so the agent turns a design into real HTML and runs it in a sandboxed preview inside Next Agent.
- **Done when** — A three-screen prototype with a branch runs by keyboard. A missing destination is reported and can be repaired. The preview cannot reach the network or the project's files unless allowed.

### HB-03-D — Verify the Design pack

- **Specialists** — QA specialist and independent code reviewer. **Depends on** — HB-03-B, HB-03-C.
- **Deliverable** — Run the acceptance test in the [Design capability](../capabilities/Design.md) from a clean install of the pack, in a new project.
- **Done when** — Each acceptance step is recorded as passed or failed with evidence. Failures are returned to the card that owns them. The pack's licence and notices are in place.

### HB-04-A — Confirm Logseq and choose how it runs inside Next Agent

- **Specialists** — Research specialist and software engineer. **Depends on** — HB-02-D.
- **Deliverable** — The owner chose Logseq over Obsidian on 2026-12-08, because it is open source and easier to integrate and build in. Logseq is licensed AGPL-3.0, and its latest release on that date was 2.0.4. Quote the licence and say what it requires of us: whether a pack may download and run Logseq unchanged, and what we must publish if we change it. Hermes has an Obsidian skill but no Logseq skill. Look for an existing Logseq connection first (Logseq's own HTTP API and plugin system, or a published MCP server), and write one only if none fits. Check it against the [Notes capability](../capabilities/Notes.md). Choose how it runs inside Next Agent: Logseq's web build in a panel, its desktop app, or working on the note files directly. Prove the choice on a scratch graph: Logseq shows in a panel and Hermes reads and writes one note.
- **Done when** — The licence is quoted with its obligations. The chosen way of running Logseq is shown working on a scratch graph: it appears in a panel, and Hermes reads and writes one note. What does not work is listed.

### HB-04-B — Connect Logseq as the Notes pack

- **Specialists** — Software engineer and QA specialist. **Depends on** — HB-04-A, HB-02-F.
- **Deliverable** — A Notes pack file for Logseq. Each project gets its own graph. Hermes gets tools to read, write, search, and link notes in the current project's graph only.
- **Done when** — Installing the pack from project definition opens Logseq in a panel on that project's graph. The agent creates a note, links it, and finds it by search. A second project cannot see the first project's notes.

### HB-04-C — Verify the Notes pack

- **Specialists** — QA specialist and independent code reviewer. **Depends on** — HB-04-B.
- **Deliverable** — Run the acceptance test in the [Notes capability](../capabilities/Notes.md) from a clean install of the pack, in a new project.
- **Done when** — Each acceptance step is recorded as passed or failed with evidence. Failures are returned to the card that owns them. The pack's licence and notices are in place.

### HB-05-A — Choose the Sources app and how it runs inside Next Agent

- **Specialists** — Research specialist and software engineer. **Depends on** — HB-02-D.
- **Deliverable** — The owner wants something like NotebookLM, which is a cloud service and cannot be installed. Start from Open Notebook and Hermes's grounded-citations skill. Confirm the licence, compare one or two alternatives, and check the choice against the [Sources capability](../capabilities/Sources.md). Prove it on scratch material: the app shows in a panel and answers one question with a citation, using a model Hermes already runs.
- **Done when** — The app is chosen with its licence quoted. The proof works on scratch material, with what does not work listed. The report says which model it used and what left the computer, if anything.

### HB-05-B — Connect the Sources pack

- **Specialists** — Software engineer and QA specialist. **Depends on** — HB-05-A, HB-02-F.
- **Deliverable** — A Sources pack file for the chosen app. Each project has its own material. The app uses the models Hermes provides, so no second model setup is needed. Hermes gets tools to add material, ask a question, and return an answer with citations.
- **Done when** — Installing the pack opens the app in a panel on that project's material. A cited answer traces to the passage it came from. A claim with no support is flagged. A second project cannot see the first project's material.

### HB-05-C — Verify the Sources pack

- **Specialists** — QA specialist and independent code reviewer. **Depends on** — HB-05-B.
- **Deliverable** — Run the acceptance test in the [Sources capability](../capabilities/Sources.md) from a clean install of the pack, in a new project.
- **Done when** — Each acceptance step is recorded as passed or failed with evidence. Failures are returned to the card that owns them. The pack's licence and notices are in place.

### HB-06-A — Choose the Workflows app and how it runs inside Next Agent

- **Specialists** — Research specialist and software engineer. **Depends on** — HB-02-D.
- **Deliverable** — The owner wants something like n8n. Read n8n's licence and say whether a pack may download and run it for the owner. If it may not, use Activepieces or another open-source editor. Check the choice against the [Workflows capability](../capabilities/Workflows.md). Prove it: the editor shows in a panel and a two-step workflow runs.
- **Done when** — The app is chosen with its licence quoted and the reason. The proof works, with what does not work listed.

### HB-06-B — Connect the Workflows pack

- **Specialists** — Software engineer, workflow designer, and independent security reviewer. **Depends on** — HB-06-A, HB-02-F.
- **Deliverable** — A Workflows pack file for the chosen app. Each project has its own workflows. Hermes gets tools to list, start, and check a workflow. A workflow step can send a request to Hermes, and that request passes through Hermes's approvals like any other.
- **Done when** — Installing the pack opens the editor in a panel. The agent starts a branched workflow and reports its result. A workflow step that asks Hermes to do something consequential waits for the owner's approval. The security review has no open finding.

### HB-06-C — Verify the Workflows pack

- **Specialists** — QA specialist and independent code reviewer. **Depends on** — HB-06-B.
- **Deliverable** — Run the acceptance test in the [Workflows capability](../capabilities/Workflows.md) from a clean install of the pack, in a new project.
- **Done when** — Each acceptance step is recorded as passed or failed with evidence. Failures are returned to the card that owns them. The pack's licence and notices are in place.

### HB-10-A — Choose and test English and Persian voice models

- **Specialists** — Research specialist and QA specialist. **Depends on** — HB-01-A.
- **Deliverable** — Test Hermes's built-in voice first. Checked in its source on 2026-12-08: speech to text is local Whisper (model `base`, language pinned to `en`); speech defaults to Edge TTS, which is free but online, with Piper, KittenTTS and NeuTTS as local options; the speech engine is separate from the chat model's engine; no speech model was downloaded on the owner's Mac yet, since they download on first use. Test English and Persian with the same short samples: set the language to auto-detect or Persian, try the `base` and `small` Whisper sizes, and try a Persian voice in Edge TTS and in one local option. Measure memory and speed with the chat model loaded, and confirm the chat model stays loaded. Test Hex as well: the owner already uses it for English dictation and rates it highly. Hex is MIT-licensed local dictation for macOS, Windows and Linux (`anomalyco/hex`; version 3.7.0 with the Parakeet Unified English model is on the owner's Mac). It has a command-line tool, an authenticated local API, and a model picker that includes Whisper large-v3-turbo for other languages. Check which Hex model handles Persian and how well, and whether Hermes can call Hex through its declared command provider (`stt.providers.<name>: type: command`) or Hex's local API. Hex covers speech to text only, so speech output still needs its own choice. Only if Persian still falls short, shortlist small Hugging Face models with size, licence, and whether they run offline, and test those the same way.
- **Done when** — A table gives accuracy, speed, and memory per model for each language, with the licence quoted from the model card. It recommends one speech-to-text and one text-to-speech setup, says how each plugs into Hermes, and names any model whose licence forbids the owner's use. Nothing is installed permanently without the owner's choice. It also writes the acceptance test for the Voice pack.

### HB-10-B — Set up the Voice pack

- **Specialists** — Software engineer and QA specialist. **Depends on** — HB-10-A, HB-02-C.
- **Deliverable** — A Voice pack file for the setup HB-10-A recommends. Installing it downloads the chosen speech models and sets Hermes's voice settings for English and Persian. The owner can switch language, or it is detected.
- **Done when** — After Install, the owner dictates and hears a reply in English and in Persian. The chat model stays loaded while voice runs. Nothing is sent off the computer unless the owner chose an online voice, and the pack says so.

### HB-10-C — Verify the Voice pack

- **Specialists** — QA specialist and independent code reviewer. **Depends on** — HB-10-B.
- **Deliverable** — Run the Voice acceptance test written in HB-10-A from a clean install of the pack.
- **Done when** — Each acceptance step is recorded as passed or failed with evidence, for both languages. Each model's licence is in place.

### HB-11-A — Define the always-on assistant

- **Specialists** — Project planner and security reviewer. **Depends on** — HB-01-A, HB-01-C.
- **Deliverable** — The owner wants something like OpenAI's Dots or Meta's Muse: a personal assistant that keeps working in the background, organises tasks, hands work to specialists, reports back, and asks before anything consequential. List what those products do from their public descriptions. Map each behaviour onto what Hermes already has (the always-on gateway, scheduled jobs, memory, the task board, browser and computer use, messaging) and mark each as present, configurable, or missing.
- **Where it runs** — The owner offered the home lab server for the always-on part and its model, on the condition that it can send requests to Hermes on the Mac. Design that link. Hermes has an API server for this (`gateway/platforms/api_server.py`): it speaks the OpenAI chat format, defaults to port 8642, listens only on the Mac itself (`127.0.0.1`) by default, and refuses to start without a strong `API_SERVER_KEY`. Say how the home lab reaches it over the private network only, never the public internet; where the key is kept on each machine; which requests the home lab may send and which need the owner's approval on the Mac; and what happens when the Mac is asleep or off. Record the home lab's hardware and which model it can run.
- **Done when** — The record proposes a first version built from existing Hermes parts, lists the missing parts with size estimates, and states the approval rules: what the assistant may do alone and what always needs the owner. It includes the home lab to Mac link design with its security review. This package changes documentation only. It also writes the acceptance test for the Assistant pack.

### HB-11-B — Connect the home lab server to Hermes on the Mac

- **Specialists** — DevOps specialist and independent security reviewer. **Depends on** — HB-11-A, HB-01-D.
- **Deliverable** — Set up the link designed in HB-11-A, using Hermes's own API server. It is reachable from the home lab over the private network only. The key is stored properly on each machine. The requests the home lab may send are limited as HB-11-A states.
- **Done when** — A request from the home lab reaches Hermes on the Mac and its answer returns. A request without the key, or from outside the private network, is refused. A consequential request waits for the owner's approval on the Mac. When the Mac is asleep or off, the home lab reports that plainly and retries as designed. The security review has no open finding.

### HB-11-C — Build the always-on behaviours

- **Specialists** — Software engineer and project planner. **Depends on** — HB-11-B.
- **Deliverable** — An Assistant pack built from the Hermes parts HB-11-A names: scheduled jobs, memory, the task board, and handing work to specialists. It keeps a list of what it is doing, reports when something finishes, and checks in before anything consequential. Only the missing parts HB-11-A lists are written new.
- **Done when** — The assistant carries one task across a restart, hands part of it to a specialist, and reports the result. It asks before a consequential step and does nothing consequential without the owner. The owner can see and stop everything it is doing.

### HB-11-D — Verify the Assistant pack

- **Specialists** — QA specialist and independent security reviewer. **Depends on** — HB-11-C.
- **Deliverable** — Run the Assistant acceptance test written in HB-11-A, with the assistant on the home lab and Hermes on the Mac.
- **Done when** — Each acceptance step is recorded as passed or failed with evidence. The approval rules hold in every step.

### HB-07-A — One installer for macOS

- **Specialists** — DevOps specialist and independent code reviewer. **Depends on** — HB-02-F.
- **Deliverable** — One install for macOS. It runs Hermes's own installer and then installs the Next Agent plugin from our repository, pinned to one commit ([ADR-0020](../adr/ADR-0020%20Extending%20Hermes%20for%20Next%20Agent%20%28HB-01-A%29.md) section 5). No pack is installed at this point; packs install on demand.
- **Done when** — On a clean Mac, one install ends with Next Agent open at project definition. The report covers signing and what the owner must provide.

### HB-07-B — One installer for Windows and Linux

- **Specialists** — DevOps specialist and QA specialist. **Depends on** — HB-07-A.
- **Deliverable** — The same install for Windows and Linux. Each pack is checked on each platform, using the platform notes from HB-02-C.
- **Done when** — On a clean machine of each platform, one install ends with Next Agent open at project definition. A table says which packs work on which platform, and what is missing where one does not.

### HB-07-C — Updates

- **Specialists** — DevOps specialist and software engineer. **Depends on** — HB-07-A.
- **Deliverable** — Say how each part updates: Hermes by its own updater, the plugin by moving its pinned commit, and each pack by a new pinned version and checksum. Check the plugin against a newer Hermes before the pin moves.
- **Done when** — An update of each part is shown working, and a failed update leaves the previous version running. The steps to release an update are written down.

### HB-08-A — Run the complete first workflow

- **Specialists** — QA specialist, product designer, and independent reviewer. **Depends on** — HB-03-D, HB-04-C, HB-05-C, HB-06-C, HB-10-C, HB-11-D, HB-01-D, HB-07-A.
- **Deliverable** — From a clean install, run the first workflow in the [white paper](../Product.md) in the actual interface, using every pack the workflow needs.
- **Done when** — Each step is recorded as passed or failed with evidence. Gaps are listed with the card that owns each one. Nothing is marked verified without the owner's approval.

### HB-09-A — Plan the interface change

- **Specialists** — Product designer and software architect. **Depends on** — HB-08-A.
- **Deliverable** — Plan the interface from the working product. Every screen uses one design system, and each pack app's settings are reached from Next Agent's own Settings. Prefer a plugin or theme; name anything that would need a fork of Hermes ([ADR-0020](../adr/ADR-0020%20Extending%20Hermes%20for%20Next%20Agent%20%28HB-01-A%29.md) section 6).
- **Done when** — The plan lists each change, how it is made, and its cost. Anything needing a fork is brought to the owner before work starts.

## Superseded cards

The cards from here to "Verification and handoff" planned the same product on the repository's own app. [ADR-0019](../adr/ADR-0019%20Next%20Agent%20Is%20Hermes%20Plus%20On-Demand%20Feature%20Packs.md) supersedes them. They are kept for their acceptance criteria. **MDL-01-A is done**; none of the others is scheduled.

## Cleanup and model handling

### CLN-01-A — Finish removing the Coucou overlay

- **Specialists** — Software engineer and independent code reviewer. **Depends on** — None.
- **Deliverable** — Remove the vendored overlay (`apps/desktop/coucou`), `crates/macos-panel`, the overlay settings pages, its Tauri commands and capabilities, its assets, and its tests. Start from the unfinished removal in the `codex/cleanup-overlay` worktree after checking it against current `main`. Update `NOTICE.md`, `upstream.lock.json`, the capability generator, and the allowlists.
- **Done when** — No overlay window, tray code, or overlay command remains. `pnpm verify`, `make check`, `make lint`, `pnpm test:rust`, the desktop type check, and the build pass. The diagnostics log still works. The report lists every shared file that changed and why.

### CLN-02-A — Remove the Telegram channels

- **Specialists** — Software engineer and independent code reviewer. **Depends on** — CLN-01-A, because both edit the same Tauri entry files.
- **Deliverable** — Remove `crates/channels`, the Channels settings page, the channel task path (`task_start_channel`), channel pairing storage, and their tests and docs. Say what happens to existing `channels` rows and keychain entries on upgrade.
- **Done when** — No channel code path or setting remains. A database from before the removal still opens. Stored channel tokens are deleted from the keychain or the report says how the owner removes them. All checks in CLN-01-A pass.

### MDL-01-A — Record what Hermes provides for models

- **Specialists** — Software architect and research specialist. Use a code reviewer for the recommendation. **Depends on** — None. Read-only.
- **Deliverable** — A decision record from the pinned Hermes Agent source: how it runs or reaches local models, which providers it connects by API key and which by sign-in, where credentials live, and how it reports tokens and cost. Map each part onto the current gateway interface (`crates/core/src/llm.rs`, `crates/core/src/router`). Mark each part as portable to Rust or as needing the Hermes runtime. List the licences.
- **Done when** — The record quotes the revision and file for each claim, and states plainly anything Hermes does not provide. It recommends port or runtime per part, with size estimates. It lists which current features have no Hermes equivalent (budget limits, circuit breaker, usage page). The owner approves the approach. This package changes documentation only.

### MDL-01-B — Build the Hermes-derived model layer

- **Specialists** — Software engineer and independent code reviewer. **Depends on** — MDL-01-A.
- **Deliverable** — The approved model layer behind the existing gateway interface, with provider settings in one place. Secrets stay in the OS keychain.
- **Done when** — One task completes against a local model and one against a hosted provider. A missing key, an unreachable local model, and a provider error each show a concrete message. No prompt or key reaches the diagnostics log.

### MDL-01-C — Remove the 9Router port

- **Specialists** — Software engineer and code reviewer. **Depends on** — MDL-01-B.
- **Deliverable** — Remove `crates/core/src/router` and its settings, tables, and docs. Usage shows only what the new layer reports and says unavailable otherwise.
- **Done when** — Nothing references the old gateway. Existing saved connections migrate or the owner is told to re-enter them. All checks pass.

## Foundation and task lifecycle

### V1-01-A — Agree on the implementation baseline

- **Specialists** — Project planner and software engineer. Use a code reviewer for the final recommendation. **Depends on** — None.
- **Deliverable** — A decision record that inventories existing project storage, task lifecycle, permissions, lead-agent execution, and UI boundaries. Identify what can be reused, what needs adaptation, who owns each contract, and what decision still needs approval. Provide expected tests and the baseline results that can be reproduced.
- **Done when** — The owner approves a named baseline and the scope boundaries in [Architecture and safeguards](../architecture/Architecture.md). The record includes the inspected revision, implementation choices and alternatives, pin and attribution where applicable, and a verification plan. This spike changes documentation only.

### V1-01-B — Establish project ownership and isolation

- **Specialists** — Software engineer and code reviewer. **Depends on** — V1-01-A.
- **Deliverable** — One project identity and authorization boundary for client requests. Define artifact ownership and stable references consumed by Notes, Design, Sources, and Workflows.
- **Done when** — Two projects can use the same local names while each request reads only authorized data. Deny a mismatched project identifier and an unauthorized cross-project link. Existing approved read and save paths still work.

### V1-01-C — Record tasks once and track their lifecycle

- **Specialists** — Software engineer and QA specialist. **Depends on** — V1-01-B.
- **Deliverable** — Desktop task submission, durable acceptance, task state and cancellation using the approved contract. Record the project and source client for each accepted request.
- **Done when** — A retry returns the existing task ID, a rejected request creates no task, and a restart reloads the accepted task state. Cancelling an active task updates its state, and a completion racing with cancellation retains the actual terminal outcome.

### V1-01-D — Enforce scoped permissions and approvals

- **Specialists** — Software engineer and independent code reviewer. **Depends on** — V1-01-C.
- **Deliverable** — One permission and approval boundary for desktop requests and delegated work, written so a later client such as a phone uses the same boundary. Connect decisions to task history. Ask the owner whether a failed audit-log write stops the task before building that path.
- **Done when** — An allowed action succeeds, a denied action causes no change, and a child cannot exceed the parent or project scope. Tool parameters and notification or diagnostic records contain only the authorized minimal data.

## Agent and specialists

### AGT-01-A — Define the pilot catalog

- **Specialists** — Project planner, communications specialist, and code reviewer. **Depends on** — V1-01-A.
- **Deliverable** — A small catalog for the pilot with named planning, evidence review, design, coding, and review roles. The design role carries UI and UX review guidance: hierarchy, spacing, contrast, consistency, and accessibility. Give each role a purpose, example requests, tool scope, expected work output, and a stable identifier.
- **Done when** — Each profile passes schema validation and a reviewer can map pilot requests to one or more distinct specialists. Overlap, unavailable skills, and ambiguous requests have a documented handling rule.

### AGT-01-B — Route and delegate requests on demand

- **Specialists** — Software engineer and project planner. **Depends on** — AGT-01-A, V1-01-D.
- **Deliverable** — Connect the lead agent to the pilot catalog and task boundary. Load selected role instructions only. Support one direct assignment, grouped independent work, and handoff from a completed prerequisite to a downstream specialist.
- **Done when** — Fixture-based requests select the intended roles. A dependent child receives the relevant evidence, irrelevant role instructions remain unloaded, unavailable tools and failed specialists are surfaced, and a denied action stays denied.

### AGT-01-C — Show task progress and combine results

- **Specialists** — Software engineer, designer, and code reviewer. **Depends on** — AGT-01-B.
- **Deliverable** — Show contributors, handoffs, approvals, cancellation, partial failure, and the final joined result in the project task history.
- **Done when** — The desktop shows a successful multi-step task and a partial-failure task accurately. Reopening retains the result and supporting evidence. Keyboard users can review contributors and status, and a repeated event does not duplicate entries.

### AGT-01-D — Connect specialists to pilot project artifacts

- **Specialists** — Software engineer, research specialist, designer, and code reviewer. **Depends on** — AGT-01-C, NOTE-01-B, DSN-01-B, SRC-01-C.
- **Deliverable** — Connect the lead and relevant specialists to authorized first-party Sources passages, Design prototype actions, and Notes references for the pilot. Use the same permission boundary and stable artifact references as the desktop.
- **Done when** — An authorized agent request cites actual passages and produces or updates a reviewable prototype. The user can open both artifacts and link the decision in Notes. A denied or cross-project operation leaves the project unchanged. A missing artifact or unavailable tool is shown as a concrete failure.

## Project definition and navigation

### PRJ-01-A — Define a project and store its capabilities

- **Specialists** — Product designer and software engineer. **Depends on** — V1-01-B.
- **Deliverable** — A project-definition flow: what the project is, where its files are, and what the owner wants to do. From the answers, propose which capabilities the project uses. Save the list with the project.
- **Done when** — With no project open, the app shows project definition and nothing else. New project opens the same flow. The saved capability list reloads after a restart. Two projects keep separate lists. The flow works by keyboard.

### PRJ-01-B — Adapt the sidebar to the project

- **Specialists** — Software engineer and product designer. **Depends on** — PRJ-01-A, CLN-01-A.
- **Deliverable** — The sidebar shows the project's capabilities. An Add control turns on any other capability, and each one can be removed. Narrow windows stay usable.
- **Done when** — Switching projects changes the sidebar to that project's list. Adding and removing persist. A capability that is not built yet says so. UI evidence is in [UI test history](UiTestResults.md).

### PRJ-01-C — Land the command palette

- **Specialists** — Software engineer and code reviewer. **Depends on** — PRJ-01-B.
- **Deliverable** — Rebase `feat/command-palette` onto `main`, make it list every capability whether or not it is in the sidebar, and open a pull request.
- **Done when** — Cmd or Ctrl+K reaches every capability and project action by keyboard. Commands with side effects are shown apart from navigation.

## Notes

### NOTE-01-A — Save and reopen project notes

- **Specialists** — Software engineer. **Depends on** — V1-01-B.
- **Deliverable** — A project-scoped note creation, editing, and persistence path using the approved storage decision. Handle unsaved or conflicting edits explicitly.
- **Done when** — A note preserves content across reopen, a failed save keeps the draft recoverable, and identically named notes from two projects remain separate.

### NOTE-01-B — Add note links, backlinks, and graph navigation

- **Specialists** — Software engineer and designer. **Depends on** — NOTE-01-A.
- **Deliverable** — Search, stable artifact links, backlinks, and a graph or equivalent navigable view. Expose useful states for empty searches and missing links.
- **Done when** — Renaming a linked note preserves its reference, a broken link is reported, and a note can point to an authorized project artifact. Search and graph results stay scoped to the current project.

## Design

### DSN-00-A — Test embedding OpenPencil

- **Specialists** — Software architect and software engineer. **Depends on** — None. Nothing from this spike ships.
- **Deliverable** — Pin an OpenPencil release and its SDK. Mount the editor in a Svelte page in a throwaway branch, the way the Excalidraw editor is mounted today. Test offline fonts and CanvasKit under the app's CSP, input focus, open and save of a representative `.fig`, undo, and save and reopen. Measure installer size, cold start, and editor load time against `main`. Check whether the pinned release has any prototype playback. Record licences.
- **Done when** — The report says pass or fail per platform and per feature, with measurements, and recommends embed, a smaller integration, or stop. The owner records the editor decision before any production bundling.

### DSN-01-A — Save screens and edit prototype links

- **Specialists** — Product designer and software engineer. **Depends on** — V1-01-B, DSN-00-A.
- **Deliverable** — The embedded editor in the Design page, with open, save, and export of `.fig`, scoped to the project. A link format of our own for connections between screens, with stable artifact identifiers. Report what a `.fig` export could not carry.
- **Done when** — Edit, save, and reopen a three-screen prototype with two different destinations and recover its interactions, screen content, and layout. A `.fig` file opens, and an exported one reopens. Cross-project references are refused.

### DSN-01-B — Play prototypes and report broken connections

- **Specialists** — Product designer, QA specialist, and code reviewer. **Depends on** — DSN-01-A.
- **Deliverable** — Keyboard-operable playback, broken-link and unreachable-screen feedback, and a place to record review findings.
- **Done when** — Exercise both branches, identify and repair a missing destination, recover from an unreachable screen, and walk the prototype using keyboard navigation. Capture the UI evidence in the repo’s review record.

### DSN-02-A — Feed the design system into the editor

- **Specialists** — Software engineer and product designer. **Depends on** — DSN-01-A.
- **Deliverable** — Use the existing design-system builder (`crates/design`) to create `DESIGN.md` and tokens from a project's styles or a brief, and load them into the editor as variables. Show unknown variables and broken aliases.
- **Done when** — A project with existing CSS produces variables the editor uses. A token change shows as a diff before it is saved. A project with no styles starts from a brief.

### DSN-02-B — Let the agent edit and review designs

- **Specialists** — Software engineer, product designer, and code reviewer. **Depends on** — DSN-02-A, MDL-01-B, AGT-01-B.
- **Deliverable** — Give the lead agent the editor's design tools under the task's permissions. Add the design specialist's review: it scores hierarchy, spacing, contrast, consistency, and accessibility, and proposes changes.
- **Done when** — A request changes the open design and the change can be undone. A review lists findings with the affected element, and each proposed change can be accepted or rejected. With no model available, manual editing still works and the reason is shown.

### DSN-02-C — Remove Boards and the generate-directions flow

- **Specialists** — Software engineer and code reviewer. **Depends on** — DSN-01-B.
- **Deliverable** — Remove the Excalidraw boards page and its dependencies, and the Design Studio's generate-directions flow. Keep the design-system builder, the live preview and edit of the running app, and the Svelte export. Say what happens to saved boards.
- **Done when** — Existing board files stay readable or are exported before removal. No unused dependency remains. All checks pass.

## Sources

### SRC-01-A — Add and track evidence in a project

- **Specialists** — Software engineer and research specialist. **Depends on** — V1-01-B.
- **Deliverable** — Local file or pasted-text ingestion with processing status, stable references, revision and removal behavior, and explicit error reporting for unsupported material.
- **Done when** — Two sources can be added, opened, revised, and removed in their project. An unreadable or unsupported source has a useful error. Another project cannot retrieve the sources.

### SRC-01-B — Retrieve evidence and build cited answers

- **Specialists** — Software engineer and research specialist. **Depends on** — SRC-01-A.
- **Deliverable** — Evidence retrieval and a response that links material claims to identifiable passages. Reflect conflicting evidence and insufficient evidence in the output.
- **Done when** — A known supported question cites the correct passages, conflicting sources appear with both citations, and a question with no supporting passage is flagged. Similar evidence from a second project never appears in the response.

### SRC-01-C — Let people verify and revisit citations

- **Specialists** — Designer, QA specialist, and SEO or generative-search specialist for source-quality review. **Depends on** — SRC-01-B.
- **Deliverable** — Display evidence state, open cited passages from the answer, and distinguish previous evidence after revisions or removal.
- **Done when** — Open each cited passage from the answer using keyboard navigation. After revising or removing a source, a new answer uses the current evidence and the old citation displays its stale or removed state.

## Workflows

### WF-01-A — Save and edit a branched workflow

- **Specialists** — Software engineer and product designer. **Depends on** — V1-01-B.
- **Deliverable** — An editable visual workflow with a stable saved format for steps, connections, conditions, and layout.
- **Done when** — Create, save, reopen, and edit a three-step branched workflow. Its steps and layout are unchanged on reopen and another project cannot access it.

### WF-01-B — Validate structure before execution

- **Specialists** — Software engineer and QA specialist. **Depends on** — WF-01-A.
- **Deliverable** — Validation feedback located on the affected step or connection. Use the same validation contract for the editor and runner.
- **Done when** — Separate fixtures catch a missing input, broken connection, unreachable step, and invalid cycle. A valid branch passes. Invalid workflows remain editable and cannot start executing.

### WF-02-A — Run a controlled workflow with traceable results

- **Specialists** — Software engineer, DevOps specialist, and code reviewer. **Depends on** — WF-01-B, AGT-01-C.
- **Deliverable** — Run one controlled project workflow with an authorized specialist, step and branch status, retained results, human approval where needed, and visible cancellation and failure.
- **Done when** — One run takes the correct branch and completes, another pauses for approval, and cancelled and failed runs retain their existing evidence. Unsupported retry cases are visible and do not repeat actions silently.

## Future: phone access

Not scheduled. The owner moved phone access out of the first release on 2026-12-08. The cards are kept for later.

### MOB-01-A — Choose the phone connection and notification pilot

- **Specialists** — DevOps specialist, software engineer, and security reviewer. **Depends on** — None for this read-only spike.
- **Deliverable** — A decision record comparing a same-network pilot with later remote access. Document supported devices, paired access and revocation, how platform background notifications would be delivered, privacy constraints, and operating assumptions. Include an authorized test-device plan.
- **Done when** — The owner approves the pilot transport and platform notification route. The record distinguishes supported reachability and background behavior from deferred support. The spike changes documentation only.

### MOB-01-B — Pair and revoke devices

- **Specialists** — Software engineer, DevOps specialist, and independent code reviewer. **Depends on** — MOB-01-A, V1-01-D.
- **Deliverable** — Desktop-confirmed, time-limited pairing on the approved transport. Store revocable device access and expose which devices are paired.
- **Done when** — An authorized phone pairs after desktop confirmation. Expired and unconfirmed requests fail. A revoked device loses access and cannot use its prior pairing credential. Check the behavior on a supported test device.

### MOB-01-C — Submit, observe, and cancel a task from a phone

- **Specialists** — Software engineer, product designer, and support specialist. **Depends on** — MOB-01-B, AGT-01-C.
- **Deliverable** — A paired phone selects an authorized project and submits work to the same lead agent. Show acknowledgment, last known state, explicit retry, and cancellation acknowledgment. Desktop retains execution and approval.
- **Done when** — Drop the connection before and after acknowledgment. A lost response cannot create two accepted tasks, work can continue on a running desktop, and the phone reconciles on reconnect. An expired or revoked device cannot submit or view projects.

### MOB-02-A — Produce minimal notification events

- **Specialists** — Software engineer and independent code reviewer. **Depends on** — MOB-01-C.
- **Deliverable** — Emit task-finished, task-failed, and needs-attention events containing the minimum data needed for delivery and authorized navigation.
- **Done when** — Each transition yields the expected minimal event once. Payloads omit private task details and project content. Revoked devices receive no new events. Opening a task from an event requires authorization.

### MOB-02-B — Deliver and verify notifications on a phone

- **Specialists** — DevOps specialist, QA specialist, and support specialist. **Depends on** — MOB-02-A.
- **Deliverable** — Implement approved operating-system notification delivery, deep navigation to the task, and handling for denied permission and delivery failure.
- **Done when** — On a supported device, demonstrate foreground and background updates, safe lock-screen content, correct task navigation, permission-denied behavior, and revoked-device exclusion. Document what happens when the desktop cannot be reached.

## Pilot, rollout, and catalog expansion

### V1-02-A — Prepare a repeatable pilot walkthrough

- **Specialists** — Project planner, instructor, teacher, and support specialist. **Depends on** — AGT-01-D, WF-02-A, DSN-02-B, PRJ-01-C.
- **Deliverable** — A sample project with safe synthetic evidence and an operator walkthrough for the [first workflow](../Product.md#a-complete-first-workflow). Include expected outputs, recovery points, and the criteria for a successful run.
- **Done when** — A second person can follow the steps and identify the expected cited evidence, linked note, prototype branch, and workflow result. The walkthrough includes a step with no model available and its expected state.

### V1-02-B — Run independent end-to-end acceptance

- **Specialists** — QA specialist, code reviewer, and DevOps specialist. **Depends on** — V1-02-A.
- **Deliverable** — Execute the walkthrough in the actual desktop UI. Record revision, commands, results, accessibility observations, platform coverage, remaining gaps, and release decision needed.
- **Done when** — Evidence covers all five capabilities. Each supporting check is reported as passed, failed, or blocked. The owner can review the approval decision against that evidence.

### AGT-02-A — Expand and review the specialist catalog

- **Specialists** — Project planner and communications specialist. Compare role briefs with accounting, SEO, generative-search optimization, coding, review, design, teaching, instruction, DevOps, and support specialists. **Depends on** — V1-02-B.
- **Deliverable** — At least 80 distinct named profiles with scope, representative requests, review status, and applicable provenance. Include escalation boundaries where a role needs judgment beyond its task scope.
- **Done when** — Catalog validation rejects duplicates and incomplete profiles. Role reviewers check realistic synthetic requests. The large catalog remains discoverable while only selected bodies are loaded.

### AGT-02-B — Measure routing quality and dispatch time

- **Specialists** — QA specialist, DevOps specialist, and code reviewer. **Depends on** — AGT-02-A.
- **Deliverable** — Compare the pilot and expanded catalogs on the same recorded request set. Record expected and actual role selection, ambiguous cases, dispatch and completion timing, and failure handling.
- **Done when** — Evidence covers representative specialties, multi-role requests, missing tools, and ambiguous requests. Report any scope mistake or routing regression with a reproducible case and review disposition.

## Verification and handoff

Start with the exact package fixture. For changes in the current repository, use `pnpm verify` and `make check`, and run the test suite for each affected layer. Where applicable, use `pnpm --filter @next-agent/desktop check`, `pnpm --filter @next-agent/desktop build`, and `pnpm test:rust`. Record focused UI acceptance in [UI test history](UiTestResults.md). Update expectations from an approved implementation baseline before using different commands.

**Copy into Hermes**

> Do work package **<ID>** in `docs/plan/Implementation Work Packages.md`, and only that package. Read `AGENTS.md`, `docs/adr/ADR-0017 Scope Decisions 2026-12-08.md`, the product white paper, architecture safeguards, and the task tracker first. Work on the branch you were given and stay inside the files the card names. Do not merge, push, or change the tracker status. When you finish, report the package ID, the revision you inspected, what you changed, the exact commands you ran with their results, anything you could not verify, and the next unblocker. A reviewer checks your report against the card's Done-when list and approves or rejects it.
