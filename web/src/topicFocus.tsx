import { Glyph } from './print';
import './topicFocus.css';

// Suggestions only fill the draft. Nothing is sent until the reader submits.
function invitation(topic: string) {
  if (/一切如你所[见知]|you can see everything/i.test(topic))
    return {ask: '想从开拍那天聊起，还是走到摄影机后面？', choices: ['开拍的缘由', '第三台摄影机', '七百小时怎么剪？']};
  if (/安史之乱/.test(topic))
    return {ask: '想先理清战事，还是看看普通人怎样过那几年？', choices: ['战事的转折', '杜甫等家书', '逃难与团聚']};
  if (/张爱玲/.test(topic))
    return {ask: '想从她写给朋友的信，还是小说里的细节读起？', choices: ['给朋友的信', '她笔下的衣服']};
  if (/(四|4)天工作制/.test(topic))
    return {ask: '少上一天班，你先想到公司的排班，还是自己的那一天？', choices: ['周五谁接电话？', '多的一天怎么过？']};
  if (/电影|镜头|导演|纪录片|编剧|拍摄/.test(topic))
    return {ask: '有哪个镜头让你停了一下？也可以从幕后聊起。', choices: ['导演访谈', '拍摄现场', '剪辑与节奏']};
  if (/《.+》|小说|诗集|散文/.test(topic))
    return {ask: '想追一处细节，还是听听创作者自己怎么说？', choices: ['创作手记', '作者访谈', '不同的解读']};
  return {ask: '这个话题里，哪一点最让你好奇？', choices: ['事情的来龙去脉', '亲历者怎么说', '不同的观点']};
}

type FocusProps = {
  topic: string;
  busy: boolean;
  search?: boolean;
  detail: string | null;
  change: (value: string | null) => void;
  submit: (value: string) => void;
};

export function focusedQuery(topic: string, detail: string | null, search = false) {
  const words = detail?.trim();
  if (!words) return topic;
  return search ? `${topic} ${words}` : `${topic} · 我更想了解「${words}」`;
}

export function TopicFocus({topic, busy, search = false, detail, change, submit}: FocusProps) {
  const limit = search ? 120 : 500;
  if (detail === null) return <button type="button" className="focus-open quiet" disabled={busy}
    onClick={()=>change('')}><Glyph name="talk"/>先聊一句</button>;

  const {ask, choices} = invitation(topic);
  const excess = Array.from(focusedQuery(topic, detail, search)).length - limit;
  return <section className="topic-focus" aria-label="先聊一句">
    <div className="focus-prompt">
      <img src="/ulysses.png" alt="尤利西斯"/>
      <label htmlFor="focus-detail">{ask}</label>
      <button type="button" className="quiet" aria-label="收起追问" disabled={busy}
        onClick={()=>change(null)}><Glyph name="close"/></button>
    </div>
    <div className="focus-choices">
      {choices.map(choice=><button key={choice} type="button" aria-pressed={detail===choice} disabled={busy}
        onClick={()=>change(detail===choice?'':choice)}>{choice}</button>)}
    </div>
    <input id="focus-detail" form="topic-form" autoFocus value={detail} readOnly={busy}
      placeholder="也可以用自己的话说…" aria-invalid={excess>0}
      onChange={event=>change(event.target.value)}
      onKeyDown={event=>{if(event.key==='Escape' && !event.nativeEvent.isComposing && !busy)change(null);}}/>
    {excess>0 && <p role="alert">合计最多 {limit} 字，请再精简 {excess} 字。</p>}
    {busy && <p role="status">{search ? '正在检索…' : '正在编选…'}</p>}
    <div className="focus-actions">
      <button type="button" className="quiet" disabled={busy} onClick={()=>submit(topic)}>跳过追问</button>
      <button type="submit" form="topic-form" disabled={busy || !detail.trim() || excess>0}>
        {search ? '按这个方向检索' : '按这个方向编刊'}<Glyph name="arrow"/>
      </button>
    </div>
  </section>;
}
