"""Only explicit instructions impose hard constraints. Learned formats are suggestions."""
from enum import Enum
import re
from unicodedata import normalize


class ReadingSkill(Enum):
    FREE = ""
    SINGLE = "只选一个完整原段。"
    INTERVIEW = "只选相邻的一问一答，前段以问或 Q 标注，后段以答或 A 标注。"

    def accepts(self, passages: list[str]) -> bool:
        if self is ReadingSkill.SINGLE:
            return len(passages) == 1
        if self is ReadingSkill.INTERVIEW:
            return len(passages) == 2 and all(
                re.match(rf"^\s*(?:{label})\s*[：:]\s*\S", line, re.I)
                for label, line in zip(("问|Q", "答|A"), passages)
            )
        return True


def reading_skill(focus: str) -> ReadingSkill:
    # Require a whole instruction. A topic, a quoted phrase or a negation isn't a rule.
    text = normalize("NFKC", focus).strip().rstrip("。.!！")
    match = re.fullmatch(r"(?:以后)?(?:请)?只(?:读|看|挑|给我|要)(一段(?:原文)?|一问一答)", text)
    if not match:
        return ReadingSkill.FREE
    return ReadingSkill.INTERVIEW if match[1] == "一问一答" else ReadingSkill.SINGLE


def selected_format(passages: list[str]) -> str:
    if ReadingSkill.SINGLE.accepts(passages):
        return "单段"
    if ReadingSkill.INTERVIEW.accepts(passages):
        return "一问一答"
    return ""
