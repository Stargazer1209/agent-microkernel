"""Hook 门禁：观察 / 改写 / 否决。

语义（蓝图 v0.5, D10 —— 阶段 4 推演后的定稿）：

  1. 同一阶段内按注册顺序串行执行。
  2. `continue`  → 继续下一个 Hook。
  3. `modify`    → 应用改写，**继续**下一个 Hook（不是终止）。
  4. `block` / `reject_finish` → **立即终止**本条链，后续 Hook 不再执行。
  5. 已应用的改写不回滚：否决只阻止后续动作，不倒带此前的事实。

为什么 `modify` 不短路（这条推翻了推演初期「任何非 continue 都短路」的说法）：
典型 before_tool 链是 `风险分级 → 审批门禁 → 审计`。若风险分级用 modify 降级参数
就短路，审批门禁和审计永远不会跑——顺序决定了安全性，这是不可接受的设计。
否决类决策（block/reject_finish）才是真正需要立即短路的那一类。
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from enum import Enum
from typing import Any, Awaitable, Callable

from .types import ToolCall


class Phase(str, Enum):
    BEFORE_TOOL = "before_tool"
    AFTER_TOOL = "after_tool"
    BEFORE_FINISH = "before_finish"


class Action(str, Enum):
    CONTINUE = "continue"
    MODIFY = "modify"
    BLOCK = "block"
    REJECT_FINISH = "reject_finish"


@dataclass(frozen=True)
class HookDecision:
    action: Action = Action.CONTINUE
    data: Any = None
    reason: str | None = None

    @classmethod
    def proceed(cls) -> HookDecision:
        return cls()

    @classmethod
    def modify(cls, data: Any) -> HookDecision:
        return cls(action=Action.MODIFY, data=data)

    @classmethod
    def block(cls, reason: str) -> HookDecision:
        return cls(action=Action.BLOCK, reason=reason)

    @classmethod
    def reject_finish(cls, reason: str) -> HookDecision:
        return cls(action=Action.REJECT_FINISH, reason=reason)


@dataclass(frozen=True)
class HookContext:
    """一次 Hook 调用能看到的一切。没有全局变量，也没有隐式句柄。"""

    phase: Phase
    leaf_id: str
    step: int = 0
    call: ToolCall | None = None
    output: str | None = None
    is_error: bool = False
    approval: Any = None       # ApprovalGate，放在此避免循环导入

    def with_modification(self, data: Any) -> HookContext:
        """把 modify 的载荷落到本阶段唯一的可改写字段上。"""
        if self.phase is Phase.BEFORE_TOOL and isinstance(data, dict) and self.call is not None:
            return replace(self, call=replace(self.call, arguments=dict(data)))
        if self.phase is Phase.AFTER_TOOL and isinstance(data, str):
            return replace(self, output=data)
        # before_finish 没有可改写对象，modify 视同 continue。
        return self


HookFn = Callable[[HookContext], Awaitable[HookDecision]]
Decision = HookDecision


@dataclass(frozen=True)
class HookResult:
    """链跑完后的最终上下文 + 触发终止的那条决策（无终止则为 continue）。"""

    ctx: HookContext
    decision: HookDecision

    @property
    def action(self) -> Action:
        return self.decision.action


class HookRegistry:
    def __init__(self) -> None:
        self._chains: dict[Phase, list[HookFn]] = {p: [] for p in Phase}

    def add(self, phase: Phase, fn: HookFn) -> HookFn:
        self._chains[phase].append(fn)
        return fn

    def on(self, phase: Phase) -> Callable[[HookFn], HookFn]:
        def deco(fn: HookFn) -> HookFn:
            return self.add(phase, fn)
        return deco

    def hooks_for(self, phase: Phase) -> list[HookFn]:
        return list(self._chains[phase])

    async def run(self, ctx: HookContext) -> HookResult:
        for fn in self._chains[ctx.phase]:
            decision = await fn(ctx)
            if decision.action in (Action.BLOCK, Action.REJECT_FINISH):
                return HookResult(ctx=ctx, decision=decision)
            if decision.action is Action.MODIFY:
                ctx = ctx.with_modification(decision.data)
        return HookResult(ctx=ctx, decision=HookDecision())