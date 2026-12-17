"use client";

import { LiquidGlassSettings } from "@/components/LiquidGlass";

import { useMemo, useState } from 'react';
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
  initialProfile: ProfileData;
  discordId: string;
  discordUsername: string;
  completedLevels: CompletedLevel[];
}

function SocialIcon({ kind }: { kind: SocialKey }) {
  return <SocialLinkIcon kind={kind} size={15} />;
}

function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (value: boolean) => void; label: string; description: string }) {
  return (
    <label className="account-toggle-row">
      <span>
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="account-toggle" aria-hidden="true"><span /></span>
    </label>
  );
}

export default function AccountClient({ initialProfile, discordId, discordUsername, completedLevels }: AccountClientProps) {
  const { user } = useAuth();
  const [username, setUsername] = useState(initialProfile.username);
  const [bio, setBio] = useState(initialProfile.bio);
  const [governorate, setGovernorate] = useState(initialProfile.governorate);
  const [socialRows, setSocialRows] = useState<SocialRow[]>(() => SOCIAL_OPTIONS
    .filter((option) => Boolean(initialProfile.socials?.[option.key]))
    .map((option) => ({ key: option.key, value: initialProfile.socials[option.key] || '' })));
  const [disableBgPattern, setDisableBgPattern] = useState(initialProfile.disable_bg_pattern);
  const [showThumbnails, setShowThumbnails] = useState(initialProfile.socials?.show_thumbnails !== 'false');
  const [hideFromLeaderboard, setHideFromLeaderboard] = useState(initialProfile.socials?.hide_from_leaderboard === 'true');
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

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const socials: Record<string, string | number | boolean | null> = Object.fromEntries(socialRows.map((row) => [row.key, normalizeSocialUrl(row.value)]));
      socials.show_thumbnails = showThumbnails;
      socials.hide_from_leaderboard = hideFromLeaderboard;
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
          <h1>Settings</h1>
          <p>Manage your profile, display preferences, and linked account.</p>
        </div>

        <section className="account-card account-profile-card">
          <div className="account-card-heading">
            <span>Profile</span>
            <small>Public identity and social links</small>
          </div>

          <div className="account-profile-grid">
            <div className="account-form-stack">
              <label className="account-field">
                <span>Username</span>
                <input value={username} onChange={(event) => setUsername(event.target.value)} maxLength={32} />
              </label>
              <label className="account-field">
                <span>Bio</span>
                <textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={300} rows={4} placeholder="Tell the community about yourself..." />
              </label>
              <label className="account-field">
                <span>Governorate</span>
                <select value={governorate} onChange={(event) => setGovernorate(event.target.value)}>
                  <option value="">Not specified</option>
                  {GOVERNORATES.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label className="account-field">
                <span>Profile Background</span>
                <select value={profileBackground} onChange={(event) => setProfileBackground(event.target.value)}>
                  <option value="">Hardest Demon (Default)</option>
                  {completedLevels.map((level) => <option key={String(level.gd_level_id)} value={String(level.gd_level_id)}>{level.name}</option>)}
                </select>
              </label>
              {selectedBackground?.thumbnail_url && (
                <div className="account-background-preview">
                  <img src={selectedBackground.thumbnail_url} alt={`${selectedBackground.name} background preview`} />
                  <span>{selectedBackground.name}</span>
                </div>
              )}

              <div className="account-socials">
                <div className="account-socials-title"><span>Social Media</span><small>Links shown on your public profile</small></div>
                {socialRows.map((row) => {
                  const option = SOCIAL_OPTIONS.find((item) => item.key === row.key)!;
                  return (
                    <div className="account-social-row" key={row.key}>
                      <span className="account-social-icon"><SocialIcon kind={row.key} /></span>
                      <strong>{option.label}</strong>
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
                    <span>+ Add Social Media</span>
                    <select value="" onChange={(event) => { if (event.target.value) addSocial(event.target.value as SocialKey); }}>
                      <option value="">Choose a platform</option>
                      {availableSocials.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
                    </select>
                  </label>
                )}
              </div>
            </div>

            <aside className="account-avatar-panel">
              <img src={avatarUrl || user?.avatarUrl || '/list_icon.png'} alt="Avatar preview" />
              <strong>{username}</strong>
              <button type="button" onClick={handleRefreshAvatar} disabled={actionPending === 'avatar'}>
                {actionPending === 'avatar' ? 'Refreshing...' : 'Refresh Avatar'}
              </button>
            </aside>
          </div>

          <button type="button" className="account-save-button" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </section>

        <section className="account-card">
          <div className="account-card-heading">
            <span>Display Settings</span>
            <small>Control how your profile appears</small>
          </div>
          <div className="account-toggle-list">
            <Toggle checked={disableBgPattern} onChange={setDisableBgPattern} label="Disable background mosaic pattern" description="Hide the decorative background pattern." />
            <Toggle checked={showThumbnails} onChange={setShowThumbnails} label="Show level thumbnails" description="Display thumbnails throughout your profile." />
            <Toggle checked={hideFromLeaderboard} onChange={setHideFromLeaderboard} label="Unranked / Hide from leaderboard" description="Keep your profile public without placing you on the board." />
          </div>
        </section>

        <section className="account-card">
          <div className="account-card-heading">
            <span>Merge Request & Connected Account</span>
            <small>Identity transfer and Discord connection</small>
          </div>
          <div className="account-connected-account">
            <img src={avatarUrl || user?.avatarUrl || '/list_icon.png'} alt="Discord avatar" />
            <div>
              <strong>Connected Discord</strong>
              <span>{connectedHandle}</span>
              <small>Discord ID: {discordId || 'Unavailable'} · Connected via Discord OAuth 2.0</small>
            </div>
          </div>
          <div className="account-merge-row">
            <label className="account-field">
              <span>Old Leaderboard Username</span>
              <input value={mergeUsername} onChange={(event) => setMergeUsername(event.target.value)} placeholder="Enter your previous username" maxLength={32} />
            </label>
            <button type="button" onClick={handleMergeRequest} disabled={actionPending === 'merge' || !mergeUsername.trim()}>
              {actionPending === 'merge' ? 'Submitting...' : 'Submit Merge Request'}
            </button>
          </div>
        </section>

        {message && <div className={`account-message ${message.type}`} role="status">{message.text}</div>}

        <LiquidGlassSettings />
      </div>
    </main>
  );
}
