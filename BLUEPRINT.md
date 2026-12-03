# 🏛️ Harnessium 产品原型与系统架构蓝图 (Living Blueprint v0.5)

> **定位**：**Workflows in Agent time.** —— 让工作流跑在 Agent 的时钟上，而不是人的时钟上。
> **姿态**：做基座不做产品，类比 Agent 领域的 Chromium：本地优先、主从解耦、去黑盒的通用智能体执行微内核。
> **架构作者**：Xiaokang Zhao (赵晓康)  
> **当前所处阶段**：`[阶段 5 起步: core/ 已可运行 (53 项契约断言全绿, wheel 可构建), 待接 daemon 与客户端]`

---

## 🗺️ 一、全景大结构图（The Big Picture Architecture）

*(注：已修复 Mermaid 子图连线悬空 Bug，全部改为具体节点直连)*

```mermaid
flowchart TB
    subgraph Clients["1. 多形态客户端层 (Thin Clients)"]
        CLI["💻 CLI 终端 (harnessium REPL)"]
        GUI["🖥️ 桌面端 / Web 界面"]
        OSHook["📂 系统右键: 用 Harnessium 打开文件"]
    end

    subgraph Transport["2. 通信协议层 (Transport)"]
        IPC["🔌 Unix Socket (本地) / SSH 隧道 (远端) — JSON-RPC + Event Stream"]
    end

    subgraph Daemon["3. 服务端核心守护进程 (harnessiumd — 连哪台机器就操作哪台机器)"]
        Router["🧭 Workspace & Session Router (Trie 路径前缀匹配)"]
        Loop["⚡ 核心显式状态机循环 (IDLE ➔ INFER ➔ INTERCEPT ➔ EXEC ➔ DONE)"]
        ExtEngine["🧩 Extension / Workflow 挂载引擎 (类 VS Code 插件容器)"]
        ACI["🔧 内置 4 大原子工具 (read / write / edit / bash)"]
        Gateway["🌐 跨供应商模型网关 (OpenAI / Anthropic / DeepSeek / Gemini 归一化)"]
    end

    subgraph ExtBundle["4. 复合工作流包 (Workflow Pack — 含内置 coding 与 office 标杆包)"]
        CompSkill["📖 Skill (SKILL.md 认知与步骤规范)"]
        CompHook["🪝 Hooks (6大生命周期切面: 观察/改写/拦截)"]
        CompAPI["🐍 Direct API (原生 Python 函数直调)"]
        CompCLI["⌨️ CLI Wrapper (外部命令行工具封装)"]
        CompMCP["🔌 MCP Client (挂载外部标准 MCP 服务)"]
        CompLoop["🔄 LoopRunner (可选: 覆盖默认 ReAct 状态机)"]
    end

    subgraph Storage["5. 本地数据主权层 (~/.harnessium/)"]
        TreeLog["🌲 树状 JSONL 会话存储 (id + parent_id 支持任意节点分叉回溯)"]
        WorkspaceDB["🗂️ 工作区注册表 (Path ➔ Session 映射)"]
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
    ExtEngine --> CompLoop
```

---

## 🧭 二、硬核软件从 0 到 1 诞生的 5 阶段路线图

- [x] **阶段 1：痛点锚定与拓扑定型（Vision & Topology）**
  - 确立命名 `Harnessium`；确立 `harnessiumd` 守护进程 + 多瘦客户端分离架构；确立“连哪台机器就操作哪台机器”的远程边界。
- [x] **阶段 2：先驱解剖与扩展体系设计（Benchmarking & Extension Architecture）**
  - 吸收 `Pi` 的树状会话与分层纪律、吸收 `dsh` 的可逆挂载与拦截器；提出 **`Workflow Pack`** 五合一复合扩展架构与 `LoopRunner` 扩展边界，确立单安装包/单二进制交付目标。
- [x] **阶段 3：核心原语与数据结构定义（Primitives & Data Contracts）**
  - 从 2 个最简字段起步，经真实协议倒逼收敛到 8 字段 `TurnNode`；契约已用可执行断言验证，不再靠纸面推演。
- [x] **阶段 4：状态机流转与异常边界推演（State Machine & Failure Modes）**
  - Hook 链短路语义（D10）与审批挂起超时落点（D11）已定稿并落到代码与测试；剩余边界（用户打断、断线重连、多客户端并发）见第六节。
