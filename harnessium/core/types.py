"""核心数据类型：会话树节点与工具调用。

设计约束（蓝图 v0.5, D4/D10）：
  - 节点写入即不可变，只追加；分叉靠 parent_id 表达，不靠原地改写。
  - 只保留 8 个字段，每个字段都能被一条测试或一次真实故障解释。
  - 协议层面的配对约束（tool_call_id）在构造时就校验，不留到发给模型才 400。
"""

from __future__ import annotations

import os
import time
from dataclasses import dataclass, field
from typing import Any, Literal

Role = Literal["system", "user", "assistant", "tool"]
Kind = Literal["message", "hook_feedback", "compaction"]

ROLES: frozenset[str] = frozenset(("system", "user", "assistant", "tool"))
KINDS: frozenset[str] = frozenset(("message", "hook_feedback", "compaction"))

# Crockford base32：去掉了 I/L/O/U，避免手抄 ID 时认错字。
_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"


def new_ulid(now_ms: int | None = None) -> str:
    """26 字符 ULID：48 bit 毫秒时间戳 + 80 bit 随机数。

    注意：只保证「毫秒前缀」有序，同一毫秒内随机段是乱序的。
    建树靠 parent_id 显式引用，不依赖 ID 全序，因此不引入单调 ULID 工厂。
    """
    ts = (int(time.time() * 1000) if now_ms is None else now_ms) & ((1 << 48) - 1)
    n = (ts << 80) | int.from_bytes(os.urandom(10), "big")
    chars = []
    for _ in range(26):
        chars.append(_ALPHABET[n & 31])
        n >>= 5
    return "".join(reversed(chars))


@dataclass(frozen=True)
class ToolCall:
    """模型发起的一次工具调用。

    id 是供应商协议的硬契约（OpenAI 的 tool_call_id / Anthropic 的 tool_use_id），
    不是我们自己的 TurnNode.id —— 两者混用是最容易 400 的地方。
    """

    id: str
    name: str
    arguments: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class TurnNode:
    """会话树的唯一事实源。一行 JSONL 就是一个节点。"""

    role: Role
    id: str = field(default_factory=new_ulid)
    parent_id: str | None = None
    kind: Kind = "message"
    content: str = ""
    tool_calls: list[ToolCall] = field(default_factory=list)
    tool_call_id: str | None = None
    is_error: bool = False

    def __post_init__(self) -> None:
        if self.role not in ROLES:
            raise ValueError(f"非法 role: {self.role!r}")
        if self.kind not in KINDS:
            raise ValueError(f"非法 kind: {self.kind!r}")
        # 三条配对铁律：少一条，Anthropic 下一轮就 400。
        if self.role == "tool":
            if not self.tool_call_id:
                raise ValueError("role='tool' 必须带 tool_call_id，否则无法与 tool_use 配对")
            if self.tool_calls:
                raise ValueError("role='tool' 不能再发起 tool_calls")
        elif self.tool_call_id is not None:
            raise ValueError(f"role={self.role!r} 不应带 tool_call_id")
        if self.kind == "hook_feedback" and self.role != "user":
            raise ValueError("hook_feedback 只能是 role='user' 的系统反馈")

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "parent_id": self.parent_id,
            "role": self.role,
            "kind": self.kind,
            "content": self.content,
            "tool_calls": [{"id": c.id, "name": c.name, "arguments": c.arguments} for c in self.tool_calls],
            "tool_call_id": self.tool_call_id,
            "is_error": self.is_error,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> TurnNode:
        calls = [ToolCall(id=c["id"], name=c["name"], arguments=c.get("arguments") or {})
                 for c in raw.get("tool_calls") or []]
        return cls(
            role=raw["role"],
            id=raw["id"],
            parent_id=raw.get("parent_id"),
            kind=raw.get("kind", "message"),
            content=raw.get("content", ""),
            tool_calls=calls,
            tool_call_id=raw.get("tool_call_id"),
            is_error=bool(raw.get("is_error", False)),
        )