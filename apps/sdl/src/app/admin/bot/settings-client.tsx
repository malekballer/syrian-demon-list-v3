'use client';

import { T } from '@/components/Language';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { emptyBotConfig, type BotConfig, type BotField } from '@/lib/bot-config-fields';

const groups: { title: string; fields: [BotField, string][] }[] = [
  { title: 'Discord channels', fields: [['queue', 'Review queue'], ['records', 'Approved records'], ['changelog', 'List changelog'], ['statistics', 'Statistics'], ['links', 'List links'], ['websiteUpdates', 'Website updates'], ['xDrafts', 'X post drafts']] },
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
  const [testing, setTesting] = useState(false);
  const [report, setReport] = useState('');
  async function testChannels() {
    if (!window.confirm('Send a test to every saved Discord channel, including public channels? Messages will be deleted after 30 seconds.')) return;
    setTesting(true);
    setReport('Requesting test…');
    try {
      for (let attempt = 0; attempt < 25; attempt++) {
        if (attempt) await new Promise(resolve => setTimeout(resolve, 4000));
        const response = await fetch('/api/admin/bot-settings', {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guildId, poll: attempt > 0 }),
        });
        const result = await response.json();
        if (!response.ok || !result) throw new Error(result?.error || 'Test unavailable.');
        setReport(result.status);
        if (result.done) return;
      }
      setReport('Test timed out. Check the bot and saved server ID.');
    } catch (error) { setReport(error instanceof Error ? error.message : 'Test unavailable.'); }
    finally { setTesting(false); }
  }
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
  return <main className="admin-panel-page"><div className="admin-panel-shell">
    <div className="admin-hero"><div><p className="admin-eyebrow"><T text="SYRIAN DEMON LIST"/></p><h1><T text="Bot settings"/></h1><p><T text="Manage Discord channels, roles and links in one place."/></p></div><Link className="admin-bot-back" href="/queue"><T text="← Admin workspace"/></Link></div>
    {message && <p className="admin-bot-help" role="status">{message && <T text={message}/>}</p>}
    {ready && <>
      <section className="admin-card admin-bot-card"><div className="admin-bot-intro"><h3><T text={"Discord server"}/></h3><p><T text="Choose where the bot works. Leave a channel or role blank to disable it."/></p></div><label className="admin-field"><span><T text="Server ID"/></span><input value={guildId} onChange={event => setGuildId(event.target.value)} inputMode="numeric" /></label></section>
      {groups.map(group => <section className="admin-card admin-bot-card" key={group.title}><h3>{group.title && <T text={group.title}/>}</h3><div className="admin-card-fields">{group.fields.map(([field, label]) => <label className="admin-field" key={field}><span><T text={label}/></span><input value={settings[field]} onChange={event => setSettings({ ...settings, [field]: event.target.value })} placeholder={field === 'xUrl' ? 'https://x.com/username' : 'Discord ID'} /></label>)}</div></section>)}
      <div className="admin-card admin-bot-card"><p><T text="Role counterparts are managed by the bot. Only editable roles with no Discord permissions can be synced. X account credentials remain in server secrets."/></p><div className="admin-bot-actions"><button disabled={busy || testing} onClick={testChannels}>{testing ? <T text={'Testing…'}/> : <T text={'Test all saved channels'}/>}</button><button disabled={busy || testing} onClick={save}>{busy ? 'Saving…' : <T text={'Save bot settings'}/>}</button></div>{report && <p role="status">{report}</p>}</div>
    </>}
  </div></main>;
}
