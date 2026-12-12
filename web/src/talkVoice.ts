import {useEffect,useRef,useState} from 'react';

type SpeechInput = {
  lang:string; continuous:boolean; interimResults:boolean;
  onresult:((event:{resultIndex:number;results:ArrayLike<{isFinal:boolean;0:{transcript:string}}>})=>void)|null;
  onend:(()=>void)|null; onerror:((event:{error:string})=>void)|null;
  start:()=>void; stop:()=>void; abort:()=>void;
};
type SpeechWindow = Window & {SpeechRecognition?:new()=>SpeechInput;webkitSpeechRecognition?:new()=>SpeechInput};
type VoicePhase = 'idle'|'dictating'|'listening'|'waiting'|'speaking';

export function useTalkVoice(onDraft:(text:string)=>void,onMessage:(text:string)=>Promise<string|null>){
  const [phase,setPhase]=useState<VoicePhase>('idle'),[notice,setNotice]=useState('');
  const input=useRef<SpeechInput|null>(null),generation=useRef(0),speaking=useRef(false);
  const handlers=useRef({onDraft,onMessage});
  handlers.current={onDraft,onMessage};

  function end(){
    generation.current++;
    const mic=input.current;
    input.current=null;
    if(mic){mic.onend=null;mic.onerror=null;mic.onresult=null;mic.abort();}
    if(speaking.current){speaking.current=false;window.speechSynthesis?.cancel();}
    setPhase('idle');
  }

  useEffect(()=>{
    const hide=()=>{if(document.hidden)end();};
    window.addEventListener('pagehide',end);
    document.addEventListener('visibilitychange',hide);
    return ()=>{window.removeEventListener('pagehide',end);document.removeEventListener('visibilitychange',hide);end();};
  },[]);

  function start(mode:'dictation'|'call'){
    end();setNotice('');
    const browser=window as SpeechWindow;
    const Recognition=browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if(!Recognition || (mode==='call' && (!window.speechSynthesis || !window.SpeechSynthesisUtterance))){
      setNotice(mode==='call'?'这个浏览器暂时接不了语音通话。可以继续打字聊。':'这个浏览器暂不支持听写，可以用系统键盘的麦克风。');
      return;
    }
    const session=generation.current;
    function fail(message:string){if(generation.current===session){end();setNotice(message);}}
    function listen(){
      if(generation.current!==session || !Recognition)return;
      const mic=new Recognition();
      input.current=mic;
      mic.lang='zh-CN';mic.continuous=false;mic.interimResults=false;
      let transcript='';
      mic.onresult=event=>{
        for(let i=event.resultIndex;i<event.results.length;i++){
          if(event.results[i].isFinal)transcript+=event.results[i][0].transcript;
        }
      };
      mic.onerror=({error})=>fail(error==='not-allowed' || error==='service-not-allowed'?'未获得麦克风权限。允许后可以再试。':
        error==='no-speech'?'没听清，再点一次试试。':'语音暂时不可用，可以继续打字聊。');
      mic.onend=async()=>{
        if(generation.current!==session)return;
        input.current=null;
        const line=transcript.trim();
        if(!line){fail('没听清，再点一次试试。');return;}
        if(mode==='dictation'){handlers.current.onDraft(line);setPhase('idle');return;}
        if(line.length>500){handlers.current.onDraft(line);fail('这段话比较长，已放进输入框，编辑后再发送。');return;}
        try{
          setPhase('waiting');
          const answer=await handlers.current.onMessage(line);
          if(generation.current!==session)return;
          if(!answer){end();return;}
          const utterance=new SpeechSynthesisUtterance(answer);
          utterance.lang='zh-CN';
          utterance.onend=()=>{if(generation.current===session){speaking.current=false;listen();}};
          utterance.onerror=()=>fail('声音播放中断，文字回复已留在对谈里。');
          speaking.current=true;setPhase('speaking');window.speechSynthesis.speak(utterance);
        }catch(error){fail(error instanceof Error?error.message:'通话中断，请重试。');}
      };
      try{setPhase(mode==='dictation'?'dictating':'listening');mic.start();}
      catch{fail('无法打开麦克风，可以继续打字聊。');}
    }
    listen();
  }
  const inCall=phase==='listening' || phase==='waiting' || phase==='speaking';
  return {phase,inCall,notice,start,end,clearNotice:()=>setNotice(''),finishDictation:()=>input.current?.stop()};
}
