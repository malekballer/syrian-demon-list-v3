"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AuditLog, ProfileEditor, RecordEditor } from "./admin-editors";
import PageTransition from "@/components/PageTransition";
import type { Permission } from "@/lib/permissions";

export interface PanelLevel {
  id: number;
  gd_level_id: number | null;
  name: string;
  creator: string | null;
  creators: string[] | null;
  verifier: string | null;
  publisher: string | null;
  video_url: string | null;
  percent_to_qualify: number | null;
  tags: string[] | null;
  password: string | null;
  position: number | null;
}

export interface PanelPlayer {
  id: string;
  username: string;
  avatar_url: string | null;
  bio: string | null;
  disable_bg_pattern: boolean;
  governorate: string | null;
  staff_roles: string[];
  staff_link: string | null;
  custom_permissions: string[] | null;
  is_editor: boolean;
  is_admin: boolean;
}

export interface PanelRecord {
  id: string;
  demon_id: number | null;
  unlisted_level_name?: string | null;
  unlisted_gd_id?: number | null;
  player_id: string;
  progress: number;
  platform: string | null;
  video_url: string | null;
  notes: string | null;
  status: string | null;
  created_at: string | null;
}

export interface PanelActivity {
  id: number;
  kind: string;
  payload: Record<string, unknown>;
  created_at: string;
}

interface QueueClientProps {
  permissions: string[];
  levels: PanelLevel[];
  players: PanelPlayer[];
  records: Pick<PanelRecord, "id" | "demon_id" | "player_id" | "progress" | "platform" | "video_url">[];
  pending: PanelRecord[];
  activities: PanelActivity[];
  rolePermissions: Record<string, string[]>;
  staffRoles: string[];
  syrianPlayerIds: string[];
}

const GOVERNORATES = ["Aleppo", "Damascus", "Daraa", "Deir ez-Zor", "Hama", "Homs", "Idlib", "Latakia", "Quneitra", "Raqqa", "Rif Dimashq", "Suqouriyah", "Tartus", "Hasakah"];
const PERMISSION_KEYS: Permission[] = ["review_queue", "add_record", "remove_record", "add_level", "edit_level", "move_remove_level", "sync_aredl", "set_governorate", "ban_user", "merge_players", "manage_changelog", "manage_staff", "manage_permissions", "manage_bot_settings"];
const MATRIX_ROLES = ["admin", "helper", "trial"] as const;

function has(permissions: string[], permission: Permission) {
  return permissions.includes("*") || permissions.includes(permission);
}

async function post(url: string, body: unknown) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

