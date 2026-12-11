const illustrationTile={d:3,f:1,c:1,v:1,p:2,n:2,b:0};

function fallbackClass(id){
 return 'pressFallback etch etch'+(illustrationTile[id]??0)
}
function editorialArt(id){
 const entry=pressImages[id];
 const photo=entry?.articleUrl===sources[id][2]?entry:null;
 const caption=photo?[photo.kind,photo.publisher,photo.credit].filter(Boolean).join(' · '):'AI 插画 · 回响';
 const visual=photo?'<img src="'+photo.src+'" alt="'+esc(photo.alt)+'" data-press-photo="'+esc(id)+'">':'<span class="'+fallbackClass(id)+'" aria-hidden="true"></span>';
 return '<span class="poster pressFrame" data-book="'+esc(id)+'"><span class="pressVisual">'+visual+'</span><small>'+esc(caption)+'</small></span>'
}
document.addEventListener('error',event=>{
 const img=event.target;
 if(!img.matches?.('img[data-press-photo]'))return;
 const frame=img.closest('.pressFrame');
 const tile=document.createElement('span');
 tile.className=fallbackClass(img.dataset.pressPhoto);
 tile.setAttribute('aria-hidden','true');
 img.replaceWith(tile);
 frame.querySelector('small').textContent='AI 插画 · 回响'
},true);
