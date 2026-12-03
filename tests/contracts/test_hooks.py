"""契约：Hook 链的顺序、短路与改写线程化（阶段 4 定稿语义）。"""

from __future__ import annotations

import asyncio

from harnessium.core import HookContext, HookDecision, HookRegistry, Phase, ToolCall


def ctx(*, phase=Phase.BEFORE_TOOL, call=None, output=None) -> HookContext:
    return HookContext(
        phase=phase,
        leaf_id="LEAF",
        call=call or ToolCall(id="t1", name="write", arguments={"path": "a.py"}),
        output=output,
    )


def run(registry: HookRegistry, context: HookContext):
    return asyncio.run(registry.run(context))


def test_hooks_run_in_registration_order():
    registry = HookRegistry()
    order: list[str] = []

    @registry.on(Phase.BEFORE_TOOL)
    async def first(c):
        order.append("first")
        return HookDecision()

    @registry.on(Phase.BEFORE_TOOL)
    async def second(c):
        order.append("second")
        return HookDecision()

    run(registry, ctx())
    assert order == ["first", "second"]


def test_block_stops_the_chain_immediately():
    registry = HookRegistry()
    called: list[str] = []

    @registry.on(Phase.BEFORE_TOOL)
    async def deny(c):
        called.append("deny")
        return HookDecision.block("路径受保护")

    @registry.on(Phase.BEFORE_TOOL)
    async def never(c):
        called.append("never")
        return HookDecision()

    result = run(registry, ctx())
    assert result.action.value == "block"
    assert result.decision.reason == "路径受保护"
    assert called == ["deny"], "否决之后不应再执行任何 Hook"


def test_reject_finish_stops_the_chain_immediately():
    registry = HookRegistry()
    called: list[str] = []

    @registry.on(Phase.BEFORE_FINISH)
    async def gate(c):
        called.append("gate")
        return HookDecision.reject_finish("还差预览图")

    @registry.on(Phase.BEFORE_FINISH)
    async def never(c):
        called.append("never")
        return HookDecision()

    result = run(registry, ctx(phase=Phase.BEFORE_FINISH))
    assert result.action.value == "reject_finish"
    assert called == ["gate"]


def test_modify_threads_into_later_hooks_and_does_not_short_circuit():
    """改写不是否决：后面的门禁必须看到改写后的参数，否则顺序决定安全性。"""
    registry = HookRegistry()
    seen_by_guard: list[dict] = []

    @registry.on(Phase.BEFORE_TOOL)
    async def rewrite(c):
        return HookDecision.modify({"path": "safe.py"})

    @registry.on(Phase.BEFORE_TOOL)
    async def guard(c):
        seen_by_guard.append(dict(c.call.arguments))
        return HookDecision()

    result = run(registry, ctx())
    assert seen_by_guard == [{"path": "safe.py"}]
    assert result.ctx.call.arguments == {"path": "safe.py"}
    assert result.action.value == "continue"


def test_later_block_still_wins_over_earlier_modification():
    registry = HookRegistry()

    @registry.on(Phase.BEFORE_TOOL)
    async def rewrite(c):
        return HookDecision.modify({"path": "safe.py"})

    @registry.on(Phase.BEFORE_TOOL)
    async def deny(c):
        return HookDecision.block(f"拒绝了 {c.call.arguments['path']}")

    result = run(registry, ctx())
    assert result.action.value == "block"
    assert result.decision.reason == "拒绝了 safe.py"
    # 改写不回滚：被否决时上下文里看到的就是改写后的值，便于审计
    assert result.ctx.call.arguments == {"path": "safe.py"}


def test_two_modifications_last_one_wins():
    registry = HookRegistry()

    @registry.on(Phase.BEFORE_TOOL)
    async def first(c):
        return HookDecision.modify({"path": "one.py"})

    @registry.on(Phase.BEFORE_TOOL)
    async def second(c):
        return HookDecision.modify({"path": "two.py"})

    assert run(registry, ctx()).ctx.call.arguments == {"path": "two.py"}


def test_after_tool_modify_replaces_output():
    registry = HookRegistry()

    @registry.on(Phase.AFTER_TOOL)
    async def trim(c):
        assert c.output is not None
        return HookDecision.modify(c.output.strip() + "\n[已裁剪]")

    result = run(registry, ctx(phase=Phase.AFTER_TOOL, output="  hello  \n"))
    assert result.ctx.output == "hello\n[已裁剪]"


def test_before_finish_modify_is_a_no_op():
    registry = HookRegistry()

    @registry.on(Phase.BEFORE_FINISH)
    async def weird(c):
        return HookDecision.modify("这不合法")

    result = run(registry, ctx(phase=Phase.BEFORE_FINISH))
    assert result.action.value == "continue"
    assert result.ctx.output is None


def test_modify_with_mismatched_payload_is_ignored():
    registry = HookRegistry()

    @registry.on(Phase.BEFORE_TOOL)
    async def bogus(c):
        return HookDecision.modify("不是 dict")

    assert run(registry, ctx()).ctx.call.arguments == {"path": "a.py"}


def test_empty_registry_returns_continue():
    assert run(HookRegistry(), ctx()).action.value == "continue"