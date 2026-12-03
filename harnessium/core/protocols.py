"""跨协议归一化：内部只有一种 TurnNode，出口翻译成 OpenAI / Anthropic 线格式。

真正难的不是字段名，而是两边对「工具结果」的拓扑要求不同：

  OpenAI    : tool_calls 挂在 assistant 消息上，每个结果是一条独立的 role=tool 消息。
  Anthropic : assistant 消息里是 tool_use block，所有结果必须塞进紧接着的
              一条 user 消息的 tool_result block 列表里（连续多条必须合并）。

已知有损点：OpenAI 线格式没有 is_error 字段，只能编码成正文前缀。
审计以内部 TurnNode 为准，不以线格式为准。
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any

from .types import ToolCall, TurnNode

ERROR_PREFIX = "ERROR: "


@dataclass(frozen=True)
class ModelReply:
    """供应商响应的归一化视图。"""

    text: str = ""
    thinking: str = ""
    tool_calls: list[ToolCall] = field(default_factory=list)
    stop_reason: str | None = None


# --------------------------------------------------------------- 出口：OpenAI

def to_openai(nodes: list[TurnNode]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for n in nodes:
        if n.role == "system":
            out.append({"role": "system", "content": n.content})
        elif n.role == "assistant":
            msg: dict[str, Any] = {"role": "assistant", "content": n.content or None}
            if n.tool_calls:
                msg["tool_calls"] = [
                    {
                        "id": c.id,
                        "type": "function",
                        "function": {
                            "name": c.name,
                            "arguments": json.dumps(c.arguments, ensure_ascii=False),
                        },
                    }
                    for c in n.tool_calls
                ]
            out.append(msg)
        elif n.role == "tool":
            body = f"{ERROR_PREFIX}{n.content}" if n.is_error else n.content
            out.append({"role": "tool", "tool_call_id": n.tool_call_id, "content": body})
        else:  # user / hook_feedback 都按 user 送
            out.append({"role": "user", "content": n.content})
    return out


# ------------------------------------------------------------ 出口：Anthropic

def to_anthropic(nodes: list[TurnNode]) -> tuple[str, list[dict[str, Any]]]:
    """返回 (system, messages)。messages 严格 user/assistant 交替。"""
    system_parts: list[str] = []
    messages: list[dict[str, Any]] = []

    def push(role: str, blocks: list[dict[str, Any]]) -> None:
        # 相邻同角色合并：既满足交替要求，也让并行 tool_result 自然聚到一条 user 消息。
        if messages and messages[-1]["role"] == role:
            messages[-1]["content"].extend(blocks)
        else:
            messages.append({"role": role, "content": list(blocks)})

    for n in nodes:
        if n.role == "system":
            system_parts.append(n.content)
        elif n.role == "assistant":
            blocks: list[dict[str, Any]] = []
            if n.content:
                blocks.append({"type": "text", "text": n.content})
            for c in n.tool_calls:
                blocks.append({"type": "tool_use", "id": c.id, "name": c.name, "input": c.arguments})
            if not blocks:
                blocks = [{"type": "text", "text": ""}]
            push("assistant", blocks)
        elif n.role == "tool":
            block: dict[str, Any] = {
                "type": "tool_result",
                "tool_use_id": n.tool_call_id,
                "content": n.content,
            }
            if n.is_error:
                block["is_error"] = True
            push("user", [block])
        else:
            push("user", [{"type": "text", "text": n.content}])

    return "\n\n".join(system_parts), messages


# ------------------------------------------------------------------ 入口：解析

def parse_openai(resp: dict[str, Any]) -> ModelReply:
    choice = resp["choices"][0]
    msg = choice["message"]
    calls = [
        ToolCall(id=c["id"], name=c["function"]["name"],
                 arguments=json.loads(c["function"]["arguments"] or "{}"))
        for c in (msg.get("tool_calls") or [])
    ]
    return ModelReply(
        text=msg.get("content") or "",
        thinking=msg.get("reasoning_content") or "",
        tool_calls=calls,
        stop_reason=choice.get("finish_reason"),
    )


def parse_anthropic(resp: dict[str, Any]) -> ModelReply:
    text: list[str] = []
    thinking: list[str] = []
    calls: list[ToolCall] = []
    for block in resp.get("content", []):
        kind = block.get("type")
        if kind == "text":
            text.append(block["text"])
        elif kind == "thinking":
            thinking.append(block.get("thinking", ""))
        elif kind == "tool_use":
            calls.append(ToolCall(id=block["id"], name=block["name"], arguments=block.get("input") or {}))
    return ModelReply(
        text="".join(text),
        thinking="".join(thinking),
        tool_calls=calls,
        stop_reason=resp.get("stop_reason"),
    )