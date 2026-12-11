// Embed the review index directly from the PRD. No build is needed to run index.html.
const fs=require('node:fs');
const get=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
let html=get('index.html'), inTable=false, body='';
const fmt=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>');
for(const line of get('../docs/PRD.md').split('\n')){
 if(line.startsWith('|')){
  const cells=line.slice(1,-1).split('|').map(x=>fmt(x.trim()));
  if(!inTable){
   inTable=true;body+='<table><thead><tr>'+cells.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>';continue
  }
  if(cells[0]==='---')continue;
  const k=/^[A-Z]\d\d$/.test(cells[0])?cells[0]:'';
  if(k)cells[0]='<button data-scene="'+k+'">'+k+'</button>';
  body+='<tr'+(k?' data-id="'+k+'"':'')+'>'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
  continue
 }
 if(inTable){inTable=false;body+='</tbody></table>'}
 if(!line)continue;
 const tag=line.startsWith('## ')?'h2':line.startsWith('# ')?'h1':'p';
 body+='<'+tag+'>'+fmt(line.replace(/^#+ /,''))+'</'+tag+'>\n'
}
const metadata=JSON.parse(get('press/sources.json'));
const pressImages={};
for(const [id,photo] of Object.entries(metadata)){
 if(!html.includes(photo.articleUrl))throw Error('Unknown article for image '+id);
 const bytes=fs.readFileSync(__dirname+'/press/'+photo.file);
 pressImages[id]={...photo,src:'data:image/jpeg;base64,'+bytes.toString('base64')};
}
const pressData='const pressImages='+JSON.stringify(pressImages)+';';
for(const [id,s] of Object.entries({pressData,pressCode:get('press.js'),pressStyle:get('press.css'),reviewStyle:get('review.css'),reviewCode:get('review.js'),reviewBrief:body})){
 const a='/*'+id+'*/',b='/*end'+id+'*/',open=id==='reviewBrief'?'<!--brief-->':a,close=id==='reviewBrief'?'<!--/brief-->':b;
 if(!html.includes(open)||!html.includes(close))throw Error('Missing '+id);
 html=html.slice(0,html.indexOf(open)+open.length)+'\n'+s+'\n'+html.slice(html.indexOf(close))
}
fs.writeFileSync(__dirname+'/index.html',html)
