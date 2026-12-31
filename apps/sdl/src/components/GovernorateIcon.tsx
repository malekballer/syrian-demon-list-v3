import icons from '@/lib/governorate-icons.json';
import { governorates } from '@/lib/governorates';

// Filled governorate symbols from https://meayar.sy/icons (24 × 24).
export default function GovernorateIcon({ name, size = 18 }: { name?: string | null; size?: number }) {
  const key = governorates[name?.trim().toLowerCase() || ''];
  const paths = icons[key as keyof typeof icons];
  if (!Array.isArray(paths)) return null;
  return <svg data-governorate={key} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
    fill="currentColor" style={{ display:'inline-block', verticalAlign:'middle', flexShrink:0, marginInlineEnd:4 }}>
    {paths.map((path, index) => <path key={index} d={path.d} fillRule={'fillRule' in path ? 'evenodd' : 'nonzero'} />)}
  </svg>;
}
