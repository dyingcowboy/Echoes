import type {Conversation} from './talk';

export async function streamReply(body:{question:string;anchor:string|null;previous:string|null},
  update:(text:string)=>void):Promise<Conversation>{
  const response=await fetch('/api/dialogue?stream=true',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body)});
  if(response.status===401)window.dispatchEvent(new Event('echoes-sign-out'));
  if(!response.ok || !response.body){
    const payload=await response.json().catch(()=>null);
    throw new Error(typeof payload?.detail==='string'?payload.detail:'暂时无法开始对谈。');
  }
  const reader=response.body.getReader(), decoder=new TextDecoder();
  let buffer='',answer='';
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      buffer+=decoder.decode(value,{stream:true});
      const lines=buffer.split('\n');
      buffer=lines.pop()!;
      for(const line of lines){
        if(!line.trim())continue;
        const event=JSON.parse(line);
        if(event.error)throw new Error(event.error);
        if(event.delta){answer+=event.delta;update(answer);}
        if(event.turn)return event.turn;
      }
    }
    throw new Error('对谈连接中断，请重新打开历史核对。');
  }finally{reader.releaseLock();}
}
