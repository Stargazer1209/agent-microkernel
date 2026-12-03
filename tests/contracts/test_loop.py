"""契约：主循环的收敛路径、异常收敛、分支隔离与事件序号。"""

from __future__ import annotations

import asyncio

import pytest

from harnessium.core import (
    EventBus,
    HookDecision,
    HookRegistry,
    MaxStepsExceeded,
    ModelReply,
    Phase,
    State,
    ToolCall,
)


def test_simple_reply_converges_in_one_step(make_agent):
    agent, store, model = make_agent([ModelReply(text="你好")])
    leaf = asyncio.run(agent.run("打招呼"))

    assert agent.state is State.DONE
    assert store.head == leaf
    assert store.get(leaf).role == "assistant"
    assert [n.content for n in store.path_to(leaf)] == ["打招呼", "你好"]
    assert len(model.seen[0]) == 1, "第一次推理只应看到用户那句话"


def test_tool_call_round_trip(make_agent):
    async def read(args):
        assert args == {"path": "a.py"}
        return "print(1)"

    agent, store, model = make_agent(
        [
            ModelReply(text="", tool_calls=[ToolCall(id="t1", name="read", arguments={"path": "a.py"})]),
            ModelReply(text="读到了"),
        ],
        tools={"read": read},
    )
    leaf = asyncio.run(agent.run("读 a.py"))

    tool_node = next(n for n in store.nodes() if n.role == "tool")
    assert (tool_node.content, tool_node.tool_call_id, tool_node.is_error) == ("print(1)", "t1", False)
    assert store.get(leaf).content == "读到了"
    assert [n.role for n in model.seen[1]] == ["user", "assistant", "tool"]


def test_unknown_tool_becomes_error_result_not_crash(make_agent):
    agent, store, _ = make_agent([
        ModelReply(text="", tool_calls=[ToolCall(id="t9", name="nope")]),
        ModelReply(text="换个工具"),
    ])
    leaf = asyncio.run(agent.run("调用不存在的工具"))

    assert store.get(leaf).content == "换个工具"
    tool = next(n for n in store.nodes() if n.role == "tool")
    assert tool.is_error and "未注册" in tool.content and tool.tool_call_id == "t9"


def test_tool_exception_is_contained(make_agent):
    async def boom(args):
        raise RuntimeError("磁盘满了")

    agent, store, _ = make_agent(
        [
            ModelReply(text="", tool_calls=[ToolCall(id="t1", name="boom")]),
            ModelReply(text="知道了"),
        ],
        tools={"boom": boom},
    )
    leaf = asyncio.run(agent.run("触发异常"))

    assert store.get(leaf).content == "知道了"
    tool = next(n for n in store.nodes() if n.role == "tool")
    assert tool.is_error and "RuntimeError: 磁盘满了" in tool.content


def test_finish_rejection_feeds_back_and_settles(make_agent):
    registry = HookRegistry()
    calls = {"n": 0}

    @registry.on(Phase.BEFORE_FINISH)
    async def gate(c):
        calls["n"] += 1
        if calls["n"] == 1:
            return HookDecision.reject_finish("还有临时文件没清")
        return HookDecision()

    agent, store, model = make_agent([ModelReply(text="初稿完成"), ModelReply(text="改好了")], hooks=registry)
    leaf = asyncio.run(agent.run("写个报告"))

    assert calls["n"] == 2
    assert store.get(leaf).content == "改好了"
    feedback = [n for n in store.nodes() if n.kind == "hook_feedback"]
    assert len(feedback) == 1 and feedback[0].role == "user"
    assert "临时文件" in feedback[0].content
    assert any("临时文件" in n.content for n in model.seen[1]), "打回理由必须真的回到模型上下文"


def test_runaway_hook_cannot_burn_tokens_forever(make_agent):
    registry = HookRegistry()

    @registry.on(Phase.BEFORE_FINISH)
    async def never(c):
        return HookDecision.reject_finish("永远不合格")

    agent, store, _ = make_agent([ModelReply(text="交卷")], hooks=registry, max_steps=3)
    with pytest.raises(MaxStepsExceeded):
        asyncio.run(agent.run("死循环测试"))

    assert len([n for n in store.nodes() if n.kind == "hook_feedback"]) == 3
    assert store.head is not None, "失败后 HEAD 必须保留，供人工检查或 checkout"


