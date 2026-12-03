# Harnessium Workspace Rules

- [Project/Identity] 项目正式名称为 Harnessium，定位 “Workflows in Agent time.”（工作流跑在 Agent 时钟上；做基座不做产品，类比 Agent 界的 Chromium）；主架构蓝图实时维护于 `BLUEPRINT.md`。
- [Workflow/CoDesign] 遵循“先讨论推演、细化原型与数据结构，再动手写代码”的 5 阶段节奏；严禁一次性倾倒全量复杂结构体，必须从最小 2~3 字段原型按需求逐个长出来以确保双方共同掌控；非核心基础设施优先复用成熟开源库。
- [Arch/Topology] 采用 `core/` + `daemon/` + `clients/` 三层分离架构；`harnessiumd` 连哪台机器即操作哪台机器文件，支持 OS 右键打开文件自动匹配工作区并弹出轻量面板，会话存储强制支持树状分支 (`id + parent_id`)。
- [Arch/Extension] 超越单一 `SKILL.md`，正式定名 `Workflow Pack` 复合扩展单元（`Skill` + `Hook` + `Direct API` + `CLI Tool` + `MCP` + 可选自定义 `LoopRunner`），内置 `coding` 与 `office` 两大标杆包，与 4 个基础 ACI 自由探索底座按需挂载/卸载。
- [Arch/Release] 最终交付形态须为自包含单一安装包或单二进制（如 `uv tool`/Wheel 或 `PyApp`/`Nuitka`），严禁散乱裸脚本，且需保留动态加载外部 `hooks.py`/`tools.py` 的能力。
- [Arch/Core] `harnessium/core/` 保持零第三方运行时依赖且不感知网络（`dependencies = []`）；契约回归基线在 `tests/contracts/`，改任何结构体前先跑 `uv run --with pytest pytest`（当前 53 项必须全绿）。
- [Arch/Semantics] Hook 链：`modify` 应用后继续、`block`/`reject_finish` 立即终止、已应用改写不回滚；审批超时/无通道/审批器崩溃一律 fail closed，且被拒的 `tool_use` 必须补配对 `is_error` 结果（否则 Anthropic 400）。
- [Doc/Mermaid] 绘制 Mermaid 图表时严禁将连线直接挂在 `subgraph` 容器 ID 上（会导致 VS Code 渲染出悬空箭头），必须全部连接具体节点且节点文本禁用 `<br/>` 标签。
