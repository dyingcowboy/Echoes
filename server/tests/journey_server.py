"""Run either real app with disposable credentials and controlled external services."""
import json, os, secrets, socket, sys
from pathlib import Path
import bcrypt, uvicorn
tmp = Path(sys.argv[1])
root = Path(sys.argv[2]).resolve()
sys.path.insert(0,str(root))
password = secrets.token_hex(16)
(tmp/'reader').write_text(json.dumps(dict(username='owner',password=password)))
os.environ['ECHOES_TEST_READER']='owner '+bcrypt.hashpw(password.encode(),bcrypt.gensalt(5)).decode()
if os.getenv("VERCEL_ENV") == "preview":
    from app import app
else:
    from contextlib import nullcontext
    from echoes import api
    app = api.app
    os.environ["ECHOES_READER_AUTH"] = str(tmp / "reader.htpasswd")
    (tmp / "reader.htpasswd").write_text(os.environ.pop("ECHOES_TEST_READER"))
    app.state.provider = api.Provider({})
    api.Provider = lambda config: app.state.provider
    api.settings = lambda: {}
    api.bulletin.worker = nullcontext
from echoes import douban
def fake_marks(account):
    assert account == 'sample_reader'
    return [dict(title='未选的作品', status='看过', medium='movie'),
            dict(title='测试唱片', status='想听', medium='music')]
douban.public_marks=fake_marks
def fake_stream(instruction, text, kind, **kwargs):
    assert kind == "dialogue" and kwargs["json_output"]
    data = json.loads(text)
    candidate = None
    if data["本次问题"] == "后来我又回到了车站":
        candidate = dict(score=2, thought="车站的两次重逢", reader_quotes=["从手记接着聊","后来我又回到了车站"])
    yield '{"answer":"测试'
    yield '回答","connection":' + json.dumps(candidate) + '}'
if os.getenv("VERCEL_ENV") == "preview":
    app.state.provider.stream = fake_stream
else:
    app.state.provider.stream_json = lambda instruction, text, max_tokens: fake_stream(
        instruction, text, "dialogue", json_output=True)
import runpy
runpy.run_path("server/tests/invited_publications.py")
# Reserve the port before publishing it so another checkout cannot acquire it.
with socket.socket() as listener:
    listener.bind(("127.0.0.1", 0))
    (tmp / "port").write_text(str(listener.getsockname()[1]))
    uvicorn.Server(uvicorn.Config(app, access_log=False)).run(sockets=[listener])
