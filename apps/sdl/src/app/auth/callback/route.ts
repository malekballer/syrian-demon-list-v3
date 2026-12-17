import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getSupabaseAdmin } from '@arab-gd/shared';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const origin = process.env.NEXT_PUBLIC_SITE_URL || requestUrl.origin;

  if (code) {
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
            } catch {
              // The `setAll` method was called from a Server Component.
            }
          },
        },
      }
    );

    const { error: sessionError } = await supabase.auth.exchangeCodeForSession(code);
    if (!sessionError) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        try {
          const admin = getSupabaseAdmin();
          const meta = user.user_metadata || {};
          const discordId = meta.provider_id || meta.sub || user.id;
          const username = meta.full_name || meta.name || meta.preferred_username || meta.user_name || `Player_${user.id.slice(0, 5)}`;
          const avatarUrl = meta.avatar_url || meta.picture || null;
          const discordTag = meta.preferred_username || meta.user_name || null;

          // Check if player exists by discord_id or id or auth_uid
          const { data: existingPlayer } = await admin
            .from('players')
            .select('*')
            .or(`discord_id.eq.${discordId},id.eq.${user.id},auth_uid.eq.${user.id}`)
            .maybeSingle();

          if (existingPlayer) {
            await admin
              .from('players')
              .update({
                auth_uid: user.id,
                avatar_url: avatarUrl || existingPlayer.avatar_url,
                socials: {
                  ...(existingPlayer.socials || {}),
                  discord_username: discordTag || existingPlayer.socials?.discord_username,
                },
              })
              .eq('id', existingPlayer.id);
          } else {
            await admin.from('players').insert([
              {
                id: user.id,
                auth_uid: user.id,
                discord_id: discordId,
                username: username,
                avatar_url: avatarUrl,
                governorate: null,
                socials: { discord_username: discordTag },
              },
            ]);

            // Link player_lists for syrian
            await admin.from('player_lists').insert([
              {
                player_id: user.id,
                list_id: 'syrian',
              },
            ]).select();
          }
        } catch (e) {
          console.error('Error syncing player profile on auth callback:', e);
        }
      }
    }
  }

  return NextResponse.redirect(`${origin}/list`);
}