def test_branching_keeps_second_run_out_of_first_run_context(make_agent):
    agent, store, model = make_agent([ModelReply(text="回答一"), ModelReply(text="回答二")])

    leaf1 = asyncio.run(agent.run("第一问"))
    fork_point = store.get(leaf1).parent_id
    store.move_head(fork_point)

    leaf2 = asyncio.run(agent.run("第二问"))

    assert [n.content for n in model.seen[1]] == ["第一问", "第二问"], "分叉后不应看到被放弃的分支"
    assert [n.content for n in store.path_to(leaf2)] == ["第一问", "第二问", "回答二"]
    assert [n.content for n in store.path_to(leaf1)] == ["第一问", "回答一"]
    assert len(store) == 4


def test_events_are_monotonic_and_ordered(make_agent):
    bus = EventBus()

    async def read(args):
        return "ok"

    agent, _, _ = make_agent(
        [
            ModelReply(text="", tool_calls=[ToolCall(id="t1", name="read")]),
            ModelReply(text="完成"),
        ],
        tools={"read": read},
        events=bus,
    )
    asyncio.run(agent.run("开始"))

    assert [e.seq for e in bus.record] == list(range(1, len(bus.record) + 1))
    assert [e.type for e in bus.record] == [
        "turn_start", "tool_start", "tool_result", "text", "done",
    ]
    assert bus.record[-1].payload["leaf_id"] == agent.store.head


def test_blocked_tool_is_reported_and_matched(make_agent):
    registry = HookRegistry()

    @registry.on(Phase.BEFORE_TOOL)
    async def deny(c):
        return HookDecision.block("该路径受保护")

    executed: list[str] = []

    async def write(args):
        executed.append("write")
        return "写了"

    agent, store, model = make_agent(
        [
            ModelReply(text="", tool_calls=[ToolCall(id="t1", name="write", arguments={"path": ".env"})]),
            ModelReply(text="换个路径"),
        ],
        tools={"write": write},
        hooks=registry,
    )
    bus = EventBus()

    leaf = asyncio.run(agent.run("写 .env"))

    assert executed == []
    assert store.get(leaf).content == "换个路径"
    tool = next(n for n in store.nodes() if n.role == "tool")
    assert tool.is_error and "受保护" in tool.content and tool.tool_call_id == "t1"


def test_parallel_tool_calls_in_one_reply(make_agent):
    calls = [
        ToolCall(id="t1", name="read", arguments={"path": "a"}),
        ToolCall(id="t2", name="read", arguments={"path": "b"}),
    ]

    async def read(args):
        return f"content of {args['path']}"

    agent, store, _ = make_agent(
        [ModelReply(text="", tool_calls=calls), ModelReply(text="都读完了")],
        tools={"read": read},
    )
    asyncio.run(agent.run("并行读两个"))

    tools = [n for n in store.nodes() if n.role == "tool"]
    assert [n.tool_call_id for n in tools] == ["t1", "t2"]
    assert [n.content for n in tools] == ["content of a", "content of b"]


def test_tool_returning_non_string_is_an_error_result(make_agent):
    """第三方 Pack 工具忘了 return 时，不能让 None 直接流进协议层。"""

    async def forgetful(args):
        return None

    agent, store, _ = make_agent(
        [
            ModelReply(text="", tool_calls=[ToolCall(id="t1", name="forgetful")]),
            ModelReply(text="知道了"),
        ],
        tools={"forgetful": forgetful},
    )
    leaf = asyncio.run(agent.run("调用一个忘了返回值的工具"))

    assert store.get(leaf).content == "知道了"
    tool = next(n for n in store.nodes() if n.role == "tool")
    assert tool.is_error and "必须是 str" in tool.content


def test_max_steps_must_be_positive(make_agent, tmp_path):
    from harnessium.core import Agent, SessionLog

    with pytest.raises(ValueError, match="max_steps"):
        Agent(SessionLog(tmp_path / "x.jsonl"), lambda h: None, max_steps=0)