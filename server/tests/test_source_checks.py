"""Replay a daily candidate check across real commits. No external worker is started."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import os
from threading import Barrier
import unittest
from uuid import uuid4

from echoes import db, source_checks


@unittest.skipUnless(os.getenv("DATABASE_URL"), "requires disposable PostgreSQL")
class SourceRecovery(unittest.TestCase):
    def setUp(self):
        self.schema = "check_" + uuid4().hex
        with db.shared() as c:
            c.execute("CREATE SCHEMA " + self.schema)
        self.addCleanup(self.drop_schema)
        with self.transaction() as c:
            db.migrate(c)
            source_checks.migrate(c)
        self.now = datetime(2026, 12, 14, 0, 0, tzinfo=timezone.utc)
        self.day = self.now.date()
        self.source = "film-podcast-17"
        self.versions = {(0, self.day, self.source): "v1"}
        self.sent = []
        self.queue = self.worker()

    def drop_schema(self):
        with db.shared() as c:
            c.execute("DROP SCHEMA " + self.schema + " CASCADE")

    @contextmanager
    def transaction(self):
        # Every step uses a distinct connection. A later worker cannot see uncommitted state.
        with db.shared() as c:
            c.execute("SET LOCAL search_path TO " + self.schema)
            yield c

    def worker(self, room=0):
        return source_checks.SourceChecks(room=room, transaction=self.transaction,
            version=lambda c, slot, day, source: self.versions.get((slot, day, source)),
            clock=lambda: self.now)

    def ledger(self):
        with self.transaction() as c:
            return db.one(c, "SELECT committed FROM budget")["committed"], db.rows(
                c, "SELECT status,accounted FROM requests ORDER BY created_at")

    def test_restart_before_dispatch_has_one_task_and_one_reservation(self):
        task = self.queue.offer(self.day, self.source, "v1")
        other = self.worker()
        self.assertEqual(other.offer(self.day, self.source, "v1"), task)
        first = other.claim()
        self.assertEqual(first.task, task)
        self.assertIsNone(self.queue.claim())
        self.now += timedelta(minutes=5)
        current = self.worker().claim()
        self.assertEqual(current.task, task)
        self.assertNotEqual(current.run, first.run)
        self.assertEqual(self.ledger(), (5000, [{"status": "reserved", "accounted": 5000}]))
        self.assertFalse(other.advance(first, self.fail))

    def test_disconnect_requires_reconciliation_and_late_receipt_can_resume(self):
        task = self.queue.offer(self.day, self.source, "v1")

        def disconnect(action):
            self.sent.append(action)
            raise TimeoutError

        with self.assertRaises(TimeoutError):
            self.queue.advance(self.queue.claim(), disconnect)
        self.now += timedelta(hours=1)
        other = self.worker()
        self.assertIsNone(other.claim())
        self.assertEqual(other.status(task), "uncertain")
        self.assertEqual(self.ledger(), (5000, [{"status": "reserved", "accounted": 5000}]))
        action, = self.sent
        with self.assertRaises(db.Problem):
            other.receive(action.key, 6000, "unexpected")
        self.assertTrue(other.receive(action.key, 2000, "found"))
        self.assertTrue(other.advance(other.claim(), self.fail))
        self.assertEqual(self.queue.result(task), "found")
        self.assertEqual(self.ledger()[0], 2000)

    def test_recheck_scope_before_claim_send_receive_completion_and_reuse(self):
        for i, stage in enumerate(("claim", "send", "receive", "complete", "reuse"), 1):
            with self.subTest(stage=stage):
                slot = (0, self.day, self.source)
                self.versions[slot] = version = f"v{i}"
                task = self.queue.offer(self.day, self.source, version)
                if stage == "claim":
                    self.versions.clear()
                    self.assertIsNone(self.queue.claim())
                    self.assertEqual(self.ledger(), (0, []))
                    continue
                first = self.queue.claim()
                if stage == "send":
                    self.versions.clear()
                    self.assertFalse(self.queue.advance(first, self.fail))
                    self.assertEqual(self.ledger()[0], 0)
                    continue
                self.queue.advance(first, self.sent.append)
                if stage == "receive":
                    self.versions[slot] = "changed"
                self.queue.receive(self.sent[-1].key, 100, "episode-ref")
                if stage == "receive":
                    self.assertEqual(self.queue.status(task), "cancelled")
                else:
                    current = self.queue.claim()
                    if stage == "complete":
                        self.versions.clear()
                        self.assertFalse(self.queue.advance(current, self.fail))
                    else:
                        self.assertTrue(self.queue.advance(current, self.fail))
                        self.versions.clear()
                self.assertIsNone(self.queue.result(task))
        self.assertEqual(self.ledger()[0], 300)

    def test_withdrawal_after_handoff_commit_before_submit_never_leaves_room(self):
        task = self.queue.offer(self.day, self.source, "v1")
        claim = self.queue.claim()
        cancelled = False

        @contextmanager
        def cancel_on_commit():
            nonlocal cancelled
            with self.transaction() as c:
                yield c
            if not cancelled:
                cancelled = self.worker().cancel(task)

        worker = source_checks.SourceChecks(room=0, transaction=cancel_on_commit,
            version=self.queue.version, clock=lambda: self.now)
        self.assertFalse(worker.advance(claim, self.sent.append))
        self.assertEqual(self.sent, [])
        self.assertEqual(self.ledger()[0], 0)
        self.now += timedelta(hours=1)
        self.assertEqual(self.queue.unresolved(), [])

    def test_no_material_is_a_final_receipt_not_an_unknown_charge(self):
        task = self.queue.offer(self.day, self.source, "v1")
        self.queue.advance(self.queue.claim(), self.sent.append)
        action, = self.sent
        self.assertTrue(self.queue.receive(action.key, 0, None))
        self.assertEqual(self.queue.status(task), "unavailable")
        self.assertIsNone(self.queue.result(task))
        self.assertFalse(self.queue.receive(action.key, 1200, "later"))
        self.assertIsNone(self.worker().claim())
        self.assertEqual(self.ledger()[0], 0)

    def test_cancelled_charge_remains_reconcilable_until_receipt(self):
        task = self.queue.offer(self.day, self.source, "v1")
        self.queue.advance(self.queue.claim(), self.sent.append)
        action, = self.sent
        self.queue.cancel(task)
        self.now += timedelta(hours=1)
        self.assertEqual(self.queue.status(task), "cancelled")
        self.assertEqual(self.worker().unresolved(), [action.key])
        self.assertEqual(self.worker(1).unresolved(), [])
        self.assertTrue(self.worker().receive(action.key, 300, None))
        self.assertEqual(self.queue.unresolved(), [])
        self.assertEqual(self.ledger()[0], 300)

    def test_wait_for_receipt_then_resume_without_repeating_the_action(self):
        task = self.queue.offer(self.day, self.source, "v1")
        first = self.queue.claim()

        def submit(action):
            self.sent.append(action)
            # The transaction is committed and the worker has yielded before starting slow I/O.
            self.assertEqual(self.worker().status(task), "waiting")
            self.assertIsNone(self.worker().claim())

        self.assertTrue(self.queue.advance(first, submit))
        self.assertFalse(self.queue.advance(first, submit))
        action, = self.sent
        self.assertEqual((action.source, action.version), (self.source, "v1"))
        restarted = self.worker()
        self.assertTrue(restarted.receive(action.key, 1400, "transcript-17"))
        self.assertFalse(restarted.receive(action.key, 4000, "different"))
        current = restarted.claim()
        self.assertFalse(self.queue.advance(first, submit))
        self.assertIsNone(restarted.result(task))
        self.assertTrue(restarted.advance(current, submit))
        self.assertEqual(self.worker().result(task), "transcript-17")
        self.assertEqual(self.ledger(), (1400, [{"status": "accounted", "accounted": 1400}]))
        self.assertEqual(len(self.sent), 1)
        self.assertIsNone(self.worker().claim())

    def test_cancel_before_dispatch_releases_reservation_and_late_receipt_only_settles(self):
        task = self.queue.offer(self.day, self.source, "v1")
        first = self.queue.claim()
        self.assertTrue(self.worker().cancel(task))
        self.assertFalse(self.queue.advance(first, self.sent.append))
        self.assertEqual(self.sent, [])
        self.assertEqual(self.ledger(), (0, [{"status": "cancelled", "accounted": 0}]))
        self.assertEqual(self.queue.offer(self.day, self.source, "v1"), task)
        self.assertIsNone(self.queue.claim())
        self.versions[0, self.day, self.source] = "v2"
        other = self.queue.offer(self.day, self.source, "v2")
        self.queue.advance(self.queue.claim(), self.sent.append)
        self.assertTrue(self.worker().cancel(other))
        self.assertEqual(self.ledger()[0], 5000)
        action, = self.sent
        self.assertTrue(self.queue.receive(action.key, 1200, "withdrawn"))
        self.assertFalse(self.queue.receive(action.key, 1200, "withdrawn"))
        self.assertEqual(self.worker().status(other), "cancelled")
        self.assertIsNone(self.worker().result(other))
        self.assertEqual(self.ledger()[0], 1200)
        self.assertIsNone(self.queue.claim())

    def test_competing_workers_cannot_repeat_dispatch_or_settlement(self):
        def race(fn):
            barrier = Barrier(2, timeout=5)

            def start(worker):
                barrier.wait()
                return fn(worker)

            with ThreadPoolExecutor(max_workers=2) as pool:
                return list(pool.map(start, [self.worker(), self.worker()]))

        offers = race(lambda w: w.offer(self.day, self.source, "v1"))
        self.assertEqual(offers[0], offers[1])
        claims = race(lambda w: w.claim())
        self.assertEqual(claims.count(None), 1)
        claim = next(c for c in claims if c)
        results = race(lambda w: w.advance(claim, self.sent.append))
        self.assertCountEqual(results, [True, False])
        action, = self.sent
        receipts = race(lambda w: w.receive(action.key, 750, "episode-ref"))
        self.assertCountEqual(receipts, [True, False])
        self.assertEqual(self.ledger(), (750, [{"status": "accounted", "accounted": 750}]))
        current = self.queue.claim()
        self.now += timedelta(minutes=5)
        self.assertFalse(self.queue.advance(current, self.fail))
        self.assertTrue(self.queue.advance(self.worker().claim(), self.fail))
        self.assertEqual(self.queue.result(offers[0]), "episode-ref")

    def test_scope_is_mandatory_and_same_source_in_two_rooms_is_independent(self):
        with self.assertRaises(db.Problem):
            self.worker(None)
        self.versions[1, self.day, self.source] = "v1"
        other = self.worker(1)
        task = self.queue.offer(self.day, self.source, "v1")
        claim = self.queue.claim()
        self.assertIsNone(other.claim())
        self.assertFalse(other.advance(claim, self.fail))
        self.assertNotEqual(other.offer(self.day, self.source, "v1"), task)
        self.queue.advance(claim, self.sent.append)
        action, = self.sent
        self.assertFalse(other.receive(action.key, 0, "foreign"))
        for method in (other.result, other.status, other.cancel):
            with self.assertRaises(db.Problem) as exc:
                method(task)
            self.assertEqual(exc.exception.status, 404)
        self.assertTrue(self.queue.receive(action.key, 1100, "our-ref"))
        self.assertEqual(self.ledger()[0], 1100)

    def test_budget_exhaustion_rolls_back_claim_without_hiding_the_task(self):
        task = self.queue.offer(self.day, self.source, "v1")
        with self.transaction() as c:
            other_request = db.reserve(c, "flash", 19_999_999, 20_000_000)
        with self.assertRaisesRegex(db.Problem, "剩余额度不足"):
            self.queue.claim()
        self.assertEqual(self.queue.status(task), "queued")
        self.assertEqual(len(self.ledger()[1]), 1)
        with self.transaction() as c:
            db.settle(c, other_request, 100, "accounted")
        self.assertEqual(self.worker().claim().task, task)
        self.assertEqual(self.ledger()[0], 5100)

    def test_free_checks_never_reserve_or_settle_against_the_paid_ledger(self):
        checks = source_checks.SourceChecks(room=0, transaction=self.transaction,
            version=self.queue.version, clock=lambda: self.now, free=True)
        task = checks.offer(self.day, self.source, "v1")
        checks.advance(checks.claim(task), self.sent.append)
        with self.assertRaises(db.Problem):
            checks.receive(self.sent[0].key, 10, "charged")
        with self.assertRaises(db.Problem):
            self.queue.receive(self.sent[0].key, 10, "charged")
        checks.receive(self.sent[0].key, 0, "available")
        checks.advance(checks.claim(task), self.fail)
        self.assertEqual(checks.result(task), "available")
        self.assertEqual(self.ledger(), (0, []))
