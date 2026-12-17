export type VideoPlatform = 'youtube' | 'medal' | 'tiktok' | 'twitch' | 'vimeo' | 'other';

const YOUTUBE_PATH = 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z';
const TIKTOK_PATH = 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.97-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.67 2.58-4.87 1.46-1.2 3.41-1.8 5.29-1.63.13.02.26.04.38.07V13.8c-.36-.07-.73-.1-.1-.1-1.07.02-2.12.43-2.88 1.18-.84.83-1.24 2.03-1.09 3.2.14 1.13.84 2.12 1.86 2.64 1.02.52 2.27.5 3.26-.04.99-.54 1.63-1.57 1.69-2.7.01-3.61.01-7.21.01-10.82z';
const TWITCH_PATH = 'M11.571 4.714h1.715v5.143h-1.715zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z';
const VIMEO_PATH = 'M23.977 6.416c-.105 2.338-1.739 5.543-4.894 9.609-3.268 4.247-6.026 6.37-8.29 6.37-1.409 0-2.578-1.294-3.553-3.881L5.322 11.4C4.603 8.816 3.834 7.522 3.01 7.522c-.179 0-.806.378-1.881 1.132L0 7.197c1.185-1.044 2.351-2.084 3.501-3.128C5.08 2.701 6.266 1.984 7.055 1.91c1.867-.18 3.016 1.1 3.447 3.838.465 2.953.789 4.789.971 5.507.539 2.45 1.131 3.674 1.776 3.674.502 0 1.256-.796 2.265-2.385 1.004-1.589 1.54-2.797 1.612-3.628.144-1.371-.395-2.061-1.614-2.061-.574 0-1.167.121-1.777.391 1.186-3.868 3.434-5.757 6.762-5.637 2.473.06 3.628 1.664 3.48 4.797z';
const PLAY_PATH = 'M8 5v14l11-7z';

export function getVideoPlatform(url: string | null | undefined): VideoPlatform {
  if (!url) return 'other';
  const lower = url.toLowerCase();
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('medal.tv')) return 'medal';
  if (lower.includes('tiktok.com')) return 'tiktok';
  if (lower.includes('twitch.tv')) return 'twitch';
  if (lower.includes('vimeo.com')) return 'vimeo';
  return 'other';
}

export function getVideoPlatformTitle(url: string | null | undefined): string {
  switch (getVideoPlatform(url)) {
    case 'youtube': return 'Watch on YouTube';
    case 'medal': return 'Watch on Medal';
    case 'tiktok': return 'Watch on TikTok';
    case 'twitch': return 'Watch on Twitch';
    case 'vimeo': return 'Watch on Vimeo';
    default: return 'Watch Video';
  }
}

export function getVideoIconPath(url: string | null | undefined): string {
  switch (getVideoPlatform(url)) {
    case 'youtube': return YOUTUBE_PATH;
    case 'tiktok': return TIKTOK_PATH;
    case 'twitch': return TWITCH_PATH;
    case 'vimeo': return VIMEO_PATH;
    default: return PLAY_PATH;
  }
}

export function getVideoIconComponent(url: string | null | undefined): React.ReactNode {
  const platform = getVideoPlatform(url);
  if (platform === 'medal') {
    return (
      <span
        style={{
          display: 'inline-block',
          width: '20px',
          height: '20px',
          backgroundColor: 'currentColor',
          WebkitMaskImage: 'url(/assets/medal.png)',
          maskImage: 'url(/assets/medal.png)',
          maskSize: 'contain',
          maskRepeat: 'no-repeat',
          maskPosition: 'center',
        }}
        aria-label="Medal"
      />
    );
  }
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d={getVideoIconPath(url)} /></svg>;
}
