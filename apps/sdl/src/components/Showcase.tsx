import { getEmbedUrl } from '@/lib/sdl-data';
import { T } from './Language';

export function Showcase({ link }: { link: string }) {
  const src = getEmbedUrl(link);
  if (src) return (
    <iframe key={src} loading="lazy" className="video" id="videoframe" src={src}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowFullScreen style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
  );
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
      {/^https?:\/\//i.test(link)
        ? <a href={link} target="_blank" rel="noopener noreferrer"><T text="Watch video"/></a>
        : <T text="No showcase video available"/>}
    </div>
  );
}
