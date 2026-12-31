"use client";


import {translate as uiText,useLanguage as useUiLocale} from "@/components/Language";
import { T, LevelName, LanguageSettings } from '@/components/Language';
import GovernorateIcon from '@/components/GovernorateIcon';
import { LiquidGlassSettings } from "@/components/LiquidGlass";

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase-client';
import { useAuth } from '@/lib/use-auth';
import { SocialLinkIcon } from '@/components/SocialLinkIcon';

const GOVERNORATES = [
  'Damascus', 'Rif Dimashq', 'Aleppo', 'Homs', 'Hama',
  'Latakia', 'Tartus', 'Idlib', 'Daraa', 'As-Suwayda',
  'Quneitra', 'Deir ez-Zor', 'Raqqa', 'Al-Hasakah',
];

const SOCIAL_OPTIONS = [
  { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@channel' },
  { key: 'twitch', label: 'Twitch', placeholder: 'https://twitch.tv/username' },
  { key: 'twitter', label: 'Twitter / X', placeholder: 'https://x.com/username' },
  { key: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@username' },
  { key: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/username' },
  { key: 'aredl', label: 'AREDL', placeholder: 'https://aredl.com/player' },
  { key: 'pointercrate', label: 'Pointercrate', placeholder: 'https://pointercrate.com/player' },
  { key: 'spreadsheet', label: 'Spreadsheet', placeholder: 'https://docs.google.com/spreadsheets/...' },
] as const;

type SocialKey = typeof SOCIAL_OPTIONS[number]['key'];
type SocialRow = { key: SocialKey; value: string };

function normalizeSocialUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/^http:\/\//i, 'https://');
}

interface CompletedLevel {
  name: string;
  thumbnail_url: string | null;
  gd_level_id: number | string | null;
}

interface ProfileData {
  username: string;
  bio: string;
  governorate: string;
  avatarUrl: string | null;
  socials: Record<string, string | null>;
  disable_bg_pattern: boolean;
}

interface AccountClientProps {
  previousNames: string[];
  mergeHistory: { id: string; from: string; status: string; reason: string }[];
  initialProfile: ProfileData;
  discordId: string;
  discordUsername: string;
  completedLevels: CompletedLevel[];
}

function SocialIcon({ kind }: { kind: SocialKey }) {
  return <SocialLinkIcon kind={kind} size={15} />;
}

function Toggle({ checked, onChange, label, description, disabled }: { disabled:boolean; checked: boolean; onChange: (value: boolean) => void; label: string; description: string }) {
  return (
    <label className="account-toggle-row">
      <span>
        <strong><T text={label}/></strong>
        <small><T text={description}/></small>
      </span>
      <input type="checkbox" disabled={disabled} checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="account-toggle" aria-hidden="true"><span /></span>
    </label>
  );
}

export default function AccountClient({ previousNames, mergeHistory, initialProfile, discordId, discordUsername, completedLevels }: AccountClientProps) {
  const uiLocale=useUiLocale();
  const router = useRouter();
  const { user, clearAuth, refreshAuth } = useAuth();
  const [username, setUsername] = useState(initialProfile.username);
  const [bio, setBio] = useState(initialProfile.bio);
  const [governorate, setGovernorate] = useState(initialProfile.governorate);
  const [socialRows, setSocialRows] = useState<SocialRow[]>(() => SOCIAL_OPTIONS
    .filter((option) => Boolean(initialProfile.socials?.[option.key]))
    .map((option) => ({ key: option.key, value: initialProfile.socials[option.key] || '' })));
  const [disableBgPattern, setDisableBgPattern] = useState(initialProfile.disable_bg_pattern);
  const [hideBanner, setHideBanner] = useState(initialProfile.socials?.hide_profile_banner === 'true');
  const [profileBackground, setProfileBackground] = useState(initialProfile.socials?.profile_bg_level_id || '');
  const [mergeUsername, setMergeUsername] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionPending, setActionPending] = useState<'avatar' | 'merge' | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [avatarUrl, setAvatarUrl] = useState(initialProfile.avatarUrl);

  const availableSocials = useMemo(() => SOCIAL_OPTIONS.filter((option) => !socialRows.some((row) => row.key === option.key)), [socialRows]);
  const selectedBackground = completedLevels.find((level) => String(level.gd_level_id) === String(profileBackground));
  const connectedHandle = discordUsername || initialProfile.socials?.discord_username || user?.username || 'Connected Discord account';

  const postAction = async (body: Record<string, unknown>) => {
    const response = await fetch('/api/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Request failed');
    return data;
  };

  const saveDisplay = async (banner:boolean, solid:boolean) => {
    if (saving) return;
    setSaving(true);
    setHideBanner(banner);
    setDisableBgPattern(solid);
    document.body.classList.toggle('no-bg-pattern', solid);
    try {
      await postAction({socials:{hide_profile_banner:banner ? 'true' : null},disable_bg_pattern:solid});
      await refreshAuth();
      router.refresh();
      setMessage({type:'success',text:'Display settings saved.'});
    } catch (error) {
      setHideBanner(hideBanner);
      setDisableBgPattern(disableBgPattern);
      document.body.classList.toggle('no-bg-pattern', disableBgPattern);
      setMessage({type:'error',text:error instanceof Error ? error.message : 'Could not save display settings.'});
    } finally { setSaving(false); }
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const socials: Record<string, string | number | boolean | null> = Object.fromEntries(socialRows.map((row) => [row.key, normalizeSocialUrl(row.value)]));
      socials.hide_profile_banner = hideBanner ? 'true' : null;
      socials.profile_bg_level_id = profileBackground || null;
      const data = await postAction({ username, bio, governorate: governorate || null, socials, disable_bg_pattern: disableBgPattern });
      setMessage({ type: 'success', text: 'Settings saved successfully' });
      if (data.user?.username) setUsername(data.user.username);
      window.dispatchEvent(new Event('auth-changed'));
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Failed to save settings' });
    } finally {
      setSaving(false);
    }
  };

  const handleRefreshAvatar = async () => {
    setActionPending('avatar');
    setMessage(null);
    try {
      const data = await postAction({ action: 'refresh_discord' });
      if (data.user?.avatarUrl) setAvatarUrl(data.user.avatarUrl);
      setMessage({ type: 'success', text: 'Discord avatar refreshed' });
      window.dispatchEvent(new Event('auth-changed'));
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Failed to refresh avatar' });
    } finally {
      setActionPending(null);
    }
  };

  const handleMergeRequest = async () => {
    setActionPending('merge');
    setMessage(null);
    try {
      await postAction({ action: 'merge_request', fromUsername: mergeUsername });
      setMessage({ type: 'success', text: 'Merge request submitted for review' });
      setMergeUsername('');
      router.refresh();
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Failed to submit merge request' });
    } finally {
      setActionPending(null);
    }
  };

  const addSocial = (key: SocialKey) => {
    setSocialRows((rows) => [...rows, { key, value: '' }]);
  };

  return (
    <main className="page-account">
      <div className="account-container">
        <div className="account-heading">
          <h1><T text={"Settings"}/></h1>
          <p><T text={"Manage your profile, display preferences, and linked account."}/></p>
        </div>

        <section className="account-card account-profile-card">
          <div className="account-card-heading">
            <span><T text={"Profile"}/></span>
            <small><T text={"Public identity and social links"}/></small>
          </div>

          <div className="account-profile-grid">
            <div className="account-form-stack">
              <label className="account-field">
                <span><T text={"Username"}/></span>
                <input value={username} onChange={(event) => setUsername(event.target.value)} maxLength={32} />
              </label>
              <label className="account-field">
                <span><T text={"Bio"}/></span>
                <textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={300} rows={4} placeholder={uiText("Tell the community about yourself...",uiLocale)} />
              </label>
              <label className="account-field">
                <span><GovernorateIcon name={governorate} /><T text={"Governorate"}/></span>
                <select value={governorate} onChange={(event) => setGovernorate(event.target.value)}>
                  <option value=""><T text={"Not specified"}/></option>
                  {GOVERNORATES.map((item) => <option key={item} value={item}><T text={item}/></option>)}
                </select>
              </label>
              <label className="account-field">
                <span><T text={"Profile Banner"}/></span>
                <select disabled={hideBanner} value={profileBackground} onChange={(event) => setProfileBackground(event.target.value)}>
                  <option value=""><T text={"Hardest completion (default)"}/></option>
                  {completedLevels.map((level) => <option key={String(level.gd_level_id)} value={String(level.gd_level_id)}><LevelName name={level.name}/></option>)}
                </select>
              </label>
              {!hideBanner && selectedBackground?.thumbnail_url && (
                <div className="account-background-preview">
                  <img src={selectedBackground.thumbnail_url} alt={`${selectedBackground.name} banner preview`} />
                  <span><LevelName name={selectedBackground.name}/></span>
                </div>
              )}

              <div className="account-socials">
                <div className="account-socials-title"><span><T text={"Social Media"}/></span><small><T text={"Links shown on your public profile"}/></small></div>
                {socialRows.map((row) => {
                  const option = SOCIAL_OPTIONS.find((item) => item.key === row.key)!;
                  return (
                    <div className="account-social-row" key={row.key}>
                      <span className="account-social-icon"><SocialIcon kind={row.key} /></span>
                      <strong><T text={option.label}/></strong>
                      <span className="account-social-input-wrap">
                        <input
                          value={row.value}
                          placeholder={option.placeholder}
                          autoComplete="off"
                          data-lpignore="true"
                          onChange={(event) => setSocialRows((rows) => rows.map((item) => item.key === row.key ? { ...item, value: event.target.value } : item))}
                        />
                      </span>
                      <button type="button" aria-label={`Remove ${option.label}`} title={`Remove ${option.label}`} onClick={() => setSocialRows((rows) => rows.filter((item) => item.key !== row.key))}>×</button>
                    </div>
                  );
                })}
                {availableSocials.length > 0 && (
                  <label className="account-add-social">
                    <span><T text="+ Add Social Media"/></span>
                    <select value="" onChange={(event) => { if (event.target.value) addSocial(event.target.value as SocialKey); }}>
                      <option value=""><T text={"Choose a platform"}/></option>
                      {availableSocials.map((option) => <option key={option.key} value={option.key}><T text={option.label}/></option>)}
                    </select>
                  </label>
                )}
              </div>
            </div>

            <aside className="account-avatar-panel">
              <img src={avatarUrl || user?.avatarUrl || '/list_icon.png'} alt="Avatar preview" />
              <strong>{username}</strong>
              <button type="button" onClick={handleRefreshAvatar} disabled={actionPending === 'avatar'}>
                {actionPending === 'avatar' ? <T text={'Refreshing...'}/> : <T text={'Refresh Avatar'}/>}
              </button>
            </aside>
          </div>

          <button type="button" className="account-save-button" onClick={handleSave} disabled={saving}>
            <T text={saving ? 'Saving...' : 'Save Changes'}/>
          </button>
        </section>

        <section className="account-card">
          <div className="account-card-heading">
            <span><T text={"Display Settings"}/></span>
            <small><T text={"Changes save automatically"}/></small>
          </div>
          <div className="account-toggle-list">
            <Toggle disabled={saving} checked={hideBanner} onChange={value=>void saveDisplay(value,disableBgPattern)} label="Hide profile banner" description="Keep your chosen level saved and hide the image on your leaderboard profile." />
            <Toggle disabled={saving} checked={disableBgPattern} onChange={value=>void saveDisplay(hideBanner,value)} label="Disable background mosaic pattern" description="Use a solid background, including in Liquid Glass." />
          </div>
        </section>

        <section className="account-card">
          <div className="account-card-heading">
            <span><T text={"Transfer old SDL records"}/></span>
            <small><T text={"Your current account keeps its Discord link"}/></small>
          </div>
          <div className="account-connected-account">
            <img src={avatarUrl || user?.avatarUrl || '/list_icon.png'} alt="Discord avatar" />
            <div>
              <strong><T text={"Connected Discord"}/></strong>
              <span>{connectedHandle}</span>
              <small><T text="Discord ID:"/> {discordId || 'Unavailable'} <T text="· Connected via Discord OAuth 2.0"/></small>
            </div>
          </div>
          <div className="account-merge-row">
            <label className="account-field">
              <span><T text={"Old Leaderboard Username"}/></span>
              <datalist id="previous-players">{previousNames.map(name => <option key={name} value={name} />)}</datalist>
              <input list="previous-players" value={mergeUsername} onChange={(event) => setMergeUsername(event.target.value)} placeholder={uiText("Enter your previous username",uiLocale)} maxLength={32} />
            </label>
            <button type="button" onClick={handleMergeRequest} disabled={actionPending === 'merge' || !mergeUsername.trim() || mergeUsername.trim().toLowerCase() === initialProfile.username.toLowerCase() || mergeHistory.some(r => r.status === 'pending' && r.from.toLowerCase() === mergeUsername.trim().toLowerCase())}>
              {actionPending === 'merge' ? <T text={'Submitting...'}/> : <T text={'Submit Merge Request'}/>}
            </button>
          </div>
          {mergeUsername.trim() && <p><T text={"Request staff review to transfer records from"}/> <strong>{mergeUsername.trim()}</strong> <T text={"to"}/> <strong>{initialProfile.username}</strong>.</p>}
          {mergeHistory.map(row => <div className="account-connected-account" key={row.id}><div>
            <strong>{row.from} → {initialProfile.username}</strong>
            <span>{row.status === 'pending' ? <T text={'Awaiting staff review'}/> : row.status === 'rejected' ? 'Declined' : row.status === 'completed' || row.status === 'accepted' ? 'Completed' : row.status}{row.reason && ` · ${row.reason}`}</span>
          </div></div>)}
        </section>

        {message && <div className={`account-message ${message.type}`} role="status"><T text={message.text}/></div>}

        <LanguageSettings />
        <LiquidGlassSettings />
        <section className="account-card">
          <div className="account-connected-account">
            <div><strong><T text="Signed in as"/> {initialProfile.username}</strong><small>{connectedHandle}</small></div>
            <button className="account-save-button" style={{ width: "auto", marginLeft: "auto" }} type="button" onClick={async () => {
              const { error } = await createClient().auth.signOut({ scope: 'local' });
              if (error) { setMessage({ type: 'error', text: 'Could not log out. Try again.' }); return; }
              clearAuth();
              window.location.assign('/');
            }}><T text={"Log out"}/></button>
          </div>
        </section>
      </div>
    </main>
  );
}
