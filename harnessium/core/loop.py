"""显式状态机主循环。

     IDLE -> INFER -> INTERCEPT -> EXEC -> DONE

五个状态全在主循环里一眼可见，不借助事件总线、不借助依赖注入框架。
读这个文件应该能在 30 秒内说出「一条用户消息是怎么走完的」。
"""

from __future__ import annotations

from enum import Enum
from typing import Awaitable, Callable

from .approval import ApprovalGate
from .events import EventBus
from .hooks import Action, HookContext, HookRegistry, Phase
from .protocols import ModelReply
from .store import SessionLog
from .types import ToolCall, TurnNode

Complete = Callable[[list[TurnNode]], Awaitable[ModelReply]]
ToolHandler = Callable[[dict], Awaitable[str]]


class State(str, Enum):
    IDLE = "idle"
    INFER = "infer"
    INTERCEPT = "intercept"
    EXEC = "exec"
    DONE = "done"


class MaxStepsExceeded(RuntimeError):
    """步数耗尽。会话 HEAD 保留在最后一个节点，供人工检查或 checkout。"""


class Agent:
    def __init__(
        self,
        store: SessionLog,
        complete: Complete,
        tools: dict[str, ToolHandler] | None = None,
        hooks: HookRegistry | None = None,
        events: EventBus | None = None,
        approval: ApprovalGate | None = None,
        max_steps: int = 8,
    ) -> None:
        if max_steps < 1:
            raise ValueError("max_steps 至少为 1")
        self.store = store
        self.complete = complete
        self.tools = tools or {}
        self.hooks = hooks or HookRegistry()
        self.events = events or EventBus()
        self.approval = approval
        self.max_steps = max_steps
        self.state = State.IDLE

    # ------------------------------------------------------------------ 入口

    async def run(self, text: str) -> str:
        """喂一条用户消息，跑到收敛，返回最终叶子节点 ID。"""
        self.state = State.INFER
        leaf = self._append(TurnNode(role="user", content=text, parent_id=self.store.head))
        await self.events.emit("turn_start", leaf_id=leaf)

        for step in range(1, self.max_steps + 1):
            # ---- INFER：只喂当前分支回溯出的上下文
            reply = await self.complete(self.store.path_to(leaf))
            leaf = self._append(TurnNode(
                role="assistant",
                parent_id=leaf,
                content=reply.text,
                tool_calls=reply.tool_calls,
            ))
            if reply.text:
                await self.events.emit("text", text=reply.text)

            # ---- 没有工具调用：交卷前的门禁
            if not reply.tool_calls:
                gate = await self.hooks.run(HookContext(
                    phase=Phase.BEFORE_FINISH, leaf_id=leaf, step=step, approval=self.approval,
                ))
                if gate.action is Action.REJECT_FINISH:
                    reason = gate.decision.reason or "未通过交付检查，请修正后重新提交"
                    leaf = self._append(TurnNode(
                        role="user", kind="hook_feedback", parent_id=leaf, content=reason,
                    ))
                    await self.events.emit("finish_rejected", reason=reason, step=step)
                    continue
                self.state = State.DONE
                await self.events.emit("done", leaf_id=leaf, steps=step)
                return leaf

            # ---- 逐个执行工具调用
            for call in reply.tool_calls:
                leaf = await self._run_tool(call, leaf, step)

        self.state = State.DONE
        await self.events.emit("max_steps", leaf_id=leaf, max_steps=self.max_steps)
        raise MaxStepsExceeded(f"{self.max_steps} 步内未收敛，疑似 Hook 反复打回或工具始终失败")

    # ------------------------------------------------------------------ 工具

    async def _run_tool(self, call: ToolCall, leaf: str, step: int) -> str:
        self.state = State.INTERCEPT
        before = await self.hooks.run(HookContext(
            phase=Phase.BEFORE_TOOL, leaf_id=leaf, step=step, call=call, approval=self.approval,
        ))
        if before.action is Action.BLOCK:
            # 否决也必须落成一条配对的 is_error 工具结果：静默跳过会让 Anthropic 直接 400，
            # 写成 user 消息则会让 tool_use 失去配对。
            await self.events.emit("tool_blocked", tool=call.name, reason=before.decision.reason)
            return self._append(self._tool_error(
                call, before.decision.reason or "调用被拦截", leaf,
            ))

        call = before.ctx.call or call        # modify 可能改写过参数

        handler = self.tools.get(call.name)
        if handler is None:
            await self.events.emit("tool_result", tool=call.name, is_error=True)
            return self._append(self._tool_error(call, f"未注册的工具: {call.name}", leaf))

        self.state = State.EXEC
        await self.events.emit("tool_start", tool=call.name, arguments=call.arguments)
        try:
            output = await handler(call.arguments)
            if not isinstance(output, str):
                # 第三方 Pack 工具忘了 return 是常见错误；静默变成 null 会污染协议。
                raise TypeError(f"工具返回值必须是 str，实际是 {type(output).__name__}")
            is_error = False
        except Exception as exc:              # 工具内部异常一律收成本轮结果，不外溢
            output, is_error = f"{type(exc).__name__}: {exc}", True

        self.state = State.INTERCEPT
        after = await self.hooks.run(HookContext(
            phase=Phase.AFTER_TOOL, leaf_id=leaf, step=step,
            call=call, output=output, is_error=is_error, approval=self.approval,
        ))
        output = after.ctx.output if after.ctx.output is not None else output

        await self.events.emit("tool_result", tool=call.name, is_error=is_error)
        return self._append(TurnNode(
            role="tool", parent_id=leaf, content=output,
            tool_call_id=call.id, is_error=is_error,
        ))

    # ------------------------------------------------------------------ 内部

    def _append(self, node: TurnNode) -> str:
        self.store.append(node)
        return node.id

    @staticmethod
    def _tool_error(call: ToolCall, reason: str, leaf: str) -> TurnNode:
        # kind 恒为 message：hook_feedback 只用于「系统注入的 user 轮」，
        # 工具节点的来源差异由 is_error + tool_blocked 事件表达，不占用 kind。
        return TurnNode(
            role="tool", parent_id=leaf, content=reason,
            tool_call_id=call.id, is_error=True,
        )