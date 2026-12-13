// From the project root: node prototype/editorial/build.cjs
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const inline = file => {
  const type = file.endsWith('.png') ? 'png' : 'jpeg';
  return 'data:image/'+type+';base64,'+fs.readFileSync(path.join(__dirname,file)).toString('base64');
};
const press = JSON.parse(read('../press/sources.json'));
for (const [key, source] of Object.entries(press)) {
  if (key === 'v') { delete press[key]; continue; }
  source.src = inline('../press/'+source.file);
}
const css = read('editorial.css')
  .replace('@woodcut',inline('../../generated_images/exec-7d538947-d111-42cb-87c4-c111ec753152.png'))
  .replace('@room',inline('../../web/public/study.jpg'));
const data = JSON.stringify(press).replace(/</g,'\\u003c');
const html = read('shell.html').replace('/*styles*/',()=>css)
  .replace('/*data*/',()=>data).replace('/*app*/',()=>read('journal.js'));
const destination = path.join(__dirname, '../../releases/0.25');
fs.mkdirSync(destination,{recursive:true});
fs.writeFileSync(path.join(destination,'Echoes-Web-0.25.html'),html);
console.log('0.25  ·  '+Math.round(Buffer.byteLength(html)/1024)+' KiB');
