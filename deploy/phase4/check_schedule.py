"""Check the scheduled bulletin independently, even if its own process never starts."""
from datetime import datetime, timedelta, timezone
import json
import sys


SHANGHAI = timezone(timedelta(hours=8))


def check(rows, now):
    cutoff = now.astimezone(SHANGHAI) - timedelta(minutes=90)
    # During the overnight break the last expected run belongs to yesterday.
    slots = [cutoff.replace(hour=h, minute=19, second=0, microsecond=0) for h in (7, 10, 13, 16, 19, 22)]
    expected = max((slot for slot in slots if slot <= cutoff), default=slots[-1] - timedelta(days=1))
    for row in rows:
        if row["event"] != "schedule" or row["headBranch"] != "main":
            continue
        created = datetime.fromisoformat(row["createdAt"])
        if expected <= created <= now and row["conclusion"] == "success":
            print("每日选读最近应完成的定时任务已成功。")
            return True
    print(f"::error::每日选读自上海时间 {expected:%m-%d %H:%M} 起没有成功的定时运行，请检查 bulletin.yml。")
    return False


def main(stream):
    try:
        rows = json.load(stream)
        if not isinstance(rows, list):
            raise ValueError()
        return check(rows, datetime.now(SHANGHAI))
    except (ValueError, TypeError, KeyError):
        print("::error::无法读取每日选读的定时运行记录。")
        return False


if __name__ == "__main__":
    sys.exit(0 if main(sys.stdin) else 1)
