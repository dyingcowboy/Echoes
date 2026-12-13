import React, {useState} from 'react';
import sources from '../../prototype/press/sources.json';

const photos = {
  p: new URL('../../prototype/press/film-comment-paterson.jpg', import.meta.url).href,
  b: new URL('../../prototype/press/guardian-blood-simple.jpg', import.meta.url).href,
  c: new URL('../../prototype/press/criterion-llewyn-essay.jpg', import.meta.url).href,
  n: new URL('../../prototype/press/new-yorker-paterson.jpg', import.meta.url).href,
  v: new URL('../../prototype/press/criterion-llewyn-cover.jpg', import.meta.url).href
};
export {sources as pressSources};

export function PressArt({url, imageUrl, caption, readHref, open, thumbnail}: {
  url: string; imageUrl?: string; caption?: string; readHref?: string; open?: () => void; thumbnail?: boolean
}) {
  const key = (Object.keys(sources) as (keyof typeof sources)[]).find(id => sources[id].articleUrl === url);
  const photo = key && sources[key];
  const [failed, setFailed] = useState('');
  const src = key ? photos[key] : imageUrl;
  // The entire continuation row is one link. Keep its thumbnail non-interactive.
  if (thumbnail) return src && failed!==src
    ? <img className="read-thumb" src={src} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(src)}/>
    : null;
  function readingLink(art: React.ReactNode) {
    if (readHref) return <a href={readHref} aria-label="从配图打开选读">{art}</a>;
    if (open) return <button type="button" className="press-open" onClick={open} aria-label="从配图打开选读">{art}</button>;
    return art;
  }
  if (!src || failed === src) return <figure className="press-art press-vignette">
    {readingLink(<span aria-hidden="true"/>)}<figcaption>AI 插画 · 回响</figcaption>
  </figure>;
  const label = photo ? [photo.kind, photo.publisher, photo.credit].filter(Boolean).join(' · ') : caption;
  return <figure className="press-art">
    {readingLink(<img alt={photo?.alt || caption || '原刊配图'} src={src} referrerPolicy="no-referrer" onError={() => setFailed(src)}/>)}
    <figcaption><a href={photo?.imageUrl || imageUrl} rel="noreferrer" target="_blank">{label || '原刊配图'}</a></figcaption>
  </figure>;
}
