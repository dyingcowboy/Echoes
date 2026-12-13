import type {Medium} from './data';

export function youtubeId(url:string) {
  try {
    const u=new URL(url);
    if(!/^(?:youtu\.be|(?:www\.|m\.|music\.)?youtube\.com|www\.youtube-nocookie\.com)$/.test(u.hostname))return '';
    const key=u.hostname==='youtu.be'?u.pathname.split('/')[1]:u.searchParams.get('v')||u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/]+)/)?.[1];
    return key && /^[\w-]{11}$/.test(key)?key:'';
  } catch{return '';}
}
export function detectMedia(url:string):Medium|undefined {
  try {
    const u=new URL(url);
    if(youtubeId(url)||/\.(mp4|mov|webm|m4v|srt|vtt)$/i.test(u.pathname)||/(^|\.)(youtube\.com|youtu\.be|vimeo\.com|bilibili\.com)$/.test(u.hostname))return 'video';
    if(/\.(mp3|wav|aac|flac|m4a|opus|ogg)$/i.test(u.pathname)||/^(podcasts\.apple\.com|open\.spotify\.com|soundcloud\.com|share\.transistor\.fm|www\.xiaoyuzhoufm\.com)$/.test(u.hostname))return 'audio';
  }catch{/* Not a URL. */}
}
export function mediaLink(url:string,medium:Medium,title='',issue='',publisher='',byline=''){
  const params=new URLSearchParams({url,medium});
  if(title)params.set('title',title);
  if(issue)params.set('issue',issue);
  if(publisher)params.set('publisher',publisher);
  if(byline)params.set('byline',byline);
  return '#/media?'+params;
}
