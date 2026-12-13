import type {Article, Library} from './data';

export type ReadingTrail = {question:string; href:string; source:string} | {question:string; paragraphId:string};
type Archive = Pick<Library,'issues'|'visits'>;

// A previous question should open a new angle, not just echo a title.
function relatedIssue(text:string, issues:Archive['issues'], origin:string, from?:string) {
  for (const issue of issues) {
    const q=issue.question.trim();
    if (issue.state!=='ready' || issue.id===from || q===origin || q.length>85 ||
        !/[?？]$/.test(q) || text.includes(q)) continue;
    const works=q.match(/《[^《》\n]{2,40}》/g) || [];
    const angle=q.replace(/《[^《》]+》/g,'').replace(/[\s，。？！、]/g,'');
    if (angle.length>=9 && works.some(title=>text.includes(title)) && works.some(title=>!text.includes(title))) {
      return {question:q,href:'#/issue/'+issue.id,source:'往期专题'};
    }
  }
}

// A different publication can ask a more interesting question than a prompt.
// Keep its original wording and link to that exact paragraph. Only match
// explicit work titles or a distinctive quoted phrase, never a broad keyword.
function relatedPassage(article:Article, text:string, visits:Archive['visits'], origin:string) {
  const reference=/《[^《》\n]{2,40}》|“[^“”\n]{6,48}”|「[^「」\n]{6,48}」/g;
  const references=new Set(text.match(reference));
  if (!references.size) return;
  for (const v of visits) {
    if (v.revision===article.id || v.url===article.url || !v.original.includes('？')) continue;
    for (const match of v.original.matchAll(/(?:^|[。？！\n])\s*([^。？！\n]{12,75}？)/g)) {
      const q=match[1];
      if(q===origin || text.includes(q) || !/为何|为什么|怎么|怎样|如何|何以|哪里|哪一|谁|难道/.test(q))continue;
      if(q.replace(reference,'').length>=10 && q.match(reference)?.some(ref=>references.has(ref))) {
        return {question:q,href:'#/read/'+v.revision+'/'+v.id,source:v.publisher || v.title};
      }
    }
  }
}

// Editorial questions require the detail itself in the same passage as the work.
// Never send text or open a paid search just because someone reached the end.
const editorial = [
  {work:/帕特森|\bPaterson\b/i, detail:/公交|巴士|\bbus(es)?\b/i, motif:/诗|\bpoe(?:m|ms|try|t)\b/i,
    question:'把《帕特森》里的诗印在纸上，还能读出公交车走走停停的节奏吗？'},
  {work:/醉乡民谣|\bLlewyn Davis\b/i, detail:/\bFare Thee Well\b|\bDink['’]s Song\b/i, motif:/独唱|合唱|二重唱|搭档|\b(duet|solo|partner)\b/i,
    question:'《醉乡民谣》里的《Fare Thee Well》从二重唱变成独唱，缺席的那个声音还听得见吗？'},
  {work:/血迷宫|\bBlood Simple\b/i, detail:/预告片|\btrailer\b/i, motif:/筹款|投资|筹资|筹钱|\b(investors?|money|financing)\b/i,
    question:'科恩兄弟为筹钱先拍了《血迷宫》的预告片，哪些镜头后来留在了正片里？'}
];

export function readingTrail(article:Article, archive:Archive, question:string, from?:string):ReadingTrail|null {
  if (!['full','supplied'].includes(article.coverage)) return null;
  const passages=article.paragraphs.map(p=>({p,text:p.original+'\n'+(p.translation||'')}));
  const body=passages.map(line=>line.text).join('\n');
  const origin=question.trim();
  const related=relatedPassage(article,body,archive.visits,origin) || relatedIssue(body,archive.issues,origin,from);
  if (related) return related;
  for (const {p,text} of passages.sort((a,b)=>Number(b.p.marked)-Number(a.p.marked))) {
    const angle=editorial.find(({work,detail,motif,question})=>
      work.test(text) && detail.test(text) && motif.test(text) && question!==origin && !body.includes(question));
    if (angle) return {question:angle.question,paragraphId:p.id};
  }
  return null;
}
