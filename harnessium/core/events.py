"""事件流：内核唯一对外说话的方式。

seq 单会话严格递增，用于断线重连去重/补帧。
非流式阶段只有整段 text 事件；增量 delta 等接真实 SDK 流式时再拆。
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable

Sink = Callable[["Event"], Awaitable[None]]


@dataclass(frozen=True)
class Event:
    type: str
    payload: dict[str, Any] = field(default_factory=dict)
    seq: int = 0


class EventBus:
    def __init__(self, sink: Sink | None = None) -> None:
        self._sink = sink
        self._seq = 0
        self.record: list[Event] = []      # 无 sink 时也能本地审计/测试断言

    @property
    def seq(self) -> int:
        return self._seq

    async def emit(self, type: str, **payload: Any) -> Event:
        self._seq += 1
        event = Event(type=type, payload=payload, seq=self._seq)
        self.record.append(event)
        if self._sink is not None:
            await self._sink(event)
        return event