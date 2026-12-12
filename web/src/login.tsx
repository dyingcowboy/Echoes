import { useState, type FormEvent } from 'react';
import { api } from './data';

export function Login({ onLogin }: {onLogin: () => Promise<void>}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api('session', 'POST', {username: fields.get('username'), password: fields.get('password'), mbti: fields.get('mbti') || null});
      await onLogin();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '暂时无法登录，请重试。');
    } finally {
      setBusy(false);
    }
  }
  return <section className="login-spread">
    <div className="login-scene"><img src="/study.jpg" alt="回响书房的木刻版画" /></div>
    <div className="login-copy"><h1>登录你的书房</h1>
      <form className="book-login" onSubmit={submit}>
        <label>书房账号<input name="username" autoComplete="username" required maxLength={100} /></label>
        <label>密码<input name="password" type="password" autoComplete="current-password" required maxLength={128} /></label>
        <label>你的 MBTI <small>选填，帮助尤利西斯初步认识你</small>
          <select name="mbti" defaultValue=""><option value="">暂时略过</option>
            {['ISTJ','ISFJ','INFJ','INTJ','ISTP','ISFP','INFP','INTP','ESTP','ESFP','ENFP','ENTP','ESTJ','ESFJ','ENFJ','ENTJ']
              .map(type => <option key={type}>{type}</option>)}
          </select>
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="visit-primary" disabled={busy}>{busy ? '正在登录…' : '登录回响 →'}</button>
      </form>
    </div>
  </section>;
}
