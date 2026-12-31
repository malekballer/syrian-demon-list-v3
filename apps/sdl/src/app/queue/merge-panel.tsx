
import {translate as uiText,useLanguage as useUiLocale} from "@/components/Language";
import { LevelName, T } from '@/components/Language';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { PanelPlayer } from './queue-client';

export type MergeRequest = { id: string; from_username: string; player_id: string; sourceId?: string; requested_at: string };
type Preview = {
  source: string; target: string; sourceLinked: boolean; targetLinked: boolean; version: string;
  records: { level: string; progress: number; status: string; targetStatus: string | null; sameVideo: boolean; keepSource: boolean }[];
};

export default function MergePanel({ players, requests }: { players: PanelPlayer[]; requests: MergeRequest[] }) {
  const uiLocale=useUiLocale();
  const router = useRouter();
  const [requestId, setRequest] = useState('');
  const [oldName, setOld] = useState('');
  const [keepName, setKeep] = useState('');
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const find = (name: string) => players.find(p => p.username.trim().toLowerCase() === name.trim().toLowerCase());
  const byId = (id: string) => players.find(p => p.id === id);
  const source = find(oldName);
  const target = find(keepName);
  function select(row?: MergeRequest) {
    setRequest(row?.id || '');
    setOld(row?.sourceId ? byId(row.sourceId)?.username || '' : row?.from_username || '');
    setKeep(row ? byId(row.player_id)?.username || '' : '');
    setPreview(undefined);
    setError('');
    setMessage('');
  }
  async function run(action: 'preview_merge' | 'merge' | 'deny_merge') {
    const reason = action === 'deny_merge' ? window.prompt('Reason for the requester')?.trim() : undefined;
    if (action === 'deny_merge' && !reason) return;
    if (action === 'merge' && !window.confirm(`Transfer SDL records from ${oldName} to ${keepName}? ${keepName} keeps the active records.`)) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/admin/players/manage', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, requestId, reason, sourcePlayerId: source?.id, targetPlayerId: target?.id, version: preview?.version }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Merge request failed.');
      if (action === 'preview_merge') { setPreview(data); return; }
      select();
      setMessage(action === 'deny_merge' ? 'Request declined.' : `Transferred ${data.moved} records to ${keepName}. Archived ${data.archived} duplicates. No records deleted.`);
      router.refresh();
    } catch (e) {
      setPreview(undefined);
      setError(e instanceof Error ? e.message : 'Refresh and check the request status.');
    } finally { setBusy(false); }
  }
  return <section className="admin-section">
    <div className="admin-section-heading"><h2><T text={"Player merges"}/></h2></div>
    <div className="admin-action-grid">
      <article className="admin-card">
        <h3><T text="Pending requests ·"/> {requests.length}</h3>
        {requests.map(row => <button disabled={busy} key={row.id} type="button" aria-pressed={row.id === requestId} onClick={() => select(row)}>
          {row.from_username} → {byId(row.player_id)?.username || 'Missing account'} · {new Date(row.requested_at).toLocaleDateString()}
        </button>)}
        {!requests.length && <p className="admin-empty"><T text={"No pending requests."}/></p>}
        <button type="button" disabled={busy} onClick={() => select()}><T text="Start a manual merge"/></button>
      </article>
      <article className="admin-card admin-card--wide">
        <h3><T text={requestId ? 'Review request' : 'Manual transfer'}/></h3>
        <datalist id="merge-players">{players.map(p => <option key={p.id} value={p.username} />)}</datalist>
        <div className="admin-card-fields">
          <label className="admin-field"><T text="Move records from"/> <input type="search" list="merge-players" disabled={busy || !!requestId} value={oldName} placeholder={uiText("Old username",uiLocale)} onChange={e => { setOld(e.target.value); setPreview(undefined); }} />
          </label>
          <label className="admin-field"><T text="Keep this account"/> <input type="search" list="merge-players" disabled={busy || !!requestId} value={keepName} placeholder={uiText("Current username",uiLocale)} onChange={e => { setKeep(e.target.value); setPreview(undefined); }} />
          </label>
          {!requestId && <button disabled={busy} onClick={() => { setOld(keepName); setKeep(oldName); setPreview(undefined); }}><T text={"Swap accounts"}/></button>}
          {requestId && <button className="admin-danger" disabled={busy} onClick={() => run('deny_merge')}><T text="Decline with reason"/></button>}
          {oldName && keepName && (!source || !target || source.id === target.id) && <p>{requestId
            ? 'This request has no distinct source and target. Decline it and ask for the previous username.'
            : 'Choose two different existing players.'}</p>}
          {!preview && <button disabled={busy || !source || !target || source.id === target.id} onClick={() => run('preview_merge')}><T text={"Preview records"}/></button>}
        </div>
        {preview && <>
          <div className="admin-merge-preview"><strong>{preview.source} → {preview.target}</strong>
            <small>{preview.source} · {preview.sourceLinked ? 'Discord linked' : 'No Discord link'} → {preview.target} · {preview.targetLinked ? 'Discord linked' : 'No Discord link'}</small>
            {preview.sourceLinked && !preview.targetLinked && <p role="alert"><T text="The source has Discord linked. Future submissions will still go there. Swap accounts to keep that login with these records."/></p>}
            <small>{preview.records.length} <T text="SDL records ·"/> {preview.records.filter(r => r.targetStatus).length} <T text="overlaps. Verify ownership before confirming. Discord links, permissions and other lists stay unchanged."/></small>
          </div>
          <div className="admin-activity-list">{preview.records.map((r,i) => <div className="admin-activity" key={i}><div>
            <strong><LevelName name={r.level}/></strong>
            <p>{preview.source} · {r.status}{r.targetStatus && ` / ${preview.target} · ${r.targetStatus}`}</p>
            <small>{r.targetStatus ? `${r.sameVideo ? 'Same video' : 'Different videos'} · keep ${r.keepSource ? preview.source : preview.target}’s record and archive the other with its history.` : `Move to ${preview.target}`}</small>
          </div></div>)}</div>
          <button disabled={busy} onClick={() => run('merge')}><T text="Confirm transfer to"/> {preview.target}</button>
        </>}
        {busy && <p role="status"><T text="Processing…"/></p>}
        {error && <div role="alert" className="admin-alert admin-alert--error">{error && <T text={error}/>}</div>}
        {message && <div role="status" className="admin-alert admin-alert--success">{message && <T text={message}/>}</div>}
      </article>
    </div>
  </section>;
}
