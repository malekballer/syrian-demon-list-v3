"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import type { LeaderboardEntry, Editor } from '@/lib/sdl-data';
import { getVideoIconPath, getVideoPlatformTitle, getVideoIconComponent } from '@/lib/video-icon';
import { SocialLinkIcon } from '@/components/SocialLinkIcon';

const FALLBACK_PFP = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%23b9a779"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="%23002623" font-size="40" font-family="sans-serif">?</text></svg>`;

const roleIconMap: Record<string, string> = {
  owner: "crown",
  admin: "user-gear",
  helper: "user-shield",
  dev: "code",
  trial: "user-lock",
};

const SOCIAL_WHITELIST = ['youtube', 'twitch', 'twitter', 'tiktok', 'instagram', 'aredl', 'pointercrate', 'spreadsheet'] as const;

const SOCIAL_LABELS: Record<string, string> = {
  youtube: 'YouTube',
  twitch: 'Twitch',
  twitter: 'Twitter / X',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  aredl: 'AREDL',
  pointercrate: 'Pointercrate',
  spreadsheet: 'Spreadsheet',
};

function normalizeSocialUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/^http:\/\//i, 'https://');
}

function collectSocialLinks(
  entry: LeaderboardEntry | null,
  profileSocials: Record<string, unknown> | undefined
): { key: string; label: string; url: string }[] {
  if (!entry) return [];
  const candidates: Record<string, unknown> = {
    youtube: entry.youtube ?? profileSocials?.youtube,
    twitch: entry.twitch ?? profileSocials?.twitch,
    twitter: entry.twitter ?? profileSocials?.twitter,
    tiktok: entry.tiktok ?? profileSocials?.tiktok,
    instagram: profileSocials?.instagram,
    aredl: profileSocials?.aredl,
    pointercrate: profileSocials?.pointercrate,
    spreadsheet: entry.spreadsheet ?? profileSocials?.spreadsheet,
  };
  const links: { key: string; label: string; url: string }[] = [];
  for (const key of SOCIAL_WHITELIST) {
    const raw = candidates[key];
    if (typeof raw !== 'string') continue;
    const url = normalizeSocialUrl(raw);
    if (!url) continue;
    links.push({ key, label: SOCIAL_LABELS[key], url });
  }
  return links;
}

