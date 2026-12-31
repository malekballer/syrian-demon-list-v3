"use client";
import {useDatedRecords} from "@/components/UploadDate";


import {translate as uiText,useLanguage as useUiLocale} from "@/components/Language";
import { T, LevelName, useLanguage } from '@/components/Language';
import { ChangeText } from '@/components/ChangeText';
import GovernorateIcon from '@/components/GovernorateIcon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'motion/react';
import PageTransition from '@/components/PageTransition';
import type { Editor, ActivityItem, LeaderboardEntry, LevelWithRecords } from '@/lib/sdl-data';

const FALLBACK_PFP = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%23b9a779"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="%23002623" font-size="40" font-family="sans-serif">?</text></svg>`;

const roleIconMap: Record<string, string> = {
  owner: "crown",
  admin: "user-gear",
  helper: "user-shield",
  dev: "code",
  coder: "code",
  trial: "user-lock",
};

const roleTitleMap: Record<string, string> = {
  owner: 'List Owner',
  admin: 'List Admin',
  dev: 'List Coder',
  coder: 'List Coder',
  helper: 'List Helper',
  trial: 'Trial Editor',
};

function getEditorRoleTitle(editor: Editor): string {
  if (editor.tag) return editor.tag;
  const roles = editor.roles || (editor.role ? [editor.role] : []);
  return roles.map(role => roleTitleMap[role] || role).join(' & ') || 'Editor';
}

function getPrimaryRole(editor: Editor): string {
  const roles = editor.roles || (editor.role ? [editor.role] : []);
  const rolePriority: Record<string, number> = { owner: 0, admin: 1, dev: 2, helper: 3, trial: 4 };
  return [...roles].sort((a, b) => (rolePriority[a] ?? 5) - (rolePriority[b] ?? 5))[0] || '';
}

function groupEditors(editors: Editor[]) {
  const rolePriority: Record<string, number> = { owner: 0, admin: 1, dev: 2, helper: 3, trial: 4 };
  const leaders: Editor[] = [];
  const staff: Editor[] = [];

  editors.forEach(e => {
    const roles = e.roles || (e.role ? [e.role] : []);
    const hasLeaderRole = roles.some(r => rolePriority[r] <= 2);
    if (hasLeaderRole) leaders.push(e);
    else staff.push(e);
  });

  const groups: { title: string; editors: Editor[] }[] = [];
  if (leaders.length > 0) groups.push({ title: 'Leaders & Developers', editors: leaders });
  if (staff.length > 0) groups.push({ title: 'List Helpers & Staff', editors: staff });
  return groups;
}

interface HomeClientProps {
  editors: Editor[];
  levelIds: number[];
  initialLevels: (Pick<LevelWithRecords, 'id' | 'gd_level_id' | 'name' | 'publisher' | 'verifier' | 'records'>)[];
  initialTop5Players: Pick<LeaderboardEntry, 'user' | 'pfp_url' | 'governorate' | 'total'>[];
  initialTotalRecords: number;
  initialTotalPlayers: number;
  initialActivity: ActivityItem[];
}

function localize(num: number): string {
  return num.toLocaleString('en-US', { minimumFractionDigits: 3 });
}

