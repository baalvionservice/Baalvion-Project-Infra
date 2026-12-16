import { site } from '@/config/site';

/** A link to the Chrome Web Store page. It shows nothing until site.extensionStore.live is true. */
export function AddToChrome({ className = 'btn btn-lg', label = 'Add to Chrome, free' }: { className?: string; label?: string }) {
  if (!site.extensionStore.live) return null;
  return <a href={site.extensionStore.url} className={className} target="_blank" rel="noopener noreferrer">{label}</a>;
}
