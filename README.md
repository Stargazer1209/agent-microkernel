# 🧬 Harnessium — Workflows in Agent time.

[![Architecture](https://img.shields.io/badge/Architecture-Decoupled_Daemon_%2B_Thin_Clients-0284c7?style=flat-square)](#architecture-overview)
[![Storage](https://img.shields.io/badge/Session_Store-Tree--Structured_JSONL-38bdf8?style=flat-square)](#core-architectural-decisions)
[![Extensibility](https://img.shields.io/badge/Extension-Composable_Workflow_Packs-0284c7?style=flat-square)](#composable-workflow-packs)

> **Workflows in Agent time.**
>
> Agent 有自己的时钟：一次工具调用几分钟，一次探索几十个分叉，一次失败要换条路重来。人的流程图跑不进这个节奏。
> Harnessium 把「Agent 时间」里的工作流做成可版本化、可拦截、可回溯的执行单元，而不是藏在 Prompt 里的黑盒。
>
> 拒绝“连地基都没有的玩具框架”，也拒绝“过度封装、捆绑私货的商业黑盒”。把确定性运行时与业务逻辑彻底解耦，工作流与数据主权 100% 交还给开发者与专业用户。

---

## 💡 Motivation: Why an Agent Microkernel?

Current LLM agent frameworks typically fall into two extremes:
1. **Fragile Toy Wrappers**: Thin prompt loops lacking workspace routing, process isolation, session branching, or lifecycle interception.
2. **Opaque Monolithic Blackboxes**: Heavyweight commercial harnesses with dozens of pages of hidden system prompts, vendor lock-in, and coupled UI/execution state.

**Agent Microkernel (`Harnessium`)** takes a third path: it is the substrate, not the product. The way Chromium is the neutral engine under browsers, and the way `VS Code Remote` puts execution where the files actually live.

Three consequences:

- **Strict Client-Daemon Separation**: A deterministic background daemon (`harnessiumd`) manages the explicit agent state machine, model gateway, and sandboxed ACI tools, while thin clients (CLI REPL, GUI, OS context-menu hooks) communicate purely over IPC/SSH event streams.
- **Zero Blackbox & Data Sovereignty**: All system prompts, tree-structured session logs (`id + parent_id` append-only JSONL), and workspace bindings live locally in plain text under `~/.harnessium/`.
- **Progressive Workflow Packs**: Bridges deterministic software engineering and probabilistic LLM reasoning by packaging `Skill.md + Lifecycle Hooks + Direct Python API + CLI Wrappers + MCP` into hot-swappable units.

---

## 🗺️ Architecture Overview

```mermaid
flowchart TB
    subgraph Clients["1. Thin Clients Layer"]
        CLI["💻 CLI Terminal (harnessium REPL)"]
        GUI["🖥️ Desktop / Web UI"]
        OSHook["📂 OS Context Menu (Open with Harnessium)"]
    end

    subgraph Transport["2. Transport Protocol Layer"]
        IPC["🔌 Unix Domain Socket (Local) / SSH Tunnel (Remote) — JSON-RPC + Event Stream"]
    end

    subgraph Daemon["3. Core Microkernel Daemon (harnessiumd)"]
        Router["🧭 Workspace & Session Router (Trie Prefix Matcher)"]
        Loop["⚡ Explicit State Machine (IDLE ➔ INFER ➔ INTERCEPT ➔ EXEC ➔ DONE)"]
        ExtEngine["🧩 Workflow Pack Mount Engine"]
        ACI["🔧 Atomic ACI Primitives (read / write / edit / bash)"]
        Gateway["🌐 Unified Model Gateway (OpenAI / Anthropic / DeepSeek / Gemini)"]
    end

    subgraph ExtBundle["4. Composable Workflow Pack"]
        CompSkill["📖 Skill (SKILL.md Cognitive SOP)"]
        CompHook["🪝 Hooks (6 Lifecycle Interceptors)"]
        CompAPI["🐍 Direct API (Native Python Callables)"]
        CompCLI["⌨️ CLI Wrapper (External Binaries)"]
        CompMCP["🔌 MCP Client (Standard MCP Servers)"]
    end

    subgraph Storage["5. Local Data Sovereignty Layer (~/.harnessium/)"]
        TreeLog["🌲 Tree-Structured JSONL Session Store (id + parent_id Branching)"]
        WorkspaceDB["🗂️ Workspace Registry (Path ➔ Session Mapping)"]
    end

    CLI --> IPC
    GUI --> IPC
    OSHook --> IPC
    IPC <==> Router
    Router --> WorkspaceDB
    Router --> Loop
    Loop <==> TreeLog
    Loop <==> Gateway
    Loop <==> ACI
    Loop <==> ExtEngine
    ExtEngine --> CompSkill
    ExtEngine --> CompHook
    ExtEngine --> CompAPI
    ExtEngine --> CompCLI
    ExtEngine --> CompMCP
```

---

## ✅ Core Architectural Decisions

| ID | Dimension | Architectural Choice | Engineering Rationale |
| :--- | :--- | :--- | :--- |
| **D1** | **Three-Tier Module Boundary** | `core/` (State Machine & Gateway) + `daemon/` (IPC & Routing) + `clients/` (CLI/GUI/OS Hooks) | Strict unidirectional dependency: `core` is network-agnostic; `daemon` wraps `core` over Unix Socket; `clients` only render events and send intents. |
| **D2** | **OS-Level Context Integration** | `harnessium open <filepath>` via Trie workspace prefix matching | Right-clicking any file in the OS file manager locates the nearest registered workspace and mounts file metadata directly into the active session tree. |
| **D3** | **Remote Execution Boundary** | **"Connect to where `harnessiumd` lives"** (VS Code Remote-SSH model) | Eliminates brittle cross-machine file syncing; the 4 atomic ACI tools (`read`/`write`/`edit`/`bash`) always execute natively inside the target host's sandbox. |
| **D4** | **Non-Destructive Session Branching** | Append-only JSONL with `id + parent_id` pointers | Enables instant `checkout` / `fork` from any historical turn in a conversation without mutating prior context trajectories. |
| **D5** | **Composable Extension Model** | Progressive **`Workflow Pack`** specification | Scales smoothly from a single zero-code `SKILL.md` file up to a full bundle with deterministic pre/post-tool lifecycle hooks and native APIs. |

---

## 🧩 Composable Workflow Packs & Lifecycle Hooks

Unlike rigid agent frameworks that force everything into either natural-language prompts or heavy MCP servers, `Harnessium` defines **6 deterministic lifecycle hook points** (`on_mount`, `before_turn`, `before_tool`, `after_tool`, `before_finish`, `on_unmount`) with three intervention levels:

> **Implementation status**: `before_tool` / `after_tool` / `before_finish` are implemented in `harnessium/core/hooks.py`. `on_mount` / `before_turn` / `on_unmount` ship with the Workflow Pack lifecycle (Phase 5) — the kernel does not pretend to have them yet.

1. **Observe (Read-Only Telemetry)**: Audit token usage, latency, and tool trajectories without altering state.
2. **Mutate (Context & Payload Rewriting)**: Dynamically prune stale context, inject environment variables, or sanitize tool outputs.
3. **Veto (Deterministic Guardrails)**: Block dangerous shell commands or out-of-policy tool calls at the microkernel boundary before execution.

Short-circuit semantics (locked in Phase 4): `modify` is applied and the chain **continues** — so a downstream approval gate always sees rewritten arguments; `block` / `reject_finish` terminate the chain immediately. Approval timeouts are treated as denials (`fail closed`), and the tool call still receives a paired `is_error` result so the session stays resumable.

---

## 🧭 Roadmap

- [x] **Phase 1: Topology & Boundary Definition** — Established `harnessiumd` daemon + thin-client IPC topology and remote execution semantics.
- [x] **Phase 2: Extension & Lifecycle Architecture** — Designed the 5-in-1 `Workflow Pack` container and 6-stage lifecycle hook interceptor pipeline.
- [x] **Phase 3: Core Primitives & Data Contracts** — `TurnNode` converged to 8 fields, verified against real OpenAI/Anthropic wire formats rather than on paper.
- [x] **Phase 4: State Machine & Failure Recovery** — Hook short-circuit semantics and approval-timeout landing are locked in and covered by tests.
- [ ] **Phase 5: Vertical Slice MVP** — `harnessium/core/` runs (52 contract assertions green, wheel builds with zero runtime dependencies); next: `daemon/` Unix Socket + JSON-RPC and `clients/` CLI REPL, then the first real model call.

Detailed architectural notes: [BLUEPRINT.md](BLUEPRINT.md) · [PLAN.md](PLAN.md)

---

## 📄 License

Licensed under the [Apache License 2.0](LICENSE). All redistributions and derivative works must preserve the copyright notice and [NOTICE](NOTICE) attribution to **Xiaokang Zhao (Stargazer1209)**.
