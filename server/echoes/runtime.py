"""One application-owned, bounded run per local request. Never dispatch HTTP routes."""
from typing import Callable, Mapping, TypeVar

from . import db
from .superagent import Router

T = TypeVar("T")


class Run:
    """The application supplies handlers and the current-session/evidence check.

    Tools and final writes run in checked transactions. Model I/O never holds one.
    """
    def __init__(self, purpose: str, tools: Mapping[str, Callable], check: Callable):
        self._router = Router(purpose, db.transaction, lambda conn, writing: check(conn))
        policy = self._router.mandate
        if policy.model_steps is None or set(tools) != set(policy.reads):
            raise db.Problem("这项任务的工具范围不匹配。", 403)
        self._tools = dict(tools)
        self._remaining = policy.model_steps
        self._refs: set[int] = set()
        self._used: set[str] = set()
        self._closed = False
        self._fresh = False

    def _open(self):
        if self._closed:
            raise db.Problem("这次任务已经结束。", 409)

    def read(self, name: str, ref: int | None = None):
        self._open()
        if name not in self._tools:
            raise db.Problem("这项任务不能使用该工具。", 403)
        if name == "read_passage":
            if type(ref) is not int or ref not in self._refs:
                raise db.Problem("选段超出本次可读范围。", 403)
        elif ref is not None or name in self._used:
            raise db.Problem("无效的工具参数或重复读取。", 409)
        with self._router.checked() as conn:
            if name == "read_passage":
                data = self._tools[name](conn, ref)
                self._refs.remove(ref)
            else:
                data = self._tools[name](conn)
                self._used.add(name)
            if name == "find_saved_items":
                self._refs = {r["ref"] for r in data if r["access"] in ("full", "preview")}
            self._fresh = True
            return data

    def model(self, send: Callable[[], T]) -> T:
        self._open()
        if not self._remaining or not self._fresh:
            raise db.Problem("本次任务已达调用上限或没有新材料。", 409)
        def consume():
            self._remaining -= 1
            self._fresh = False
            return send()

        return self._router.call("model", consume)

    def finish(self, save: Callable[[object], T]) -> T:
        self._open()
        self._closed = True
        return self._router.accept(save)
