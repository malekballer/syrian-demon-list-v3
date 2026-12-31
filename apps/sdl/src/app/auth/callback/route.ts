import { governorates } from '@/lib/governorates';
import { firstGovernorate } from '../../../../../../scripts/sync-updates.mjs';

import { verifiedMember } from '@/lib/auth-player';
import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getSupabaseAdmin } from '@arab-gd/shared';

async function regionFor(ids: string[], saved?: string | null) {
  if (!ids?.length) return;
  const response = await fetch('https://discord.com/api/v10/guilds/' + process.env.GD_SYRIA_GUILD_ID + '/roles', {
    headers: { Authorization: 'Bot ' + process.env.DISCORD_BOT_TOKEN?.replace(/^Bot\s+/i, '') },
    cache: 'no-store', signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) return;
  const roles: { id: string; name: string }[] = await response.json();
  return firstGovernorate(saved ?? null, roles.filter(role => ids.includes(role.id)).map(role => governorates[role.name.trim().toLowerCase()]));
}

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
      const member = user && await verifiedMember(user).catch((err) => {
        console.error('auth/callback verifiedMember failed:', err);
        return undefined;
      });
      const discordId = member?.id;
      if (!user || !discordId || !member) {
        await supabase.auth.signOut({ scope: 'local' });
        return NextResponse.redirect(`${origin}/list?auth=${member === undefined ? 'unavailable' : 'join-guild'}`);
      }
      if (user) {
        try {
          const admin = getSupabaseAdmin();
          const meta = user.user_metadata || {};
          const username = meta.full_name || meta.name || meta.preferred_username || meta.user_name || `Player_${user.id.slice(0, 5)}`;
          const avatarUrl = meta.avatar_url || meta.picture || null;
          const discordTag = meta.preferred_username || meta.user_name || null;

          // Check if player exists by discord_id or id or auth_uid
          const { data: existingPlayer, error: lookupError } = await admin
            .from('players')
            .select('*')
            .or(`discord_id.eq.${discordId},id.eq.${user.id},auth_uid.eq.${user.id}`)
            .maybeSingle();

          if (lookupError || (existingPlayer?.auth_uid && existingPlayer.auth_uid !== user.id)
            || (existingPlayer?.discord_id && existingPlayer.discord_id !== discordId)) throw new Error('Discord account conflict');
          const region = await regionFor(member.roles, existingPlayer?.governorate).catch(() => undefined);
          if (existingPlayer) {
            await admin
              .from('players')
              .update({
                auth_uid: user.id,
                discord_id: discordId,
                country_code: existingPlayer.country_code || 'SY',
                governorate: region || existingPlayer.governorate,
                avatar_url: avatarUrl || existingPlayer.avatar_url,
                socials: {
                  ...(existingPlayer.socials || {}),
                  discord_username: discordTag || existingPlayer.socials?.discord_username,
                },
              })
              .eq('id', existingPlayer.id).throwOnError();
          } else {
            await admin.from('players').insert([
              {
                id: user.id,
                auth_uid: user.id,
                discord_id: discordId,
                username: username,
                avatar_url: avatarUrl,
                country_code: 'SY',
                governorate: region || null,
                socials: { discord_username: discordTag },
              },
            ]).throwOnError();

          }
          await admin.from('player_lists').upsert({
            player_id: existingPlayer?.id ?? user.id, list_id: 'syrian',
          }, { onConflict: 'player_id,list_id', ignoreDuplicates: true }).throwOnError();
        } catch (e) {
          console.error('Error syncing player profile on auth callback:', e);
          await supabase.auth.signOut({ scope: 'local' });
          return NextResponse.redirect(`${origin}/list?auth=unavailable`);
        }
      }
    }
  }

  return NextResponse.redirect(`${origin}/list`);
}
