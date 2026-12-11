"""Independent Search/Fetch and model calls. Amounts are in millionths of a yuan."""
import json
import math
import os
import re
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener
from . import db


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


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
    chunks=re.split(r"\n\s*\n",text.replace("\r","").strip())
    return [chunk.strip() for chunk in chunks if chunk.strip() and not chunk.strip().startswith("![")]


def preview(text):
    blocks=paragraphs(text)
    if not blocks:
        return []
    for line in blocks:
        if line.startswith("#"):
            continue
        value=" ".join(line.split()[:25])
        return [value[:180]] if value else []
    return []


class Provider:
    def __init__(self, config, transaction=db.transaction):
        self.config=config
        self.transaction=transaction
        self.opener=build_opener(NoRedirect())

    def request(self,path,payload,estimate,kind,model_rates=None):
        token=self.config.get("DEEPSEEK_API_KEY")
        if not token:
            raise db.Problem("服务端未配置 DeepSeek 密钥。",503)
        base=self.config.get("DEEPSEEK_BASE_URL","https://api.deepseek.com").rstrip("/")
        if base not in ("https://api.deepseek.com","https://api.deepseek.com/v1"):
            raise db.Problem("DeepSeek 服务地址无效。",503)
        endpoint="https://api.deepseek.com/v1/"+path
        with self.transaction() as conn:
            key=db.reserve(conn,kind,estimate,20_000_000)
        status="uncertain"
        amount=estimate
        try:
            req=Request(endpoint,data=json.dumps(payload,ensure_ascii=False).encode(),headers={
                "Content-Type":"application/json","Authorization":"Bearer "+token},method="POST")
            with self.opener.open(req,timeout=65) as response:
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
            return result
        except HTTPError as e:
            if not model_rates and e.code in (400,401,403,404,422,429):
                amount,status=0,"rejected"
            raise db.Problem(f"外部服务返回 HTTP {e.code}。",502) from None
        except (URLError,TimeoutError,OSError,ValueError):
            raise db.Problem("外部服务暂未返回可用结果。",502) from None
        finally:
            with self.transaction() as conn:
                db.settle(conn,key,amount,status)

    def search(self,query):
        return self.request("tools/search",{"query":query,"count":5,"need_content":False},5000,"search").get("results",[])

    def fetch(self,url):
        return self.request("tools/fetch",{"url":db.public_url(url)},5000,"fetch")

    def generate(self,instruction,user_text,deep=False,max_tokens=1100):
        env_key="DEEPSEEK_MODEL_DEEP" if deep else "DEEPSEEK_MODEL"
        model=self.config.get(env_key)
        if not model:
            raise db.Problem("缺少配置项 "+env_key,503)
        rates={"deepseek-flash":(2,8),"deepseek-v4-pro":(9,27)}.get(model)
        if rates is None:
            raise db.Problem("该模型尚未配置成本上界。",503)
        messages=[{"role":"system","content":instruction},{"role":"user","content":user_text}]
        for output in (max_tokens,max_tokens*2):
            payload={"model":model,"reasoning_effort":"high" if deep else "low",
                     "messages":messages,"max_tokens":output}
            upper_input=len(json.dumps(messages,ensure_ascii=False).encode())+512
            result=self.request("chat/completions",payload,upper_input*rates[0]+output*rates[1],
                                "deep" if deep else "flash",rates)
            choices=result.get("choices") or []
            if choices:
                answer=(choices[0].get("message") or {}).get("content")
                if isinstance(answer,str) and answer.strip():
                    return answer.strip()
        raise db.Problem("模型连续两次没有返回可读内容。",502)