export default function QueueClient(props: QueueClientProps) {
  const { permissions, levels, players, records, pending, activities, rolePermissions, staffRoles, syrianPlayerIds } = props;
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [gdId, setGdId] = useState("");
  const [addDemon, setAddDemon] = useState("");
  const [addPlayer, setAddPlayer] = useState("");
  const [addPercent, setAddPercent] = useState("100");
  const [addVideo, setAddVideo] = useState("");
  const [addPlatform, setAddPlatform] = useState("pc");
  const [removeDemon, setRemoveDemon] = useState("");
  const [removeRecord, setRemoveRecord] = useState("");
  const [govPlayer, setGovPlayer] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [banUsername, setBanUsername] = useState("");
  const [mergeSource, setMergeSource] = useState("");
  const [mergeTarget, setMergeTarget] = useState("");
  const [editDemon, setEditDemon] = useState("");
  const [editData, setEditData] = useState({ name: "", creator: "", verifier: "", publisher: "", video_url: "", percent_to_qualify: "100", tags: "", password: "" });
  const [moveRank, setMoveRank] = useState("");
  const [staffPlayer, setStaffPlayer] = useState("");
  const [staffSelected, setStaffSelected] = useState({ owner: false, admin: false, helper: false, trial: false, dev: false });
  const [staffLink, setStaffLink] = useState("");
  const [customPermissions, setCustomPermissions] = useState<string[]>([]);
  const [matrix, setMatrix] = useState<Record<string, string[]>>(rolePermissions);
  const [activityNote, setActivityNote] = useState("");
  const [queue, setQueue] = useState(pending);
  const [selectedSubmissions, setSelectedSubmissions] = useState<string[]>([]);
  const [bulkReason, setBulkReason] = useState("");
  const [queueSearch, setQueueSearch] = useState("");
  const [queueOrder, setQueueOrder] = useState("oldest");
  const [queuePlatform, setQueuePlatform] = useState("all");
  const [recordSearch, setRecordSearch] = useState("");
  const [queueFilter, setQueueFilter] = useState("all");
  const [activitySearch, setActivitySearch] = useState("");
  const [workspace, setWorkspace] = useState<string | null>(null);

  const workspaces = [
    { id: "review", label: "Review queue", allowed: has(permissions, "review_queue") },
    { id: "operations", label: "Operations", allowed: (["add_level", "add_record", "remove_record", "edit_level", "move_remove_level", "sync_aredl", "set_governorate", "ban_user", "merge_players"] as const).some(key => has(permissions, key)) },
    { id: "staff", label: "Staff & governance", allowed: (["manage_staff", "manage_permissions", "manage_changelog"] as const).some(key => has(permissions, key)) },
  ].filter(item => item.allowed);
  const activeWorkspace = workspaces.find(item => item.id === workspace)?.id ?? workspaces[0]?.id;

  const playersById = useMemo(() => new Map(players.map(player => [player.id, player])), [players]);
  const levelsById = useMemo(() => new Map(levels.map(level => [level.id, level])), [levels]);
  const visibleQueue = queue.filter(record => {
    const player = playersById.get(record.player_id);
    const level = levelsById.get(record.demon_id ?? -1);
    const matchesSearch = [player?.username, level?.name, record.unlisted_level_name, record.notes]
      .some(value => value?.toLowerCase().includes(queueSearch.trim().toLowerCase()));
    const matchesFilter = queueFilter === "all"
      || (queueFilter === "unlisted" && Boolean(record.unlisted_level_name))
      || (queueFilter === "progress" && record.progress < 100)
      || (queueFilter === "completion" && record.progress === 100);
    const matchesPlatform = queuePlatform === "all" || (record.platform || "pc") === queuePlatform;
    return (!queueSearch.trim() || matchesSearch) && matchesFilter && matchesPlatform;
  }).sort((first, second) => {
    if (queueOrder === "progress") return second.progress - first.progress;
    const firstTime = Date.parse(first.created_at ?? "") || 0;
    const secondTime = Date.parse(second.created_at ?? "") || 0;
    if (!firstTime || !secondTime) return Number(!firstTime) - Number(!secondTime);
    return queueOrder === "newest" ? secondTime - firstTime : firstTime - secondTime;
  });
  const visibleActivities = activities.filter(activity =>
    [activity.kind, JSON.stringify(activity.payload)].some(value => value.toLowerCase().includes(activitySearch.trim().toLowerCase()))
  );

  const playerOptions = useMemo(() => players.map(player =>
    <option key={player.id} value={player.id}>{player.username}</option>), [players]);
  const governoratePlayerOptions = useMemo(() => {
    const ids = new Set(syrianPlayerIds);
    return players.filter(player => ids.has(player.id) || player.governorate?.trim())
      .map(player => <option key={player.id} value={player.id}>{player.username}</option>);
  }, [players, syrianPlayerIds]);
  const levelOptions = useMemo(() => levels.map(level =>
    <option key={level.id} value={level.id}>#{level.position ?? "?"} · {level.name}</option>), [levels]);
  const sourcePlayer = playersById.get(mergeSource);
  const targetPlayer = playersById.get(mergeTarget);
  const sourceRecordCount = records.filter(record => record.player_id === mergeSource).length;
  const selectedStaff = playersById.get(staffPlayer);
  const removeOptions = useMemo(() => records
    .filter(record => {
      const player = playersById.get(record.player_id)?.username ?? "";
      const level = levelsById.get(record.demon_id ?? -1)?.name ?? "";
      return (!removeDemon || record.demon_id === Number(removeDemon))
        && `${player} ${level}`.toLowerCase().includes(recordSearch.trim().toLowerCase());
    })
    .map(record => <option key={record.id} value={record.id}>{playersById.get(record.player_id)?.username || "Player"} · {record.progress}% · {record.platform || "pc"}</option>),
    [records, removeDemon, playersById, levelsById, recordSearch]);
  const run = async (task: () => Promise<unknown>, success: string, refresh = true) => {
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await task();
      if (result && typeof result === "object" && "auditLogged" in result && result.auditLogged === false) {
        setError(`${success} The audit entry could not be saved.`);
      } else {
        setMessage(success);
      }
      if (refresh) router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  const save = (url: string, body: unknown, success: string) => run(() => post(url, body), success);
  const selectedVisible = visibleQueue.filter(record => selectedSubmissions.includes(record.id));
  const bulkReview = (status: "approved" | "rejected") => {
    const ids = selectedVisible.filter(record => status === "rejected" || (record.demon_id && !record.unlisted_level_name)).map(record => record.id);
    if (!ids.length || !window.confirm(`${status === "approved" ? "Approve" : "Reject"} ${ids.length} selected submissions?`)) return;
    void run(async () => {
      const { results } = await post("/api/submissions/review", { ids, status, reject_reason: status === "rejected" ? bulkReason.trim() : undefined, review_note: status === "approved" ? bulkReason.trim() : undefined }) as {
        results: { id: string; success: boolean; error?: string; auditLogged?: boolean }[];
      };
      const completed = new Set(results.filter(result => result.success).map(result => result.id));
      setQueue(items => items.filter(item => !completed.has(item.id)));
      setSelectedSubmissions(items => items.filter(id => !completed.has(id)));
      if (completed.size) router.refresh();
      const failures = results.filter(result => !result.success);
      const unlogged = results.filter(result => result.auditLogged === false).length;
      if (failures.length || unlogged) {
        throw new Error(`${completed.size} ${status}. ${failures.length ? `${failures.length} failed. ${failures.map(result => `${result.id}: ${result.error ?? "Review failed."}`).join(" ")}` : ""}${unlogged ? ` ${unlogged} audit entries could not be saved.` : ""}`);
      }
      setBulkReason("");
    }, `${ids.length} submissions ${status}.`, false);
  };

  const loadLevel = (demonId: string) => {
    setEditDemon(demonId);
    const level = levels.find((item) => item.id === Number(demonId));
    if (level) setEditData({ name: level.name, creator: level.creator || "", verifier: level.verifier || "", publisher: level.publisher || "", video_url: level.video_url || "", percent_to_qualify: String(level.percent_to_qualify ?? 100), tags: (level.tags || []).join(", "), password: level.password || "" });
  };

  const loadStaff = (playerId: string) => {
    setStaffPlayer(playerId);
    const player = players.find((item) => item.id === playerId);
    const roles = player?.staff_roles || [];
    setStaffSelected({ owner: roles.includes("owner"), admin: roles.includes("admin"), helper: roles.includes("helper"), trial: roles.includes("trial"), dev: roles.includes("dev") });
    setStaffLink(player?.staff_link || "");
    setCustomPermissions(player?.custom_permissions || []);
  };

  return (
    <>
      <PageTransition className="admin-panel-page" aria-busy={busy}>
        {permissions.length === 0 ? <section className="admin-restricted"><h1>Access Restricted</h1><p>Your account does not have permission to access the control panel.</p></section> : <div className="admin-panel-shell">
          <div className="admin-hero">
            <div><p className="admin-eyebrow">SYRIAN DEMON LIST</p><h1>Admin workspace</h1></div>
            <div className="admin-role-pill">{staffRoles.length ? staffRoles.join(" · ").toUpperCase() : "STAFF"}</div>
          </div>
          <nav className="admin-workspaces" aria-label="Admin workspaces">
            {has(permissions, "manage_bot_settings") && <a href="/admin/bot">Bot settings</a>}
            {workspaces.map(item => (
              <button key={item.id} type="button" aria-pressed={activeWorkspace === item.id} onClick={() => setWorkspace(item.id)}>
                {item.label}
                {item.id === "review" && <span className="admin-count">{queue.length}</span>}
              </button>
            ))}
          </nav>
          {busy && <div role="status" className="admin-alert admin-alert--pending">Working…</div>}
          {error && <div role="alert" className="admin-alert admin-alert--error">{error}</div>}
          {message && <div role="status" className="admin-alert admin-alert--success">{message}</div>}

          <section className="admin-section" hidden={activeWorkspace !== "operations"}>
            <div className="admin-section-heading"><div><h2>Operations</h2></div></div>
            <div className="admin-action-grid">
              {has(permissions, "remove_record") && <RecordEditor records={records} players={playersById} levels={levelsById} busy={busy} save={save} />}
              {has(permissions, "add_level") && <article className="admin-card"><h3>Add Level by GD ID</h3><div className="admin-card-fields"><label className="admin-field"><span>GD Level ID</span><input value={gdId} onChange={(event) => setGdId(event.target.value)} inputMode="numeric" placeholder="12345678" /></label><button disabled={busy} onClick={() => run(() => post("/api/admin/levels/add-by-id", { gdLevelId: gdId }), "Level added.")}>Fetch & Add Level</button></div></article>}
              {has(permissions, "add_record") && <article className="admin-card"><h3>Add Record</h3><div className="admin-card-fields"><label className="admin-field"><span>Level</span><select value={addDemon} onChange={(event) => setAddDemon(event.target.value)}><option value="">Select level</option>{levelOptions}</select></label><label className="admin-field"><span>Player</span><input list="admin-players" value={addPlayer} onChange={(event) => setAddPlayer(event.target.value)} placeholder="Username" /></label><label className="admin-field admin-field--small"><span>Percent</span><input value={addPercent} onChange={(event) => setAddPercent(event.target.value)} inputMode="numeric" /></label><label className="admin-field"><span>Completion URL</span><input value={addVideo} onChange={(event) => setAddVideo(event.target.value)} placeholder="https://youtu.be/..." /></label><div className="admin-toggle"><button className={addPlatform === "pc" ? "active" : ""} onClick={() => setAddPlatform("pc")}>PC</button><button className={addPlatform === "mobile" ? "active" : ""} onClick={() => setAddPlatform("mobile")}>Mobile</button></div><button disabled={busy} onClick={() => run(() => post("/api/admin/records/manage", { action: "add", demonId: addDemon, username: addPlayer, percent: addPercent, videoUrl: addVideo, platform: addPlatform }), "Record added.")}>Add Record</button></div></article>}
              {has(permissions, "remove_record") && <article className="admin-card"><h3>Remove Record</h3><div className="admin-card-fields">
              <label className="admin-field admin-field--wide"><span>Search records</span>
                <input type="search" value={recordSearch} onChange={event => { setRecordSearch(event.target.value); setRemoveRecord(""); }} placeholder="Player or level" />
              </label><label className="admin-field"><span>Level</span><select value={removeDemon} onChange={(event) => { setRemoveDemon(event.target.value); setRemoveRecord(""); }}><option value="">All levels</option>{levelOptions}</select></label><label className="admin-field"><span>Existing record</span><select value={removeRecord} onChange={(event) => setRemoveRecord(event.target.value)}><option value="">{removeOptions.length ? `Select record (${removeOptions.length})` : "No matching records"}</option>{removeOptions}</select></label><button disabled={busy || !removeRecord} onClick={() => run(() => post("/api/admin/records/manage", { action: "remove", id: removeRecord }), "Record removed.")}>Remove Record</button></div></article>}
              {has(permissions, "set_governorate") && <article className="admin-card"><h3>Set Governorate</h3><div className="admin-card-fields"><label className="admin-field"><span>Player</span><select value={govPlayer} onChange={(event) => setGovPlayer(event.target.value)}><option value="">Select player</option>{governoratePlayerOptions}</select></label><label className="admin-field"><span>Governorate</span><select value={governorate} onChange={(event) => setGovernorate(event.target.value)}><option value="">Select governorate</option>{GOVERNORATES.map((item) => <option key={item}>{item}</option>)}</select></label><button disabled={busy} onClick={() => run(() => post("/api/admin/players/manage", { action: "set_governorate", playerId: govPlayer, governorate }), "Governorate updated.")}>Set Governorate</button></div></article>}
              {has(permissions, "ban_user") && <article className="admin-card"><h3>Ban / Unban User</h3><div className="admin-card-fields"><label className="admin-field"><span>Username</span><input value={banUsername} onChange={(event) => setBanUsername(event.target.value)} placeholder="Username" /></label><div className="admin-button-row"><button disabled={busy} onClick={() => run(() => post("/api/admin/players/manage", { action: "ban", username: banUsername }), "User banned.")}>Ban</button><button disabled={busy} className="admin-danger" onClick={() => run(() => post("/api/admin/players/manage", { action: "unban", username: banUsername }), "User unbanned.")}>Unban</button></div></div></article>}
              {has(permissions, "merge_players") && <article className="admin-card"><h3>Merge Duplicate Players</h3><div className="admin-card-fields"><label className="admin-field"><span>Source player</span><select value={mergeSource} onChange={(event) => setMergeSource(event.target.value)}><option value="">Select source</option>{playerOptions}</select></label><span className="admin-arrow">→</span><label className="admin-field"><span>Target player</span><select value={mergeTarget} onChange={(event) => setMergeTarget(event.target.value)}><option value="">Select target</option>{playerOptions}</select></label>{sourcePlayer && targetPlayer && sourcePlayer.id !== targetPlayer.id && <div className="admin-field--wide admin-merge-preview"><strong>{sourcePlayer.username} → {targetPlayer.username}</strong><small>{has(permissions, "remove_record") && <>{sourceRecordCount} approved SDL records on the source account. </>} The merge can also affect records from other lists.</small></div>}<button disabled={busy || !mergeSource || !mergeTarget || mergeSource === mergeTarget} onClick={() => {
                if (sourcePlayer && targetPlayer && window.confirm(`Merge ${sourcePlayer.username} into ${targetPlayer.username}?`)) {
                  run(async () => {
                    await post("/api/admin/players/manage", { action: "merge", sourcePlayerId: mergeSource, targetPlayerId: mergeTarget });
                    setMergeSource("");
                    setMergeTarget("");
                  }, "Players merged.");
                }
              }}>Merge Players</button></div></article>}
              {(has(permissions, "edit_level") || has(permissions, "move_remove_level") || has(permissions, "sync_aredl")) && <article className="admin-card admin-card--wide"><h3>Edit / Move / Remove Level</h3><div className="admin-card-fields"><label className="admin-field"><span>Level</span><select value={editDemon} onChange={(event) => loadLevel(event.target.value)}><option value="">Select level</option>{levelOptions}</select></label><label className="admin-field"><span>Creator</span><input value={editData.creator} onChange={(event) => setEditData({ ...editData, creator: event.target.value })} /></label><label className="admin-field"><span>Verifier</span><input value={editData.verifier} onChange={(event) => setEditData({ ...editData, verifier: event.target.value })} /></label><label className="admin-field"><span>Publisher</span><input value={editData.publisher} onChange={(event) => setEditData({ ...editData, publisher: event.target.value })} /></label><label className="admin-field"><span>Video URL</span><input value={editData.video_url} onChange={(event) => setEditData({ ...editData, video_url: event.target.value })} /></label><label className="admin-field admin-field--small"><span>Min %</span><input value={editData.percent_to_qualify} onChange={(event) => setEditData({ ...editData, percent_to_qualify: event.target.value })} /></label><label className="admin-field"><span>Tags</span><input value={editData.tags} onChange={(event) => setEditData({ ...editData, tags: event.target.value })} placeholder="Comma separated" /></label><label className="admin-field"><span>Password</span><input value={editData.password} onChange={(event) => setEditData({ ...editData, password: event.target.value })} /></label>{has(permissions, "move_remove_level") && <label className="admin-field admin-field--small"><span>Move rank</span><input value={moveRank} onChange={(event) => setMoveRank(event.target.value)} inputMode="numeric" /></label>}<div className="admin-button-row admin-button-row--wrap">{has(permissions, "edit_level") && <button disabled={busy || !editDemon} onClick={() => run(() => post("/api/admin/levels/manage", { action: "update_meta", demonId: editDemon, ...editData, percent_to_qualify: Number(editData.percent_to_qualify), tags: editData.tags.split(",").map((tag) => tag.trim()).filter(Boolean), creators: editData.creator.split(",").map((creator) => creator.trim()).filter(Boolean) }), "Level metadata saved.")}>Save Metadata</button>}{has(permissions, "move_remove_level") && <><button disabled={busy || !editDemon || !moveRank} onClick={() => run(() => post("/api/admin/levels/manage", { action: "move", demonId: editDemon, position: moveRank }), "Level moved.")}>Move Rank</button><button disabled={busy || !editDemon} className="admin-danger" onClick={() => run(() => post("/api/admin/levels/manage", { action: "remove", demonId: editDemon }), "Level removed.")}>Remove Level</button></>}{has(permissions, "sync_aredl") && <button disabled={busy} onClick={() => run(() => post("/api/admin/levels/manage", { action: "sync_aredl", demonId: editDemon, gdLevelId: levels.find((level) => level.id === Number(editDemon))?.gd_level_id }), "Levels synced with AREDL.")}>Sync All Ranks with AREDL</button>}</div></div></article>}
            </div>
          </section>

          <section className="admin-section" hidden={activeWorkspace !== "staff"}>
            <div className="admin-section-heading"><div><h2>Staff & Governance</h2></div></div>
            <div className="admin-action-grid admin-action-grid--middle">
              {has(permissions, "manage_staff") && <><ProfileEditor players={players} busy={busy} save={save} /><AuditLog /></>}
              {has(permissions, "manage_staff") && <article className="admin-card admin-card--wide"><h3>Staff Roles & Overrides</h3><div className="admin-card-fields"><label className="admin-field"><span>Player</span><select value={staffPlayer} onChange={(event) => loadStaff(event.target.value)}><option value="">Select player</option>{playerOptions}</select></label><div className="admin-check-row">{Object.keys(staffSelected).map((role) => <label key={role}><input type="checkbox" checked={staffSelected[role as keyof typeof staffSelected]} onChange={(event) => setStaffSelected({ ...staffSelected, [role]: event.target.checked })} />{role}</label>)}</div><label className="admin-field"><span>Staff link</span><input value={staffLink} onChange={(event) => setStaffLink(event.target.value)} placeholder="https://discord.gg/..." /></label><label className="admin-field admin-field--wide"><span>Custom permission overrides</span><div className="admin-check-row admin-check-row--grid">{PERMISSION_KEYS.map((permission) => <label key={permission}><input type="checkbox" checked={customPermissions.includes(permission)} onChange={(event) => setCustomPermissions(event.target.checked ? [...customPermissions, permission] : customPermissions.filter((item) => item !== permission))} />{permission.replaceAll("_", " ")}</label>)}</div></label><button disabled={busy || !staffPlayer} onClick={() => run(() => post("/api/admin/players/manage", { action: "set_staff_roles", playerId: staffPlayer, staffRoles: Object.entries(staffSelected).filter(([, enabled]) => enabled).map(([role]) => role), staffLink, customPermissions: customPermissions.length ? customPermissions : null, isEditor: selectedStaff?.is_editor || false, isAdmin: selectedStaff?.is_admin || false }), "Staff settings saved.")}>Save Staff Settings</button></div></article>}
              {has(permissions, "manage_permissions") && <article className="admin-card admin-card--wide"><h3>Role Permissions Matrix</h3><div className="admin-matrix"><div className="admin-matrix-row admin-matrix-head"><span>Command</span>{MATRIX_ROLES.map((role) => <span key={role}>{role}</span>)}</div>{PERMISSION_KEYS.map((permission) => <div className="admin-matrix-row" key={permission}><span>{permission.replaceAll("_", " ")}</span>{MATRIX_ROLES.map((role) => <label key={role}><input type="checkbox" aria-label={`${role}: ${permission.replaceAll("_", " ")}`} checked={(matrix[role] || []).includes(permission)} onChange={(event) => setMatrix({ ...matrix, [role]: event.target.checked ? [...(matrix[role] || []), permission] : (matrix[role] || []).filter((item) => item !== permission) })} /></label>)}</div>)}</div><button disabled={busy} onClick={() => run(() => post("/api/admin/permissions", { rolePermissions: matrix }), "Role permissions saved.")}>Save Permission Matrix</button></article>}
              {has(permissions, "manage_changelog") && <article className="admin-card admin-card--wide"><h3>Changelog Manager</h3><label className="admin-field admin-activity-search">
              <span>Search changelog</span>
              <input type="search" value={activitySearch} onChange={event => setActivitySearch(event.target.value)} placeholder="Event type, level, or note" />
              </label><div className="admin-activity-list">{visibleActivities.map((activity) => <div className="admin-activity" key={activity.id}><div><span>{activity.kind}</span><p>{String(activity.payload.message || activity.payload.level_name || JSON.stringify(activity.payload))}</p><time>{new Date(activity.created_at).toLocaleString()}</time></div><button disabled={busy} className="admin-danger" onClick={() => run(() => post("/api/admin/activity/manage", { action: "delete", id: activity.id }), "Changelog entry deleted.")}>Delete</button></div>)}{visibleActivities.length === 0 && <p className="admin-empty">{activities.length ? "No changelog entries match your search." : "No changelog entries."}</p>}</div><div className="admin-inline-form"><input value={activityNote} onChange={(event) => setActivityNote(event.target.value)} placeholder="Custom changelog note" /><button disabled={busy || !activityNote.trim()} onClick={() => run(async () => { await post("/api/admin/activity/manage", { action: "add", kind: "custom", payload: { message: activityNote, author: "Control Panel" } }); setActivityNote(""); }, "Changelog note added.")}>Add Note</button></div></article>}
            </div>
          </section>

          {has(permissions, "review_queue") && <section className="admin-section admin-review-section" hidden={activeWorkspace !== "review"}><div className="admin-section-heading"><div><h2>Pending submissions</h2></div><button disabled={busy} onClick={() => run(async () => { const response = await fetch("/api/submissions/pending"); const data = await response.json(); if (!response.ok) throw new Error(data.error); setQueue(data.submissions); }, "Queue refreshed.", false)}>Refresh Queue</button></div><div className="admin-card admin-queue-toolbar">
                <label className="admin-field">
                  <span>Search submissions</span>
                  <input type="search" value={queueSearch} onChange={event => setQueueSearch(event.target.value)} placeholder="Player, level, or notes" />
                </label>
                <label className="admin-field">
                  <span>Submission type</span>
                  <select value={queueFilter} onChange={event => setQueueFilter(event.target.value)}>
                    <option value="all">All submissions</option>
                    <option value="completion">Full completions</option>
                    <option value="progress">Progress runs</option>
                    <option value="unlisted">Unlisted levels</option>
                  </select>
                </label>
                <label className="admin-field">
                  <span>Sort by</span>
                  <select value={queueOrder} onChange={event => setQueueOrder(event.target.value)}>
                    <option value="oldest">Oldest first</option>
                    <option value="newest">Newest first</option>
                    <option value="progress">Highest progress</option>
                  </select>
                </label>
                <label className="admin-field">
                  <span>Platform</span>
                  <select value={queuePlatform} onChange={event => setQueuePlatform(event.target.value)}>
                    <option value="all">All platforms</option>
                    <option value="pc">PC</option>
                    <option value="mobile">Mobile</option>
                  </select>
                </label>
                <div className="admin-queue-summary">
                  <small aria-live="polite">{visibleQueue.length} of {queue.length} pending</small>
                  {(queueSearch || queueFilter !== "all" || queuePlatform !== "all") && <button type="button" onClick={() => {
                    setQueueSearch("");
                    setQueueFilter("all");
                    setQueuePlatform("all");
                  }}>Clear filters</button>}
                </div>
              </div>
              {visibleQueue.length > 0 && <div className="admin-card admin-bulk-actions">
                <div className="admin-button-row admin-button-row--wrap">
                  <button type="button" disabled={busy} onClick={() => setSelectedSubmissions(visibleQueue.slice(0, 25).map(record => record.id))}>Select up to 25 visible</button>
                  <button type="button" disabled={busy || !selectedSubmissions.length} onClick={() => setSelectedSubmissions([])}>Clear selection</button>
                  <span>{selectedVisible.length} selected</span>
                </div>
                {selectedVisible.length > 0 && <>
                  <label className="admin-field">Shared review note (optional)
                    <input maxLength={500} value={bulkReason} onChange={event => setBulkReason(event.target.value)} />
                  </label>
                  <div className="admin-button-row admin-button-row--wrap">
                    <button type="button" disabled={busy || !selectedVisible.some(record => record.demon_id && !record.unlisted_level_name)} onClick={() => bulkReview("approved")}>Approve listed submissions</button>
                    <button type="button" className="admin-danger" disabled={busy} onClick={() => bulkReview("rejected")}>Reject selected</button>
                  </div>
                  {selectedVisible.some(record => !record.demon_id || record.unlisted_level_name) && <small>Approve unlisted levels individually to confirm their Geometry Dash ID.</small>}
                </>}
              </div>}
              <div className="admin-queue-list">{visibleQueue.map((record) => { const level = levelsById.get(record.demon_id ?? -1); const player = playersById.get(record.player_id); return <article className="admin-queue-row" key={record.id}><div className="admin-queue-rank">
                <input type="checkbox" aria-label={`Select submission by ${player?.username ?? "unknown player"} for ${record.unlisted_level_name ?? level?.name ?? "unknown level"}`}
                  checked={selectedSubmissions.includes(record.id)}
                  disabled={busy || (!selectedSubmissions.includes(record.id) && selectedSubmissions.length >= 25)}
                  onChange={event => setSelectedSubmissions(ids => event.target.checked ? [...ids, record.id] : ids.filter(id => id !== record.id))} />
                <span>#{level?.position ?? "?"}</span>
              </div><div className="admin-queue-main"><h3>{record.unlisted_level_name ? `[UNLISTED LEVEL: ${record.unlisted_level_name}]` : level?.name || `Demon ${record.demon_id}`}</h3><div className="admin-player-line">{player?.avatar_url && <img src={player.avatar_url} alt="" />}<div><strong>{player?.username || "Unknown player"}</strong><span>{player?.governorate || "Unspecified governorate"}</span></div></div><p>{record.notes || "No notes provided."}</p></div><div className="admin-queue-meta"><span className={`admin-platform admin-platform--${record.platform || "pc"}`}>{record.platform || "pc"}</span><strong>{record.progress}%</strong>{record.video_url && <a href={record.video_url} target="_blank" rel="noopener noreferrer">Watch completion</a>}
                {level?.gd_level_id && <a href={`/list/${level.gd_level_id}`} target="_blank" rel="noopener noreferrer">Open level</a>}
                {player && <a href={`/player/${encodeURIComponent(player.username)}`} target="_blank" rel="noopener noreferrer">Open player</a>}
                {record.created_at && <time dateTime={record.created_at}>{new Date(record.created_at).toLocaleDateString()}</time>}</div><div className="admin-queue-actions"><button disabled={busy} onClick={() => { const approvalNote = window.prompt("Approval note (optional)"); if (approvalNote === null) return; if (record.unlisted_level_name) { const gdId = window.prompt("This level is unlisted. Enter GD Level ID to automatically add it to SDL:", String(record.unlisted_gd_id || "")); if (!gdId) return; run(async () => { const result = await post("/api/submissions/review", { id: record.id, status: "approved", review_note: approvalNote, gdLevelId: gdId }); setQueue((items) => items.filter((item) => item.id !== record.id)); setSelectedSubmissions(ids => ids.filter(id => id !== record.id)); return result; }, "Record accepted."); } else { run(async () => { const result = await post("/api/submissions/review", { id: record.id, status: "approved", review_note: approvalNote }); setQueue((items) => items.filter((item) => item.id !== record.id)); setSelectedSubmissions(ids => ids.filter(id => id !== record.id)); return result; }, "Record accepted."); } }}>Accept</button><button disabled={busy} className="admin-danger" onClick={() => { const reason = window.prompt("Rejection reason (optional)"); if (reason !== null) run(async () => { const result = await post("/api/submissions/review", { id: record.id, status: "rejected", reject_reason: reason }); setQueue((items) => items.filter((item) => item.id !== record.id)); setSelectedSubmissions(ids => ids.filter(id => id !== record.id)); return result; }, "Record rejected.", false); }}>Reject</button></div></article>; })}{visibleQueue.length === 0 && <div className="admin-card admin-empty">{queue.length ? "No submissions match these filters." : "Queue clear. No pending records."}</div>}</div></section>}
        </div>}
        <datalist id="admin-players">{players.map((player) => <option key={player.id} value={player.username} />)}</datalist>
      </PageTransition>
    </>
  );
}


