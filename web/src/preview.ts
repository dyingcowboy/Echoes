/// <reference types="vite/client" />
import type {Article, Library} from './data';
import sources from '../../prototype/press/sources.json';

export const isPreview = import.meta.env.MODE === 'vercel-preview';
export const invitedPreview = import.meta.env.MODE === 'phase4';
export const cloudAI = invitedPreview || import.meta.env.MODE === 'phase3';
export const cloudTest = cloudAI || import.meta.env.MODE === 'phase2';
export const physicalEditions = !isPreview && (!cloudTest || invitedPreview);
export const unavailable = '试读版未连接私人书房和 AI 服务，请在本机版使用此功能。';

// Keep the sample separate from the reader's library, even when a private URL is pasted.
export function previewRead(path:string):unknown {
  if (path === 'library') return {
    profile:{onboarding_complete:true,taste:'',room_light:'sun',room_print:'none',print_spot:'desk'},
    visits:[],notes:[],turns:[],placements:[],issues:[],media:[]
  } satisfies Library;
  if (path === 'study/topics' || path === 'wiki') return [];
  if (path === 'articles/paterson') {
    const article:Article = {
      id:'paterson',url:sources.p.articleUrl,title:'开往诗里的公交车',publisher:'回响',coverage:'sample',
      paragraphs:[
        ['At the first stop, a man folds his newspaper along yesterday’s crease.',
         '第一站，一个男人沿着昨天的折痕，把报纸折起来。'],
        ['On Tuesday he sits across the aisle. The same page catches the morning light.',
         '星期二，他坐到了过道另一边。同一页报纸接住了晨光。'],
        ['The driver knows this route by heart. What he writes down is the light.',
         '司机早已熟记这条路线。他在本子上记下的，是那束光。']
      ].map(([original,translation],ordinal)=>({id:'sample-'+ordinal,ordinal,original,translation,marked:false}))
    };
    return {...article,notes:[],notice:'回响为试读创作的双语短文。上方链接通往 Film Comment 的导演访谈。'};
  }
  throw new Error(unavailable);
}
