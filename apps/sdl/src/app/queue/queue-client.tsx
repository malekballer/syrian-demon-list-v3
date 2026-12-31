"use client";


import {translate as uiText,useLanguage as useUiLocale} from "@/components/Language";
import { LevelName, T } from '@/components/Language';
import GovernorateIcon from '@/components/GovernorateIcon';
import { Directory, Reviews } from "./staff-tables";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AuditLog, ProfileEditor, RecordEditor } from "./admin-editors";
import MergePanel, { type MergeRequest } from "./merge-panel";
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
  country_code: string | null;
  created_at: string | null;
  linked: boolean;
  handle: string;
  banned: boolean;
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
  reviewed_at: string | null;
  reviewed_by: string | null;
  submitted_by: string | null;
  raw_footage: string | null;
  mod_category: string | null;
  reject_reason: string | null;
  history?: {status:string; author:string; reviewerName?:string; date:string; note:string}[];
  staffNotes?: {date:string; note:string; author:string}[];
  id: string;
  demon_id: number | null;
  unlisted_level_name?: string | null;
  unlisted_gd_id?: number | null;
  player_id: string;
  progress: number;
  platform: string | null;
  video_url: string | null;
  sort_date: string | null;
  video_uploaded_at: string | null;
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
  viewer: string;
  requests: MergeRequest[];
  permissions: string[];
  levels: PanelLevel[];
  players: PanelPlayer[];
  records: Pick<PanelRecord, "id" | "demon_id" | "player_id" | "progress" | "platform" | "video_url" | "sort_date" | "video_uploaded_at">[];
  pending: PanelRecord[];
  activities: PanelActivity[];
  rolePermissions: Record<string, string[]>;
  staffRoles: string[];
  syrianPlayerIds: string[];
}

