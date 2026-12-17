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
  let records: Pick<PanelRecord, "id" | "demon_id" | "player_id" | "progress" | "platform" | "video_url">[] = [];
  let pending: PanelRecord[] = [];
  let activities: PanelActivity[] = [];
  let rolePermissions: Record<string, string[]> = {};
  let staffRoles: string[] = [];
  let syrianPlayerIds: string[] = [];

  if (permissions.length > 0) {
    const admin = getSupabaseAdmin();
    const [entriesResult, playersResult, recordsResult, pendingResult, activityResult, listResult, staffResult, playerIdsResult] = await Promise.all([
      admin.from("list_entries").select("demon_id, position, demons(id, gd_level_id, name, creator, creators, verifier, publisher, video_url, percent_to_qualify, tags, password)").eq("list_id", "syrian").order("position", { ascending: true }),
      admin.from("players").select("id, username, avatar_url, governorate, bio, disable_bg_pattern, is_editor, is_admin").order("username", { ascending: true }),
      hasPermission(permissions, "remove_record") ? admin.from("gd_records").select("id, demon_id, player_id, progress, platform, video_url, notes, status, created_at").eq("list_id", "syrian").eq("status", "approved") : { data: [] },
      hasPermission(permissions, "review_queue") ? admin.from("gd_records").select("id, demon_id, player_id, progress, platform, video_url, notes, status, created_at, unlisted_level_name, unlisted_gd_id").eq("list_id", "syrian").or("status.eq.pending,status.is.null").order("created_at", { ascending: true }) : { data: [] },
      hasPermission(permissions, "manage_changelog") ? admin.from("gd_activity").select("id, kind, payload, created_at").eq("list_id", "syrian").neq("kind", "admin_audit").order("created_at", { ascending: false }).limit(30) : Promise.resolve({ data: [] as PanelActivity[] }),
      hasPermission(permissions, "manage_permissions") ? admin.from("lists").select("role_permissions").eq("id", "syrian").maybeSingle() : Promise.resolve({ data: null }),
      hasPermission(permissions, "manage_staff") ? admin.from("player_lists").select("player_id, staff_roles, staff_link, custom_permissions").eq("list_id", "syrian") : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
      hasPermission(permissions, "set_governorate") ? admin.from("gd_records").select("player_id").eq("list_id", "syrian") : { data: [] },
    ]);

    levels = (entriesResult.data || []).map((entry) => {
      const demon = entry.demons as unknown as PanelLevel;
      return { ...demon, position: entry.position };
    });
    const staffMap = new Map((staffResult.data || []).map((row) => [String(row.player_id), row as unknown as { staff_roles: string[]; staff_link: string | null; custom_permissions: string[] | null }]));
    syrianPlayerIds = [...new Set((playerIdsResult.data || []).map((row) => row.player_id).filter(Boolean))];
    players = (playersResult.data || []).map((player) => {
      const staff = staffMap.get(player.id);
      return { ...player, staff_roles: staff?.staff_roles || [], staff_link: staff?.staff_link || null, custom_permissions: staff?.custom_permissions || null };
    });
    records = (recordsResult.data || []).map(({ id, demon_id, player_id, progress, platform, video_url }) => ({ id, demon_id, player_id, progress, platform, video_url }));
    pending = (pendingResult.data || []) as PanelRecord[];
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

  return <QueueClient permissions={permissions} levels={levels} players={players} records={records} pending={pending} activities={activities} rolePermissions={rolePermissions} staffRoles={staffRoles} syrianPlayerIds={syrianPlayerIds} />;
}
