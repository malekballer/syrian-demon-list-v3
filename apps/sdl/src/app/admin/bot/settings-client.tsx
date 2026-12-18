'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { emptyBotConfig, type BotConfig, type BotField } from '@/lib/bot-config-fields';

const groups: { title: string; fields: [BotField, string][] }[] = [
  { title: 'Discord channels', fields: [['queue', 'Review queue'], ['records', 'Approved records'], ['changelog', 'List changelog'], ['statistics', 'Statistics'], ['links', 'List links'], ['websiteUpdates', 'Website updates']] },
  { title: 'Completion roles', fields: [['slayerRole', 'Slayer · 1 completion'], ['championRole', 'Champion · 15 completions']] },
  { title: 'Staff role counterparts', fields: [['ownerRole', 'Owner'], ['adminRole', 'Admin'], ['helperRole', 'Helper'], ['trialRole', 'Trial'], ['devRole', 'Developer']] },
  { title: 'Links', fields: [['xUrl', 'X profile URL']] },
];

export default function BotSettings() {
  const [guildId, setGuildId] = useState('');
  const [settings, setSettings] = useState<BotConfig>(emptyBotConfig);
  const [message, setMessage] = useState('Loading settings…');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch('/api/admin/bot-settings').then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load settings.');
      setGuildId(data.guildId); setSettings(data.settings); setMessage(''); setReady(true);
    }).catch(error => setMessage(error.message));
  }, []);
  async function save() {
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/admin/bot-settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, settings }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save settings.');
      setMessage(data.auditLogged ? 'Settings saved.' : 'Settings saved; audit log was unavailable.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save settings.'); }
    finally { setBusy(false); }
  }
  return <main className="admin-panel-page"><div className="admin-panel-shell"><div className="admin-card admin-card--wide">
    <Link href="/queue">← Admin panel</Link><h1>Bot settings</h1>
    <p>Configure where the bot posts and which Discord roles correspond to SDL roles. Leave a field blank to disable it.</p>
    {message && <p role="status">{message}</p>}
    {ready && <><label className="admin-field"><span>Discord server ID</span><input value={guildId} onChange={event => setGuildId(event.target.value)} inputMode="numeric" /></label>
      {groups.map(group => <section className="admin-section" key={group.title}><h2>{group.title}</h2><div className="admin-card-fields">{group.fields.map(([field, label]) => <label className="admin-field" key={field}><span>{label}</span><input value={settings[field]} onChange={event => setSettings({ ...settings, [field]: event.target.value })} placeholder={field === 'xUrl' ? 'https://x.com/username' : 'Discord ID'} /></label>)}</div></section>)}
      <p>Role counterparts are managed by the bot. Only editable roles with no Discord permissions can be synced. X account credentials remain in server secrets.</p>
      <button disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save bot settings'}</button></>}
  </div></div></main>;
}
