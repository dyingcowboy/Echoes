// pnpm --dir web run build && node prototype/editorial/integrated.cjs
// Replay the actual trial bundle without a server, an account, or a microphone.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),dist=path.join(root,'web/dist');
const read=(file)=>fs.readFileSync(file,'utf8');
const local=(name)=>read(path.join(__dirname,name));
const index=read(path.join(dist,'index.html'));
const source=read(path.join(dist,index.match(/src="(\/assets\/[^"]+\.js)"/)[1]));
const theme=read(path.join(dist,'first-visit.css'));
const styles=theme+read(path.join(dist,index.match(/href="(\/assets\/[^"]+\.css)"/)[1]));
const image=(file)=>'data:image/'+(file.endsWith('jpg')?'jpeg':file.split('.').pop())+';base64,'+fs.readFileSync(path.join(dist,file)).toString('base64');
const assets=/\/(?:assets\/[\w.-]+|study-portrait|study|ulysses|reading-vignette|douban-collage|culture-characters)\.(?:jpg|webp|png)/g;
const catalog=local('journal.js');
const samples=catalog.slice(catalog.indexOf('const pages='),catalog.indexOf('const seed='));
const survey=execFileSync('.venv/bin/python',['-c',String.raw`
import re,base64
from echoes.onboarding import survey_template
source, media = survey_template()
def inline(m):
    mime, data = media[m[1]]
    # Large background sheets for the former app shell aren't used by first visit.
    if len(data)>2000000: return 'data:,'
    return 'data:'+mime+';base64,'+base64.b64encode(data).decode()
print(re.sub(r'/initial-art/([a-f0-9]+)',inline,source))
`],{cwd:root,env:{...process.env,PYTHONPATH:'server'},encoding:'utf8',maxBuffer:28*1024*1024})
  .replace('<link rel="stylesheet" href="/first-visit.css">',()=>'<style>'+theme+'</style><script>window.fetch=parent.fetch</script>')
  .replace("new URLSearchParams(location.search).get('start')==='portrait'","window.frameElement.title==='文化画像'")
  .replace('Object.assign(data,__READER_CARDS__)','Object.assign(data,parent.previewCards())')
  .replace('path},location.origin);', "path},parent.location.origin==='null'?'*':parent.location.origin);")
  .replace(assets,image);
const script=source.replaceAll('import.meta.url','location.href')
  .replace(/src:`\/initial-visit\.html\?start=`\+\(\w+\?`onboarding`:`portrait`\)/,'srcDoc:previewSurvey')
  .replace(assets,image);
assert.ok(script.includes('srcDoc:previewSurvey')&&!script.includes('/initial-visit.html'));
const inline=`(function(){
const press=${local('../press/sources.json')};
${samples}
${local('preview-data.js')}
window.previewCards=()=>({portrait,portraitHistory18:[]});
const previewSurvey=${JSON.stringify(survey)};
(function(){${script}})();
})();`;
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">
<title>回响 · 离线样刊</title><style>${styles.replace(assets,image)}
.preview-note{text-align:center;padding:6px 8px;background:#eee9de;font:13px/1.5 var(--serif)}
body:has(.reader-page,.room-stage,.talk-sheet,.survey) .preview-note{display:none}
</style></head><body>
<div class="preview-note">离线样刊 · 四篇短摘与模拟对谈，刷新重置　<a href="#/welcome">体验初访 ↗</a></div>
<div id="root"></div><script>${inline.replace(/<\/script/gi,'<\\/script')}</script></body></html>`;
const out=path.join(root,'releases/0.25/Echoes-Integrated-0.25.html');
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,html);
console.log(path.basename(out),Math.ceil(Buffer.byteLength(html)/1024),'KiB');
