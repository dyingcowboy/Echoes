"""Replay the publish script with a real build and an entirely local Git remote."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

SOURCE = Path(__file__).resolve().parents[2]
TARGET = "refs/heads/codex/echoes-preview"


def exercise(root, package):
    repo = root / "source"
    repo.mkdir()
    env = {k: v for k, v in os.environ.items() if not k.startswith(("GIT_", "GH_", "GITHUB_"))}
    env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1", GIT_ALLOW_PROTOCOL="file")

    def git(*args):
        return subprocess.check_output(["git", *args], env=env, cwd=repo, text=True).strip()

    git("init", "-q", "-b", "main")
    git("config", "user.name", "Test Reader")
    git("config", "user.email", "reader@example.invalid")
    git("init", "-q", "--bare", str(root / "remote"))
    git("remote", "add", "origin", str(root / "remote"))
    for folder in ("server/echoes", "deploy", "web/public"):
        shutil.copytree(SOURCE / folder, repo / folder, ignore=shutil.ignore_patterns("__pycache__"))
    (repo / "scripts").mkdir()
    shutil.copyfile(SOURCE / "scripts/check-integration.sh", repo / "scripts/check-integration.sh")
    for name in ("server/uv.lock", "server/pyproject.toml", "vercel.json"):
        shutil.copyfile(SOURCE / name, repo / name)
    stage = root / "package"
    shutil.copytree(package, stage)
    # This mock remote starts with the schema built by this test run.
    schema = subprocess.check_output(["python3", "deploy/phase4/package.py", "--schema-digest"], cwd=repo, env=env)
    (repo / "deploy/phase4/schema.sha256").write_bytes(schema)
    # A newly committed module must be required without editing the package manifest.
    extra = repo / "server/echoes/new_feature.py"
    extra.write_text("value = 42\n")
    git("add", ".")
    git("commit", "-qm", "fixture")
    main = git("rev-parse", "HEAD")
    git("push", "-q", "origin", "HEAD:main", "HEAD:" + TARGET)

    def tip(ref=TARGET):
        return git("ls-remote", "origin", ref).split()[0]

    def run(previous, *, dry=False, error=None):
        result = subprocess.run(["bash", "deploy/phase4/publish.sh", str(stage), main, previous,
                                 "--dry-run" if dry else "--publish"], env=env, cwd=repo,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        if error:
            assert result.returncode and error in result.stdout, result.stdout
        else:
            assert not result.returncode, result.stdout

    (stage / "echoes/source.sha").write_text(main + "\n")
    run(main, error="Missing files")
    shutil.copyfile(extra, stage / "echoes/new_feature.py")
    run(main, dry=True)
    assert tip() == main
    run(main)
    first = tip()
    assert first != main and tip("refs/heads/main") == main
    git("fetch", "origin")

    def compare():
        return subprocess.run(["bash", "scripts/check-integration.sh", str(stage)], cwd=repo, env=env,
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

    assert compare().returncode == 0
    (stage / "unexpected").touch()
    assert compare().returncode == 1
    (stage / "unexpected").unlink()
    run(first)
    assert tip() == first and not git("status", "--porcelain")
    run(main, error="Preview changed")
    for name, message in ((".env", "Hidden entry"), ("public/unexpected.txt", "Unexpected file"),
                          ("public/assets/leak.js", "Possible private content")):
        path = stage / name
        path.write_text("sk-" + "0"*32)
        run(first, error=message)
        path.unlink()
    link = stage / "public/assets/link.js"
    link.symlink_to(stage / "app.py")
    run(first, error="Hidden entry or link")
    link.unlink()
    (stage / "vercel.json").write_text("{}")
    run(first, error="Package differs")
    shutil.copyfile(package / "vercel.json", stage / "vercel.json")
    (stage / "echoes/db.py").unlink()
    run(first, error="Missing files")
    shutil.copyfile(package / "echoes/db.py", stage / "echoes/db.py")
    (stage / "echoes/preread.py").write_text("unexpected change")
    run(first, error="Package differs")
    shutil.copyfile(package / "echoes/preread.py", stage / "echoes/preread.py")
    (repo / "deploy/phase4/schema.sha256").write_text("unverified")
    run(first, error="Schema changed")
    (repo / "deploy/phase4/schema.sha256").write_bytes(schema)
    git("commit", "-q", "--allow-empty", "-m", "newer main")
    git("push", "-q", "origin", "HEAD:main")
    git("checkout", "-q", "--detach", main)
    run(first, error="Stale main")
    assert tip() == first
    # A different source commit requires a new stamp, even with unchanged assets.
    main = tip("refs/heads/main")
    git("checkout", "-q", "--detach", main)
    output = root / "github-output"
    env["GITHUB_OUTPUT"] = str(output)
    run(first, error="Mismatched source commit")
    (stage / "echoes/source.sha").write_text(main + "\n")
    run(first)
    assert tip() != first and output.read_text().strip() == f"commit={tip()}"
    current = tip()
    old_source = git("rev-parse", "HEAD^")

    def restore(*, succeeds=False, **values):
        cfg = dict(env, GITHUB_SHA=main, DEPLOYED=current, PREVIOUS=first, PREVIOUS_SOURCE=old_source)
        cfg.update(values)
        previous_tip = tip()
        result = subprocess.run(["bash", "deploy/phase4/rollback.sh"], cwd=repo, env=cfg,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        assert (result.returncode == 0) == succeeds, result.stdout
        if not succeeds:
            assert tip() == previous_tip
        assert tip("refs/heads/main") == remote_main

    remote_main = main
    restore(PREVIOUS=current)
    restore(PREVIOUS_SOURCE=main)
    restore(DEPLOYED="bad")
    restore(PREVIOUS=old_source)
    restore(succeeds=True)
    assert git("rev-parse", tip() + "^") == current
    assert git("rev-parse", tip() + "^{tree}") == git("rev-parse", first + "^{tree}")
    restore()  # A rerun cannot overwrite a newer Preview.
    assert not git("status", "--porcelain")
    # Restore must refuse a new schema even when the source and Preview tips are exact.
    first = tip()
    sql = repo / "server/echoes/schema.sql"
    sql.write_text(sql.read_text() + "\n-- mock schema revision\n")
    schema = subprocess.check_output(["python3", "deploy/phase4/package.py", "--schema-digest"], cwd=repo, env=env)
    (repo / "deploy/phase4/schema.sha256").write_bytes(schema)
    git("commit", "-qam", "schema revision")
    remote_main = main = git("rev-parse", "HEAD")
    git("push", "-q", "origin", "HEAD:main")
    (stage / "echoes/source.sha").write_text(main + "\n")
    run(first)
    current = tip()
    restore()
    print("Preview delivery and recovery: stale refs, no-op, malformed packages, schema and exact restoration passed.")


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run with assertions enabled.")
    with tempfile.TemporaryDirectory() as tmp:
        exercise(Path(tmp), Path(sys.argv[1]).resolve())
