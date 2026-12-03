"""追加式 JSONL 会话存储。

一行一个 TurnNode，永不原地改写。所有校验（孤儿父指针、重复 ID、成环）
都在写入或加载时就拒绝，而不是等回溯上下文时才发现缺了一半。

并发假设：单写入者。多客户端同时写同一文件留待接 daemon 时用文件锁解决，
不在内核里假装安全。
"""

from __future__ import annotations

import json
from pathlib import Path

from .types import TurnNode


class SessionLog:
    """一行一个 TurnNode。不变量：一份日志只有一棵树、一个根。"""

    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)
        self._tree: dict[str, TurnNode] = {}
        self._head: str | None = None
        self._root_id: str | None = None
        if self.path.exists():
            self._load()

    # ------------------------------------------------------------ 只读视图

    @property
    def head(self) -> str | None:
        """当前活跃分支指针，等价于 Git 的 HEAD。"""
        return self._head

    @property
    def root_id(self) -> str | None:
        return self._root_id

    def __len__(self) -> int:
        return len(self._tree)

    def __contains__(self, node_id: object) -> bool:
        return node_id in self._tree

    def get(self, node_id: str) -> TurnNode:
        try:
            return self._tree[node_id]
        except KeyError:
            raise KeyError(f"节点不存在: {node_id}") from None

    def nodes(self) -> list[TurnNode]:
        """按写入顺序返回全部节点（调试用，不保证是某条分支）。"""
        return list(self._tree.values())

    # ------------------------------------------------------------ 写入

    def append(self, node: TurnNode) -> TurnNode:
        if node.id in self._tree:
            raise ValueError(f"节点 ID 冲突: {node.id}")
        if node.parent_id is None:
            # 漏写 parent_id 会静默多长出一棵树，回溯时才发现上下文丢了一半。
            if self._root_id is not None:
                raise ValueError(
                    f"会话日志只能有一个根节点（已有 {self._root_id}）；"
                    f"新建分支请显式指定 parent_id={self._head}"
                )
        elif node.parent_id not in self._tree:
            raise ValueError(f"拒绝写入孤儿节点 {node.id}: 父节点 {node.parent_id} 不存在")
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(node.to_dict(), ensure_ascii=False) + "\n")
        self._tree[node.id] = node
        self._head = node.id
        if node.parent_id is None:
            self._root_id = node.id
        return node

    def move_head(self, node_id: str) -> None:
        """把 HEAD 移到历史节点，后续 append 即以它为父分支出去。"""
        self.get(node_id)
        self._head = node_id

    # ------------------------------------------------------------ 回溯

    def path_to(self, leaf_id: str) -> list[TurnNode]:
        """叶子 → 根，反转成模型需要的时序。带环检测。"""
        chain: list[TurnNode] = []
        seen: set[str] = set()
        cur = self._tree.get(leaf_id)
        if cur is None:
            raise KeyError(f"节点不存在: {leaf_id}")
        while cur is not None:
            if cur.id in seen:
                raise ValueError(f"会话树出现环: {cur.id}")
            seen.add(cur.id)
            chain.append(cur)
            cur = self._tree.get(cur.parent_id) if cur.parent_id else None
        chain.reverse()
        return chain

    # ------------------------------------------------------------ 加载

    def _load(self) -> None:
        text = self.path.read_text("utf-8")
        for lineno, line in enumerate(text.splitlines(), 1):
            if not line.strip():
                continue
            try:
                raw = json.loads(line)
                node = TurnNode.from_dict(raw)
            except (ValueError, KeyError, TypeError) as exc:
                raise ValueError(f"{self.path}:{lineno} 节点损坏: {exc}") from exc
            if node.parent_id is not None and node.parent_id not in self._tree:
                raise ValueError(
                    f"{self.path}:{lineno} 孤儿节点 {node.id}: 父节点 {node.parent_id} 不存在"
                )
            if node.id in self._tree:
                raise ValueError(f"{self.path}:{lineno} 重复节点 ID: {node.id}")
            if node.parent_id is None and self._root_id is not None:
                raise ValueError(
                    f"{self.path}:{lineno} 出现第二个根节点 {node.id}，日志已被拆成两棵树"
                )
            self._tree[node.id] = node
            self._head = node.id
            if node.parent_id is None:
                self._root_id = node.id