- [ ] **阶段 5：最小可用垂直切片实现（Vertical Slice MVP）** *(👈 当前推进点)*
  - `harnessium/core/` 已可运行（53 项契约断言全过、wheel 可构建）；待补 `daemon/` 的 Unix Socket + JSON-RPC 与 `clients/` 的 CLI REPL，打通第一次真实模型调用。

---

## ✅ 三、核心架构决策日志（Confirmed Architectural Decisions）

| 编号 | 决策维度 | 确立方案 | 架构落点 |
| :--- | :--- | :--- | :--- |
| **D1** | **代码库三大模块** | `core/`（状态机与网关） + `daemon/`（服务端与路由） + `clients/`（CLI/GUI/右键脚本） | 严格单向依赖：`core` 不感知网络，`daemon` 包装 `core` 暴露 Socket，`clients` 只负责收发事件与渲染。 |
| **D2** | **OS 右键打开体验** | **方案 A**：弹出轻量终端/面板，自动定位工作区并挂载该文件，光标就绪等待用户指令 | `harnessium open <filepath>` 通过 Trie 树匹配最近工作区，自动挂载文件元信息进入会话树。 |
| **D3** | **远程操作边界** | **连哪台机器的 `harnessiumd`，手脚就在哪台机器**（类 VS Code Remote-SSH） | 免去复杂的跨机文件同步；ACI 工具永远在 `harnessiumd` 所在宿主机的沙箱内直接执行。 |
| **D4** | **会话分支回溯** | **必选刚需（Session Branching）** | 采用 `id + parent_id` 的追加式 JSONL 存储，支持任意历史节点 checkout / fork 新分支。 |
| **D5** | **复合扩展机制与边界** | 正式定名 **`Workflow Pack`**（渐进式复杂度）；默认共享 `StandardLoop`，允许 Pack 可选替换 **`LoopRunner` 策略** | 最简可仅含 `pack.toml` + `SKILL.md`；进阶可组合 `Hook + API + CLI + MCP`；复杂拓扑（如流水线 DAG、双模型对抗）通过统一事件协议 `AsyncIterator[AgentEvent]` 替换循环体而不改动外围。 |
| **D6** | **Release 交付形态** | **单安装包 / 自包含单二进制（Self-Contained）**，拒绝散乱裸代码 | 研发期走标准 Python Wheel（`uv tool install` 一键安装注册 `harnessium`/`harnessiumd`）；正式 Release 结合 `PyApp` / `Nuitka` 打包为独立自包含单文件二进制，同时保留动态加载外部 Pack `hooks.py` 的能力。 |
| **D7** | **官方预置标杆包** | 内置两大旗舰 Workflow Pack：**`coding`** 与 **`office`** | 类似 Chromium 内置 PDF 阅读器与 DevTools；开箱即用，同时作为第三方制作 Pack 的官方参考范式。 |
| **D8** | **阶段 3 边界铁律** | ① 附件存路径+SHA256 引用；② 审批挂起超时默认自动拒绝；③ Pack 工具强制命名空间隔离 | 避免 JSONL 被 Base64 撑爆；防断网协程泄漏；工具注册名按 `packname__toolname` 彻底消除跨包重名覆盖。 |
| **D9** | **开源库复用选型** | 模型网关采用 **轻量官方 SDK（`openai` + `anthropic`）**；协议/校验复用 **`mcp` + `pydantic` + `typer/rich`** | 拒绝臃肿重型库，启动极快；通过 20 行统一网关适配器抹平 OpenAI/DeepSeek/Qwen/Claude 协议差异，同时保留后续切换空间。 |
| **D10** | **Hook 链语义（阶段 4 定稿）** | `continue` 继续、**`modify` 应用改写后继续**、`block`/`reject_finish` 立即终止整条链；已应用的改写不回滚；`before_finish` 无改写对象，`modify` 视同 `continue` | 推翻了推演初期「任何非 continue 都短路」的说法：典型 `风险分级 → 审批门禁 → 审计` 链里，若改写即短路，审批与审计永不执行，安全性会由 Hook 注册顺序决定。否决类决策才是需要立即短路的一类。 |
| **D11** | **审批挂起超时落点（阶段 4 定稿）** | **超时 ≡ 拒绝**，走同一条 `block` 路径；无审批通道或审批器崩溃一律 fail closed；被拒的 `tool_use` 仍收到配对 `is_error` 结果，会话**回到 INFER 而非硬停** | 超时与拒绝只差一句 reason 文案，不产生第二条代码分支；会话保持可继续，模型可自行换方案；HEAD 停在最后一条节点，随时可 checkout 回看。 |
| **D12** | **契约与实现的落位** | spike 验证代码退役，断言提升为 `tests/contracts/` 回归基线（53 项）；干净实现落在 `harnessium/core/`，假模型注入留作测试手段 | 一次性探索代码不进入主干；实现零第三方运行时依赖（`dependencies = []`），`uv build --wheel` 只打包 9 个源文件 + LICENSE/NOTICE。 |

