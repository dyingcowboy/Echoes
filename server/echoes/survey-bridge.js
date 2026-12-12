// Writes are serialized so leaving a newly issued card waits for its save.
let profileWrites = Promise.resolve();
function persistProfile() {
  const portrait = data.portrait || null;
  const works = (portrait?.broadPicks19 || []).map(id => starterWorks[id]?.title).filter(Boolean);
  const evidence = portrait?.source === 'douban'
    ? portrait.entries.map(item => item.status + '《' + item.title + '》') : works;
  const taste = [...evidence, portrait?.reason].filter(Boolean).join(' · ').slice(0, 900);
  profileWrites = profileWrites.catch(() => {}).then(async () => {
    if (!portrait) {
      const skip = await fetch('/api/profile/skip', {method:'POST'});
      if (!skip.ok) throw new Error('初访进度尚未保存。');
      return;
    }
    const response = await fetch('/api/profile', {
      method: 'PUT', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({portrait, taste})
    });
    if (!response.ok) throw new Error('名片尚未保存，请再试一次。');
  });
  return profileWrites;
}
function go(destination) {
  const path = destination === 'wiki' ? 'study/map' : 'roam';
  persistProfile().then(() => {
    if (window.parent === window) location.assign('/#/' + path);
    else window.parent.postMessage({type: 'echoes-survey-done', path}, location.origin);
  }).catch(() => toast('保存未完成，请再试一次。'));
}
document.addEventListener('submit', event => queueMicrotask(() => {
  if (event.target.matches('.starter-form') && view.stage === 'result' && data.portrait) {
    persistProfile().catch(() => toast('暂时无法保存，离开时可以重试。'));
  }
}));
