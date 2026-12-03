"""Harnessium：Agent 领域的 Chromium——本地优先、主从解耦、去黑盒的通用智能体执行微内核。

三层单向依赖：core（不感知网络） ← daemon（Socket 与路由） ← clients（只渲染）。
"""

__version__ = "0.0.1"

__all__ = ["__version__"]