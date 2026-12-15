"""Choose checks for a complete Git range. Missing history requires full CI."""
import re
import subprocess
import sys


def scope(paths):
    levels = set()
    for path in paths:
        if path in {"README.md", "AGENTS.md", "PRODUCT_CONTEXT.md"} or re.fullmatch(
            r"docs/.*\.(md|svg)|web/src/[^/]+\.css", path
        ):
            continue
        if re.fullmatch(r"web/src/(?!login\.|main\.|preview\.|data\.)[^/]+\.tsx?", path):
            levels.add("web")
        elif path in {"server/echoes/" + name + ".py" for name in
                      ("editorial", "quality", "companion", "preread", "dialogue")}:
            levels.add("backend")
        else:
            return "full"
    if len(levels) > 1:
        return "full"
    return next(iter(levels), "visual")


def classify(base, head):
    if not re.fullmatch("[a-f0-9]{40}", base) or base == "0" * 40:
        return "full"
    result = subprocess.run(
        ["git", "diff", "--no-renames", "--name-only", "-z", base, head, "--"],
        stdout=subprocess.PIPE,
    )
    if result.returncode or not result.stdout:
        return "full"
    return scope(result.stdout.decode(errors="replace").rstrip("\0").split("\0"))


if __name__ == "__main__":
    print(classify(sys.argv[1], "HEAD"))
