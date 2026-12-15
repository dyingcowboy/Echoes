"""Report only fixed aggregate counters, with no private data in public Actions logs."""
import os
import ssl
import sys

from .run_bulletins import scheduler_reader


def counts():
    with scheduler_reader() as c:
        return c.execute("""SELECT stale_reserved, stale_uncertain, finished, failed, empty
                            FROM echoes_access.runtime_counts""").fetchone()


def check():
    try:
        row = counts()
        reserved, uncertain, finished, failed, empty = (
            row[key] for key in ("stale_reserved", "stale_uncertain", "finished", "failed", "empty")
        )
        if any(type(n) is not int or n < 0 for n in (reserved, uncertain, finished, failed, empty)):
            raise ValueError()
        if failed + empty > finished:
            raise ValueError()
    except Exception:
        print("::error::运行汇总不可用，请核对连接、调度角色及巡检视图。")
        return False

    if reserved:
        print(f"::error::共享账本有 {reserved} 笔预留已满一小时，请核对执行状态。")
    if uncertain:
        print(f"::error::共享账本有 {uncertain} 笔请求发起已满一小时仍未确认费用，请核对回执。")
    if not reserved and not uncertain:
        print("共享账本没有满一小时仍待核对的请求。")
    if failed:
        print(f"::error::过去 24 小时创建的编刊任务中有 {failed} 期失败。")
    if empty:
        print(f"::warning::过去 24 小时创建的编刊任务中有 {empty} 期空刊，请核对取材结果。")
    if not finished:
        print("过去 24 小时创建的编刊任务暂无完成样本。")
    elif not failed and not empty:
        print("过去 24 小时创建的编刊任务中未发现失败或空刊。")
    return not (reserved or uncertain or failed)


if __name__ == "__main__":
    os.environ.update(ECHOES_INVITED_PREVIEW="1", ECHOES_PHASE2="1",
                      PGSSLROOTCERT=ssl.get_default_verify_paths().cafile or "system")
    sys.exit(0 if check() else 1)