---

## 🧬 四、核心数据契约（v0.5 — 与实现对齐）

> 遵循 Linus 工程铁律：**“先把数据结构和它们之间的关系定死，代码只是水到渠成的翻译。”**
> 凡是没被任何测试或真实故障逼出来的字段，一律不提前写进结构体。

### 1. 会话树节点 (`TurnNode` — 存储层唯一事实源，✅ 已实现)
```python
@dataclass(frozen=True)
class ToolCall:
    id: str                          # 供应商协议 ID (OpenAI tool_call_id / Anthropic tool_use_id)
    name: str                        # 注册工具名 (ACI 短名；Pack 用 "packname__toolname")
    arguments: dict[str, Any]        # 已解析的 JSON 参数

@dataclass(frozen=True)
class TurnNode:
    role: Literal["system", "user", "assistant", "tool"]
    id: str                          # ULID；全局唯一，仅"毫秒前缀"有序
    parent_id: str | None = None     # 分叉与回溯的唯一依据
    kind: Literal["message", "hook_feedback", "compaction"] = "message"
    content: str = ""
    tool_calls: list[ToolCall]       # 仅 assistant 可为非空
    tool_call_id: str | None = None  # 仅 tool，必须回指 ToolCall.id
    is_error: bool = False           # 工具失败 / 被 Hook 否决
```

构造时即校验三条配对铁律，不用等发给模型才 400：`role="tool"` 必须带 `tool_call_id`；非 tool 不得带；tool 不得再发起调用。另加 `hook_feedback` 只能落在 `role="user"`。

**刻意未加的字段**（现在加就是负债）：`timestamp`（JSONL 行序 + ULID 毫秒前缀已够）、`thinking`（换模型剥离上下文时再加）、`attachments`/`AttachmentRef`、`active_packs`、`provider_meta`。

### 2. 前后端解耦事件流 (`Event` — Socket / SSE 唯一通信语言，✅ 最小实现)
```python
@dataclass(frozen=True)
class Event:
    type: str
    payload: dict[str, Any]
    seq: int                        # 单会话严格递增 (断线重连去重/补帧)
```

已发出的类型：`turn_start` / `text` / `tool_start` / `tool_result` / `tool_blocked` / `finish_rejected` / `done` / `max_steps`。

**相对旧稿的两处收敛**：
- 去掉 `session_id`：一份 JSONL 就是一个会话，内核再存一份是冗余，由 daemon 转发时补上。
- `text_delta` / `thinking_delta` 暂不拆：非流式阶段只有整段 `text`，等接真实 SDK 流式再说，避免现在维护两套渲染路径。

待补：`approval_required` 由 daemon 包装审批通道时发出，内核只关心结果。

### 3. 工具与钩子契约 (`ToolSpec` & `HookDecision` — 统一手脚与门禁)
> `HookDecision` ✅ 已实现（见 `hooks.py`，含 D10 短路语义）；`ToolSpec` / `ToolResult` ⏳ 待阶段 5 随 ACI 工具注册表一起落地，`artifacts` 等第一个真正需要的 Pack 工具出现再引入。
```python
@dataclass
class ToolResult:
    output: str
    is_error: bool = False
    artifacts: list[str] = field(default_factory=list) # 附带产出的文件路径

@dataclass
class ToolSpec:
    name: str
    description: str
    parameters_schema: dict[str, Any] # 标准 JSON Schema
    source: Literal["builtin_aci", "direct_api", "cli", "mcp"]
    risk_level: Literal["read", "write", "exec"] # 供审批拦截器判断风险等级
    handler: Callable[..., Awaitable[ToolResult]]

@dataclass
class HookDecision:
    """统一表达 Hook 的 3 种干预权力: 观察(continue) / 改写(modify) / 否决(block|reject_finish)"""
    action: Literal["continue", "modify", "block", "reject_finish"] = "continue"
    data: Any = None                # action="modify" 时替换原参数或结果
    reason: str | None = None       # block / reject_finish 时退回给大模型的理由
```

