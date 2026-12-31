export function youtubeId(value: string) {
  if (!URL.canParse(value)) return;
  const url = new URL(value);
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const parts = url.pathname.split('/');
  const id = host === 'youtu.be' ? parts[1]
    : host === 'youtube.com' && parts[1] === 'watch' ? url.searchParams.get('v')
    : host === 'youtube.com' && ['live','shorts','embed'].includes(parts[1]) ? parts[2] : '';
  if (id && /^[\w-]{11}$/.test(id)) return id;
}

