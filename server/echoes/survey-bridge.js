// Finishing the conversation saves the card. Leaving a draft never republishes an old card.
async function go(destination) {
  const path = destination === 'wiki' ? 'study/map' : destination === 'talk' ? 'talk' : 'roam';
  if (view.welcome21 && view.stage !== 'result') {
    try {
      const response=await fetch('/api/profile/skip',{method:'POST'});
      if (!response.ok || (await response.json()).saved !== true) throw new Error();
    } catch {
      toast('初访进度暂时无法保存，请再试一次。'); return;
    }
  }
  if (window.parent === window) location.assign('/#/' + path);
  else window.parent.postMessage({type:'echoes-survey-done',path},location.origin);
}
