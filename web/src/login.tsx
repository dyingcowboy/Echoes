import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from './data';
import { Glyph } from './print';
import './login.css';

type Step = 'hello' | 'register' | 'login';

function WelcomeStudy() {
  const [paused,setPaused]=useState(false);
  const label=paused?'播放书房动效':'暂停书房动效';
  return <div className="login-scene" data-paused={paused}>
    <div className="login-print">
      <img src="/study.jpg" alt="秋日的书房，黑猫坐在窗边的书桌上" width="1450" height="966" />
      {/* Match the print's centred crop. Only the tail moves over a small patch of the same desk. */}
      <svg className="welcome-air" aria-hidden="true" viewBox="0 0 1450 966" preserveAspectRatio="xMidYMid slice">
        <defs>
          <clipPath id="desk-grain"><path d="M1113 675 H1195 Q1210 672 1215 662 L1238 671 Q1231 705 1113 702Z"/></clipPath>
          <clipPath id="tail-tip"><path d="M1229 654 C1250 692 1199 697 1132 698 C1115 698 1116 680 1140 678 C1188 674 1214 680 1212 655Z"/></clipPath>
          <path id="autumn-leaf" d="M0 0 Q-6 -24 26 -28 Q25 -5 0 0 M-4 4 L19 -21" stroke="#963c1e" strokeWidth="1.7"/>
        </defs>
        <g clipPath="url(#desk-grain)"><image href="/study.jpg" width="1450" height="966" y="-50"/></g>
        <g className="welcome-tail"><image href="/study.jpg" width="1450" height="966" clipPath="url(#tail-tip)"/></g>
        <g className="welcome-blink" fill="#24242b">
          <ellipse cx="1094" cy="469" rx="11" ry="7" transform="rotate(18 1094 469)"/>
          <ellipse cx="1126" cy="469" rx="11" ry="7" transform="rotate(-18 1126 469)"/>
        </g>
        <use className="welcome-leaf" href="#autumn-leaf" fill="#bd5329"/>
        <use className="welcome-leaf second" href="#autumn-leaf" fill="#da8337"/>
      </svg>
    </div>
    <button className="login-ribbon" type="button" title={label} aria-label={label} onClick={()=>setPaused(!paused)}>
      {paused?<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M5 2L18 10 5 18Z"/></svg>:'✦'}
    </button>
  </div>;
}

export function Login({ onLogin, registration, guest, active, completed, connecting, failed }: {
  completed:boolean; connecting:boolean; failed:boolean;
  registration:boolean; guest:boolean; active?:'guest'|'reader'; onLogin: () => Promise<void>;
}) {
  const [step, setStep] = useState<Step>('hello');
  const [error, setError] = useState('');
  const [pending, setPending] = useState<'guest'|'account'|null>(null);
  const busy = pending !== null;
  const [slow, setSlow] = useState(false);
  const [visible, setVisible] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const register = step === 'register';
  const opening = connecting || (step === 'hello' && busy);
  const canReconnect = slow || (connecting && failed);

  useEffect(() => {
    setSlow(false);
    if (!opening) return;
    const timer = setTimeout(()=>setSlow(true), 8000);
    return ()=>clearTimeout(timer);
  }, [opening]);

  useEffect(() => {
    document.title = (step === 'hello' ? '初次见面' : register ? '注册书房' : '登录') + ' · 回响 Echoes';
    heading.current?.focus({preventScroll:true});
    window.scrollTo(0, 0);
  }, [step, register]);

  function show(next: Step) {
    setVisible(false);
    setError('');
    setStep(next);
  }

  async function visit() {
    if (busy) return;
    if (active==='guest') { location.hash = '#/welcome'; return; }
    if (active==='reader' && !window.confirm('切换到游客体验会退出当前账号，原书房内容会保留。继续吗？')) return;
    setPending('guest');
    setError('');
    try {
      await api('guest', 'POST', active==='reader' ? {switch_reader:true} : undefined);
      if (!active) location.hash = '#/roam';
      await onLogin();
    } catch (reason) {
      setError(reason instanceof Error && !(reason instanceof TypeError)
        ? reason.message : '暂时连不上书房，请刷新后再试。');
    } finally {
      setPending(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const username = String(fields.get('username')).trim();
    const password = String(fields.get('password'));
    const invitation = String(fields.get('invitation') || '').trim();
    function invalid(field:string, message:string) {
      setError(message);
      form.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus();
    }
    if (register && !invitation) return invalid('invitation', '请输入邀请码。');
    if (!username) return invalid('username', '请输入书房账号。');
    if (register && !/^[a-z0-9_]{3,32}$/i.test(username))
      return invalid('username', '账号请用 3 至 32 位英文字母、数字或下划线。');
    if (register && ([...password.trim()].length < 10 || new TextEncoder().encode(password).length > 72))
      return invalid('password', '密码至少 10 个字符，最多 72 字节。');
    setPending('account');
    setVisible(false);
    setError('');
    let created = false;
    try {
      if (register) {
        await api('register', 'POST', {username, password, invitation});
        created = true;
        location.hash = '#/roam';
      } else await api('session', 'POST', {username, password});
      await onLogin();
    } catch (reason) {
      if (created) {
        show('login');
        setError('书房已创建。请用刚才的账号和密码登录。');
      } else {
        setError(reason instanceof Error && !(reason instanceof TypeError)
          ? reason.message : '暂时连不上书房，请再试一次。');
      }
    } finally {
      setPending(null);
    }
  }

  const questionnaire = guest && !opening && <button type="button"
    className={step==='hello' ? 'visit-primary' : 'login-switch'} disabled={busy} onClick={visit}>
    {pending==='guest' ? '正在打开问卷…' : '免注册进入问卷'} <Glyph name="arrow"/>
    {active==='guest' && completed && <span>本次不保存</span>}
  </button>;

  return <section className="login-spread" data-step={step} aria-labelledby="login-heading">
    <WelcomeStudy/>
    <div className="login-copy" key={step}>
      {step === 'hello' ? <>
        <p className="login-motto">让每次好奇都有<em>回响</em></p>
        <h1 id="login-heading" ref={heading} tabIndex={-1}>你好，<br/>我是尤利西斯。</h1>
        <p className="login-letter">窗边那只黑猫就是我。在回响，我陪你读书，也陪你聊电影。</p>
        <p className="login-letter">散场后，你还惦记着哪一幕？<br/>我会从那里开始，给你编一期杂志。</p>
        {error && <p role="alert">{error}</p>}
        {opening && <button className="visit-primary" disabled={!canReconnect} onClick={()=>location.reload()}>
          {canReconnect ? '重新连接书房' : '正在打开书房…'}
        </button>}
        {questionnaire}
        {connecting ? null : active ? <div className="guest-links">
          {active==='reader' ? <button disabled={busy} onClick={()=>{location.hash='#/roam';}}>回到我的回响</button>
            : <>
              <button onClick={()=>{location.hash='#/roam';}}>继续游客体验</button>
              <button onClick={()=>leaveGuest().catch(()=>setError('退出失败，请刷新后再试。'))}>退出体验并清空书房</button>
            </>}
        </div> : <div className={guest?'guest-links':'login-links'}>
          <button className={guest?'':'visit-primary'} disabled={busy} onClick={() => show(registration ? 'register' : 'login')}>
            {registration ? '用邀请码注册' : '登录书房'} {!guest && <Glyph name="arrow"/>}
          </button>
          {registration && <button className="login-switch" disabled={busy} onClick={() => show('login')}>已有账号？<strong>登录</strong></button>}
        </div>}
      </> : <>
        <div className="login-top">
          <button className="login-back" disabled={busy} onClick={() => show('hello')}><Glyph name="back"/>返回</button>
          <img src="/ulysses-listening.webp" alt="" width="108" height="55" />
        </div>
        <h1 id="login-heading" ref={heading} tabIndex={-1}>{register ? '创建你的书房' : '欢迎回来。'}</h1>
        {questionnaire}
        <form className="book-login" onSubmit={submit} aria-busy={busy}>
          {register && <div>
            <label htmlFor="invitation">邀请码</label>
            <input id="invitation" name="invitation" autoComplete="off" autoCapitalize="none" spellCheck={false}
              required maxLength={100} readOnly={busy} />
          </div>}
          <div>
            <label htmlFor="username">书房账号{register && <small>3–32 位英文字母、数字或下划线</small>}</label>
            <input id="username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
              required maxLength={register ? 32 : 100} readOnly={busy} />
          </div>
          <div>
            <label htmlFor="password">密码{register && <small>至少 10 个字符</small>}</label>
            <div className="login-secret">
              <input id="password" name="password" type={visible ? 'text' : 'password'} autoCapitalize="none"
                autoComplete={register ? 'new-password' : 'current-password'} spellCheck={false}
                required maxLength={128} readOnly={busy} />
              <button type="button" aria-controls="password" disabled={busy} onClick={() => setVisible(!visible)}
                aria-label={visible ? '隐藏密码' : '显示密码'}>{visible ? '隐藏' : '显示'}</button>
            </div>
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="visit-primary" disabled={busy}>
            {pending==='account' ? (register ? '正在创建…' : '正在登录…') : (register ? '注册并挑卡片' : '登录回响')} <Glyph name="arrow"/>
          </button>
        </form>
        {registration && <button className="login-switch" disabled={busy} onClick={() => show(register ? 'login' : 'register')}>
          {register ? <>已有账号？<strong>登录</strong></> : <>有邀请码？<strong>注册书房</strong></>}
        </button>}
      </>}
    </div>
  </section>;
}

export async function leaveGuest() {
  if (!window.confirm('退出并清空这间游客书房？问卷、杂志和对谈都会删除。')) return;
  await api('session','DELETE');
  window.dispatchEvent(new Event('echoes-sign-out'));
}

export function Invitations() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function create() {
    setBusy(true);
    setMessage('');
    try {
      const result = await api<{invitation:string}>('invitations','POST');
      setCode(result.invitation);
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : '暂时无法生成邀请码。');
    } finally { setBusy(false); }
  }
  return <details><summary>邀请新读者</summary>
    <p>邀请码仅显示一次，24 小时内可注册一间独立书房。所有读者共用 AI 测试额度。</p>
    {code ? <>
      <label>本次邀请码 <input aria-label="本次邀请码" value={code} readOnly onFocus={e => e.currentTarget.select()}/></label>
      <button onClick={async () => {
        try { await navigator.clipboard.writeText(code); setMessage('已复制'); }
        catch { setMessage('请选中邀请码手动复制。'); }
      }}>复制</button>
      <button onClick={() => {setCode(''); setMessage('');}}>收起并隐藏</button>
    </> : <button disabled={busy} onClick={create}>{busy ? '正在生成…' : '生成一次性邀请码'}</button>}
    <p role="status">{message}</p>
  </details>;
}
