// Finishing the conversation saves the card. Leaving a draft never republishes an old card.
async function go(destination) {
  const path = destination === 'study' || destination === 'talk' ? destination : 'roam';
  if (data.needsSetup) return;
  if (window.parent === window) location.assign('/#/' + path);
  else window.parent.postMessage({type:'echoes-survey-done',path},location.origin);
}
