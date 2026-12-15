"""Meter all invited rooms together, retaining the original single-reader Preview."""
import json
import os
from urllib.request import Request

from echoes import db
from echoes.provider import Provider, current_issue, decode_stream

# Millionths of a yuan. Use Flash peak prices, assuming all input misses the cache.
LIMIT = 250_000
INVITED_LIMIT = 20_000_000
GUEST_LIMIT = 2_000_000
GUEST_POOL_LIMIT = 10_000_000
TOKENS = 50_000
OUTPUT = 512
INPUT = 8192
PREREAD_INPUT = 48 * 1024
EDITOR_INPUT = 96 * 1024
PER_MINUTE = 6
PER_DAY = 40
BASE = "https://api.deepseek.com/v1/"


def totals(c):
    return db.one(c, """SELECT count(*) AS calls,
        count(*) FILTER (WHERE created_at::timestamptz > now()-interval '1 minute') AS recent,
        count(*) FILTER (WHERE created_at::timestamptz > now()-interval '24 hours') AS daily,
        COALESCE(sum(COALESCE(prompt_tokens+completion_tokens,token_ceiling)),0) AS tokens,
        COALESCE(sum(prompt_tokens),0) AS input_tokens, COALESCE(sum(completion_tokens),0) AS output_tokens,
        count(*) FILTER (WHERE status IN ('reserved','uncertain')) AS uncertain
        FROM requests""")


def meter():
    return db.shared() if db.invited() else db.transaction()


def reserve(kind, amount, tokens):
    with meter() as c:
        invited = db.invited()
        if not invited:
            db.one(c, "SELECT id FROM budget WHERE id=1 FOR UPDATE")
            usage = totals(c)
            if usage["recent"] >= PER_MINUTE or usage["daily"] >= PER_DAY:
                raise db.Problem("测试请求已达到频率上限，请稍后重试。", 429)
            if usage["tokens"] + tokens > TOKENS:
                raise db.Problem("测试 Token 额度不足，未调用模型。", 429)
        guest = db.room.get()
        if invited and guest is None:
            raise db.Problem("书房会话已失效。", 401)
        if isinstance(guest, db.Guest) and not guest.room_for(c, "charge"):
            raise db.Problem("游客体验已结束。", 401)
        # db.reserve checks the ceiling in one atomic UPDATE. The shared ledger
        # cannot reference a guest's private edition via public.requests.edition_id.
        key = db.reserve(c, kind, amount, INVITED_LIMIT if invited else LIMIT)
        if isinstance(guest, db.Guest):
            # The shared budget row is locked by db.reserve. Roll back all three limits together.
            used = db.one(c, """SELECT COALESCE(sum(r.accounted),0) AS pool,
                COALESCE(sum(r.accounted) FILTER (WHERE g.visit=%s),0) AS visit
                FROM echoes_access.guest_requests g JOIN public.requests r ON r.id=g.request_id""",
                (guest.digest,))
            if used["pool"] + amount > GUEST_POOL_LIMIT or used["visit"] + amount > GUEST_LIMIT:
                raise db.Problem("游客 AI 额度不足，仍可阅读已有内容。", 409)
            c.execute("INSERT INTO echoes_access.guest_requests(request_id,visit) VALUES(%s,%s)",
                      (key, guest.digest))
        c.execute("UPDATE requests SET token_ceiling=%s WHERE id=%s", (tokens, key))
        return key


def settle(key, amount, status, usage=None):
    with meter() as c:
        if usage is not None:
            c.execute("UPDATE requests SET prompt_tokens=%s,completion_tokens=%s WHERE id=%s",
                      (*usage, key))
        db.settle(c, key, amount, status)


