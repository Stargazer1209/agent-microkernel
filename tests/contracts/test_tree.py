"""契约：会话树、JSONL 持久化、节点自校验。"""

from __future__ import annotations

import pytest

from harnessium.core import SessionLog, ToolCall, TurnNode, new_ulid


def test_branching_keeps_contexts_isolated(tmp_path):
    log = SessionLog(tmp_path / "s.jsonl")
    a = log.append(TurnNode(role="user", content="父节点"))
    b = log.append(TurnNode(role="assistant", content="回答", parent_id=a.id))
    c = log.append(TurnNode(role="user", content="分支一", parent_id=b.id))
    d = log.append(TurnNode(role="user", content="分支二", parent_id=b.id))

    assert [n.content for n in log.path_to(c.id)] == ["父节点", "回答", "分支一"]
    assert [n.content for n in log.path_to(d.id)] == ["父节点", "回答", "分支二"]

    reloaded = SessionLog(tmp_path / "s.jsonl")
    assert len(reloaded) == 4
    assert [n.content for n in reloaded.path_to(d.id)] == ["父节点", "回答", "分支二"]


def test_move_head_reparents_next_node(tmp_path):
    log = SessionLog(tmp_path / "s.jsonl")
    a = log.append(TurnNode(role="user", content="一"))
    b = log.append(TurnNode(role="assistant", content="二", parent_id=a.id))
    log.move_head(a.id)
    assert log.head == a.id

    c = log.append(TurnNode(role="user", content="三", parent_id=log.head))
    assert c.parent_id == a.id, "checkout 后新节点必须挂在被选中的历史上"
    assert [n.content for n in log.path_to(c.id)] == ["一", "三"]
    assert b.id not in {n.id for n in log.path_to(c.id)}


def test_second_root_is_rejected(tmp_path):
    log = SessionLog(tmp_path / "s.jsonl")
    log.append(TurnNode(role="user", content="根"))
    with pytest.raises(ValueError, match="只能有一个根节点"):
        log.append(TurnNode(role="user", content="第二个根"))


def test_orphan_is_rejected_at_write_time(tmp_path):
    log = SessionLog(tmp_path / "s.jsonl")
    with pytest.raises(ValueError, match="孤儿"):
        log.append(TurnNode(role="user", content="凭空出现", parent_id="NOT_EXIST"))


def test_duplicate_id_is_rejected(tmp_path):
    log = SessionLog(tmp_path / "s.jsonl")
    node = log.append(TurnNode(role="user", content="一"))
    with pytest.raises(ValueError, match="ID 冲突"):
        log.append(TurnNode(role="user", content="二", id=node.id, parent_id=node.id))


def test_corrupt_line_reports_line_number(tmp_path):
    path = tmp_path / "bad.jsonl"
    path.write_text('{"role": "user", "id": "A", "content": "ok"}\n{"role": "nope", "id": "B"}\n',
                    encoding="utf-8")
    with pytest.raises(ValueError, match=r"bad\.jsonl:2"):
        SessionLog(path)


def test_ulid_is_unique_and_prefix_ordered():
    ids = [new_ulid() for _ in range(200)]
    assert len(set(ids)) == len(ids)
    assert all(len(i) == 26 for i in ids)
    prefixes = [i[:10] for i in ids]
    assert prefixes == sorted(prefixes)


@pytest.mark.parametrize("kwargs, message", [
    ({"role": "tool", "content": "x"}, "tool_call_id"),
    ({"role": "user", "content": "x", "tool_call_id": "t1"}, "不应带 tool_call_id"),
    ({"role": "tool", "content": "x", "tool_call_id": "t1",
      "tool_calls": [ToolCall(id="t2", name="f")]}, "不能再发起"),
    ({"role": "assistant", "kind": "hook_feedback", "content": "x"}, "系统反馈"),
    ({"role": "system", "kind": "bogus", "content": "x"}, "非法 kind"),
    ({"role": "wizard", "content": "x"}, "非法 role"),
])
def test_node_validates_pairing_rules(kwargs, message):
    with pytest.raises(ValueError, match=message):
        TurnNode(**kwargs)


def test_round_trip_preserves_every_field():
    node = TurnNode(
        role="assistant", parent_id="P", kind="message", content="我来读一下",
        tool_calls=[ToolCall(id="t1", name="read", arguments={"path": "a.py"})],
    )
    assert TurnNode.from_dict(node.to_dict()) == node

    tool = TurnNode(role="tool", parent_id="A", tool_call_id="t1", content="炸了", is_error=True)
    assert TurnNode.from_dict(tool.to_dict()) == tool