"""共享测试脚手架：假模型 + 免网络 Agent 工厂。"""

from __future__ import annotations

import itertools

import pytest

from harnessium.core import Agent, EventBus, SessionLog


class ScriptedModel:
    """按顺序吐预设响应，用完重复最后一条；记录每次收到的上下文。"""

    def __init__(self, replies: list) -> None:
        self.replies = list(replies)
        self.seen: list[list] = []

    async def __call__(self, history: list) -> object:
        self.seen.append(list(history))
        idx = min(len(self.seen) - 1, len(self.replies) - 1)
        return self.replies[idx]

    @property
    def last_history(self) -> list:
        return self.seen[-1]


@pytest.fixture
def scripted() -> object:
    return ScriptedModel


@pytest.fixture
def make_agent(tmp_path):
    counter = itertools.count()

    def _make(replies, *, tools=None, hooks=None, approval=None, max_steps=8, events=None):
        store = SessionLog(tmp_path / f"session-{next(counter)}.jsonl")
        model = ScriptedModel(replies)
        agent = Agent(
            store,
            model,
            tools=tools or {},
            hooks=hooks,
            events=events or EventBus(),
            approval=approval,
            max_steps=max_steps,
        )
        return agent, store, model

    return _make