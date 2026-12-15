"""Independent Search/Fetch and model calls. Amounts are in millionths of a yuan."""
import json
import math
import os
import re
from contextvars import ContextVar
from pathlib import Path
from time import monotonic
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener
from . import db

current_issue = ContextVar("echoes_current_issue", default=None)
from .source import markdown_blocks, short_excerpt


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class SourceUnavailable(db.Problem):
    """Fetch could not return this particular publication's text."""


def settings():
    result={}
    config=Path.home()/".config"/"echoes"/"server.env"
    if config.exists():
        for line in config.read_text().splitlines():
            key, sep, value=line.strip().partition("=")
            if sep and key in {"DEEPSEEK_API_KEY","DEEPSEEK_BASE_URL","DEEPSEEK_MODEL","DEEPSEEK_MODEL_DEEP"}:
                result[key]=value.strip().strip(chr(34)+chr(39))
    for key in ("DEEPSEEK_API_KEY","DEEPSEEK_BASE_URL","DEEPSEEK_MODEL","DEEPSEEK_MODEL_DEEP"):
        if os.getenv(key):
            result[key]=os.environ[key]
    return result


def paragraphs(text):
    return markdown_blocks(text)


def preview(text):
    return short_excerpt(paragraphs(text))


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


class Provider:
    def __init__(self, config, transaction=db.transaction):
        self.config=config
        self.transaction=transaction
        self.opener=build_opener(NoRedirect())

    def request(self,path,payload,estimate,kind,model_rates=None):
        result, = self._responses(path,payload,estimate,kind,model_rates)
        return result

    def _responses(self,path,payload,estimate,kind,model_rates):
        token=self.config.get("DEEPSEEK_API_KEY")
        if not token:
            raise db.Problem("服务端未配置 DeepSeek 密钥。",503)
        base=self.config.get("DEEPSEEK_BASE_URL","https://api.deepseek.com").rstrip("/")
        if base not in ("https://api.deepseek.com","https://api.deepseek.com/v1"):
            raise db.Problem("DeepSeek 服务地址无效。",503)
        endpoint="https://api.deepseek.com/v1/"+path
        with self.transaction() as conn:
            key=db.reserve(conn,kind,estimate,20_000_000)
            if current_issue.get() is not None:
                conn.execute("UPDATE requests SET edition_id=%s WHERE id=%s",(current_issue.get(),key))
        status="uncertain"
        amount=estimate
        try:
            req=Request(endpoint,data=json.dumps(payload,ensure_ascii=False).encode(),headers={
                "Content-Type":"application/json","Authorization":"Bearer "+token},method="POST")
            with self.opener.open(req,timeout=65) as response:
                if payload.get("stream"):
                    usage = {}
                    yield from decode_stream(response, usage)
                    result = {"usage": usage}
                else:
                    raw=response.read(3_000_001)
                    if len(raw)>3_000_000:
                        raise db.Problem("来源返回的内容过大。",502)
                    result=json.loads(raw)
            if model_rates:
                usage=result.get("usage") or {}
                if all(isinstance(usage.get(k),int) and usage[k]>=0 for k in ("prompt_tokens","completion_tokens")):
                    amount=math.ceil(usage["prompt_tokens"]*model_rates[0]+usage["completion_tokens"]*model_rates[1])
                    status="usage_upper_bound"
            else:
                amount=5000 if result.get("results") or result.get("content") else 0
                status="accounted"
            if not payload.get("stream"):
                yield result
        except HTTPError as e:
            if not model_rates or e.code in (400,401,402,403,404,422,429):
                amount,status=0,"rejected"
            if kind == "fetch" and e.code in (403,404):
                raise SourceUnavailable("原刊暂未提供可获取的正文。",422) from None
            raise db.Problem(f"外部服务返回 HTTP {e.code}。",502) from None
        except (URLError,TimeoutError,OSError,ValueError):
            raise db.Problem("外部服务暂未返回可用结果。",502) from None
        finally:
            with self.transaction() as conn:
                db.settle(conn,key,amount,status)

    def search(self,query):
        return self.request("tools/search",{"query":query,"count":5,"need_content":True},5000,"search").get("results",[])

    def fetch(self,url):
        return self.request("tools/fetch",{"url":db.public_url(url)},5000,"fetch")

    def _model(self, deep):
        env_key="DEEPSEEK_MODEL_DEEP" if deep else "DEEPSEEK_MODEL"
        model=self.config.get(env_key)
        if not model:
            raise db.Problem("缺少配置项 "+env_key,503)
        rates={"deepseek-flash":(2,8),"deepseek-v4-flash":(2,8),
               "deepseek-v4-flash-vision-exp":(2,8),"deepseek-v4-pro":(9,27)}.get(model)
        if rates is None:
            raise db.Problem("该模型尚未配置成本上界。",503)
        return model, rates

    def stream_json(self, instruction, user_text, max_tokens):
        model, rates = self._model(False)
        messages = [{"role":"system","content":instruction},{"role":"user","content":user_text}]
        upper_input = len(json.dumps(messages, ensure_ascii=False).encode()) + 512
        payload = {"model":model, "thinking":{"type":"disabled"}, "messages":messages,
                   "response_format":{"type":"json_object"}, "max_tokens":max_tokens,
                   "stream":True, "stream_options":{"include_usage":True}}
        yield from self._responses("chat/completions", payload, upper_input*rates[0]+max_tokens*rates[1],
                                   "flash", rates)

    def generate(self,instruction,user_text,deep=False,max_tokens=1100,json_output=False,*,preread=False,purpose=None):
        model, rates = self._model(deep)
        messages=[{"role":"system","content":instruction},{"role":"user","content":user_text}]
        for output in ((max_tokens,) if preread else (max_tokens,max_tokens*2)):
            payload={"model":model,"thinking":{"type":"disabled"},
                     "messages":messages,"max_tokens":output}
            if json_output:
                payload["response_format"]={"type":"json_object"}
            upper_input=len(json.dumps(messages,ensure_ascii=False).encode())+512
            result=self.request("chat/completions",payload,upper_input*rates[0]+output*rates[1],
                                "deep" if deep else "flash",rates)
            choices=result.get("choices") or []
            if choices:
                answer=(choices[0].get("message") or {}).get("content")
                if isinstance(answer,str) and answer.strip() and choices[0].get("finish_reason")!="length":
                    return answer.strip()
        raise db.Problem("模型未返回完整的选段。" if preread else "模型连续两次没有返回可读内容。",502)
