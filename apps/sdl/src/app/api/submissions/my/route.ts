import { personalRecords } from '@/lib/records';
import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getSupabaseAdmin } from '@arab-gd/shared';
import { resolvePlayerFromAuthUser } from '@/lib/auth-player';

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
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) =>
                cookieStore.set(name, value, options)
              );
            } catch {}
          },
        },
      }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const player = await resolvePlayerFromAuthUser(user);
    if (!player) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const admin = getSupabaseAdmin();
    const [submissionsResult, queueResult] = await Promise.all([
      personalRecords(player),
      admin
        .from('gd_records')
        .select('id', { count: 'exact', head: true })
        .eq('list_id', 'syrian')
        .eq('status', 'pending'),
    ]);

    if (submissionsResult.error) throw submissionsResult.error;
    if (queueResult.error) throw queueResult.error;

    const submissions = submissionsResult.data || [];
    const demonIds = [...new Set(submissions.map((submission) => submission.demon_id).filter(Boolean))];
    const { data: entries, error: entriesError } = await admin
      .from('list_entries')
      .select('demon_id, position')
      .eq('list_id', 'syrian')
      .in('demon_id', demonIds);

    if (entriesError) throw entriesError;

    const submissionsWithPos = submissions.map((submission) => ({
      ...submission,
      list_entries: entries?.find((entry) => entry.demon_id === submission.demon_id) || null,
    }));

    return NextResponse.json({
      ok: true,
      queueCount: queueResult.count || 0,
      submissions: submissionsWithPos,
    });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
