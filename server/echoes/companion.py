"""Choose trusted conversation hints from the current first-visit card."""

from collections.abc import Mapping


# Match onboarding.CHARACTERS and the title-only cards accepted by survey-entry.js.
_ANGLES = {
    "people": ("人间观察者", "从人物的一句回应或一个动作切入，看看关系哪里变了。"),
    "echo": ("余韵收藏家", "在一个容易错过的瞬间多停一会儿，留意它后来怎样回响。"),
    "story": ("故事追踪者", "沿一个疑点往前找线索，看看哪处铺垫改变了解读。"),
    "form": ("形式玩家", "挑一次停顿、剪接或措辞，试想换种讲法会少掉什么。"),
    "era": ("时代读者", "从一件日常小事说起，看看当时的条件怎样影响人的选择。"),
    "world": ("可能世界的旅人", "试着改动一条设定，推演普通人的一天会有什么不同。"),
    "roots": ("文化寻根者", "沿一个细节追溯来处，看看它在另一部作品里怎样变了样。"),
    "live": ("现场共鸣者", "从声音、节奏或现场反应切入，留意气氛转变的一刻。"),
    "ethics": ("立场追问者", "换到受这个决定影响的人身边，看看谁承担了什么代价。"),
}

# Only explicit requests about how to explore a subject (survey-questions.js).
_CHOICES = {
    "先留着这个问号": "允许疑问暂时悬着，别接着追问或急于解释。",
    "想先有自己的感觉": "先留出自己感受的空间，别抢着给出解读。",
    "从开头试一小段": "先从开头一小段试起，避免剧透。",
    "有人从另一面想这件事": "温和地给出一个有依据的不同看法。",
    "听听另一种看法": "温和地给出一个有依据的不同看法。",
    "有人陪我把问题再想一遍": "一起理清问题里还没想明白的一步，别急着下结论。",
    "回到前面，再找一遍线索": "回到已有材料里找一处早先的线索，说明它和疑问的关系。",
}

_BASE = (
    "以本次问题和读者最新的明确意愿为先。只在读者主动回顾变化时使用已更正的旧理解。"
    "不贴标签，不从阅读或 MBTI 推断心理或立场，不主动追问私事。"
)


def conversation_guidance(profile: Mapping | None) -> str:
    """Keep free text in the dialogue's data payload, never in its instructions."""
    if not profile:
        return _BASE
    initial = profile.get("初访选择")
    draft = initial.get("portrait") if isinstance(initial, Mapping) else None
    card = profile.get("portrait") or draft
    if not isinstance(card, Mapping):
        return _BASE

    visit = card.get("conversation")
    replies = visit.get("replies") if isinstance(visit, Mapping) else None
    guidance = _BASE
    if draft:
        guidance += "初访选择里的 portrait 是回响的初步推测，不能当成读者自述。"
    if isinstance(replies, list):
        for reply in reversed(replies):
            if not isinstance(reply, Mapping):
                continue
            text, choice = reply.get("text"), reply.get("choice")
            if isinstance(text, str) and text.strip():
                guidance += "话题相关时，接住初访亲笔 text 里的具体细节，改口听最后一句，亲笔优先于点选。"
                break
            if isinstance(choice, str) and choice.strip():
                guidance += "相关时参考初访点选的关注点，不能当作读者原话。有出入听亲笔。"
                hint = _CHOICES.get(choice.strip())
                if hint:
                    return guidance + "若聊回当时的问题，" + hint
                break

    trait = card.get("trait")
    angle = _ANGLES.get(trait) if isinstance(trait, str) else None
    if not angle:
        angle = next((pair for pair in _ANGLES.values() if pair[0] == card.get("title")), None)
    if not angle:
        return guidance
    return guidance + "仅在贴题且符合读者回答时可试试这个角度。" + angle[1]
