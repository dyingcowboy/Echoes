"""The AI Preview has one reader and one shared, persistent spend limit."""
import json
import os
from time import monotonic
from urllib.request import Request

from echoes import db
from echoes.provider import Provider

# Millionths of a yuan. Use Flash peak prices, assuming all input misses the cache.
LIMIT = 250_000
TOKENS = 50_000
OUTPUT = 512
INPUT = 8192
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
        # Serialize the check and the reservation across all warm/cold function instances.
        db.one(c, "SELECT id FROM budget WHERE id=1 FOR UPDATE")
        usage = totals(c)
        if usage["recent"] >= PER_MINUTE or usage["daily"] >= PER_DAY:
            raise db.Problem("测试请求已达到频率上限，请稍后重试。", 429)
        if usage["tokens"] + tokens > TOKENS:
            raise db.Problem("测试 Token 额度不足，未调用模型。", 429)
        key = db.reserve(c, kind, amount, LIMIT)
        c.execute("UPDATE requests SET token_ceiling=%s WHERE id=%s", (tokens, key))
        return key


def settle(key, amount, status, usage=None):
    with meter() as c:
        if usage is not None:
            c.execute("UPDATE requests SET prompt_tokens=%s,completion_tokens=%s WHERE id=%s",
                      (*usage, key))
        db.settle(c, key, amount, status)


def decode_stream(response, stats):
    finish = None
    deadline = monotonic() + 50
    size = 0
    for line in response:
        size += len(line)
        if monotonic() > deadline or size > 1_000_000:
            break
        if not line.startswith(b"data:"):
            continue
        data = line[5:].strip()
        if data == b"[DONE]":
            if finish == "stop":
                return
            break
        event = json.loads(data)
        if event.get("error"):
            break
        if event.get("usage"):
            stats.update(event["usage"])
        for choice in event.get("choices", []):
            finish = choice.get("finish_reason") or finish
            text = choice.get("delta", {}).get("content")
            if isinstance(text, str) and text:
                yield text
    raise db.Problem("模型回复中断或超过长度限制，未保存本轮。", 502)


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

    def stream(self, instruction, user_text, kind="chat"):
        messages = [{"role": "system", "content": instruction}, {"role": "user", "content": user_text}]
        upper = len(json.dumps(messages, ensure_ascii=False).encode()) + 512
        if upper > INPUT:
            raise db.Problem("对谈上下文过长，请精简问题或新开一轮。", 413)
        payload = {"model": "deepseek-flash", "thinking": {"type": "disabled"}, "messages": messages,
                   "stream": True, "stream_options": {"include_usage": True}, "max_tokens": OUTPUT}
        if kind == "onboarding":
            payload["response_format"] = {"type": "json_object"}
        amount = upper * 2 + OUTPUT * 8
        key = self.begin(kind, amount, upper + OUTPUT)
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

    def generate(self, instruction, user_text, **kwargs):
        kind = "onboarding" if kwargs.get("json_output") else "translation"
        answer = "".join(self.stream(instruction, user_text, kind)).strip()
        if not answer:
            raise db.Problem("未获取有效译文。", 502)
        return answer
