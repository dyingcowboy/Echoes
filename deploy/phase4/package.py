"""Validate the exact contents of the cloud build."""
import argparse
import ast
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[2]


def source_sha():
    if os.getenv("VERCEL") == "1":
        sha = os.environ["VERCEL_GIT_COMMIT_SHA"]
        if not re.fullmatch("[0-9a-f]{40}", sha):
            raise ValueError("Missing Git revision")
        return (sha + "\n").encode()
    return subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT)


def tracked_files(directory):
    # The Vercel builder can receive a Git snapshot without the .git directory.
    if os.getenv("VERCEL") == "1":
        return [p.relative_to(ROOT).as_posix() for p in (ROOT / directory).rglob("*") if p.is_file()]
    return subprocess.check_output(["git", "ls-files", "-z", directory], cwd=ROOT).decode().split("\0")


def modules():
    for name in tracked_files("server/echoes"):
        if name.endswith(".py") and name != "server/echoes/feed_server.py":
            if not re.fullmatch(r"server/echoes/(?:[a-zA-Z_]\w*/)*[a-zA-Z_]\w*\.py", name):
                raise ValueError(f"Unexpected Python module: {name!r}")
            yield name.removeprefix("server/"), name


COPIES = {
    **dict(modules()),
    "echoes/first-pairs.json": "server/echoes/first-pairs.json",
    "echoes/card-trail.json": "server/echoes/card-trail.json",
    "app.py": "app.py", "deploy/phase4/app.py": "deploy/phase4/app.py",
    "cloud.py": "deploy/phase3/cloud.py",
    "vercel.json": "vercel.json",
    "pyproject.toml": "server/pyproject.toml", "uv.lock": "server/uv.lock",
}
PRIVATE = re.compile(rb"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|postgres(?:ql)?://[^/\s:]+:[^/\s]+@"
                     rb"|(?:sk-|gh[pousr]_|github_pat_)[a-zA-Z0-9_]{20,}|/Users/[^/\s]+/")


def schema_digest(root=ROOT):
    files = sorted([*root.glob("deploy/phase*/migrate.py"), *root.glob("server/echoes/*.sql")])
    digest = hashlib.sha256()
    for path in files:
        digest.update(path.relative_to(root).as_posix().encode() + b"\0")
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    # The invitation migration also uses the personal edition's table definitions.
    for module in ("preread", "memory", "bulletin", "source_checks"):
        source = (root / "server/echoes" / (module + ".py")).read_text()
        ddl = next(n for n in ast.parse(source).body if isinstance(n, ast.FunctionDef) and n.name == "migrate")
        digest.update(ast.get_source_segment(source, ddl).encode())
    return digest.hexdigest()


def stage_backend(folder):
    if folder.is_symlink() or not folder.is_dir() or any(folder.iterdir()):
        raise ValueError("Expected an empty package directory")
    (folder / "echoes").mkdir()
    (folder / "echoes/source.sha").write_bytes(source_sha())
    for name, source in COPIES.items():
        if (ROOT / source).is_symlink():
            raise ValueError(f"Unexpected link: {source!r}")
        (folder / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / source, folder / name)


def validate(folder):
    if folder.is_symlink() or not folder.is_dir():
        raise ValueError("Expected a real package directory")
    copies = dict(COPIES)
    # Vite also copies web/public verbatim. Reject local files accidentally added there.
    for source in tracked_files("web/public"):
        if source:
            copies["reader_web/" + source.removeprefix("web/public/")] = source
    files = set()
    for path in folder.rglob("*"):
        name = path.relative_to(folder).as_posix()
        if path.is_symlink() or any(p.startswith(".") for p in Path(name).parts):
            raise ValueError(f"Hidden entry or link: {name!r}")
        if path.is_dir():
            continue
        if not path.is_file():
            raise ValueError(f"Unexpected entry: {name!r}")
        generated = re.fullmatch(r"reader_web/(?:assets|initial-art)/[\w-]+\.(?:js|css|jpg|png|webp|woff2)", name)
        if name not in copies and name not in ("reader_web/index.html", "echoes/initial.html", "echoes/source.sha") and not generated:
            raise ValueError(f"Unexpected file: {name!r}")
        if name.startswith("reader_web/") and path.suffix not in {
                ".js", ".css", ".html", ".png", ".jpg", ".webp", ".woff2", ".ttf", ".txt"}:
            raise ValueError(f"Unexpected public file type: {name!r}")
        data = path.read_bytes()
        if name in copies and data != (ROOT / copies[name]).read_bytes():
            raise ValueError(f"Package differs from source: {name!r}")
        if name == "echoes/source.sha" and data != source_sha():
            raise ValueError("Mismatched source commit")
        if PRIVATE.search(data):
            raise ValueError(f"Possible private content in {name!r}")
        files.add(name)
    required = set(copies) | {"reader_web/index.html", "echoes/initial.html", "echoes/source.sha"}
    if required - files:
        raise ValueError(f"Missing files: {sorted(required - files)}")
    page = (folder / "reader_web/index.html").read_text()
    scripts = re.findall(r'<script type="module" data-src="(/assets/[\w-]+\.js)">(.*?)</script>', page, re.S)
    styles = re.findall(r'<style data-href="(/first-visit\.css|/assets/[\w-]+\.css)">(.*?)</style>', page, re.S)
    if len(scripts) != 1 or len(styles) != 2 or "/first-visit.css" not in dict(styles) or len(dict(styles)) != 2:
        raise ValueError("Missing Web entry assets")
    for ref, content in scripts + styles:
        name = "reader_web" + ref
        if name not in files or not content or (folder / name).read_text() != content:
            raise ValueError(f"Mismatched Web entry asset: {ref}")
    source = json.loads((ROOT / "vercel.json").read_text())
    if source["git"]["deploymentEnabled"] != {"**": False, "main": True, "codex/*": True}:
        raise ValueError("Unexpected source deployment branches")
    return len(files)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path, nargs="?")
    parser.add_argument("--schema-digest", action="store_true")
    parser.add_argument("--release", action="store_true")
    args = parser.parse_args()
    if args.schema_digest:
        print(schema_digest())
    elif args.folder:
        print("Checked package files:", validate(args.folder))
        if args.release and schema_digest() != Path(__file__).with_name("schema.sha256").read_text().strip():
            raise SystemExit("Schema changed. Verify the cloud migration before recording its new digest.")
    else:
        parser.error("supply the package directory or --schema-digest")