### 4. 运行时上下文（✅ 已实现 — 有意撤销 `SessionContext` 上帝对象）

`Agent` 通过构造函数显式注入 `store / complete / tools / hooks / events / approval / max_steps`；
每个 Hook 只拿到 `HookContext(phase, leaf_id, step, call, output, is_error, approval)` —— 当前阶段真正需要的字段，一个不多。

旧稿里的 `SessionContext` 被撤销：把树、工具表、Pack 栈、emit、审批全塞进一个结构体，等于给每个 Hook 一把万能钥匙，
谁在什么时候改了状态都查不出来，而这正是要避免的隐式全局。
`workspace_root` / `mounted_files` / `pack_stack` 等 daemon 与 Pack 落地时以显式参数加入，不预先占位。

---

## 🧪 五、阶段 4 定稿与实现落位

> 结论先行：**不做独立的"桌面推演"环节，把故障剧本直接写成断言。** 纸面推演验不出协议拓扑与短路顺序。

### 1. 已定稿的语义（D10 / D11）

| 场景 | 定稿行为 | 为什么 |
| :--- | :--- | :--- |
| Hook 返回 `modify` | 应用改写后**继续**后续 Hook | 否则「风险分级 → 审批 → 审计」链里审批永不执行，安全性变成由注册顺序决定 |
| Hook 返回 `block` / `reject_finish` | **立即终止**整条链 | 否决之后不该再让任何 Hook 改写既有决定 |
| 改写之后遇到否决 | **不回滚** | 否决只阻止后续动作，不倒带既有事实；审计看到的就是当时生效的值 |
| 审批超时 / 无通道 / 审批器崩溃 | 一律按拒绝处理（fail closed） | 「超时视为同意」会让人一离开键盘就出事 |
| 超时后的会话 | 不硬停：配对 `is_error` 结果 → 回到 INFER | 模型可以换方案；HEAD 停在最后节点，随时可 checkout 回看 |

### 2. 代码布局

| 文件 | 职责 |
| :--- | :--- |
| `harnessium/core/types.py` | `TurnNode` / `ToolCall` / ULID / 配对校验 |
| `harnessium/core/store.py` | 追加式 JSONL、单根不变量、孤儿与成环检测 |
| `harnessium/core/protocols.py` | OpenAI ↔ Anthropic 双向归一化 |
| `harnessium/core/hooks.py` | `Phase` / `Action` / `HookDecision` / 短路链 |
| `harnessium/core/approval.py` | `ApprovalGate`（超时即拒绝）+ `require_approval` 工厂 |
| `harnessium/core/events.py` | `Event` + 单调 `seq` |
| `harnessium/core/loop.py` | 五态显式循环 + 工具执行 + 收敛 |

### 3. 验证结果

- `uv run --with pytest pytest` → **53 项全过**（`tests/contracts/`，零网络、零真实模型、零第三方运行时依赖）。
- `uv build --wheel` → 单文件 wheel，仅含 9 个源文件 + LICENSE/NOTICE，运行时依赖为空（**D6 Tier 1 达成**）。
- 这轮被测试逮到的三个真问题：`append` 漏写 `parent_id` 会静默长出第二棵树（已加单根不变量）；否决后的 `tool_use` 必须补配对 `tool_result`；`kind` 不能随手拿来标记工具节点（会与既有校验冲突）。

### 4. 已知有损点（显式承认，不粉饰）

- OpenAI 线格式没有 `is_error`，只能编码成正文前缀 `ERROR: `；反解析不还原。跨协议审计以内部 `TurnNode` 为准，不以线格式为准。

---

## ❓ 六、下一轮待定

1. **`Ctrl+C` 中断落点**：用户打断时已发出的 `tool_use` 没有结果——补一条 `is_error("用户中断")`（保配对、可续跑）还是整轮丢弃？倾向前者，但要确认它对 Anthropic prompt cache 命中的影响。
2. **断线重连**：`seq` 已单调，但事件未落盘。只在内存保留最近 N 条，还是事件也写进 JSONL（日志会翻倍）？
3. **多客户端并发写**：「单写入者」假设已写进 `store.py` 注释。daemon 落地时用文件锁，还是改成单写队列进程？
4. **阶段 5 切片顺序**：先 `daemon` + `clients` 打通真实模型（能对话、能读写文件），还是先 `Workflow Pack` 加载器（能挂 `coding` 包）？倾向前者——没有真实对话就验证不了 Pack 的价值。
