import { useState, type FormEvent } from 'react';
import { api } from './data';
import { invitedPreview } from './preview';

export function Login({ onLogin }: {onLogin: () => Promise<void>}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [register, setRegister] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const credentials = {username: fields.get('username'), password: fields.get('password'), mbti: fields.get('mbti') || null};
      if (register) {
        if (credentials.password !== fields.get('repeat')) throw new Error('两次密码不一致，请再确认。');
        await api('register', 'POST', {...credentials, invitation: fields.get('invitation')});
        location.hash = '#/roam';
      } else await api('session', 'POST', credentials);
      await onLogin();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '暂时无法登录，请重试。');
    } finally {
      setBusy(false);
    }
  }
  return <section className="login-spread">
    <div className="login-scene"><img src="/study.jpg" alt="回响书房的木刻版画" /></div>
    <div className="login-copy"><h1>{register ? '创建你的书房' : '登录你的书房'}</h1>
      {invitedPreview && <p><button type="button" className="chat-link" disabled={busy}
        onClick={() => { setError(''); setRegister(!register); }}>
        {register ? '已有账号，返回登录' : '有邀请码？注册书房 →'}</button></p>}
      <form key={String(register)} className="book-login" onSubmit={submit}>
        {register && <label>邀请码<small>由书房主人提供，24 小时内有效</small>
          <input name="invitation" autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={100} /></label>}
        <label>书房账号{register && <small>3 至 32 位英文字母、数字或下划线</small>}
          <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
            required maxLength={register ? 32 : 100} /></label>
        <label>密码{register && <small>至少 10 个字符，请使用独立的测试密码</small>}
          <input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'}
            required minLength={register ? 10 : 1} maxLength={128} /></label>
        {register && <label>再次输入密码<input name="repeat" type="password" autoComplete="new-password" required /></label>}
        <label>你的 MBTI <small>选填，帮助尤利西斯初步认识你</small>
          <select name="mbti" defaultValue=""><option value="">暂时略过</option>
            {['ISTJ','ISFJ','INFJ','INTJ','ISTP','ISFP','INFP','INTP','ESTP','ESFP','ENFP','ENTP','ESTJ','ESFJ','ENFJ','ENTJ']
              .map(type => <option key={type}>{type}</option>)}
          </select>
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="visit-primary" disabled={busy}>{busy ? '正在打开…' : register ? '注册并开始初访 →' : '登录回响 →'}</button>
      </form>
    </div>
  </section>;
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
    <p>对方需要先通过 Vercel 验证。邀请码仅显示一次，24 小时内可注册一个独立书房。所有读者共用 AI 测试额度。</p>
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
