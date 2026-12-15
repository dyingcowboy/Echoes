"""One research ticket per edition. Workers report leads, only the editor publishes."""
from copy import deepcopy
from functools import partial
import json
import re

from . import db
from .superagent import Router, Superseded


class Research:
    def __init__(self, issue, run, provider, transaction, active, expired):
        def check(conn, writing):
            if not active(conn, issue, run, lock=writing):
                raise Superseded()

        self.router = Router("magazine", transaction, check)
        self.issue = issue
        self._provider = provider
        self._expired = expired

    def _call(self, action, work):
        if self._expired():
            raise Superseded()
        return self.router.call(action, work)

    def generate(self, *args, **kwargs):
        return self._call("generate", lambda: self._provider.generate(*args, **kwargs))

    def fetch(self, url):
        return self._call("fetch", lambda: self._provider.fetch(url))

    def search(self, query):
        return self._call("search", lambda: self._provider.search(query))

    def publication(self, read, url):
        return self._call("publication", lambda: read(url))

    def invite(self, plan, question, propose):
        """An independent researcher sees only the question, never the editor's hypothesis."""
        if "independent" in plan:
            return
        suggestion = propose(question, self)
        tasks = assignments([suggestion], [s["query"] for s in plan["steps"]])
        plan["independent"] = search_key(tasks[0]) if tasks else None
        plan["steps"].extend(tasks)
        self.router.accept(lambda c: c.execute("UPDATE jobs SET research_plan=%s::jsonb WHERE id=%s",
                                               (json.dumps(plan), self.issue)))

    def investigate(self, plan, start, search_candidates):
        """Dispatch outstanding text searches. A committed empty list is a real receipt."""
        reports = plan.setdefault("reports", {})
        pending = {}
        for step in plan["steps"][start:]:
            if step.get("medium") != "text":
                continue
            key = search_key(step)
            if key not in reports:
                pending[key] = partial(self._discover, search_candidates, dict(step, full_text=True))

        def receive(conn, key, leads):
            reports[key] = leads
            conn.execute("UPDATE jobs SET research_plan=%s::jsonb WHERE id=%s",
                         (json.dumps(plan), self.issue))

        self.router.dispatch("search", pending, receive)

    def _discover(self, search_candidates, step):
        if self._expired():
            raise Superseded()
        return search_candidates(step, self._provider, set())

    def review(self, plan, end, question, prior, proposals, assess, publish):
        """Accept a reviewed batch, defer outstanding work, or commission a new search."""
        tried = [s["query"] for s in plan["steps"][:end]]
        outstanding = end < len(plan["steps"])
        chosen, more = [], []
        if proposals or not outstanding:
            chosen, more = assess(question, prior, proposals, tried, self)
        requested = requested_count(question)
        if requested:
            chosen = chosen[:max(0, requested - len(prior))]
        complete = len(prior) + len(chosen) >= (requested or 2)
        if complete:
            end = len(plan["steps"])
        elif not outstanding:
            # A second fruitless round returns the gap to the reader.
            if chosen or not plan.get("stalled"):
                plan["steps"].extend(more)
            plan["stalled"] = not chosen
        elif chosen:
            plan["stalled"] = False
        gaps = [] if complete or end < len(plan["steps"]) else [s["goal"] for s in plan["steps"]]
        consume(plan, end)
        with self.router.checked(writing=True) as conn:
            for source in chosen:
                publish(conn, self.issue, source)
            conn.execute("""UPDATE jobs SET search_step=%s,candidates=NULL,research_plan=%s::jsonb,
                         gaps=%s,search_query=%s WHERE id=%s""",
                         (end, json.dumps(plan), gaps, tried[-1], self.issue))
        return end


def search_key(step):
    return db.stable_id("search", step["query"], step["sites"], step["primary"],
                        step.get("work", ""), step["medium"])


def take_report(plan, step, prior):
    # Publication checks mutate candidates. Keep the checkpoint free of article bodies.
    reports = plan.get("reports", {})
    leads = reports.get(search_key(step)) if reports else None
    if leads is None:
        return None
    return [deepcopy(item) for item in leads if item["url"] not in prior]


def consume(plan, index):
    reports = plan.get("reports")
    if reports is None:
        return
    wanted = {search_key(s) for s in plan["steps"][index:] if s.get("medium") == "text"}
    plan["reports"] = {k: v for k, v in reports.items() if k in wanted}


def requested_count(question):
    counts = re.finditer(r"([一两二三四五六七八九十百\d]+)\s*篇", question)
    match = next((m for m in counts if not question[:m.start()].rstrip().endswith(("第", "每", "另"))), None)
    if not match:
        return None
    n = match[1].replace("两", "二")
    if n.isdecimal():
        return int(n) or None
    digits = "一二三四五六七八九"
    if not re.fullmatch(r"[一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九]", n):
        return None
    if "十" in n:
        high, low = n.split("十")
        return 10 * (digits.index(high) + 1 if high else 1) + (digits.index(low) + 1 if low else 0)
    return digits.index(n) + 1


def evaluate(decision, refs, prior, tried, author_keys):
    """Only the editor can request another search. Neither URLs nor quotes come from the model."""
    picks, followups = decision.get("picks"), decision.get("followups", [])
    if not isinstance(picks, list) or not isinstance(followups, list):
        raise db.Problem("主编审稿结果不完整，请重试。", 502)
    chosen = []
    authors = set().union(*(author_keys(s) for s in prior))
    urls = {s["url"] for s in prior}
    for item in picks:
        ref = item.get("ref") if isinstance(item, dict) else None
        if type(ref) is not int or ref not in refs:
            continue
        source, quote = refs[ref]
        names = author_keys(source)
        reason = item.get("reason")
        if not isinstance(reason, str) or not reason.strip() or not names or names & authors or source["url"] in urls:
            continue
        authors.update(names)
        urls.add(source["url"])
        chosen.append(dict(source, title=source["names"][0], quote=quote, reason=reason.strip(), kind="文章"))
    return chosen, assignments(followups, tried)


def assignments(followups, tried):
    more = []
    seen = {" ".join(q.casefold().split()) for q in tried}
    for item in followups:
        if not isinstance(item, dict):
            continue
        query, goal = item.get("query"), item.get("goal")
        if not isinstance(query, str) or not isinstance(goal, str) or not goal.strip():
            continue
        query = " ".join(query.split())
        if not query or len(query) > 128 or re.search(r"https?:|www\.|site:|@", query, re.I) or query.casefold() in seen:
            continue
        seen.add(query.casefold())
        more.append(dict(query=query, goal=goal.strip()[:200], sites=[], medium="text", primary=False, work=""))
    return more
