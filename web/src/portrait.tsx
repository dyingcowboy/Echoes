import { useEffect, useRef } from 'react';
import { go, type Run } from './data';
import { invitedPreview } from './preview';

export function Portrait({ firstVisit, refresh, run }: {
  firstVisit: boolean; refresh: () => Promise<void>; run: Run;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    function done(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow ||
          event.data?.type !== 'echoes-survey-done') return;
      run(async () => {
        await refresh();
        const path = event.data.path;
        if (path === 'talk') {
          const prefix = invitedPreview ? 'talk?intro=1&q=' : 'talk?q=';
          go(prefix + encodeURIComponent('我们初次见面聊到的那件事，我也想听听你的看法。'));
        } else {
          go(path === 'study/map' ? 'study/map' : 'roam');
        }
      });
    }
    window.addEventListener('message', done);
    return () => window.removeEventListener('message', done);
  }, [refresh, run]);
  return <iframe ref={frame} className="survey" title={firstVisit ? '初次见面' : '文化画像'}
    src={'/initial-visit.html?start=' + (firstVisit ? 'onboarding' : 'portrait')} />;
}
