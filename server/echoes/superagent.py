"""Room-bound routing, scoped worker calls and serialized acceptance of reports."""
from concurrent.futures import ThreadPoolExecutor, as_completed
from contextlib import contextmanager
from contextvars import copy_context
from dataclasses import dataclass
from typing import Callable, ContextManager, Mapping, TypeVar

from . import db

T = TypeVar("T")


class Superseded(Exception):
    """The owner changed or the execution window ended. Never fail the successor."""


@dataclass(frozen=True)
class Mandate:
    reads: tuple[str, ...] = ()
    actions: tuple[str, ...] = ()
    model_steps: int | None = None


MANDATES = {
    "preread": Mandate(("find_saved_items", "read_passage"), ("model",), 4),
    "dialogue": Mandate(("recall_conversation", "recall_reading"), ("model",), 1),
    "magazine": Mandate(actions=("generate", "search", "fetch", "publication")),
    "bulletin": Mandate(actions=("read_feed",)),
}


class Router:
    """One trusted entry point per ticket. The owning store supplies its live grant."""

    def __init__(self, purpose: str, transaction: Callable[[], ContextManager], check: Callable):
        if purpose not in MANDATES:
            raise db.Problem("未知任务。", 403)
        self.mandate = MANDATES[purpose]
        self._transaction = transaction
        self._check = check
        self._room = db.room.get()
        if db.invited() and self._room is None:
            raise db.Problem("书房会话已失效。", 401)

    @contextmanager
    def checked(self, *, writing=False):
        if db.room.get() != self._room:
            raise db.Problem("书房会话已失效。", 401)
        with self._transaction() as conn:
            self._check(conn, writing)
            yield conn

    def call(self, action: str, work: Callable[[], T]) -> T:
        if action not in self.mandate.actions:
            raise db.Problem("这项任务没有此工具。", 403)
        with self.checked():
            pass
        return work()

    def accept(self, save: Callable[[object], T]) -> T:
        with self.checked(writing=True) as conn:
            return save(conn)

    def dispatch(self, action: str, pending: Mapping[str, Callable[[], T]],
                 receive: Callable[[object, str, T], None]) -> None:
        """Commit each independent result as it arrives, even if a sibling fails."""
        if not pending:
            return
        if len(pending) == 1:
            key, work = next(iter(pending.items()))
            value = self.call(action, work)
            self.accept(lambda conn: receive(conn, key, value))
            return
        failure = None
        with ThreadPoolExecutor(max_workers=min(len(pending), 4)) as pool:
            # Each worker needs its own context including room and current_issue.
            tasks = {pool.submit(copy_context().run, self.call, action, work): key
                     for key, work in pending.items()}
            for done in as_completed(tasks):
                try:
                    value = done.result()
                except Superseded:
                    raise
                except Exception as error:
                    if failure is None:
                        failure = error
                    continue
                self.accept(lambda conn: receive(conn, tasks[done], value))
        if failure is not None:
            raise failure
