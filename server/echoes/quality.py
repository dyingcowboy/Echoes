"""Fixed operational outcomes only. No identifiers, payloads or exception strings."""
from collections import Counter
import re
import sys

GROUPS = {
    "编刊": ("issue.ready", "issue.partial", "issue.empty", "issue.failed"),
    "全文候选": ("text.available", "text.unavailable", "text.restricted", "text.duplicate"),
    "流式对谈": ("chat.saved", "chat.interrupted"),
    "计费": ("cost.settled", "cost.uncertain", "cost.rejected", "cost.cancelled", "cost.blocked"),
}
OUTCOMES = {name for names in GROUPS.values() for name in names}


def record(outcome):
    if outcome in OUTCOMES:
        try:
            print("echoes_quality", outcome, file=sys.stderr, flush=True)
        except OSError:
            pass  # Logging must not turn a completed transaction into a failed request.


def summarize(lines):
    counts = Counter(name for line in lines for name in re.findall(r"echoes_quality ([a-z]+\.[a-z]+)\b", line)
                     if name in OUTCOMES)
    if not counts:
        return ["当前日志窗口没有可用样本。"]
    rows = []
    for title, outcomes in GROUPS.items():
        total = sum(counts[k] for k in outcomes)
        if total:
            rows.append(f"{title} {total} 次  " + "  ".join(f"{k} {counts[k]}" for k in outcomes))
    return rows


if __name__ == "__main__":
    for row in summarize(sys.stdin):
        print(row)