function localize(num: number): string {
  return num.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

interface PlayerClientProps {
  player: LeaderboardEntry;
  editors: Editor[];
  playerIndex: number;
  allPlayers: LeaderboardEntry[];
}

export default function PlayerClient({ player, editors, playerIndex, allPlayers }: PlayerClientProps) {
  const router = useRouter();
  const [selected, setSelected] = useState(playerIndex);

  const entry = allPlayers[selected] || player;
  const profileSocials = (entry as LeaderboardEntry & { socials?: Record<string, string | null> }).socials;
  const socialLinks = collectSocialLinks(entry, profileSocials);

  const getCompletionsCount = (p: LeaderboardEntry | null) => {
    if (!p) return 0;
    return (p.verified?.length || 0) + (p.completed?.length || 0);
  };

  const getEditorInfo = (e: LeaderboardEntry | null) => {
    if (!e || !editors) return null;
    const userName = (e.user || '').toLowerCase().trim();
    return editors.find(ed => ed.name && ed.name.toLowerCase().trim() === userName);
  };

  const getEditorRoleIcons = (e: LeaderboardEntry | null) => {
    const info = getEditorInfo(e);
    if (!info) return [];
    const roles = info.roles || (info.role ? [info.role] : ['helper']);
    return roles.map(r => `/assets/${roleIconMap[r] || 'user-shield'}.svg`);
  };

  const getEditorRoleTitle = (e: LeaderboardEntry | null) => {
    const info = getEditorInfo(e);
    if (!info) return 'Staff';
    return info.tag || (info.role ? info.role.toUpperCase() : 'Staff');
  };

  const getHardestLevelName = (e: LeaderboardEntry | null) => {
    if (!e) return 'None';
    const allCompletions = [...(e.verified || []), ...(e.completed || [])];
    if (allCompletions.length === 0) return 'None';
    allCompletions.sort((a, b) => a.rank - b.rank);
    return allCompletions[0].level;
  };

  const getOriginalRank = (p: LeaderboardEntry) => {
    const idx = allPlayers.findIndex(x => x.user.toLowerCase() === p.user.toLowerCase());
    return idx !== -1 ? idx + 1 : 1;
  };

  const handleImgError = (evt: React.SyntheticEvent<HTMLImageElement>) => {
    (evt.target as HTMLImageElement).onerror = null;
    (evt.target as HTMLImageElement).src = FALLBACK_PFP;
  };

  const goToLevel = (levelId: number | null) => {
    if (levelId) {
      router.push(`/list/${levelId}`);
    }
  };

  const getThumbnailStyle = (id: number | null) => {
    if (!id) return { backgroundImage: 'none' };
    return {
      backgroundImage: `linear-gradient(180deg, rgba(0, 38, 35, 0.16) 0%, rgba(0, 26, 24, 0.32) 50%), url('https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/${id}.webp')`,
      backgroundBlendMode: 'overlay',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  };

  const handlePlayerSelect = (index: number) => {
    setSelected(index);
    const target = allPlayers[index];
    if (target && target.user !== player.user) {
      router.push(`/player/${encodeURIComponent(target.user)}`);
    }
  };

  return (
    <>
      <main className="page-leaderboard-container">
        <div className="page-leaderboard leaderboard-container">
          <div className="board-and-profile-grid">
            
            <div className="board-container mobile-tab-active" style={{ display: 'none' }}>
            </div>

            <div className="player-container mobile-tab-active">
              <motion.div
                key={entry.user}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
              >
                <div className="player" style={{ display: 'flex' }}>
                  
                  <div className="player-profile-card" style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '1.15rem', padding: '1.4rem', background: 'rgba(0, 26, 23, 0.95)', border: '1px solid rgba(185, 167, 121, 0.25)', borderRadius: '16px', backdropFilter: 'blur(12px)', boxSizing: 'border-box', width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flex: 1, minWidth: '240px' }}>
                        <img 
                            src={entry.pfp_url || FALLBACK_PFP} 
                            onError={handleImgError}
                            alt={entry.user} 
                            style={{ width: '78px', height: '78px', borderRadius: '50%', objectFit: 'cover', border: '2.5px solid #b9a779', boxShadow: '0 4px 14px rgba(0,0,0,0.4)', flexShrink: 0 }}
                        />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                            <h1 className="type-label-lg" style={{ margin: 0, fontSize: '1.85rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.2 }}>
                              {entry.total > 0 && <span style={{ color: '#b9a779', marginRight: '0.35rem' }}>#{getOriginalRank(entry)}</span>}{entry.user}
                            </h1>
                            
                            {getEditorInfo(entry) && (
                              <div className="staff-badge-wrap staff-badge-container">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                  {getEditorRoleIcons(entry).map((iconSrc, idx) => (
                                    <img 
                                      key={idx}
                                      src={iconSrc} 
                                      alt="Staff" 
                                      className="staff-icon-only"
                                    />
                                  ))}
                                </div>
                                <div className="staff-tooltip">
                                  {getEditorInfo(entry)?.tag || getEditorRoleTitle(entry)}
                                </div>
                              </div>
                            )}
                          </div>

<div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.15rem' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', background: 'rgba(0, 30, 26, 0.85)', border: '1.5px solid rgba(185, 167, 121, 0.45)', padding: '0.35rem 0.85rem', borderRadius: '9px' }}>
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                                <circle cx="12" cy="10" r="3"></circle>
                              </svg>
                              <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#edebe0', letterSpacing: '0.2px' }}>{entry.governorate || 'Syria'}</span>
                            </div>

                            {entry.discord_tag && (
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', background: 'rgba(18, 24, 48, 0.85)', border: '1.5px solid rgba(88, 101, 242, 0.45)', padding: '0.35rem 0.85rem', borderRadius: '9px' }}>
                                <svg width="17" height="17" viewBox="0 0 24 24" fill="#5865F2" style={{ flexShrink: 0 }}>
                                  <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.893.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
                                </svg>
                                <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#edebe0', letterSpacing: '0.2px' }}>{entry.discord_tag.replace(/^@/, '')}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {socialLinks.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'rgba(0,0,0,0.3)', padding: '0.45rem 0.8rem', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.08)' }}>
                          {socialLinks.map((link) => (
                            <a key={link.key} href={link.url} target="_blank" rel="noopener noreferrer" title={link.label} style={{ color: '#ffffff', opacity: 0.85, display: 'flex', alignItems: 'center', transition: 'opacity 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.opacity = '1' }} onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.85' }}>
                              <SocialLinkIcon kind={link.key} size={19} />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.4rem', width: '100%', marginTop: '0.25rem' }}>
                      <div style={{ background: 'rgba(0, 20, 18, 0.85)', border: '1px solid rgba(185, 167, 121, 0.25)', padding: '0.65rem 0.2rem 0.55rem 0.2rem', borderRadius: '12px', display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0, boxSizing: 'border-box', textAlign: 'center' }}>
                        <span className="type-label-sm" style={{ fontSize: '0.65rem', fontWeight: 700, color: 'rgba(237, 235, 224, 0.65)', textTransform: 'uppercase', letterSpacing: '0.4px', lineHeight: 1.2, marginBottom: '3px', display: 'block' }}>Points</span>
                        <span className="type-label-lg" style={{ fontSize: 'clamp(0.72rem, 2.7vw, 1.05rem)', fontWeight: 800, color: '#b9a779', lineHeight: 1.4, margin: 0, paddingBottom: '2px', letterSpacing: '-0.3px', whiteSpace: 'nowrap', display: 'block' }}>{entry.total > 0 ? localize(entry.total) : '0.000'}</span>
                      </div>
                      <div style={{ background: 'rgba(0, 20, 18, 0.85)', border: '1px solid rgba(185, 167, 121, 0.25)', padding: '0.65rem 0.2rem 0.55rem 0.2rem', borderRadius: '12px', display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0, boxSizing: 'border-box', textAlign: 'center' }}>
                        <span className="type-label-sm" style={{ fontSize: '0.65rem', fontWeight: 700, color: 'rgba(237, 235, 224, 0.65)', textTransform: 'uppercase', letterSpacing: '0.4px', lineHeight: 1.2, marginBottom: '3px', display: 'block' }}>Hardest</span>
                        <span className="type-label-lg" style={{ fontSize: 'clamp(0.72rem, 2.5vw, 0.95rem)', fontWeight: 800, color: '#edebe0', lineHeight: 1.45, margin: 0, paddingBottom: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>{getHardestLevelName(entry)}</span>
                      </div>
                      <div style={{ background: 'rgba(0, 20, 18, 0.85)', border: '1px solid rgba(185, 167, 121, 0.25)', padding: '0.65rem 0.2rem 0.55rem 0.2rem', borderRadius: '12px', display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0, boxSizing: 'border-box', textAlign: 'center' }}>
                        <span className="type-label-sm" style={{ fontSize: '0.65rem', fontWeight: 700, color: 'rgba(237, 235, 224, 0.65)', textTransform: 'uppercase', letterSpacing: '0.4px', lineHeight: 1.2, marginBottom: '3px', display: 'block' }}>Completed</span>
                        <span className="type-label-lg" style={{ fontSize: 'clamp(0.72rem, 2.7vw, 1.05rem)', fontWeight: 800, color: '#edebe0', lineHeight: 1.4, margin: 0, paddingBottom: '2px', whiteSpace: 'nowrap', display: 'block' }}>{getCompletionsCount(entry)}</span>
                      </div>
                    </div>

                    <div style={{ background: 'rgba(0, 20, 18, 0.85)', border: '1px solid rgba(185, 167, 121, 0.2)', padding: '0.85rem 1.1rem', borderRadius: '12px' }}>
                      <p className="type-body" style={{ margin: 0, fontSize: '0.95rem', opacity: 0.85, lineHeight: 1.5, fontStyle: entry.bio ? 'italic' : 'normal' }}>
                        {entry.bio ? '"' + entry.bio + '"' : 'No bio provided.'}
                      </p>
                    </div>
                  </div>

                  <div className="completions-scroll-wrap">
                    
                    {!entry.verified?.length && !entry.completed?.length && !entry.progressed?.length && (
                      <div style={{ padding: '2.5rem 1rem', textAlign: 'center', opacity: 0.6 }} className="type-body">
                        This user hasn't submitted any verified records yet.
                      </div>
                    )}

                    {entry.verified && entry.verified.length > 0 && (
                      <div style={{ marginBottom: '1.25rem' }}>
                        <div className="section-header" style={{ marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                          </svg>
                          <h3 className="section-title" style={{ margin: 0, fontFamily: "'Lexend Deca', sans-serif", fontSize: '1.15rem', fontWeight: 800, color: '#edebe0', textTransform: 'uppercase', letterSpacing: '0.5px', lineHeight: 1.45 }}>Verified</h3>
                        </div>
                        <table className="completed-list">
                          <tbody>
                            {entry.verified.map((s) => (
                              <tr key={`${s.level}-${s.rank}`}>
                                <td className="rank"><p className="type-label-lg">#{s.rank}</p></td>
                                <td className="level">
                                  <button 
                                    style={getThumbnailStyle(s.levelId)}
                                    onClick={() => goToLevel(s.levelId)}
                                  >
                                    <span className="type-label-lg level-name" style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'left' }}>{s.level}</span>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                                      <span className="type-label-lg" style={{ color: '#b9a779', fontWeight: 800, fontSize: '0.85rem', whiteSpace: 'nowrap', margin: 0 }}>+{localize(s.score)}</span>
                                      {s.link && (
                                        <a href={s.link} onClick={(e) => e.stopPropagation()} target="_blank" rel="noopener noreferrer" title={getVideoPlatformTitle(s.link)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '22px', height: '22px', color: '#b9a779', textDecoration: 'none', flexShrink: 0, transition: 'opacity 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.75' }} onMouseLeave={(e) => { e.currentTarget.style.opacity = '1' }}>
                                          {getVideoIconComponent(s.link)}
                                        </a>
                                      )}
                                      {!s.link && <span style={{ width: '22px', flexShrink: 0 }}></span>}
                                    </div>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {entry.completed && entry.completed.length > 0 && (
                      <div style={{ marginBottom: '1.25rem' }}>
                        <div className="section-header" style={{ marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                          </svg>
                          <h3 className="section-title" style={{ margin: 0, fontFamily: "'Lexend Deca', sans-serif", fontSize: '1.15rem', fontWeight: 800, color: '#edebe0', textTransform: 'uppercase', letterSpacing: '0.5px', lineHeight: 1.45 }}>Completed</h3>
                        </div>
                        <table className="completed-list">
                          <tbody>
                            {entry.completed.map((s) => (
                              <tr key={`${s.level}-${s.rank}`}>
                                <td className="rank"><p className="type-label-lg">#{s.rank}</p></td>
                                <td className="level">
                                  <button 
                                    style={getThumbnailStyle(s.levelId)}
                                    onClick={() => goToLevel(s.levelId)}
                                  >
                                    <span className="type-label-lg level-name" style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'left' }}>{s.level}</span>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                                      <span className="type-label-lg" style={{ color: '#b9a779', fontWeight: 800, fontSize: '0.85rem', whiteSpace: 'nowrap', margin: 0 }}>+{localize(s.score)}</span>
                                      {s.link && (
                                        <a href={s.link} onClick={(e) => e.stopPropagation()} target="_blank" rel="noopener noreferrer" title={getVideoPlatformTitle(s.link)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '22px', height: '22px', color: '#b9a779', textDecoration: 'none', flexShrink: 0, transition: 'opacity 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.75' }} onMouseLeave={(e) => { e.currentTarget.style.opacity = '1' }}>
                                          {getVideoIconComponent(s.link)}
                                        </a>
                                      )}
                                      {!s.link && <span style={{ width: '22px', flexShrink: 0 }}></span>}
                                    </div>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {entry.progressed && entry.progressed.length > 0 && (
                      <div>
                        <div className="section-header" style={{ marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
                          </svg>
                          <h3 className="section-title" style={{ margin: 0, fontFamily: "'Lexend Deca', sans-serif", fontSize: '1.15rem', fontWeight: 800, color: '#edebe0', textTransform: 'uppercase', letterSpacing: '0.5px', lineHeight: 1.45 }}>Progressed</h3>
                        </div>
                        <table className="completed-list">
                          <tbody>
                            {entry.progressed.map((s) => (
                              <tr key={`${s.level}-${s.rank}-${s.percent}`}>
                                <td className="rank"><p className="type-label-lg">#{s.rank}</p></td>
                                <td className="level">
                                  <button 
                                    style={getThumbnailStyle(s.levelId)}
                                    onClick={() => goToLevel(s.levelId)}
                                  >
                                    <span className="type-label-lg level-name" style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'left' }}>{s.percent}% {s.level}</span>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                                      <span className="type-label-lg" style={{ color: '#b9a779', fontWeight: 800, fontSize: '0.85rem', whiteSpace: 'nowrap', margin: 0 }}>+{localize(s.score)}</span>
                                      {s.link && (
                                        <a href={s.link} onClick={(e) => e.stopPropagation()} target="_blank" rel="noopener noreferrer" title={getVideoPlatformTitle(s.link)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '22px', height: '22px', color: '#b9a779', textDecoration: 'none', flexShrink: 0, transition: 'opacity 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.75' }} onMouseLeave={(e) => { e.currentTarget.style.opacity = '1' }}>
                                          {getVideoIconComponent(s.link)}
                                        </a>
                                      )}
                                      {!s.link && <span style={{ width: '22px', flexShrink: 0 }}></span>}
                                    </div>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}