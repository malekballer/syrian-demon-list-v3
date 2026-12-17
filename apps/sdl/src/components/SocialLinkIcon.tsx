interface SocialLinkIconProps {
  kind: string;
  size?: number;
}

const IMAGE_BRANDS: Record<string, string> = {
  aredl: '/aredl.png',
  pointercrate: '/pointercrate.png',
};

const BRAND_PATHS: Record<string, React.ReactNode> = {
  youtube: <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8M9.5 15.6V8.4l6.3 3.6-6.3 3.6Z" />,
  twitch: <path d="M11.6 4.7h1.7v5.2h-1.7V4.7Zm4.7 0H18v5.2h-1.7V4.7ZM6 0 1.7 4.3v15.4h5.1V24l4.3-4.3h3.4l6-5.7V0H6Zm14.6 11.1-3.4 3.4h-3.4l-3 3v-3H6.9V1.7h13.7v9.4Z" />,
  twitter: <path d="M18.2 2.3h3.3l-7.2 8.3 8.5 11.2h-6.7l-5.2-6.8-6 6.8H1.7l7.7-8.8-8.5-10.7h6.8l4.7 6.2 6.3-6.2Zm-1.2 17.5h1.8L7.1 4.1H5.1l11.9 15.7Z" />,
  x: <path d="M18.2 2.3h3.3l-7.2 8.3 8.5 11.2h-6.7l-5.2-6.8-6 6.8H1.7l7.7-8.8-8.5-10.7h6.8l4.7 6.2 6.3-6.2Zm-1.2 17.5h1.8L7.1 4.1H5.1l11.9 15.7Z" />,
  tiktok: <path d="M12.5 0c1.3 0 2.6 0 3.9 0 .1 1.5.6 3.1 1.8 4.2 1.1 1.1 2.7 1.6 4.2 1.8v4c-1.4 0-2.9-.3-4.2-1-.6-.2-1.1-.6-1.6-1 0 2.9 0 5.9 0 8.8-.1 1.4-.5 2.8-1.4 3.9-1.3 1.9-3.6 3.2-5.9 3.2-1.4.1-2.9-.3-4.1-1-2-1.2-3.4-3.4-3.6-5.7 0-.5 0-1 0-1.5.2-1.9 1.1-3.6 2.5-4.9 1.5-1.2 3.4-1.8 5.3-1.6.1 0 .3 0 .4.1v3.8c-.4-.1-.7-.1-1.1-.1-1.1 0-2.1.4-2.9 1.2-.8.8-1.2 2-1.1 3.2.1 1.1.8 2.1 1.9 2.6 1 .5 2.3.5 3.3 0 1-.5 1.6-1.5 1.7-2.7V.1h2.4Z" />,
  instagram: <path d="M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5Zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H7Zm5 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm5.5-2.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z" />,
  discord: <path d="M19.5 5.3A16 16 0 0 0 15.6 4l-.5 1a14 14 0 0 0-6.2 0L8.4 4A16 16 0 0 0 4.5 5.3C1.8 9.4 1.1 13.4 1.5 17.3A16 16 0 0 0 6.4 20l1.3-2.1c-.7-.3-1.4-.6-2-1l.5-.4a11.4 11.4 0 0 0 9.6 0l.5.4c-.7.4-1.3.8-2 1L15.6 20a16 16 0 0 0 4.9-2.7c.5-4.5-.6-8.4-1-12ZM8.6 15c-1 0-1.7-.9-1.7-2s.8-2 1.7-2 1.7.9 1.7 2-.7 2-1.7 2Zm6.8 0c-1 0-1.7-.9-1.7-2s.8-2 1.7-2 1.7.9 1.7 2-.7 2-1.7 2Z" />,
  spreadsheet: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18M15 3v18" /></>,
};

export function SocialLinkIcon({ kind, size = 18 }: SocialLinkIconProps) {
  const normalizedKind = kind === 'x' ? 'twitter' : kind;
  const imageSource = IMAGE_BRANDS[normalizedKind];
  if (imageSource) {
    return (
      <span
        aria-hidden="true"
        style={{
          display: 'inline-block',
          width: size,
          height: size,
          backgroundColor: 'currentColor',
          WebkitMaskImage: `url(${imageSource})`,
          WebkitMaskPosition: 'center',
          WebkitMaskRepeat: 'no-repeat',
          WebkitMaskSize: 'contain',
          maskImage: `url(${imageSource})`,
          maskPosition: 'center',
          maskRepeat: 'no-repeat',
          maskSize: 'contain',
        }}
      />
    );
  }
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill={normalizedKind === 'spreadsheet' ? 'none' : 'currentColor'} stroke={normalizedKind === 'spreadsheet' ? 'currentColor' : 'none'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {BRAND_PATHS[normalizedKind] ?? BRAND_PATHS.spreadsheet}
    </svg>
  );
}