export default function HomeClient({
  editors,
  levelIds,
  initialLevels,
  initialTop5Players,
  initialTotalRecords,
  initialTotalPlayers,
  initialActivity,
}: HomeClientProps) {
  const uiLocale=useUiLocale();
  const [demonRankIndex, setDemonRankIndex] = useState(0);
  const [playerRankIndex, setPlayerRankIndex] = useState(0);
  const demonTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const playerTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const router = useRouter();
  const demonCount = initialLevels.length;
  const playerCount = initialTop5Players.length;

  function canRotateSpotlights() {
    return !document.hidden
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      && !(document.activeElement?.matches(':focus-visible') && document.activeElement.closest('[data-spotlight]'));
  }

  const currentDemon = initialLevels[demonRankIndex] || null;
  const currentPlayer = initialTop5Players[playerRankIndex] || null;

  const currentVictorName = useDatedRecords(currentDemon?.records)[0]?.user || 'None';

  const lang=useLanguage();
  const groupedActivity = useMemo(() => {
    if (!initialActivity.length) return [];
    const groups: Record<string, ActivityItem[]> = {};

    initialActivity.forEach((act, index) => {
      const id = act.id || `act-${index}`;
      let dateKey = 'Recent';
      if (act.date) {
        const date = new Date(act.date);
        if (!Number.isNaN(date.getTime())) {
          dateKey = date.toLocaleDateString(lang, { timeZone: 'Asia/Damascus', year: 'numeric', month: 'long', day: 'numeric' });
        }
      }
      (groups[dateKey] ||= []).push(act);
    });

    return Object.entries(groups).map(([date, items]) => ({ date, items }));
  }, [initialActivity,lang]);

  function stopDemonAutoPlay() {
    if (demonTimerRef.current) {
      clearInterval(demonTimerRef.current);
      demonTimerRef.current = null;
    }
  }

  function startDemonAutoPlay() {
    stopDemonAutoPlay();
    if (demonCount < 2) return;
    demonTimerRef.current = setInterval(() => {
      if (canRotateSpotlights()) setDemonRankIndex((prev) => (prev + 1) % demonCount);
    }, 5000);
  }

  function stopPlayerAutoPlay() {
    if (playerTimerRef.current) {
      clearInterval(playerTimerRef.current);
      playerTimerRef.current = null;
    }
  }

  function startPlayerAutoPlay() {
    stopPlayerAutoPlay();
    if (playerCount < 2) return;
    playerTimerRef.current = setInterval(() => {
      if (canRotateSpotlights()) setPlayerRankIndex((prev) => (prev + 1) % playerCount);
    }, 5000);
  }

  function nextDemon() {
    if (!demonCount) return;
    setDemonRankIndex((prev) => (prev + 1) % demonCount);
    startDemonAutoPlay();
  }

  function prevDemon() {
    if (!demonCount) return;
    setDemonRankIndex((prev) => (prev - 1 + demonCount) % demonCount);
    startDemonAutoPlay();
  }

  function setDemon(index: number) {
    setDemonRankIndex(index);
    startDemonAutoPlay();
  }

  function nextPlayer() {
    if (!playerCount) return;
    setPlayerRankIndex((prev) => (prev + 1) % playerCount);
    startPlayerAutoPlay();
  }

  function prevPlayer() {
    if (!playerCount) return;
    setPlayerRankIndex((prev) => (prev - 1 + playerCount) % playerCount);
    startPlayerAutoPlay();
  }

  function setPlayer(index: number) {
    setPlayerRankIndex(index);
    startPlayerAutoPlay();
  }

  function moveSpotlight(event: React.PointerEvent<HTMLDivElement>, count: number, current: number, select: (index: number) => void) {
    if (!count) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width) return;
    const index = Math.max(0, Math.min(count - 1, Math.floor((event.clientX - bounds.left) / bounds.width * count)));
    if (index !== current) select(index);
  }

  function rollRandomDemon() {
    if (!levelIds.length) return;
    const randomLevel = levelIds[Math.floor(Math.random() * levelIds.length)];
    if (randomLevel) router.push(`/list/${randomLevel}`);
  }

  useEffect(() => {
    document.title = 'Syrian Demon List';
    document.documentElement.classList.add('home-no-scrollbar');
    const rootEl = document.getElementById('app');
    rootEl?.parentElement?.classList.add('hide-home-scroll');
    startDemonAutoPlay();
    startPlayerAutoPlay();

    return () => {
      document.documentElement.classList.remove('home-no-scrollbar');
      rootEl?.parentElement?.classList.remove('hide-home-scroll');
      stopDemonAutoPlay();
      stopPlayerAutoPlay();
    };
  }, []);

  return (
    <>
      <PageTransition as="div" className="home-page-wrapper" style={{ width: '100%', minHeight: 'calc(100vh - 90px)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', boxSizing: 'border-box' }}>
        <div className="home-content-container" style={{ maxWidth: '1400px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2rem', boxSizing: 'border-box' }}>
          <div data-home-hero="" style={{ position: 'relative', background: 'linear-gradient(135deg, rgba(0,38,35,0.95) 0%, rgba(0,20,18,0.9) 100%)', border: '1px solid rgba(185,167,121,0.3)', borderRadius: '20px', padding: '3rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '2rem', boxShadow: '0 16px 40px rgba(0,0,0,0.6)', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: '50%', opacity: 0.12, background: "url('https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/1.webp') center/cover", pointerEvents: 'none' }} />
            <div style={{ position: 'relative', zIndex: 2, maxWidth: '720px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="home-hero-heading" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <h1 style={{ fontFamily: "'Hayyakum Allah', 'Lexend Deca', sans-serif", fontSize: '3.5rem', fontWeight: 'normal', margin: 0, lineHeight: 1.15, color: '#edebe0' }}>
                   {lang==='fr'?<>Liste des <span style={{color:'#b9a779'}}>Démons de Syrie</span></>:<><T text="The Home of"/> <span style={{ color: '#b9a779' }}><T text={"Syrian Demons"}/></span></>}
                </h1>
              </div>
              <p style={{ fontFamily: "'Lexend Deca', sans-serif", fontSize: '1.1rem', opacity: 0.85, lineHeight: 1.6, margin: 0, color: '#edebe0' }}>
                <T text="Explore verified Extreme Demons across Syrian governorates, track player rankings, compete on the national leaderboards, and submit your records."/> </p>
              <div className="home-hero-actions" style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', marginTop: '0.5rem', alignItems: 'center' }}>
                <Link href="/list" className="syrian-cta" style={{ padding: '0.75rem 1.8rem', borderRadius: '10px', textDecoration: 'none', fontSize: '0.95rem', fontWeight: 800, fontFamily: "'Lexend Deca', sans-serif", display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: '44px', boxSizing: 'border-box' }}><T text={"View Demon List"}/></Link>
                <Link href="/leaderboard" style={{ padding: '0.75rem 1.8rem', borderRadius: '10px', textDecoration: 'none', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(185,167,121,0.3)', color: '#edebe0', fontWeight: 800, fontSize: '0.95rem', fontFamily: "'Lexend Deca', sans-serif", display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: '44px', boxSizing: 'border-box', transition: 'background 0.2s, border-color 0.2s' }} onMouseEnter={(event) => { event.currentTarget.style.background = 'rgba(185,167,121,0.15)'; event.currentTarget.style.borderColor = '#b9a779'; }} onMouseLeave={(event) => { event.currentTarget.style.background = 'rgba(255,255,255,0.08)'; event.currentTarget.style.borderColor = 'rgba(185,167,121,0.3)'; }}><T text={"Leaderboard"}/></Link>
                <button onClick={rollRandomDemon} title={uiText("Roll a random demon!",uiLocale)} style={{ padding: '0.75rem 1.8rem', borderRadius: '10px', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(185,167,121,0.3)', color: '#edebe0', fontWeight: 800, fontSize: '0.95rem', fontFamily: "'Lexend Deca', sans-serif", cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', height: '44px', boxSizing: 'border-box', transition: 'background 0.2s, border-color 0.2s' }} onMouseEnter={(event) => { event.currentTarget.style.background = 'rgba(185,167,121,0.15)'; event.currentTarget.style.borderColor = '#b9a779'; }} onMouseLeave={(event) => { event.currentTarget.style.background = 'rgba(255,255,255,0.08)'; event.currentTarget.style.borderColor = 'rgba(185,167,121,0.3)'; }}><T text={"Random Demon"}/></button>
              </div>
            </div>
            <div className="home-hero-emblem" style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <img src="/list_icon.png" alt="Syrian List Logo" style={{ width: '200px', height: '200px', objectFit: 'contain', filter: 'drop-shadow(0 12px 24px rgba(0,0,0,0.6))' }} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '1.5rem' }}>
            <div style={{ background: 'rgba(0,20,18,0.85)', border: '1px solid rgba(185,167,121,0.25)', borderRadius: '18px', padding: '2.2rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1.5rem', boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
              <h3 style={{ fontFamily: "'Lexend Deca', sans-serif", margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#b9a779' }}><T text={"Platform Statistics"}/></h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: '1rem' }}>
                <div style={{ background: 'rgba(0,0,0,0.35)', padding: '1.2rem 0.5rem', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
                  <span style={{ display: 'block', opacity: 0.6, fontFamily: "'Lexend Deca', sans-serif", fontSize: '0.75rem', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}><T text={"Demons"}/></span>
                  <span style={{ fontFamily: "'Lexend Deca', sans-serif", fontSize: '1.8rem', fontWeight: 900, color: '#b9a779' }}>{levelIds.length}</span>
                </div>
                <div style={{ background: 'rgba(0,0,0,0.35)', padding: '1.2rem 0.5rem', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
                  <span style={{ display: 'block', opacity: 0.6, fontFamily: "'Lexend Deca', sans-serif", fontSize: '0.75rem', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}><T text={"Players"}/></span>
                  <span style={{ fontFamily: "'Lexend Deca', sans-serif", fontSize: '1.8rem', fontWeight: 900, color: '#edebe0' }}>{initialTotalPlayers}</span>
                </div>
                <div style={{ background: 'rgba(0,0,0,0.35)', padding: '1.2rem 0.5rem', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
                  <span style={{ display: 'block', opacity: 0.6, fontFamily: "'Lexend Deca', sans-serif", fontSize: '0.75rem', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}><T text={"Records"}/></span>
                  <span style={{ fontFamily: "'Lexend Deca', sans-serif", fontSize: '1.8rem', fontWeight: 900, color: '#b9a779' }}>{initialTotalRecords}</span>
                </div>
              </div>
              <p style={{ fontFamily: "'Lexend Deca', sans-serif", margin: 0, fontSize: '0.9rem', opacity: 0.75, lineHeight: 1.4, color: '#edebe0' }}><T text={"Continuously updated and verified by our dedicated list editors."}/></p>
            </div>

            {currentDemon && (
              <div data-spotlight="" onPointerEnter={(event) => { if (event.pointerType === 'mouse') stopDemonAutoPlay(); }} onPointerLeave={(event) => { if (event.pointerType === 'mouse') startDemonAutoPlay(); }} style={{ position: 'relative', borderRadius: '18px', overflow: 'hidden', border: '1px solid rgba(185,167,121,0.3)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '1.75rem 2rem', minHeight: '270px', boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}>
                <div key={currentDemon.id} data-feature="level" style={{ position: 'absolute', inset: 0, backgroundImage: getThumbnailStyle(currentDemon.id, currentDemon.gd_level_id), backgroundSize: 'cover', backgroundPosition: 'center', filter: 'brightness(0.4) contrast(1.1)', zIndex: 1, transition: 'background-image 0.35s ease' }} />
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,38,35,0.2) 0%, rgba(0,26,24,0.95) 100%)', zIndex: 2 }} />
                <div style={{ position: 'relative', zIndex: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontFamily: "'Lexend Deca', sans-serif", color: '#b9a779', fontWeight: 800, textTransform: 'uppercase', fontSize: '0.72rem', letterSpacing: '1px' }}><T text={"Demon Spotlight"}/></span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(0,0,0,0.55)', padding: '3px 8px', borderRadius: '20px', border: '1px solid rgba(185,167,121,0.25)' }}>
                    <button onClick={(event) => { event.stopPropagation(); prevDemon(); }} title={uiText("Previous demon",uiLocale)} style={{ background: 'none', border: 'none', color: '#b9a779', cursor: 'pointer', fontSize: '0.72rem', padding: '0 2px', lineHeight: 1 }}>◀</button>
                    <div className="spotlight-selector" onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); moveSpotlight(event, demonCount, demonRankIndex, setDemon); }} onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) moveSpotlight(event, demonCount, demonRankIndex, setDemon); }}>
                      <motion.span className="spotlight-indicator" animate={{ left: `${demonRankIndex * 100 / demonCount}%`, width: `${100 / demonCount}%` }} transition={{ type: 'spring', stiffness: 450, damping: 35 }} aria-hidden="true" />
                      {Array.from({ length: demonCount }, (_, index) => (
                        <button key={index} type="button" data-spotlight-dot="" aria-label={`Show demon #${index + 1}`}
                          aria-pressed={demonRankIndex === index} onClick={() => setDemon(index)} />
                      ))}
                    </div>
                    <button onClick={(event) => { event.stopPropagation(); nextDemon(); }} title={uiText("Next demon",uiLocale)} style={{ background: 'none', border: 'none', color: '#b9a779', cursor: 'pointer', fontSize: '0.72rem', padding: '0 2px', lineHeight: 1 }}>▶</button>
                  </div>
                </div>
                <div style={{ position: 'relative', zIndex: 3, display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <h2 style={{ fontFamily: "'Lexend Deca', sans-serif", margin: 0, fontSize: '1.95rem', fontWeight: 900, color: '#ffffff' }}><LevelName name={currentDemon.name}/></h2>
                    <span style={{ background: 'rgba(0,38,35,0.9)', color: '#b9a779', border: '1px solid rgba(185,167,121,0.4)', fontWeight: 900, fontSize: '0.85rem', padding: '2px 10px', borderRadius: '8px' }}>#{demonRankIndex + 1}</span>
                  </div>
                  <span style={{ fontFamily: "'Lexend Deca', sans-serif", opacity: 0.85, fontSize: '0.9rem', color: '#edebe0' }}>
                    <T text="Published by"/> {currentDemon.publisher || 'Unknown'} <T text="&bull; First Victor:"/> <strong style={{ color: '#b9a779' }}>{currentVictorName}</strong>
                  </span>
                  <Link href={`/list/${currentDemon.gd_level_id ?? currentDemon.id}`} className="syrian-cta" style={{ marginTop: '0.6rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.6rem 1.3rem', borderRadius: '8px', textDecoration: 'none', width: 'fit-content', fontSize: '0.85rem', fontFamily: "'Lexend Deca', sans-serif" }}><T text={"View Level Details"}/></Link>
                </div>
              </div>
            )}

            {currentPlayer && (
              <div data-spotlight="" onPointerEnter={(event) => { if (event.pointerType === 'mouse') stopPlayerAutoPlay(); }} onPointerLeave={(event) => { if (event.pointerType === 'mouse') startPlayerAutoPlay(); }} style={{ background: 'rgba(0,20,18,0.85)', border: '1px solid rgba(185,167,121,0.25)', borderRadius: '18px', padding: '1.75rem 2rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem', boxShadow: '0 8px 24px rgba(0,0,0,0.4)', minHeight: '270px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontFamily: "'Lexend Deca', sans-serif", color: '#b9a779', fontWeight: 800, textTransform: 'uppercase', fontSize: '0.72rem', letterSpacing: '1px' }}><T text={"Player Spotlight"}/></span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(0,0,0,0.55)', padding: '3px 8px', borderRadius: '20px', border: '1px solid rgba(185,167,121,0.25)' }}>
                    <button onClick={(event) => { event.stopPropagation(); prevPlayer(); }} title={uiText("Previous player",uiLocale)} style={{ background: 'none', border: 'none', color: '#b9a779', cursor: 'pointer', fontSize: '0.72rem', padding: '0 2px', lineHeight: 1 }}>◀</button>
                    <div className="spotlight-selector" onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); moveSpotlight(event, playerCount, playerRankIndex, setPlayer); }} onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) moveSpotlight(event, playerCount, playerRankIndex, setPlayer); }}>
                      <motion.span className="spotlight-indicator" animate={{ left: `${playerRankIndex * 100 / playerCount}%`, width: `${100 / playerCount}%` }} transition={{ type: 'spring', stiffness: 450, damping: 35 }} aria-hidden="true" />
                      {Array.from({ length: playerCount }, (_, index) => (
                        <button key={index} type="button" data-spotlight-dot="" aria-label={`Show player #${index + 1}`}
                          aria-pressed={playerRankIndex === index} onClick={() => setPlayer(index)} />
                      ))}
                    </div>
                    <button onClick={(event) => { event.stopPropagation(); nextPlayer(); }} title={uiText("Next player",uiLocale)} style={{ background: 'none', border: 'none', color: '#b9a779', cursor: 'pointer', fontSize: '0.72rem', padding: '0 2px', lineHeight: 1 }}>▶</button>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
                  <img key={currentPlayer.user} data-feature="player" src={currentPlayer.pfp_url || FALLBACK_PFP} onError={(event) => { event.currentTarget.src = FALLBACK_PFP; }} alt="pfp" style={{ width: '68px', height: '68px', borderRadius: '50%', objectFit: 'cover', border: '2.5px solid #b9a779', boxShadow: '0 4px 14px rgba(0,0,0,0.5)', flexShrink: 0 }} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <h3 style={{ fontFamily: "'Lexend Deca', sans-serif", margin: 0, fontSize: '1.45rem', fontWeight: 800, color: '#ffffff' }}>{currentPlayer.user}</h3>
                      <span style={{ background: '#b9a779', color: '#002623', fontWeight: 900, fontSize: '0.7rem', padding: '1px 6px', borderRadius: '4px', fontFamily: "'Lexend Deca', sans-serif" }}>#{playerRankIndex + 1}</span>
                    </div>
                    <span style={{ fontFamily: "'Lexend Deca', sans-serif", fontSize: '0.85rem', color: '#b9a779', fontWeight: 700 }}><GovernorateIcon name={currentPlayer.governorate} /><T text={currentPlayer.governorate || 'Syria'}/> &bull; {localize(currentPlayer.total)} <T text={"pts"}/></span>
                  </div>
                </div>
                <Link href={`/leaderboard/${encodeURIComponent(currentPlayer.user)}`} className="syrian-cta" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.6rem 1.3rem', borderRadius: '8px', textDecoration: 'none', width: 'fit-content', fontSize: '0.85rem', fontFamily: "'Lexend Deca', sans-serif" }}><T text={"View Player Profile"}/></Link>
              </div>
            )}
          </div>

          <div className="editors-section" style={{ background: 'rgba(0,20,18,0.85)', border: '1px solid rgba(185,167,121,0.25)', borderRadius: '16px', padding: '1.5rem', width: '100%', boxSizing: 'border-box' }}>
              <div className="section-header">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                  <circle cx="9" cy="7" r="4"></circle>
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                  <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                </svg>
                <h3 className="section-title"><T text={"List Editors"}/></h3>
              </div>
              {editors.length > 0 ? (
                <>
                  {groupEditors(editors).map((group) => (
                    <div key={group.title} className="editor-group">
                      <span className="editor-group-label">{group.title && <T text={group.title}/>}</span>
                      <div className="editors-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px),1fr))" }}>
                        {group.editors.map((editor) => (
                          <Link
                            key={editor.name}
                            href={`/leaderboard/${encodeURIComponent(editor.name)}`}
                            className="editor-card"
                          >
                            <div className={`editor-avatar-wrap role-${getPrimaryRole(editor)}`}>
                              <img loading="lazy"
                                src={editor.pfp || FALLBACK_PFP}
                                alt={editor.name}
                                className="editor-avatar"
                              />
                            </div>
                            <div className="editor-info">
                              <div className="editor-name-row">
                                <span className="editor-name">{editor.name}</span>
                                <div className="editor-icons">
                                  {editor.roles?.map((r) => (
                                    <img loading="lazy"
                                      key={r}
                                      src={`/assets/${roleIconMap[r]}.svg`}
                                      alt={roleTitleMap[r] || r}
                                      title={roleTitleMap[r] || r}
                                      className="role-badge-icon"
                                    />
                                  ))}
                                  {(!editor.roles || editor.roles.length === 0) && editor.role && (
                                    <img loading="lazy"
                                      src={`/assets/${roleIconMap[editor.role]}.svg`}
                                      alt={roleTitleMap[editor.role] || editor.role}
                                      title={roleTitleMap[editor.role] || editor.role}
                                      className="role-badge-icon"
                                    />
                                  )}
                                </div>
                              </div>
                              <span className="editor-tag"><T text={getEditorRoleTitle(editor)}/></span>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <p style={{ opacity: 0.5, textAlign: 'center', padding: '1rem' }}><T text={"No editors found"}/></p>
              )}
            </div>

          <div style={{ background: 'rgba(0,20,18,0.85)', border: '1px solid rgba(185,167,121,0.25)', borderRadius: '18px', padding: '2rem', boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.25rem' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
              <h3 style={{ fontFamily: "'Lexend Deca', sans-serif", margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#edebe0', textTransform: 'uppercase', letterSpacing: '0.5px' }}><T text={"Changelog"}/></h3>
            </div>
            <div className="changelog-timeline-container" style={{ maxHeight: '480px', overflowY: 'auto', paddingRight: '6px' }}>
              {groupedActivity.map((day) => (
                <div key={day.date} className="changelog-day-group">
                  <div className="changelog-date-badge">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
                    <span>{day.date}</span>
                  </div>
                  <div className="changelog-items">
                    {day.items.map((item, index) => <ActivityMessage key={item.id || index} item={item} />)}
                  </div>
                </div>
              ))}
              {groupedActivity.length === 0 && <div className="changelog-empty"><T text={"No list ranking changes recorded yet."}/></div>}
            </div>
          </div>

          <div style={{ background: 'rgba(0,20,18,0.85)', border: '1px solid rgba(185,167,121,0.25)', borderRadius: '18px', padding: '2.2rem', boxShadow: '0 8px 24px rgba(0,0,0,0.4)', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div>
              <h3 style={{ fontFamily: "'Lexend Deca', sans-serif", margin: '0 0 0.5rem 0', fontSize: '1.25rem', fontWeight: 800, color: '#b9a779' }}><T text={"Other Websites / Partners"}/></h3>
              <p style={{ fontFamily: "'Lexend Deca', sans-serif", margin: 0, fontSize: '0.9rem', opacity: 0.75, color: '#edebe0' }}><T text="Built on Next.js & Supabase, integrated with AREDL standards, and connected with The Arab AREDL community!"/></p>
            </div>
            <div className="home-partners-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem', maxWidth: '720px', width: '100%', margin: '0 auto' }}>
              <PartnerCard href="https://aredl.net" image="https://aredl.net/assets/logo.webp" imageAlt="AREDL Logo" imageStyle={{ maxHeight: '50px', width: 'auto', objectFit: 'contain' }} name="All Rated Extreme Demons List" detail="Thumbnails & Level Data" />
              <PartnerCard href="https://arab.sparked.network/" image="/assets/arab-demon.png" imageAlt="The Arab AREDL Logo" imageStyle={{ maxHeight: '56px', width: 'auto', objectFit: 'contain', filter: 'brightness(0) saturate(100%) invert(73%) sepia(18%) saturate(515%) hue-rotate(4deg) brightness(91%)' }} name="The Arab AREDL" detail="Ideas & Features" />
            </div>
          </div>
        </div>

      </PageTransition>
    </>
  );
}

function ActivityMessage({ item }: { item: ActivityItem }) {
  const lang=useLanguage();
  const content = item.message || item.levelName;
  return (
    <div className={`changelog-item type-${item.type}`}>
      <div className="cl-dot" />
      <div className="cl-body">
        <div className="cl-header-line">
          <span className={`cl-badge badge-${item.type}`}><T text={item.badge}/></span>
          <time className="cl-time" dateTime={item.date}>
            {new Date(item.date).toLocaleTimeString(lang, { timeZone: 'Asia/Damascus', hour: 'numeric', minute: '2-digit' })}
          </time>
        </div>
        <div className="cl-message">
          {(item.segments && item.segments.length > 0 ? item.segments : [{ text: content }]).map((segment, segmentIndex) => (
            segment.gdLevelId ? (
              <Link
                key={segmentIndex}
                href={`/list/${segment.gdLevelId}`}
                className="changelog-level-link"
                style={{ color: '#b9a779', textDecoration: 'none' }}
                onMouseEnter={(event) => { event.currentTarget.style.textDecoration = 'underline'; }}
                onMouseLeave={(event) => { event.currentTarget.style.textDecoration = 'none'; }}
              >
                <LevelName name={segment.text}/>
              </Link>
            ) : (
              <span key={segmentIndex}><ChangeText text={segment.text}/></span>
            )
          ))}
        </div>
      </div>
    </div>
  );
}

function PartnerCard({ href, image, imageAlt, imageStyle, name, detail, round = false }: { href: string; image: string; imageAlt: string; imageStyle: React.CSSProperties; name: string; detail: string; round?: boolean }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(185,167,121,0.2)', borderRadius: '14px', padding: '1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '0.75rem', transition: 'transform 0.2s, border-color 0.2s' }} onMouseEnter={(event) => { event.currentTarget.style.transform = 'translateY(-3px)'; event.currentTarget.style.borderColor = 'rgba(185,167,121,0.5)'; }} onMouseLeave={(event) => { event.currentTarget.style.transform = 'translateY(0)'; event.currentTarget.style.borderColor = 'rgba(185,167,121,0.2)'; }}>
      <div style={round ? { width: '56px', height: '56px', background: 'rgba(0,0,0,0.3)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(185,167,121,0.3)', overflow: 'hidden' } : { height: '56px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <img src={image} alt={imageAlt} style={imageStyle} />
      </div>
      <div>
        <span style={{ display: 'block', fontFamily: "'Lexend Deca', sans-serif", fontWeight: 800, fontSize: '1rem', color: '#edebe0' }}><T text={name}/></span>
        <span style={{ fontFamily: "'Lexend Deca', sans-serif", fontSize: '0.75rem', opacity: 0.6, color: '#edebe0' }}><T text={detail}/></span>
      </div>
    </a>
  );
}

function getThumbnailStyle(id: number, gdLevelId?: number | null): string {
  if (!id) return 'none';
  return `url('https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/${gdLevelId ?? id}.webp')`;
}
