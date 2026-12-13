import React from 'react';
import {sourceName,type Credit,type Medium} from './data';
import {pressSources} from './pressArt';
import {youtubeId} from './links';

const authors={p:'Amy Taubin',c:'Nate Chinen',n:'Richard Brody',b:'Phil Hoad'};
export function attribution(item:Credit,medium:Medium|'text'='text'){
  const key=(Object.keys(authors) as (keyof typeof authors)[]).find(k=>pressSources[k].articleUrl===item.url);
  const publisher=key?pressSources[key].publisher:youtubeId(item.url)?'YouTube':item.publisher||sourceName(item.url);
  const author=key?authors[key]:item.byline?.trim();
  if(author&&/^(translated by |translator[：:]|译者[：:]|interviewed by|interview by|采访[：:]|受访者[：:]|主持 )/i.test(author)){
    return {publisher,author};
  }
  const role=medium==='audio'?'主创':medium==='video'?(youtubeId(item.url)?'频道':'发布者'):'作者';
  return {publisher,author:role+' '+(author||'未署名')};
}
export function creditText(item:Credit,medium:Medium|'text'='text'){
  const {publisher,author}=attribution(item,medium);
  return publisher+' · '+author;
}
export function Byline({item,medium='text'}:{item:Credit;medium?:Medium|'text'}){
  const {publisher,author}=attribution(item,medium);
  return <a className="byline" href={item.url} target="_blank" rel="noreferrer" title={item.url}>
    <i>{publisher}</i> · <span>{author} ↗</span>
  </a>;
}
