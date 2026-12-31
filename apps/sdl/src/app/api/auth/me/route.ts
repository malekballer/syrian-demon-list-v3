import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { resolveAuthPlayer } from '@/lib/auth-player';

export async function GET() {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {},
        },
      }
    );

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ user: null });
    }

    const resolved = await resolveAuthPlayer(user);
    if (!resolved) return NextResponse.json({ user: null }, { status: 403 });
    return NextResponse.json({
      user: {
        id: resolved?.id || user.id,
        auth_uid: user.id,
        username: resolved?.username || user.user_metadata?.full_name || 'Player',
        avatarUrl: resolved?.avatar_url || user.user_metadata?.avatar_url || null,
        isEditor: resolved?.isEditor || false,
        isAdmin: resolved?.isAdmin || false,
        governorate: resolved?.governorate || null,
        bio: resolved?.bio ?? null,
        socials: resolved?.socials ?? {},
        disable_bg_pattern: resolved?.disable_bg_pattern ?? false,
        staffRoles: resolved?.staff_roles ?? [],
        permissions: resolved?.permissions ?? [],
      },
    });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ user: null, error: message }, { status: 500 });
  }
}
