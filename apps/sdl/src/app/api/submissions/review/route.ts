import { reviewRecord, manageReview } from '@/lib/records';
import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { resolvePlayerFromAuthUser } from '@/lib/auth-player';
import { hasPermission } from '@/lib/permissions';

export async function POST(request: Request) {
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

    const resolved = await resolvePlayerFromAuthUser(user);
    if (!resolved || !hasPermission(resolved.permissions, 'review_queue')) {
      return NextResponse.json({ error: 'Access Denied: Editor permissions required.' }, { status: 403 });
    }

    const body = await request.json();
    if (body?.action) return manageReview(resolved, body);
    if (Array.isArray(body?.ids)) {
      const ids: unknown[] = [...new Set(body.ids)];
      if (!ids.length || ids.length > 25 || ids.some(id => typeof id !== 'string' || !id)
        || !['approved', 'rejected'].includes(body.status)
        || (body.reject_reason !== undefined && (typeof body.reject_reason !== 'string' || body.reject_reason.length > 500))
        || (body.review_note !== undefined && (typeof body.review_note !== 'string' || body.review_note.length > 500))) {
        return NextResponse.json({ error: 'Select 1–25 submissions and a valid review decision.' }, { status: 400 });
      }
      const results = [];
      for (const id of ids as string[]) {
        try {
          const result = await reviewRecord(resolved, { id, status: body.status, reject_reason: body.reject_reason, review_note: body.review_note });
          const data = await result.json();
          results.push({ id, success: result.ok, error: data.error, auditLogged: data.auditLogged, delivered: data.delivered });
        } catch {
          results.push({ id, success: false, error: 'Review failed. Refresh the queue before retrying.' });
        }
      }
      if (results.some(result => result.success)) revalidatePath('/', 'layout');
      return NextResponse.json({ results });
    }
    const response = await reviewRecord(resolved, body);
    if (response.ok) revalidatePath('/', 'layout');
    return response;
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
