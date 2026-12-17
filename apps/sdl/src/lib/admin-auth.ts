import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { resolvePlayerFromAuthUser } from './auth-player';
import { hasPermission } from './permissions';

type ResolvedAuthPlayer = NonNullable<Awaited<ReturnType<typeof resolvePlayerFromAuthUser>>>;

export async function requirePermission(permission: string): Promise<
  { response: NextResponse } | { player: ResolvedAuthPlayer }
> {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cookiesToSet) {
          try { cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); } catch {}
        },
      },
    }
  );
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const player = await resolvePlayerFromAuthUser(user);
  if (!player) return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  if (!hasPermission(player.permissions, permission)) {
    return { response: NextResponse.json({ error: `Access Denied: ${permission} permission required.` }, { status: 403 }) };
  }
  return { player };
}
