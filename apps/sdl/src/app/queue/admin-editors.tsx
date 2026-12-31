"use client";


import {translate as uiText,useLanguage as useUiLocale} from "@/components/Language";
import { T } from '@/components/Language';
import { useState } from "react";
import type { PanelLevel, PanelPlayer, PanelRecord } from "./queue-client";

type Save = (url: string, body: unknown, message: string) => Promise<void>;
type EditableRecord = Pick<PanelRecord, "id" | "demon_id" | "player_id" | "progress" | "platform" | "video_url" | "sort_date" | "video_uploaded_at">;

export function RecordEditor({ records, players, levels, busy, save }: {
  records: EditableRecord[];
  players: Map<string, PanelPlayer>;
  levels: Map<number, PanelLevel>;
  busy: boolean;
  save: Save;
}) {
  const uiLocale=useUiLocale();
  const [search, setSearch] = useState("");
  const [id, setId] = useState("");
  const label = (record: EditableRecord) =>
    `${players.get(record.player_id)?.username ?? "Unknown player"} · ${levels.get(record.demon_id ?? -1)?.name ?? "Unknown level"}`;
  const matches = records.filter(record => label(record).toLowerCase().includes(search.trim().toLowerCase()));
  const selected = matches.find(record => record.id === id);
  return (
    <article className="admin-card admin-card--wide">
      <h3><T text={"Edit approved record"}/></h3>
      <div className="admin-card-fields">
        <label className="admin-field"><T text="Find a record"/> <input type="search" value={search} onChange={event => { setSearch(event.target.value); setId(""); }} placeholder={uiText("Player or level",uiLocale)} />
        </label>
        <label className="admin-field"><T text={"Record"}/>
          <select value={id} onChange={event => setId(event.target.value)}>
            <option value="">{matches.length ? `Select from ${matches.length} records` : <T text="No matching records"/>}</option>
            {matches.map(record => <option key={record.id} value={record.id}>{label(record)}</option>)}
          </select>
        </label>
      </div>
      {selected && <form className="admin-card-fields admin-editor-form" key={selected.id} onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        void save("/api/admin/records/manage", {
          action: "edit", id: selected.id,
          platform: fields.get("platform"), videoUrl: fields.get("videoUrl"),
          sortDate: fields.get("sortDate") || null,
        }, "Record updated.");
      }}>
        
        <label className="admin-field"><T text="Platform"/> <select name="platform" defaultValue={selected.platform === "mobile" ? "mobile" : "pc"}>
            <option value="pc"><T text={"PC"}/></option><option value="mobile"><T text={"Mobile"}/></option>
          </select>
        </label>
        <label className="admin-field admin-field--wide"><T text="Video URL"/> <input name="videoUrl" type="url" required defaultValue={selected.video_url ?? ""} />
        </label>
        <label className="admin-field admin-field--wide"><T text="Upload date and order (UTC)"/> <input name="sortDate" type="datetime-local" step="1" defaultValue={selected.sort_date ? new Date(selected.sort_date).toISOString().slice(0,19) : ""} />
          <small><T text="Leave blank for automatic ordering."/> {selected.video_uploaded_at && new Date(selected.video_uploaded_at).toUTCString()}</small>
        </label>
        <button disabled={busy}><T text={"Save record"}/></button>
      </form>}
    </article>
  );
}

export function ProfileEditor({ players, busy, save }: { players: PanelPlayer[]; busy: boolean; save: Save }) {
  const [id, setId] = useState("");
  const selected = players.find(player => player.id === id);
  return (
    <article className="admin-card admin-card--wide">
      <h3><T text={"Edit player profile"}/></h3>
      <label className="admin-field"><T text={"Player"}/>
        <select value={id} onChange={event => setId(event.target.value)}>
          <option value=""><T text={"Select player"}/></option>
          {players.map(player => <option key={player.id} value={player.id}>{player.username}</option>)}
        </select>
      </label>
      {selected && <form className="admin-card-fields admin-editor-form" key={selected.id} onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        void save("/api/admin/profiles", { playerId: selected.id, username: fields.get("username"), bio: fields.get("bio"),
          avatarUrl: fields.get("avatarUrl"), disablePattern: fields.has("disablePattern") }, "Profile updated.");
      }}>
        <label className="admin-field admin-field--wide"><T text="Display username"/> <input name="username" required maxLength={32} defaultValue={selected.username} />
        </label>
        <label className="admin-field admin-field--wide"><T text={"Bio"}/>
          <textarea name="bio" rows={3} maxLength={300} defaultValue={selected.bio ?? ""} />
        </label>
        <label className="admin-field admin-field--wide"><T text="Avatar URL"/> <input name="avatarUrl" type="url" maxLength={500} defaultValue={selected.avatar_url ?? ""} />
        </label>
        <label className="admin-check-row"><input name="disablePattern" type="checkbox" defaultChecked={selected.disable_bg_pattern} /> <T text="Hide profile background pattern"/></label>
        <div className="admin-button-row admin-button-row--wrap"><button disabled={busy}><T text={"Save profile"}/></button>
          <a href={`/player/${encodeURIComponent(selected.username)}`} target="_blank" rel="noopener noreferrer"><T text="Open public profile"/></a>
        </div>
      </form>}
    </article>
  );
}

interface AuditEntry {
  id: number;
  created_at: string;
  payload: { actor_name: string; action: string; target: string };
}

export function AuditLog() {
  const uiLocale=useUiLocale();
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const filtered = entries?.filter(({ payload }) =>
    `${payload.actor_name} ${payload.action} ${payload.target}`.toLowerCase().includes(search.trim().toLowerCase()));
  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/audit", { cache: "no-store" });
      if (!response.ok) throw new Error("Could not load the audit log.");
      setEntries((await response.json()).entries);
    } catch {
      setError("Could not load the audit log. Try refreshing.");
    } finally {
      setLoading(false);
    }
  };
  return (
    <article className="admin-card admin-card--wide">
      <h3><T text={"Staff audit log"}/></h3>
      <div className="admin-card-fields">
        <label className="admin-field"><T text="Search the latest 100 actions"/> <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={uiText("Staff member, action, or target ID",uiLocale)} />
        </label>
        <button type="button" disabled={loading} onClick={load}><T text={loading ? "Loading…" : entries ? "Refresh audit log" : "Load audit log"}/></button>
      </div>
      {error && <p role="alert">{error && <T text={error}/>}</p>}
      {filtered?.length === 0 && <div className="admin-empty">{entries?.length ? "No matching actions." : "No staff actions recorded yet."}</div>}
      <div className="admin-activity-list admin-editor-form">
        {filtered?.map(entry => <div className="admin-activity" key={entry.id}>
          <div><span>{entry.payload.action}</span><p>{entry.payload.actor_name} · {entry.payload.target}</p>
            <time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString()}</time></div>
        </div>)}
      </div>
    </article>
  );
}
