import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getSupabaseAdmin } from '@arab-gd/shared';
import { resolveAuthPlayer } from '@/lib/auth-player';

const GOVERNORATES = [
  'Damascus', 'Rif Dimashq', 'Aleppo', 'Homs', 'Hama',
  'Latakia', 'Tartus', 'Idlib', 'Daraa', 'As-Suwayda',
  'Quneitra', 'Deir ez-Zor', 'Raqqa', 'Al-Hasakah',
];

const SOCIAL_KEYS = ['youtube', 'twitch', 'twitter', 'tiktok', 'instagram', 'aredl', 'pointercrate', 'spreadsheet'];
const SOCIAL_PREFERENCE_KEYS = ['profile_bg_level_id', 'show_thumbnails', 'hide_from_leaderboard'];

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
          setAll() {},
        },
      }
    );

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const resolved = await resolveAuthPlayer(user);
    if (!resolved) {
      return NextResponse.json({ error: 'Player profile not found' }, { status: 404 });
    }

    const body = await request.json();
    const updates: Record<string, unknown> = {};

    if (body.action === 'merge_request') {
      const fromUsername = typeof body.fromUsername === 'string' ? body.fromUsername.trim() : '';
      if (!fromUsername || fromUsername.length > 32) {
        return NextResponse.json({ error: 'A valid source username is required' }, { status: 400 });
      }

      const admin = getSupabaseAdmin();
      const { error } = await admin.from('merges').insert({
        id: `merge_${Date.now()}`,
        player_id: resolved.id,
        from_username: fromUsername,
        to_username: resolved.username,
        status: 'pending',
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true });
    }

    if (body.action === 'refresh_discord') {
      const metadata = user.user_metadata || {};
      const discordId = resolved.discord_id || metadata.provider_id || metadata.sub || null;
      let discordUsername = metadata.preferred_username || metadata.user_name || metadata.full_name || metadata.name || null;
      let avatarUrl = metadata.avatar_url || metadata.picture || null;

      if (process.env.DISCORD_BOT_TOKEN && discordId) {
        const response = await fetch(`https://discord.com/api/v10/users/${discordId}`, {
          headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` },
          cache: 'no-store',
        });
        if (!response.ok) {
          return NextResponse.json({ error: 'Failed to refresh Discord profile' }, { status: 502 });
        }
        const discordUser = await response.json() as { username?: string; global_name?: string; avatar?: string; id?: string };
        discordUsername = discordUser.global_name || discordUser.username || discordUsername;
        avatarUrl = discordUser.avatar
          ? `https://cdn.discordapp.com/avatars/${discordId}/${discordUser.avatar}.png`
          : avatarUrl;
      }

      if (!discordUsername && !avatarUrl) {
        return NextResponse.json({ error: 'No Discord profile data is available' }, { status: 404 });
      }

      const socials: Record<string, unknown> = { ...(resolved.socials || {}) };
      if (discordUsername) socials.discord_username = discordUsername;
      updates.avatar_url = avatarUrl;
      updates.socials = socials;
    }

    if (typeof body.username === 'string') {
      const username = body.username.trim();
      if (!username || username.length < 2 || username.length > 32) {
        return NextResponse.json({ error: 'Username must be 2-32 characters' }, { status: 400 });
      }
      if (!/^[a-zA-Z0-9_\- ]+$/.test(username)) {
        return NextResponse.json({ error: 'Username contains invalid characters' }, { status: 400 });
      }
      const admin = getSupabaseAdmin();
      const { data: existing } = await admin
        .from('players')
        .select('id')
        .ilike('username', username)
        .neq('id', resolved.id)
        .maybeSingle();
      if (existing) {
        return NextResponse.json({ error: 'Username is already taken' }, { status: 409 });
      }
      updates.username = username;
    }

    if (typeof body.bio === 'string') {
      const bio = body.bio.trim().slice(0, 300);
      updates.bio = bio || null;
    }

    if (typeof body.governorate === 'string') {
      if (body.governorate && !GOVERNORATES.includes(body.governorate)) {
        return NextResponse.json({ error: 'Invalid governorate' }, { status: 400 });
      }
      updates.governorate = body.governorate || null;
    }

    if (body.socials && typeof body.socials === 'object') {
      const socials: Record<string, unknown> = { ...(resolved.socials || {}) };
      for (const key of SOCIAL_KEYS) {
        if (key in body.socials) {
          const val = typeof body.socials[key] === 'string' ? body.socials[key].trim().slice(0, 200) : null;
          socials[key] = val || null;
        }
      }
      for (const key of SOCIAL_PREFERENCE_KEYS) {
        if (key in body.socials) {
          const val = body.socials[key];
          if (key === 'profile_bg_level_id') {
            const numeric = typeof val === 'number' ? val : Number(val);
            socials[key] = Number.isFinite(numeric) && numeric > 0 ? Math.trunc(numeric) : null;
          } else {
            socials[key] = Boolean(val);
          }
        }
      }
      updates.socials = socials;
    }

    if (typeof body.disable_bg_pattern === 'boolean') {
      updates.disable_bg_pattern = body.disable_bg_pattern;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    const { data: updated, error } = await admin
      .from('players')
      .update(updates)
      .eq('id', resolved.id)
      .select('id, username, bio, governorate, socials, disable_bg_pattern, avatar_url, is_editor, is_admin')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      user: {
        id: updated.id,
        auth_uid: resolved.auth_uid,
        username: updated.username,
        avatarUrl: updated.avatar_url,
        isEditor: updated.is_editor,
        isAdmin: updated.is_admin,
        governorate: updated.governorate,
        bio: updated.bio,
        socials: updated.socials,
        disable_bg_pattern: updated.disable_bg_pattern,
        staffRoles: resolved.staff_roles,
      },
    });
  } catch (e) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
