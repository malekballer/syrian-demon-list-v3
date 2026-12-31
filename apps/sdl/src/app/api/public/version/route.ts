import { publicVersion } from '@/lib/public-version';

export async function GET(request: Request) {
  const scope = new URL(request.url).searchParams.get('scope');
  if (scope !== 'list' && scope !== 'leaderboard' && scope !== 'home') return new Response(null, { status: 400 });
  return Response.json({ version: await publicVersion(scope) }, { headers: { 'Cache-Control': 'no-store' } });
}
