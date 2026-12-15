import {isPreview, previewRead, unavailable} from './preview';

export type Paragraph = {id:string; ordinal:number; original:string; translation:string|null; marked:boolean};
export type Credit = {url:string; publisher?:string; byline?:string};
export type Article = Credit & {id:string; url:string; title:string; coverage:string; paragraphs:Paragraph[]};
export type Visit = Credit & Paragraph & {revision:string; article_id:string; title:string; url:string; questions:string[]; visited_at:string};
export type Note = {id:string; body:string; paragraph_id:string|null; revision:string|null; title:string|null; turn_id:string|null;
  caption?:string|null; personal?:string|null; latest_thought?:string|null};
export type Link = {url:string; title:string; excerpt:string; reason:string; quote:string; revision:string|null;
  coverage?:string|null; first_paragraph?:string|null;
  paragraph_id:string|null; publisher:string; source_date:string; byline:string; kind:string; visited:boolean; image_url:string; image_caption:string};
export type IssueSummary = {id:string;question:string;title?:string;state:string;number?:number;
  lead_title?:string|null;shelf_readable?:boolean;saved?:boolean;saved_at?:string|null;resume_revision?:string|null;resume_paragraph?:string|null};
export type Issue = IssueSummary & { title:string; introduction:string; error:string; sources:Link[]; from_subscription?:boolean;
  collection?:boolean; translation_progress?:{done:number;total:number;more_sources:boolean};
  empty_reason?:'unselected'|'restricted'|'unavailable'|'no_results'|null;
  origin:string|null; origin_revision:string|null; previous_question:string; total_sources:number; search_query:string; needs_worker?:boolean};
export type Turn = {id:string; question:string; answer:string; paragraphs:{id:string; revision:string; original:string; title:string}[]; notes:{id:string; body:string}[]; saved_note:string|null};
export type RoomDecor = {light:'sun'|'rain'|'dusk';print:'none'|'cat'|'window';spot:'desk'|'shelf'};
export type Medium = 'audio'|'video';
export type MediaSummary = Credit & {id:string; title:string; medium:Medium; url:string; count:number; saved_at:string};
export type Bulletin = {key:string;day:string;today:boolean;title:string;publisher:string;intro:string;count:number};
export const sampleUrl='https://example.org/echoes/phase2';
export type Library = {is_guest?:boolean;guest_expires_at?:string;capabilities?:{registration:boolean;guest?:boolean;shared_budget:boolean;scheduled:boolean};can_invite?:boolean;bulletin?:{feature:Bulletin|null}|null;media?:MediaSummary[]; profile:{taste:string;onboarding_complete:boolean;room_light:RoomDecor['light'];room_print:RoomDecor['print'];print_spot:RoomDecor['spot']}|null; visits:Visit[]; notes:Note[]; issues:IssueSummary[]; turns:{id:string;question:string;has_moment:boolean}[]; placements:{spot:string;paragraph_id:string;revision:string;original:string}[]};
export async function api<T>(path:string,method='GET',data?:unknown):Promise<T>{
  if(isPreview){
    if(method!=='GET') throw new Error(unavailable);
    return previewRead(path) as T;
  }
  const response=await fetch('/api/'+path,{method,headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});
  if(!response.ok){
    const payload=await response.json().catch(()=>null);
    if(response.status===401 && !(path==='session' && method==='POST')) window.dispatchEvent(new CustomEvent('echoes-sign-out',
      {detail:{registration:payload?.registration,guest:payload?.guest}}));
    throw new Error(typeof payload?.detail==='string'?payload.detail:'服务暂不可用，请稍后重试。');
  }
  return response.json();
}
export function go(path:string){location.hash='#/'+path;}
export function sourceName(url:string){try{return new URL(url).hostname.replace(/^www\./,'');}catch{return url;}}
export function jump(revision:string,id:string){go('read/'+revision+'/'+id);}
export type Run = (fn:()=>Promise<void>)=>void;
