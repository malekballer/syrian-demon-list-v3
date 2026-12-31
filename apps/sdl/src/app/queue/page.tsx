import {withDates} from '@/lib/media-data';
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getSupabaseAdmin } from "@arab-gd/shared";
import { resolvePlayerFromAuthUser } from "@/lib/auth-player";
import { hasPermission } from "@/lib/permissions";
import QueueClient, { type PanelActivity, type PanelLevel, type PanelPlayer, type PanelRecord } from "./queue-client";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3001";

function cleanActivityMessage(kind: string, payload: Record<string, unknown>) {
  const message = typeof payload.message === "string" ? payload.message.trim() : "";
  if (message) return message;
  const note = typeof payload.note === "string" ? payload.note.trim() : "";
  if (note) return note;
  const levelName = typeof payload.level_name === "string" ? payload.level_name.trim() : "";
  const position = Number(payload.position);
  if (levelName && Number.isFinite(position)) return `${levelName} updated at position #${position}.`;
  if (levelName) return `${levelName} was updated.`;
  const details = Object.entries(payload)
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([key, value]) => `${key.replace(/_/g, " ")}: ${String(value)}`)
    .join(", ");
  return details ? `${kind.replace(/[_-]+/g, " ")}: ${details}.` : `${kind.replace(/[_-]+/g, " ")} update.`;
}

