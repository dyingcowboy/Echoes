import React, {useEffect, useState} from 'react';
import './talkCompanion.css';

// Clip coordinates and joint positions share the 896 × 448 print's coordinate system.
// Adjacent pieces overlap along the fur so the book and paws stay perfectly still.
const pieces = {
  body: 'M0 448V220H153Q228 183 347 194L380 169H643L775 300Q815 308 896 268V448Z',
  face: 'M85 220V96L155 77L212 61L234 2H259L288 55L341 69H417V181L353 195Q262 261 153 222Z',
  leftEar: 'M102 0H225V63L205 86L131 110H102Z',
  rightEar: 'M272 0H363V75L298 82L274 65Z',
  tail: 'M765 302L765 232L818 191H896V293Q812 328 765 302Z',
  bend: 'M685 148L764 127L849 197L778 249L684 182Z',
  tip: 'M689 162V42H874V145L782 150L709 175Z',
  stars: 'M419 32H612V155H419Z',
};

export function TalkCompanion({listening}:{listening:boolean}) {
  const [petted,setPetted]=useState(false);
  useEffect(()=>{
    if(!petted)return;
    const timer=window.setTimeout(()=>setPetted(false),1250);
    return ()=>window.clearTimeout(timer);
  },[petted]);

  function piece(part:keyof typeof pieces) {
    return <use href="#ulysses-print" clipPath={`url(#ulysses-${part})`}/>;
  }
  return <button type="button" className="partner-print" aria-label="摸摸尤利西斯" title="摸摸尤利西斯"
    data-listening={listening} data-petted={petted} onClick={()=>setPetted(true)}>
    <svg aria-hidden="true" viewBox="0 0 896 448">
      <defs>
        <image id="ulysses-print" href="/ulysses-listening.webp" width="896" height="448"/>
        {Object.entries(pieces).map(([part,d])=>
          <clipPath key={part} id={'ulysses-'+part}><path d={d}/></clipPath>)}
        <clipPath id="ulysses-eyes">
          <path d="M192 115Q217 94 245 124Q218 146 192 115ZM284 116Q290 91 326 99Q317 129 284 116Z"/>
        </clipPath>
      </defs>
      <g className="cat-tail">
        {piece('tail')}
        <g className="cat-bend">
          {piece('bend')}
          <g className="cat-tip">{piece('tip')}</g>
        </g>
      </g>
      {piece('body')}
      <g className="cat-head">
        <g className="cat-ear-left">{piece('leftEar')}</g>
        <g className="cat-ear-right">{piece('rightEar')}</g>
        {piece('face')}
        <g clipPath="url(#ulysses-eyes)" fill="#181719">
          <g className="cat-lids">
            <path d="M185 65H331V68Q307 98 280 87L250 97Q222 105 185 87Z"/>
            <path d="M193 90Q221 104 246 98M282 88Q307 94 326 74" stroke="#b09169" strokeWidth="3" fill="none"/>
          </g>
          <path className="cat-lower-lids" d="M185 128Q222 147 250 136L280 126Q308 138 331 106V155H185Z"/>
        </g>
      </g>
      <g className="cat-stars">{piece('stars')}</g>
    </svg>
  </button>;
}
