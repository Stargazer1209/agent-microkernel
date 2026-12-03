"""Harnessium 核心：显式状态机 + 树状会话 + Hook 门禁 + 跨协议网关。

`core` 不感知网络、不读环境变量、不打印。daemon 负责包装它对外暴露 Socket。
"""

from .approval import ApprovalGate, ApprovalOutcome, require_approval
from .events import Event, EventBus
from .hooks import Action, HookContext, HookDecision, HookRegistry, HookResult, Phase
from .loop import Agent, MaxStepsExceeded, State
from .protocols import ModelReply, parse_anthropic, parse_openai, to_anthropic, to_openai
from .store import SessionLog
from .types import ToolCall, TurnNode, new_ulid

__all__ = [
    "Agent", "MaxStepsExceeded", "State",
    "SessionLog", "TurnNode", "ToolCall", "new_ulid",
    "HookRegistry", "HookContext", "HookDecision", "HookResult", "Phase", "Action",
    "ApprovalGate", "ApprovalOutcome", "require_approval",
    "ModelReply", "to_openai", "to_anthropic", "parse_openai", "parse_anthropic",
    "Event", "EventBus",
]