"""One trusted local stdio server, one application-authorized feed per session."""
import json
import os
from pathlib import Path
import select
import subprocess
import sys
import time

from . import db


VERSION = "2025-11-25"
TIMEOUT = 20
MAX_BYTES = 1024 * 1024


def _exchange(child, url):
    deadline = time.monotonic() + TIMEOUT
    remaining = MAX_BYTES
    os.set_blocking(child.stdin.fileno(), False)

    def send(**message):
        line = json.dumps({"jsonrpc": "2.0", **message}, ensure_ascii=False).encode() + b"\n"
        if child.stdin.write(line) != len(line):
            raise ValueError

    def request(number, method, **params):
        nonlocal remaining
        send(id=number, method=method, params=params)
        # A readable pipe need not contain a complete response. Never wait on readline().
        line = bytearray()
        while not line.endswith(b"\n"):
            wait = deadline - time.monotonic()
            if wait <= 0 or not select.select([child.stdout], [], [], wait)[0]:
                raise TimeoutError
            chunk = child.stdout.read(65536)
            remaining -= len(chunk)
            if not chunk or remaining < 0:
                raise ValueError
            line.extend(chunk)
        reply = json.loads(line.decode())
        if (not isinstance(reply, dict) or reply.get("jsonrpc") != "2.0"
                or type(reply.get("id")) is not int or reply["id"] != number
                or "error" in reply or "method" in reply or not isinstance(reply.get("result"), dict)):
            raise ValueError
        return reply["result"]

    hello = request(1, "initialize", protocolVersion=VERSION, capabilities={},
                    clientInfo={"name": "echoes", "version": "1"})
    if hello["protocolVersion"] != VERSION or not isinstance(hello["capabilities"]["tools"], dict):
        raise ValueError
    send(method="notifications/initialized")
    listing = request(2, "tools/list")
    tools = listing["tools"]
    if (not isinstance(tools, list) or len(tools) != 1 or tools[0]["name"] != "read_feed"
            or "nextCursor" in listing):
        raise ValueError
    result = request(3, "tools/call", name="read_feed", arguments={"url": url})
    if result.get("isError", False) is not False:
        raise ValueError
    items = result["structuredContent"]["items"]
    if not isinstance(items, list) or not all(isinstance(item, dict) for item in items):
        raise ValueError
    return items


def _close(child):
    child.stdin.close()
    try:
        child.wait(timeout=0.2)
    except subprocess.TimeoutExpired:
        child.terminate()
        try:
            child.wait(timeout=0.2)
        except subprocess.TimeoutExpired:
            child.kill()


def read_feed(url: str, *, command: tuple[str, ...] | None = None) -> list[dict]:
    """The application supplies both the grant and an optional trusted executable."""
    if command is None:
        command = (sys.executable, "-I", "-B", str(Path(__file__).resolve().with_name("feed_server.py")))
    try:
        if not command or not isinstance(command, tuple) or not isinstance(url, str) or not url:
            raise ValueError
        with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0,
                              stderr=subprocess.DEVNULL, env={"PATH": os.defpath}) as child:
            try:
                return _exchange(child, url)
            finally:
                _close(child)
    except (OSError, ValueError, TypeError, KeyError, RecursionError):
        raise db.Problem("订阅源暂时不可用。", 502) from None
