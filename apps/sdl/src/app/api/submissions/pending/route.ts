import { pendingRecords } from '@/lib/records';
import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { resolveAuthPlayer } from '@/lib/auth-player';
import { hasPermission } from '@/lib/permissions';

export async function GET() {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() { return cookieStore.getAll(); },
          setAll() {},
        },
      }
    );

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const resolved = await resolveAuthPlayer(user);
    if (!resolved || !hasPermission(resolved.permissions, 'review_queue')) {
      return NextResponse.json({ error: 'Access Denied: Editor permissions required.' }, { status: 403 });
    }

    return NextResponse.json({ success: true, submissions: await pendingRecords() });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
