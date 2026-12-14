import React,{useState} from 'react';
import {creditText} from './credit';
import {type Library} from './data';
import {Glyph} from './print';
import {cloudTest} from './preview';

const states:Record<string,string>={running:'编选中',paused:'已暂停',partial:'待补充',failed:'可重试',empty:'未找到材料'};
export function StudyCollections({library,section}:{library:Library;section:'issues'|'media'}){
  const [query,setQuery]=useState('');
  const issues=section==='issues';
  const rows=issues ? library.issues.map((item,i)=>({
    id:item.id,href:'#/issue/'+item.id+'?from=study',title:item.title||item.question,
    detail:item.title?item.question:'',label:'第 '+(item.number??(library.issues.length-i))+' 期'+(item.saved?' · 已在书架':'')+(states[item.state]?' · '+states[item.state]:'')
  })) : (library.media||[]).map(item=>({
    id:item.id,href:'#/media/'+item.id,title:item.title,detail:creditText(item,item.medium),
    label:(item.medium==='audio'?'音频':'视频')+' · '+(item.count?item.count+' 条字幕':'已存链接')
  }));
  const hits=rows.filter(item=>(item.title+' '+item.detail+' '+item.label).toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="study-collection">
    <h2>{issues?'往期专题':'音视频收藏'} <small>{rows.length}</small></h2>
    {rows.length>0&&<input type="search" aria-label="查找收藏" placeholder={issues?'搜索刊名或当时的问题':'搜索节目或来源'} value={query} onChange={e=>setQuery(e.target.value)}/>}
    {hits.map(item=><a href={item.href} key={item.id}>
      <span><small>{item.label}</small><strong>{item.title}</strong>{item.detail&&<span>{item.detail}</span>}</span><Glyph name="arrow"/>
    </a>)}
    {!hits.length&&<p>{rows.length?'没有匹配的记录。':cloudTest?'当前没有测试记录。':issues?'在漫游提一个问题，编好的专题会留在这里。':'解析音视频后，点「存入书房」即可收藏链接和字幕。'}</p>}
    <a className="collection-start" href={issues?'#/roam':'#/media'}>{cloudTest?(issues?'返回样文':'收藏测试链接'):issues?'去漫游提问':'解析音视频'} <Glyph name="arrow"/></a>
  </section>;
}
