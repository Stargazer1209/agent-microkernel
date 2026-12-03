"""审批通道：把「等人拍板」变成一个永不无限挂起的原语。

语义（蓝图 v0.5, D11）：
  - 超时 ≡ 拒绝。不特殊处理，走同一条 block 路径。
  - 没有审批通道（headless / 未接客户端）也按拒绝处理：fail closed。
  - 审批器自己抛异常 → 拒绝，同样 fail closed。
  - 超时后会话**不硬停**：被拒的 tool_use 仍会收到配对结果，模型可以换方案。
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from enum import Enum
from typing import Any, Awaitable, Callable

from .hooks import HookContext, HookDecision, HookFn, Phase

Asker = Callable[[str, dict[str, Any]], Awaitable[bool]]

DEFAULT_TIMEOUT = 60.0


class ApprovalOutcome(str, Enum):
    ALLOW = "allow"
    DENY = "deny"
    TIMEOUT = "timeout"
    UNAVAILABLE = "unavailable"


@dataclass
class ApprovalGate:
    ask: Asker | None = None
    timeout: float | None = DEFAULT_TIMEOUT

    def __post_init__(self) -> None:
        if self.timeout is not None and self.timeout <= 0:
            raise ValueError("审批超时必须为正数，或 None 表示不设超时")

    async def request(self, prompt: str, meta: dict[str, Any] | None = None) -> ApprovalOutcome:
        if self.ask is None:
            return ApprovalOutcome.UNAVAILABLE
        try:
            granted = await asyncio.wait_for(self.ask(prompt, meta or {}), self.timeout)
        except (asyncio.TimeoutError, TimeoutError):
            return ApprovalOutcome.TIMEOUT
        except Exception:          # 审批器崩了不能当成默许
            return ApprovalOutcome.DENY
        return ApprovalOutcome.ALLOW if granted else ApprovalOutcome.DENY

    def describe(self, outcome: ApprovalOutcome) -> str:
        if outcome is ApprovalOutcome.DENY:
            return "用户拒绝了该操作"
        if outcome is ApprovalOutcome.TIMEOUT:
            return f"审批挂起超过 {self.timeout}s 未响应，已按拒绝处理"
        if outcome is ApprovalOutcome.UNAVAILABLE:
            return "当前没有可用审批通道，已按拒绝处理"
        return "已批准"


def require_approval(gate: ApprovalGate, message: str,
                     *, when: Callable[[HookContext], bool] | None = None) -> HookFn:
    """生成一个 before_tool Hook：不批准就不执行。

    `when` 用于只拦高风险工具（例如 return ctx.call.risk_level == "exec"）。
    """

    async def hook(ctx: HookContext) -> HookDecision:
        if ctx.phase is not Phase.BEFORE_TOOL or ctx.call is None:
            return HookDecision()
        if when is not None and not when(ctx):
            return HookDecision()
        outcome = await gate.request(message, {"tool": ctx.call.name, "arguments": ctx.call.arguments})
        if outcome is ApprovalOutcome.ALLOW:
            return HookDecision()
        return HookDecision.block(gate.describe(outcome))

    return hook