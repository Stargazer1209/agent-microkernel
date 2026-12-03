"""契约：审批超时 ≡ 拒绝，且会话不硬停（阶段 4 定稿语义 D11）。"""

from __future__ import annotations

import asyncio
import time

import pytest

from harnessium.core import (
    ApprovalGate,
    ApprovalOutcome,
    HookRegistry,
    ModelReply,
    Phase,
    ToolCall,
    parse_anthropic,
    require_approval,
    to_anthropic,
)


def test_allow_and_deny():
    async def yes(prompt, meta):
        return True

    async def no(prompt, meta):
        return False

    assert asyncio.run(ApprovalGate(ask=yes).request("确认?")) is ApprovalOutcome.ALLOW
    assert asyncio.run(ApprovalGate(ask=no).request("确认?")) is ApprovalOutcome.DENY


def test_timeout_does_not_hang_and_counts_as_deny():
    async def silent(prompt, meta):
        await asyncio.sleep(5)
        return True

    gate = ApprovalGate(ask=silent, timeout=0.05)
    started = time.monotonic()
    outcome = asyncio.run(gate.request("确认?"))
    elapsed = time.monotonic() - started

    assert outcome is ApprovalOutcome.TIMEOUT
    assert elapsed < 1.0, "超时必须真的打断等待，而不是等审批器自己返回"
    assert "未响应" in gate.describe(outcome)


def test_no_channel_fails_closed():
    assert asyncio.run(ApprovalGate(ask=None).request("确认?")) is ApprovalOutcome.UNAVAILABLE


def test_asker_crash_fails_closed():
    async def broken(prompt, meta):
        raise RuntimeError("客户端断开")

    assert asyncio.run(ApprovalGate(ask=broken).request("确认?")) is ApprovalOutcome.DENY


def test_non_positive_timeout_is_a_config_error():
    with pytest.raises(ValueError, match="正数"):
        ApprovalGate(ask=None, timeout=0)


def test_require_approval_hook_blocks_with_reason():
    async def no(prompt, meta):
        return False

    registry = HookRegistry()
    registry.add(Phase.BEFORE_TOOL, require_approval(ApprovalGate(ask=no), "要删文件，确认吗?"))

    from harnessium.core import HookContext
    result = asyncio.run(registry.run(HookContext(
        phase=Phase.BEFORE_TOOL, leaf_id="L", call=ToolCall(id="t1", name="delete"),
    )))
    assert result.action.value == "block"
    assert "拒绝" in (result.decision.reason or "")


def test_require_approval_when_predicate_skips_safe_tools():
    called: list[str] = []

    async def yes(prompt, meta):
        called.append(prompt)
        return True

    registry = HookRegistry()
    registry.add(Phase.BEFORE_TOOL, require_approval(
        ApprovalGate(ask=yes), "高风险操作", when=lambda c: c.call.name == "delete",
    ))

    from harnessium.core import HookContext
    result = asyncio.run(registry.run(HookContext(
        phase=Phase.BEFORE_TOOL, leaf_id="L", call=ToolCall(id="t1", name="read"),
    )))
    assert result.action.value == "continue"
    assert called == [], "只读工具不应惊动审批通道"


def test_approval_timeout_stops_the_tool_but_keeps_the_session_alive(make_agent):
    """超时后：工具不执行、调用收到配对的 is_error 结果、模型继续下一轮。"""
    executed: list[str] = []

    async def dangerous(args):
        executed.append("executed")
        return "已删除"

    async def silent(prompt, meta):
        await asyncio.sleep(5)
        return True

    registry = HookRegistry()
    registry.add(Phase.BEFORE_TOOL, require_approval(
        ApprovalGate(ask=silent, timeout=0.05), "删除操作需确认",
    ))

    agent, store, model = make_agent(
        [
            ModelReply(text="", tool_calls=[ToolCall(id="t1", name="delete", arguments={"path": "x"})]),
            ModelReply(text="改成只读方案"),
        ],
        tools={"delete": dangerous},
        hooks=registry,
        approval=ApprovalGate(ask=silent, timeout=0.05),
    )

    leaf = asyncio.run(agent.run("删掉 x"))

    assert executed == [], "超时未批准的操作绝不能被真的执行"
    assert store.get(leaf).content == "改成只读方案"

    tool_nodes = [n for n in store.nodes() if n.role == "tool"]
    assert len(tool_nodes) == 1
    assert tool_nodes[0].is_error is True
    assert tool_nodes[0].tool_call_id == "t1"
    assert "未响应" in tool_nodes[0].content

    # 关键：会话没有卡死，模型在下一轮确实看到了这条超时理由
    assert any("未响应" in n.content for n in model.seen[1])
    # 而且协议层仍然严格配对，不会 400
    _, messages = to_anthropic(store.path_to(leaf))
    uses = [b["id"] for m in messages for b in m["content"] if b["type"] == "tool_use"]
    results = [b["tool_use_id"] for m in messages for b in m["content"] if b["type"] == "tool_result"]
    assert uses == results == ["t1"]


def test_approval_timeout_is_the_same_code_path_as_denial(make_agent):
    """超时与拒绝的区别只体现在 reason 文案上，不产生第二条分支。"""
    async def no(prompt, meta):
        return False

    async def silent(prompt, meta):
        await asyncio.sleep(5)
        return True

    contents = []
    for asker in (no, silent):
        registry = HookRegistry()
        registry.add(Phase.BEFORE_TOOL, require_approval(ApprovalGate(ask=asker, timeout=0.05), "确认?"))
        agent, store, _ = make_agent(
            [
                ModelReply(text="", tool_calls=[ToolCall(id="t1", name="rm")]),
                ModelReply(text="好"),
            ],
            tools={"rm": lambda a: asyncio.sleep(0, result="删了")},
            hooks=registry,
        )
        asyncio.run(agent.run("干活"))
        contents.append(next(n for n in store.nodes() if n.role == "tool").content)

    assert "拒绝" in contents[0]
    assert "未响应" in contents[1]
    assert contents[0] != contents[1], "两条路径只在文案上不同"