const GOVERNORATES = ["Aleppo", "Damascus", "Daraa", "Deir ez-Zor", "Hama", "Homs", "Idlib", "Latakia", "Quneitra", "Raqqa", "Rif Dimashq", "As-Suwayda", "Tartus", "Al-Hasakah"];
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
  const uiLocale=useUiLocale();
  const { permissions, levels, players, records, pending, activities, rolePermissions, staffRoles, syrianPlayerIds } = props;
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [gdId, setGdId] = useState("");
  const [addDemon, setAddDemon] = useState("");
  const [addPlayer, setAddPlayer] = useState("");
  const [addVideo, setAddVideo] = useState("");
  const [addPlatform, setAddPlatform] = useState("pc");
  const [removeDemon, setRemoveDemon] = useState("");
  const [removeRecord, setRemoveRecord] = useState("");
  const [govPlayer, setGovPlayer] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [banUsername, setBanUsername] = useState("");
  const [editDemon, setEditDemon] = useState("");
  const [editData, setEditData] = useState({ name: "", creator: "", verifier: "", publisher: "", video_url: "", tags: "", password: "" });
  const [moveRank, setMoveRank] = useState("");
  const [staffPlayer, setStaffPlayer] = useState("");
  const [staffSelected, setStaffSelected] = useState({ owner: false, admin: false, helper: false, trial: false, dev: false });
  const [staffLink, setStaffLink] = useState("");
  const [customPermissions, setCustomPermissions] = useState<string[]>([]);
  const [matrix, setMatrix] = useState<Record<string, string[]>>(rolePermissions);
  const [activityNote, setActivityNote] = useState("");
  const [recordSearch, setRecordSearch] = useState("");

  const [activitySearch, setActivitySearch] = useState("");
  const [workspace, setWorkspace] = useState<string | null>(null);

  const workspaces = [
    { id: "review", label: "Submissions", allowed: has(permissions, "review_queue") },
    { id: "players", label: "Players", allowed: (["review_queue","ban_user","set_governorate","manage_staff","merge_players","add_record"] as const).some(key => has(permissions,key)) },
    { id: "merges", label: "Player merges", allowed: has(permissions, "merge_players") },
    { id: "operations", label: "Operations", allowed: (["add_level", "add_record", "remove_record", "edit_level", "move_remove_level", "sync_aredl", "set_governorate", "ban_user"] as const).some(key => has(permissions, key)) },
    { id: "staff", label: "Staff & governance", allowed: (["manage_staff", "manage_permissions", "manage_changelog"] as const).some(key => has(permissions, key)) },
  ].filter(item => item.allowed);
  const activeWorkspace = workspaces.find(item => item.id === workspace)?.id ?? workspaces[0]?.id;

  const playersById = useMemo(() => new Map(players.map(player => [player.id, player])), [players]);
  const levelsById = useMemo(() => new Map(levels.map(level => [level.id, level])), [levels]);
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
    <option key={level.id} value={level.id}>#{level.position ?? "?"} · <LevelName name={level.name}/></option>), [levels]);
  const selectedStaff = playersById.get(staffPlayer);
  const removeOptions = useMemo(() => records
    .filter(record => {
      const player = playersById.get(record.player_id)?.username ?? "";
      const level = levelsById.get(record.demon_id ?? -1)?.name ?? "";
      return (!removeDemon || record.demon_id === Number(removeDemon))
        && `${player} ${level}`.toLowerCase().includes(recordSearch.trim().toLowerCase());
    })
    .map(record => <option key={record.id} value={record.id}>{playersById.get(record.player_id)?.username || "Player"} · {record.platform || "pc"}</option>),
    [records, removeDemon, playersById, levelsById, recordSearch]);
  const run = async (task: () => Promise<unknown>, success: string, refresh = true) => {
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await task();
      if (result && typeof result === "object" && "auditLogged" in result && result.auditLogged === false) {
        setError(`${success} The audit entry could not be saved.`);
      } else if (result && typeof result === "object" && "delivered" in result && result.delivered === false) {
        setMessage(success + " Discord DM unavailable. Feedback saved in submission history.");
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
  const loadLevel = (demonId: string) => {
    setEditDemon(demonId);
    const level = levels.find((item) => item.id === Number(demonId));
    if (level) setEditData({ name: level.name, creator: level.creator || "", verifier: level.verifier || "", publisher: level.publisher || "", video_url: level.video_url || "", tags: (level.tags || []).join(", "), password: level.password || "" });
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
        {permissions.length === 0 ? <section className="admin-restricted"><h1><T text={"Access Restricted"}/></h1><p><T text="Your account does not have permission to access the control panel."/></p></section> : <div className="admin-panel-shell">
          <div className="admin-hero">
            <div><p className="admin-eyebrow"><T text="SYRIAN DEMON LIST"/></p><h1><T text={"Staff dashboard"}/></h1></div>
            <div className="admin-role-pill">{staffRoles.length ? staffRoles.map(r=><span key={r}> <T text={r}/> </span>) : <T text={"STAFF"}/>}</div>
          </div>
          <nav className="admin-workspaces" aria-label={uiText("Staff dashboards",uiLocale)}>
            {has(permissions, "manage_bot_settings") && <a href="/admin/bot"><T text="Bot settings"/></a>}
            {workspaces.map(item => (
              <button key={item.id} type="button" aria-pressed={activeWorkspace === item.id} onClick={() => setWorkspace(item.id)}>
                {item.label && <T text={item.label}/>}
                {item.id === "merges" && <span className="admin-count">{props.requests.length}</span>}
                {item.id === "review" && <span className="admin-count">{pending.filter(r => !r.status || r.status === "pending").length}</span>}
              </button>
            ))}
          </nav>
          {busy && <div role="status" className="admin-alert admin-alert--pending"><T text="Working…"/></div>}
          {error && <div role="alert" className="admin-alert admin-alert--error">{error && <T text={error}/>}</div>}
          {message && <div role="status" className="admin-alert admin-alert--success">{message && <T text={message}/>}</div>}

          {activeWorkspace === "merges" && <MergePanel requests={props.requests} players={players} />}
          <section className="admin-section" hidden={activeWorkspace !== "operations"}>
            <div className="admin-section-heading"><div><h2><T text="Operations"/></h2></div></div>
            <div className="admin-action-grid">
              {has(permissions, "remove_record") && <RecordEditor records={records} players={playersById} levels={levelsById} busy={busy} save={save} />}
              {has(permissions, "add_level") && <article className="admin-card"><h3><T text="Add Level by GD ID"/></h3><div className="admin-card-fields"><label className="admin-field"><span><T text={"GD Level ID"}/></span><input value={gdId} onChange={(event) => setGdId(event.target.value)} inputMode="numeric" placeholder="12345678" /></label><button disabled={busy} onClick={() => run(() => post("/api/admin/levels/add-by-id", { gdLevelId: gdId }), "Level added.")}><T text="Fetch & Add Level"/></button></div></article>}
              {has(permissions, "add_record") && <article className="admin-card"><h3><T text={"Add Record"}/></h3><div className="admin-card-fields"><label className="admin-field"><span><T text={"Level"}/></span><select value={addDemon} onChange={(event) => setAddDemon(event.target.value)}><option value=""><T text={"Select level"}/></option>{levelOptions}</select></label><label className="admin-field"><span><T text={"Player"}/></span><input list="admin-players" value={addPlayer} onChange={(event) => setAddPlayer(event.target.value)} placeholder={uiText("Username",uiLocale)} /></label><label className="admin-field"><span><T text="Completion URL"/></span><input value={addVideo} onChange={(event) => setAddVideo(event.target.value)} placeholder="https://youtu.be/..." /></label><div className="admin-toggle"><button className={addPlatform === "pc" ? "active" : ""} onClick={() => setAddPlatform("pc")}><T text={"PC"}/></button><button className={addPlatform === "mobile" ? "active" : ""} onClick={() => setAddPlatform("mobile")}><T text={"Mobile"}/></button></div><button disabled={busy} onClick={() => run(() => post("/api/admin/records/manage", { action: "add", demonId: addDemon, username: addPlayer, videoUrl: addVideo, platform: addPlatform }), "Record added.")}><T text={"Add Record"}/></button></div></article>}
              {has(permissions, "remove_record") && <article className="admin-card"><h3><T text={"Remove Record"}/></h3><div className="admin-card-fields">
              <label className="admin-field admin-field--wide"><span><T text={"Search records"}/></span>
                <input type="search" value={recordSearch} onChange={event => { setRecordSearch(event.target.value); setRemoveRecord(""); }} placeholder={uiText("Player or level",uiLocale)} />
              </label><label className="admin-field"><span><T text={"Level"}/></span><select value={removeDemon} onChange={(event) => { setRemoveDemon(event.target.value); setRemoveRecord(""); }}><option value=""><T text="All levels"/></option>{levelOptions}</select></label><label className="admin-field"><span><T text="Existing record"/></span><select value={removeRecord} onChange={(event) => setRemoveRecord(event.target.value)}><option value="">{removeOptions.length ? `Select record (${removeOptions.length})` : <T text="No matching records"/>}</option>{removeOptions}</select></label><button disabled={busy || !removeRecord} onClick={() => run(() => post("/api/admin/records/manage", { action: "remove", id: removeRecord }), "Record removed.")}><T text={"Remove Record"}/></button></div></article>}
              {has(permissions, "set_governorate") && <article className="admin-card"><h3 id="manage-region"><T text="Set Governorate"/></h3><div className="admin-card-fields"><label className="admin-field"><span><T text={"Player"}/></span><select value={govPlayer} onChange={(event) => setGovPlayer(event.target.value)}><option value=""><T text={"Select player"}/></option>{governoratePlayerOptions}</select></label><label className="admin-field"><span><GovernorateIcon name={governorate} /><T text={"Governorate"}/></span><select value={governorate} onChange={(event) => setGovernorate(event.target.value)}><option value=""><T text={"Select governorate"}/></option>{GOVERNORATES.map((item) => <option key={item} value={item}><T text={item}/></option>)}</select></label><button disabled={busy} onClick={() => run(() => post("/api/admin/players/manage", { action: "set_governorate", playerId: govPlayer, governorate }), "Governorate updated.")}><T text="Set Governorate"/></button></div></article>}
              {has(permissions, "ban_user") && <article className="admin-card"><h3 id="manage-ban"><T text="Ban / Unban User"/></h3><div className="admin-card-fields"><label className="admin-field"><span><T text={"Username"}/></span><input value={banUsername} onChange={(event) => setBanUsername(event.target.value)} placeholder={uiText("Username",uiLocale)} /></label><div className="admin-button-row"><button disabled={busy} onClick={() => run(() => post("/api/admin/players/manage", { action: "ban", username: banUsername }), "User banned.")}><T text={"Ban"}/></button><button disabled={busy} className="admin-danger" onClick={() => run(() => post("/api/admin/players/manage", { action: "unban", username: banUsername }), "User unbanned.")}><T text={"Unban"}/></button></div></div></article>}
              {(has(permissions, "edit_level") || has(permissions, "move_remove_level") || has(permissions, "sync_aredl")) && <article className="admin-card admin-card--wide"><h3><T text="Edit / Move / Remove Level"/></h3><div className="admin-card-fields"><label className="admin-field"><span><T text={"Level"}/></span><select value={editDemon} onChange={(event) => loadLevel(event.target.value)}><option value=""><T text={"Select level"}/></option>{levelOptions}</select></label><label className="admin-field"><span><T text={"Creator"}/></span><input value={editData.creator} onChange={(event) => setEditData({ ...editData, creator: event.target.value })} /></label><label className="admin-field"><span><T text={"Verifier"}/></span><input value={editData.verifier} onChange={(event) => setEditData({ ...editData, verifier: event.target.value })} /></label><label className="admin-field"><span><T text={"Publisher"}/></span><input value={editData.publisher} onChange={(event) => setEditData({ ...editData, publisher: event.target.value })} /></label><label className="admin-field"><span><T text="Video URL"/></span><input value={editData.video_url} onChange={(event) => setEditData({ ...editData, video_url: event.target.value })} /></label><label className="admin-field"><span><T text={"Tags"}/></span><input value={editData.tags} onChange={(event) => setEditData({ ...editData, tags: event.target.value })} placeholder={uiText("Comma separated",uiLocale)} /></label><label className="admin-field"><span><T text={"Password"}/></span><input value={editData.password} onChange={(event) => setEditData({ ...editData, password: event.target.value })} /></label>{has(permissions, "move_remove_level") && <label className="admin-field admin-field--small"><span><T text={"Move rank"}/></span><input value={moveRank} onChange={(event) => setMoveRank(event.target.value)} inputMode="numeric" /></label>}<div className="admin-button-row admin-button-row--wrap">{has(permissions, "edit_level") && <button disabled={busy || !editDemon} onClick={() => run(() => post("/api/admin/levels/manage", { action: "update_meta", demonId: editDemon, ...editData, tags: editData.tags.split(",").map((tag) => tag.trim()).filter(Boolean), creators: editData.creator.split(",").map((creator) => creator.trim()).filter(Boolean) }), "Level metadata saved.")}><T text={"Save Metadata"}/></button>}{has(permissions, "move_remove_level") && <><button disabled={busy || !editDemon || !moveRank} onClick={() => run(() => post("/api/admin/levels/manage", { action: "move", demonId: editDemon, position: moveRank }), "Level moved.")}><T text={"Move Rank"}/></button><button disabled={busy || !editDemon} className="admin-danger" onClick={() => run(() => post("/api/admin/levels/manage", { action: "remove", demonId: editDemon }), "Level removed.")}><T text={"Remove Level"}/></button></>}{has(permissions, "sync_aredl") && <button disabled={busy} onClick={() => run(() => post("/api/admin/levels/manage", { action: "sync_aredl", demonId: editDemon, gdLevelId: levels.find((level) => level.id === Number(editDemon))?.gd_level_id }), "Levels synced with AREDL.")}><T text="Sync All Ranks with AREDL"/></button>}</div></div></article>}
            </div>
          </section>

          <section className="admin-section" hidden={activeWorkspace !== "staff"}>
            <div className="admin-section-heading"><div><h2><T text="Staff & Governance"/></h2></div></div>
            <div className="admin-action-grid admin-action-grid--middle">
              {has(permissions, "manage_staff") && <><ProfileEditor players={players} busy={busy} save={save} /><AuditLog /></>}
              {has(permissions, "manage_staff") && <article className="admin-card admin-card--wide"><h3 id="manage-staff"><T text="Staff Roles & Overrides"/></h3><div className="admin-card-fields"><label className="admin-field"><span><T text={"Player"}/></span><select value={staffPlayer} onChange={(event) => loadStaff(event.target.value)}><option value=""><T text={"Select player"}/></option>{playerOptions}</select></label><div className="admin-check-row">{Object.keys(staffSelected).map((role) => <label key={role}><input type="checkbox" checked={staffSelected[role as keyof typeof staffSelected]} onChange={(event) => setStaffSelected({ ...staffSelected, [role]: event.target.checked })} /><T text={role}/></label>)}</div><label className="admin-field"><span><T text="Staff link"/></span><input value={staffLink} onChange={(event) => setStaffLink(event.target.value)} placeholder="https://discord.gg/..." /></label><label className="admin-field admin-field--wide"><span><T text="Custom permission overrides"/></span><div className="admin-check-row admin-check-row--grid">{PERMISSION_KEYS.map((permission) => <label key={permission}><input type="checkbox" checked={customPermissions.includes(permission)} onChange={(event) => setCustomPermissions(event.target.checked ? [...customPermissions, permission] : customPermissions.filter((item) => item !== permission))} /><T text={permission.replaceAll("_", " ")}/></label>)}</div></label><button disabled={busy || !staffPlayer} onClick={() => run(() => post("/api/admin/players/manage", { action: "set_staff_roles", playerId: staffPlayer, staffRoles: Object.entries(staffSelected).filter(([, enabled]) => enabled).map(([role]) => role), staffLink, customPermissions: customPermissions.length ? customPermissions : null, isEditor: selectedStaff?.is_editor || false, isAdmin: selectedStaff?.is_admin || false }), "Staff settings saved.")}><T text="Save Staff Settings"/></button></div></article>}
              {has(permissions, "manage_permissions") && <article className="admin-card admin-card--wide"><h3><T text="Role Permissions Matrix"/></h3><div className="admin-matrix"><div className="admin-matrix-row admin-matrix-head"><span><T text="Command"/></span>{MATRIX_ROLES.map((role) => <span key={role}><T text={role}/></span>)}</div>{PERMISSION_KEYS.map((permission) => <div className="admin-matrix-row" key={permission}><span><T text={permission.replaceAll("_", " ")}/></span>{MATRIX_ROLES.map((role) => <label key={role}><input type="checkbox" aria-label={`${role}: ${permission.replaceAll("_", " ")}`} checked={(matrix[role] || []).includes(permission)} onChange={(event) => setMatrix({ ...matrix, [role]: event.target.checked ? [...(matrix[role] || []), permission] : (matrix[role] || []).filter((item) => item !== permission) })} /></label>)}</div>)}</div><button disabled={busy} onClick={() => run(() => post("/api/admin/permissions", { rolePermissions: matrix }), "Role permissions saved.")}><T text="Save Permission Matrix"/></button></article>}
              {has(permissions, "manage_changelog") && <article className="admin-card admin-card--wide"><h3><T text="Changelog Manager"/></h3><label className="admin-field admin-activity-search">
              <span><T text="Search changelog"/></span>
              <input type="search" value={activitySearch} onChange={event => setActivitySearch(event.target.value)} placeholder={uiText("Event type, level, or note",uiLocale)} />
              </label><div className="admin-activity-list">{visibleActivities.map((activity) => <div className="admin-activity" key={activity.id}><div><span>{activity.kind}</span><p>{String(activity.payload.message || activity.payload.level_name || JSON.stringify(activity.payload))}</p><time>{new Date(activity.created_at).toLocaleString()}</time></div><button disabled={busy} className="admin-danger" onClick={() => run(() => post("/api/admin/activity/manage", { action: "delete", id: activity.id }), "Changelog entry deleted.")}><T text={"Delete"}/></button></div>)}{visibleActivities.length === 0 && <p className="admin-empty"><T text={activities.length ? "No changelog entries match your search." : "No changelog entries."}/></p>}</div><div className="admin-inline-form"><input value={activityNote} onChange={(event) => setActivityNote(event.target.value)} placeholder={uiText("Custom changelog note",uiLocale)} /><button disabled={busy || !activityNote.trim()} onClick={() => run(async () => { await post("/api/admin/activity/manage", { action: "add", kind: "custom", payload: { message: activityNote, author: "Control Panel" } }); setActivityNote(""); }, "Changelog note added.")}><T text={"Add Note"}/></button></div></article>}
            </div>
          </section>

          {activeWorkspace === "review" && <Reviews rows={pending} viewer={props.viewer} players={playersById} levels={levelsById}
            canCreate={has(permissions,"add_record")} canPlace={has(permissions,"add_level")} manager={has(permissions,"manage_staff")} busy={busy}
            execute={(body, success, done) => run(async () => {
              const result = await post("action" in body && body.action === "create_pending" ? "/api/admin/records/manage" : "/api/submissions/review", body);
              if (result.results) {
                const failures = result.results.filter((item: {success:boolean}) => !item.success);
                if (failures.length) {
                  router.refresh();
                  throw new Error(failures.length + " failed. " + failures[0].error);
                }
                result.delivered = result.results.every((item: {delivered:boolean}) => item.delivered !== false);
                result.auditLogged = result.results.every((item: {auditLogged:boolean}) => item.auditLogged !== false);
              }
              done?.();
              return result;
            }, success)} />}
          {activeWorkspace === "players" && <Directory busy={busy} create={username => save("/api/admin/players/manage",{action:"placeholder",username},"Placeholder created.")} players={players} members={syrianPlayerIds}
            canBan={has(permissions,"ban_user")} showBans={has(permissions,"ban_user") || has(permissions,"manage_staff")}
            canStaff={has(permissions,"manage_staff")} canRegion={has(permissions,"set_governorate")}
            select={(player, task) => {
              if (task === "staff") { loadStaff(player.id); setWorkspace("staff"); }
              else { setBanUsername(player.username); setGovPlayer(player.id); setGovernorate(player.governorate || ""); setWorkspace("operations"); }
              requestAnimationFrame(() => document.getElementById("manage-" + task)?.scrollIntoView({block:"center"}));
            }} />}
        </div>}
        <datalist id="admin-players">{players.map((player) => <option key={player.id} value={player.username} />)}</datalist>
      </PageTransition>
    </>
  );
}


