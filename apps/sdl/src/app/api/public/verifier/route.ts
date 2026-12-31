import { getSdlData } from '@/lib/sdl-data';
import { AREDL_LEVEL_URL, verifierName, type AredlLevel } from '@/lib/aredl';

export async function GET(request: Request) {
  const id = Number(new URL(request.url).searchParams.get('id'));
  if (!Number.isSafeInteger(id) || id <= 0) return Response.json({}, {status:400});
  const level = (await getSdlData()).levels.find(l => l.gd_level_id === id);
  if (!level) return Response.json({}, {status:404});
  let verifier = level.verifier?.trim() || null;
  if (!verifier || verifier.toLowerCase() === 'unknown') {
    try {
      const result = await fetch(AREDL_LEVEL_URL + '/' + id, {
        next:{revalidate:3600}, signal:AbortSignal.timeout(5000),
      });
      if (!result.ok) return Response.json({}, {status:502});
      const detail: AredlLevel = await result.json();
      verifier = Number(detail.level_id) === id ? verifierName(detail) : null;
    } catch { return Response.json({}, {status:502}); }
  }
  return Response.json({verifier}, {headers:{'Cache-Control':'public, max-age=60'}});
}
