"""契约：跨协议转换必须保持 tool_use / tool_result 严格配对。"""

from __future__ import annotations

from harnessium.core import (
    ModelReply,
    ToolCall,
    TurnNode,
    parse_anthropic,
    parse_openai,
    to_anthropic,
    to_openai,
)


def _call_pair(*ids: str) -> list[TurnNode]:
    calls = [ToolCall(id=i, name="read", arguments={"path": f"{i}.py"}) for i in ids]
    nodes = [
        TurnNode(role="user", content="看看目录"),
        TurnNode(role="assistant", content="", tool_calls=calls),
    ]
    nodes += [TurnNode(role="tool", content=f"{i} 的结果", tool_call_id=i) for i in ids]
    return nodes


def test_anthropic_merges_parallel_results_into_one_user_turn():
    _, messages = to_anthropic(_call_pair("t1", "t2"))

    assert [m["role"] for m in messages] == ["user", "assistant", "user"]
    assert [b["type"] for b in messages[1]["content"]] == ["tool_use", "tool_use"]
    assert [b["type"] for b in messages[2]["content"]] == ["tool_result", "tool_result"]
    assert [b["tool_use_id"] for b in messages[2]["content"]] == ["t1", "t2"]
    for prev, cur in zip(messages, messages[1:]):
        assert prev["role"] != cur["role"], "相邻同角色消息必须合并"


def test_every_tool_use_gets_exactly_one_result():
    """少一个配对或重复配对，Anthropic 都会直接 400。"""
    nodes = _call_pair("t1", "t2")
    _, messages = to_anthropic(nodes)

    uses = [b["id"] for m in messages for b in m["content"] if b["type"] == "tool_use"]
    results = [b["tool_use_id"] for m in messages for b in m["content"] if b["type"] == "tool_result"]
    assert sorted(uses) == sorted(results) == ["t1", "t2"]


def test_tool_error_survives_anthropic_but_is_lossy_on_openai():
    nodes = [
        TurnNode(role="user", content="x"),
        TurnNode(role="assistant", content="", tool_calls=[ToolCall(id="t1", name="rm")]),
        TurnNode(role="tool", content="权限不足", tool_call_id="t1", is_error=True),
    ]
    _, messages = to_anthropic(nodes)
    assert messages[-1]["content"][0]["is_error"] is True

    # OpenAI 协议本身没有 is_error 字段，只能编码进正文 —— 显式承认的有损点。
    assert to_openai(nodes)[-1]["content"] == "ERROR: 权限不足"


def test_openai_arguments_are_json_encoded_and_parsed_back():
    call = ToolCall(id="c1", name="read", arguments={"path": "a.py", "n": 3})
    nodes = [TurnNode(role="user", content="x"), TurnNode(role="assistant", content="", tool_calls=[call])]
    wire = to_openai(nodes)[-1]["tool_calls"][0]["function"]

    assert wire["name"] == "read"
    assert wire["arguments"] == '{"path": "a.py", "n": 3}'

    resp = {"choices": [{"finish_reason": "tool_calls", "message": {
        "content": None,
        "tool_calls": [{"id": "c1", "type": "function",
                        "function": {"name": "read", "arguments": wire["arguments"]}}],
    }}]}
    assert parse_openai(resp).tool_calls == [call]


def test_both_parsers_converge_on_tool_calls():
    openai_resp = {"choices": [{"finish_reason": "tool_calls", "message": {
        "content": "我读一下。", "reasoning_content": "先读文件",
        "tool_calls": [{"id": "c1", "type": "function",
                        "function": {"name": "read", "arguments": '{"path":"a.py"}'}}],
    }}]}
    anthropic_resp = {"stop_reason": "tool_use", "content": [
        {"type": "thinking", "thinking": "先读文件"},
        {"type": "text", "text": "我读一下。"},
        {"type": "tool_use", "id": "c1", "name": "read", "input": {"path": "a.py"}},
    ]}

    a, b = parse_openai(openai_resp), parse_anthropic(anthropic_resp)
    assert a.tool_calls == b.tool_calls == [ToolCall(id="c1", name="read", arguments={"path": "a.py"})]
    assert (a.text, a.thinking) == (b.text, b.thinking) == ("我读一下。", "先读文件")


def test_system_messages_are_hoisted_not_left_in_messages():
    nodes = [
        TurnNode(role="system", content="你是 Harnessium 内核"),
        TurnNode(role="system", content="只读操作"),
        TurnNode(role="user", content="开始"),
    ]
    system, messages = to_anthropic(nodes)
    assert system == "你是 Harnessium 内核\n\n只读操作"
    assert [m["role"] for m in messages] == ["user"]
    assert to_openai(nodes)[:2] == [
        {"role": "system", "content": "你是 Harnessium 内核"},
        {"role": "system", "content": "只读操作"},
    ]


def test_empty_assistant_turn_keeps_alternation_valid():
    nodes = [
        TurnNode(role="user", content="继续"),
        TurnNode(role="assistant", content=""),
        TurnNode(role="user", kind="hook_feedback", content="还没交预览图"),
    ]
    _, messages = to_anthropic(nodes)
    assert [m["role"] for m in messages] == ["user", "assistant", "user"]
    assert messages[1]["content"] == [{"type": "text", "text": ""}]
    assert messages[2]["content"][0]["text"] == "还没交预览图"


def test_model_reply_defaults_are_empty():
    reply = ModelReply()
    assert reply.text == "" and reply.thinking == "" and reply.tool_calls == []