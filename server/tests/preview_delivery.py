"""Challenge the verified build in isolation, without changing the candidate."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


def exercise(stage):
    def reject(reason):
        result = subprocess.run([sys.executable, "-IB", "deploy/phase4/package.py", str(stage)],
                                text=True, capture_output=True)
        assert result.returncode and reason in result.stderr, result.stderr

    for name, message in ((".env", "Hidden entry"), ("reader_web/unexpected.txt", "Unexpected file"),
                          ("reader_web/assets/leak.js", "Possible private content")):
        path = stage / name
        path.write_text("sk-" + "0"*32)
        reject(message)
        path.unlink()
    link = stage / "reader_web/assets/link.js"
    link.symlink_to(stage / "app.py")
    reject("Hidden entry or link")
    link.unlink()
    page = stage / "reader_web/index.html"
    original = page.read_bytes()
    for closing in (b"</script>", b"</style>"):
        page.write_bytes(original.replace(closing, b"changed" + closing, 1))
        reject("Mismatched Web entry asset")
    page.write_bytes(original)
    for name, message in (("vercel.json", "Package differs"), ("echoes/source.sha", "Mismatched source commit"),
                          ("echoes/db.py", "Missing files"), ("echoes/preread.py", "Package differs")):
        path = stage / name
        original = path.read_bytes()
        if message == "Missing files":
            path.unlink()
        else:
            path.write_text("changed")
        reject(message)
        path.write_bytes(original)
    print("Build validation rejected missing modules, changed files, private content and links.")


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run with assertions enabled.")
    with tempfile.TemporaryDirectory() as tmp:
        exercise(Path(shutil.copytree(sys.argv[1], Path(tmp) / "build")))
