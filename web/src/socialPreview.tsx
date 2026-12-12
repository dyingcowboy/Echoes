export function SocialPreview({title, description}: {title:string; description:string}) {
  return <details className="social-preview">
    <summary><strong>{title}</strong> <small>敬请期待</small></summary>
    <p>{description}</p>
  </details>;
}