class PreviewAI(Provider):
    def __init__(self):
        super().__init__({"DEEPSEEK_API_KEY": os.environ.get("DEEPSEEK_API_KEY")})

    def open_api(self, path, payload):
        req = Request(BASE + path, data=json.dumps(payload).encode(), headers={
            "Content-Type": "application/json",
            "Authorization": "Bearer " + self.config["DEEPSEEK_API_KEY"],
        })
        return self.opener.open(req, timeout=20)

    def begin(self, kind, amount, tokens=0):
        if not self.config["DEEPSEEK_API_KEY"]:
            raise db.Problem("测试环境未配置模型服务。", 503)
        return reserve(kind, amount, tokens)

    def request(self, path, payload, estimate, kind, model_rates=None):
        # Reuse Provider.search/fetch, with the same quota as conversations and translations.
        if kind not in ("search", "fetch") or path != "tools/" + kind or estimate != 5000:
            raise db.Problem("未开放此工具。", 403)
        if kind == "search" and db.invited() and current_issue.get() is not None:
            payload = {**payload, "need_content": False}
        key = self.begin(kind, estimate)
        try:
            with self.open_api(path, payload) as response:
                result = json.loads(response.read(3_000_001))
            if not isinstance(result, dict) or ("results" if kind == "search" else "content") not in result:
                raise ValueError()
        except Exception:
            settle(key, estimate, "uncertain")
            raise db.Problem("资料服务暂时不可用，请稍后重试。", 502) from None
        settle(key, estimate, "accounted")
        return result

    def stream(self, instruction, user_text, kind="chat", *, max_tokens=OUTPUT, json_output=False):
        messages = [{"role": "system", "content": instruction}, {"role": "user", "content": user_text}]
        upper = len(json.dumps(messages, ensure_ascii=False).encode()) + 512
        if kind == "editorial" and upper > EDITOR_INPUT:
            raise db.Problem("候选材料过长，无法完成本次编选。", 413)
        if kind == "preread" and upper > PREREAD_INPUT:
            raise db.Problem("候选原段过长，无法完成本次预读。", 413)
        if kind in ("dialogue", "captions") and upper > EDITOR_INPUT:
            raise db.Problem("上下文过长，请精简内容。", 413)
        if kind not in ("editorial", "preread", "dialogue", "captions") and upper > INPUT:
            raise db.Problem("对谈上下文过长，请精简问题或新开一轮。", 413)
        payload = {"model": "deepseek-flash", "thinking": {"type": "disabled"}, "messages": messages,
                   "stream": True, "stream_options": {"include_usage": True}, "max_tokens": max_tokens}
        if json_output or kind == "onboarding":
            payload["response_format"] = {"type": "json_object"}
        amount = upper * 2 + max_tokens * 8
        key = self.begin(kind, amount, upper + max_tokens)
        stats = {}
        status, usage = "uncertain", None
        try:
            with self.open_api("chat/completions", payload) as response:
                yield from decode_stream(response, stats)
            values = (stats.get("prompt_tokens"), stats.get("completion_tokens"))
            if all(type(n) is int and n >= 0 for n in values):
                usage = values
                amount = values[0] * 2 + values[1] * 8
                status = "usage_upper_bound"
        except db.Problem:
            raise
        except Exception:
            raise db.Problem("模型暂不可用，本轮未保存。", 502) from None
        finally:
            # Unknown usage (including disconnects) retains the full reservation.
            settle(key, amount, status, usage)

    def stream_json(self, instruction, user_text, max_tokens):
        if not db.invited():
            raise db.Problem("测试书房未启用此功能。", 403)
        return self.stream(instruction, user_text, "dialogue", max_tokens=max_tokens, json_output=True)

    def generate(self, instruction, user_text, deep=False, max_tokens=OUTPUT, json_output=False, *, preread=False, purpose=None):
        kind = "onboarding" if json_output else "translation"
        if preread:
            if not db.invited():
                raise db.Problem("测试书房未启用预读。", 403)
            kind = "preread"
        elif db.invited() and current_issue.get() is not None:
            kind = "editorial"
        elif db.invited() and purpose in ("dialogue", "captions"):
            kind = purpose
        elif not db.invited() or kind == "onboarding":
            max_tokens = OUTPUT
        answer = "".join(self.stream(instruction, user_text, kind, max_tokens=max_tokens,
                                     json_output=json_output)).strip()
        if not answer:
            raise db.Problem("未获取有效译文。" if kind == "translation" else "未收到完整的模型回复。", 502)
        return answer
