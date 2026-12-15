"""Validate the exact contents of the public, invited Preview package."""
import argparse
import ast
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[2]
BRANCH = "codex/echoes-preview"


def source_sha():
    return subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT)


def modules():
    tracked = subprocess.check_output(["git", "ls-files", "-z", "server/echoes"], cwd=ROOT).decode()
    for name in tracked.split("\0"):
        if name.endswith(".py") and name != "server/echoes/feed_server.py":
            if not re.fullmatch(r"server/echoes/(?:[a-zA-Z_]\w*/)*[a-zA-Z_]\w*\.py", name):
                raise ValueError(f"Unexpected Python module: {name!r}")
            yield name.removeprefix("server/"), name


COPIES = {
    **dict(modules()),
    "echoes/first-pairs.json": "server/echoes/first-pairs.json",
    "app.py": "deploy/phase4/app.py",
    "cloud.py": "deploy/phase3/cloud.py",
    "vercel.json": "deploy/phase2/vercel.json",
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
    tracked = subprocess.check_output(["git", "ls-files", "-z", "web/public"], cwd=ROOT).decode()
    for source in tracked.split("\0"):
        if source:
            copies[source.removeprefix("web/")] = source
    files = set()
    for path in folder.rglob("*"):
        name = path.relative_to(folder).as_posix()
        if path.is_symlink() or any(p.startswith(".") for p in Path(name).parts):
            raise ValueError(f"Hidden entry or link: {name!r}")
        if path.is_dir():
            continue
        if not path.is_file():
            raise ValueError(f"Unexpected entry: {name!r}")
        generated = re.fullmatch(r"public/(?:assets|initial-art)/[\w-]+\.(?:js|css|jpg|png|webp|woff2)", name)
        if name not in copies and name not in ("public/index.html", "echoes/initial.html", "echoes/source.sha") and not generated:
            raise ValueError(f"Unexpected file: {name!r}")
        if name.startswith("public/") and path.suffix not in {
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
    required = set(copies) | {"public/index.html", "echoes/initial.html", "echoes/source.sha"}
    if required - files:
        raise ValueError(f"Missing files: {sorted(required - files)}")
    refs = re.findall(r'(?:src|href)="(/assets/[^"]+)"', (folder / "public/index.html").read_text())
    if not refs or any("public" + ref not in files for ref in refs):
        raise ValueError("Missing Web entry assets")
    config = json.loads((folder / "vercel.json").read_text())
    if config.get("git") != {"deploymentEnabled": {"**": False, BRANCH: True}}:
        raise ValueError("Unsafe Vercel Git target")
    if json.loads((ROOT / "vercel.json").read_text())["git"]["deploymentEnabled"] is not False:
        raise ValueError("Source must not deploy to Vercel")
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
            raise SystemExit("Schema changed. Verify the Preview migration before recording its new digest.")
    else:
        parser.error("supply the package directory or --schema-digest")