export const metadata: Metadata = {
  title: "Admin & Review Control Panel - Syrian Demon List",
  description: "Unified admin and review control panel for the Syrian Demon List.",
  openGraph: {
    siteName: "Syrian Demon List",
    type: "website",
    title: "Admin & Review Control Panel - Syrian Demon List",
    description: "Unified admin and review control panel for the Syrian Demon List.",
    url: `${siteUrl}/queue`,
    images: [{ url: "/list_icon.png", width: 192, height: 192, alt: "Syrian Demon List" }],
  },
  other: { "theme-color": "#b9a779" },
};

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );

  const { data: { user } } = await supabase.auth.getUser();
  const resolved = await resolvePlayerFromAuthUser(user);
  const permissions = resolved?.permissions ?? [];

  let levels: PanelLevel[] = [];
  let players: PanelPlayer[] = [];
  let records: Pick<PanelRecord, "id" | "demon_id" | "player_id" | "progress" | "platform" | "video_url" | "sort_date" | "video_uploaded_at">[] = [];
  const bans = new Set<string>();
  let pending: PanelRecord[] = [];
  let activities: PanelActivity[] = [];
  let rolePermissions: Record<string, string[]> = {};
  let staffRoles: string[] = [];
  let syrianPlayerIds: string[] = [];
  let requests: { id: string; from_username: string; player_id: string; requested_at: string; sourceId?: string }[] = [];

  if (permissions.length > 0) {
    const admin = getSupabaseAdmin();
    if (hasPermission(permissions, "merge_players")) {
      const { data, error } = await admin.from("merges").select("id, from_username, player_id, requested_at, result")
        .eq("status", "pending").order("requested_at");
      if (error) throw error;
      requests = (data || []).filter(r => !r.result?.list_id || r.result.list_id === "syrian")
        .map(({ result, ...row }) => ({ ...row, sourceId: result?.source_player_id }));
    }
    if (hasPermission(permissions, 'ban_user') || hasPermission(permissions, 'manage_staff')) {
      const result = await admin.from('banned_players').select('username');
      if (result.error) throw result.error;
      for (const row of result.data || []) bans.add(row.username.toLowerCase());
    }
    async function collect<T>(read: (from:number,to:number) => PromiseLike<{data:T[] | null; error:unknown}>) {
      const data:T[] = [];
      for (let start=0; ; start+=500) {
        const page = await read(start,start+499);
        if (page.error) throw page.error;
        data.push(...page.data || []);
        if (!page.data || page.data.length < 500) return {data};
      }
    }
    const [entriesResult, playersResult, recordsResult, pendingResult, activityResult, listResult, staffResult, playerIdsResult] = await Promise.all([
      admin.from("list_entries").select("demon_id, position, demons(id, gd_level_id, name, creator, creators, verifier, publisher, video_url, percent_to_qualify, tags, password)").eq("list_id", "syrian").order("position", { ascending: true }),
      collect((from,to)=>admin.from("players").select("id, username, avatar_url, governorate, created_at, country_code, discord_id, socials, bio, disable_bg_pattern, is_editor, is_admin").order("username").order("id").range(from,to)),
      hasPermission(permissions, "remove_record") ? admin.from("gd_records").select("id, demon_id, player_id, progress, platform, video_url, notes, status, created_at").eq("list_id", "syrian").eq("status", "approved") : { data: [] },
      hasPermission(permissions, "review_queue") ? collect((from,to)=>admin.from("gd_records").select("id, demon_id, player_id, progress, platform, video_url, notes, status, created_at, unlisted_level_name, unlisted_gd_id, mod_category, raw_footage, submitted_by, reviewed_by, reviewed_at, history, reject_reason").eq("list_id", "syrian").or("status.is.null,status.in.(pending,approved,rejected)").order("created_at", { ascending: false }).order("id").range(from,to)) : { data: [] },
      hasPermission(permissions, "manage_changelog") ? admin.from("gd_activity").select("id, kind, payload, created_at").eq("list_id", "syrian").neq("kind", "admin_audit").neq("kind", "rank_snapshot").neq("kind","position_edit").order("created_at", { ascending: false }).limit(30) : Promise.resolve({ data: [] as PanelActivity[] }),
      hasPermission(permissions, "manage_permissions") ? admin.from("lists").select("role_permissions").eq("id", "syrian").maybeSingle() : Promise.resolve({ data: null }),
      hasPermission(permissions, "manage_staff") ? admin.from("player_lists").select("player_id, staff_roles, staff_link, custom_permissions").eq("list_id", "syrian") : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
      admin.from("player_lists").select("player_id").eq("list_id", "syrian"),
    ]);

    levels = (entriesResult.data || []).map((entry) => {
      const demon = entry.demons as unknown as PanelLevel;
      return { ...demon, position: entry.position };
    });
    const staffMap = new Map((staffResult.data || []).map((row) => [String(row.player_id), row as unknown as { staff_roles: string[]; staff_link: string | null; custom_permissions: string[] | null }]));
    syrianPlayerIds = [...new Set((playerIdsResult.data || []).map((row) => row.player_id).filter(Boolean))];
    players = (playersResult.data || []).map((player) => {
      const staff = staffMap.get(player.id);
      const { discord_id, socials, ...profile } = player;
      return { ...profile, linked: !!discord_id, handle: String(socials?.discord_username || ''), banned: bans.has(player.username.toLowerCase()), staff_roles: staff?.staff_roles || [], staff_link: staff?.staff_link || null, custom_permissions: staff?.custom_permissions || null };
    });
    records = (await withDates(recordsResult.data || [])).map(({ id, demon_id, player_id, progress, platform, video_url, sort_date, video_uploaded_at }) => ({ id, demon_id, player_id, progress, platform, video_url, sort_date, video_uploaded_at }));
    pending = (pendingResult.data || []) as PanelRecord[];
    if (pending.length) {
      const notes = await collect((from,to)=>admin.from('gd_activity').select('payload,created_at').eq('list_id','syrian')
        .eq('kind','admin_audit').not('payload->>staff_note','is',null).order('created_at').order('id').range(from,to));
      for (const record of pending) {
        if (record.player_id === resolved?.id || record.submitted_by === resolved?.id) continue;
        record.staffNotes = (notes.data || []).filter(n => n.payload.review_id === record.id)
          .map(n => ({ note:n.payload.staff_note, author:n.payload.reviewer, date:n.created_at }));
      }
    }
    activities = (activityResult.data || []).map((activity) => {
      const payload = activity.payload && typeof activity.payload === "object" && !Array.isArray(activity.payload)
        ? activity.payload as Record<string, unknown>
        : {};
      return { ...activity, payload: { ...payload, message: cleanActivityMessage(activity.kind, payload) } };
    });
    const rawRolePermissions = listResult.data?.role_permissions;
    rolePermissions = rawRolePermissions && typeof rawRolePermissions === "object" && !Array.isArray(rawRolePermissions)
      ? Object.fromEntries(Object.entries(rawRolePermissions).map(([role, values]) => [role, Array.isArray(values) ? values.filter((value): value is string => typeof value === "string") : []]))
      : {};
    staffRoles = resolved?.staff_roles || [];
  }

  return <QueueClient viewer={resolved?.id || ""} requests={requests} permissions={permissions} levels={levels} players={players} records={records} pending={pending} activities={activities} rolePermissions={rolePermissions} staffRoles={staffRoles} syrianPlayerIds={syrianPlayerIds} />;
}
