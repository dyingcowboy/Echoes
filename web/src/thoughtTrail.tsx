import React, { useEffect, useRef, useState } from 'react';
import { api, type Run } from './data';
import './thoughtTrail.css';

type Entry = { id: string; body: string; created_at: string; turn_id: string | null };
type Trail = { entries: Entry[] };
export type ThoughtEditor = 'original' | 'entry' | null;
type Props = {
  noteId: string;
  children: React.ReactNode;
  editor: ThoughtEditor;
  setEditor: (editor: ThoughtEditor) => void;
  refresh: () => Promise<void>;
  run: Run;
};

const when = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });

export function newThoughtId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Plain HTTP on the local network may expose getRandomValues but not randomUUID.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join('-');
}

type FormProps = {
  noteId: string;
  turnId?: string;
  onSaved: (result: Trail) => void;
  onCancel: () => void;
};

export function talkTurnLink(turn: string, options: {thought?: string; from?: string | null; moment?: boolean} = {}) {
  const params = new URLSearchParams({turn});
  if (options.thought) params.set('thought', options.thought);
  if (options.from) params.set('from', options.from);
  if (options.moment) params.set('moment', '1');
  return '#/talk?' + params;
}

const trailPath = (noteId: string) => 'thoughts/' + noteId + '/trail';

export function ThoughtEntryForm({noteId, turnId, onSaved, onCancel}: FormProps) {
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const submission = useRef<{ id: string; body: string } | null>(null);

  async function append(event: React.FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || saving) return;
    // A lost response can follow a successful write. Retry the same text with the same ID.
    if (submission.current?.body !== body) submission.current = { id: newThoughtId(), body };
    setSaving(true);
    setError('');
    try {
      const result = await api<Trail>(trailPath(noteId), 'POST', {...submission.current, turn_id: turnId});
      onSaved(result);
    } catch (reason) {
      setError(reason instanceof Error && !(reason instanceof TypeError)
        ? reason.message : '暂时无法确认是否已保存。文字还在，可以重试。');
    } finally {
      setSaving(false);
    }
  }

  return <form className="thought-entry" onSubmit={append}>
    <label>新的想法<textarea autoFocus maxLength={18000} value={draft} disabled={saving}
      onChange={event => setDraft(event.target.value)} /></label>
    {error && <p role="alert">{error}</p>}
    <div>
      <button disabled={saving || !draft.trim()}>{saving ? '保存中…' : '加入轨迹'}</button>
      <button type="button" disabled={saving} onClick={onCancel}>取消</button>
    </div>
  </form>;
}

export function ThoughtTrail({ noteId, children, editor, setEditor, refresh, run }: Props) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadFailed(false);
    api<Trail>(trailPath(noteId)).then(result => {
      if (active) setEntries(result.entries);
    }).catch(() => {
      if (active) setLoadFailed(true);
    });
    return () => { active = false; };
  }, [noteId, attempt]);

  return <section className="thought-trail" aria-label="思想轨迹">
    <h2>思想轨迹</h2>
    <ol>
      <li>{children}</li>
      {entries?.map(entry => <li key={entry.id}>
        <small>我 · <time dateTime={entry.created_at}>{when.format(new Date(entry.created_at))}</time></small>
        <p className="thought-prose">{entry.body}</p>
        {entry.turn_id && <a href={talkTurnLink(entry.turn_id, {thought: noteId})}>回到这次对谈 ↗</a>}
      </li>)}
    </ol>
    {loadFailed ? <p role="alert">暂时读不到续写。<button onClick={() => setAttempt(n => n + 1)}>重试</button></p>
      : !entries && <small role="status">正在读回续写…</small>}
    {editor === 'entry' && <ThoughtEntryForm noteId={noteId} onCancel={() => setEditor(null)}
      onSaved={result => {
        setEntries(result.entries);
        setEditor(null);
        run(refresh);
      }}/>}
    {!editor && <div className="thought-actions">
      <button disabled={!entries} onClick={() => setEditor('entry')}>继续写</button>
      <a className="study-button" href={'#/talk?thought=' + noteId}>接着聊</a>
    </div>}
  </section>;
}
