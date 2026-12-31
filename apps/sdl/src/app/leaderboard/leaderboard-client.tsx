"use client";


import {translate as uiText,useLanguage as useUiLocale} from "@/components/Language";
import { translate, useLanguage, T, LevelName } from '@/components/Language';
import GovernorateIcon from '@/components/GovernorateIcon';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchShortcut } from '@/lib/use-search-shortcut';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import PageTransition from '@/components/PageTransition';
import SyriaMap from '@/components/SyriaMap';
import { SocialLinkIcon } from '@/components/SocialLinkIcon';
import type { LeaderboardEntry, Editor } from '@/lib/sdl-data';
import { governorates } from '@/lib/governorates';
import { getVideoPlatformTitle, getVideoIconComponent } from '@/lib/video-icon';

const FALLBACK_PFP = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%23b9a779"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="%23002623" font-size="40" font-family="sans-serif">?</text></svg>`;

const SYRIAN_GOVERNORATES = [
  "Aleppo", "Damascus", "Daraa", "Deir ez-Zor", "Hama", 
  "Al-Hasakah", "Homs", "Idlib", "Latakia", "Quneitra", 
  "Raqqa", "Rif Dimashq", "As-Suwayda", "Tartus"
];

// Vertical landmarks in the original photos, adjusted for the lower fade.
const cityFocus:Record<string,string> = {
  'Al-Hasakah':'50%', Aleppo:'25%', 'As-Suwayda':'42%', Damascus:'41%',
  Daraa:'48%', 'Deir ez-Zor':'41%', Hama:'44%', Homs:'25%', Idlib:'52%',
  Latakia:'30%', Quneitra:'62%', Raqqa:'19%', 'Rif Dimashq':'35%', Tartus:'39%',
};

function cityBanner(name:string) {
  if (name==='Damascus') return 'https://www.etihad.com/content/dam/eag/etihadairways/etihadcom/2025/destinations/syria/damascus/damascus-1.jpg';
  const slug = name.toLowerCase().replaceAll(' ','-');
  const extension = slug==='aleppo' ? 'png' : slug==='deir-ez-zor' ? 'webp' : 'jpg';
  return '/governorates/'+slug+'.'+extension;
}

function region(value?: string | null) {
  const key = value?.toLowerCase().trim() || '';
  return governorates[key] || value?.trim() || '';
}

export function governorateStandings(players: LeaderboardEntry[], unranked: LeaderboardEntry[] = []) {
  const rows = SYRIAN_GOVERNORATES.map(name => {
    const members = players.filter(player => region(player.governorate) === name);
    const levels = new Map<string, {level:string; levelId:number|null; rank:number; holders:string[]}>();
    for (const member of members) {
      for (const {level,levelId,rank} of [...member.completed,...member.verified]) {
        const key = String(levelId ?? level);
        const row = levels.get(key) ?? {level,levelId,rank,holders:[] as string[]};
        row.holders.push(member.user);
        levels.set(key,row);
      }
    }
    const population = members.length + unranked.filter(p=>region(p.governorate)===name).length;
    return { name, population, members, levels:[...levels.values()].sort((a,b)=>a.rank-b.rank), count: members.length, unranked: population - members.length,
      points: members.reduce((sum,p) => sum + p.total, 0),
      records: members.reduce((sum,p) => sum + p.completed.length + p.verified.length, 0) };
  }).sort((a,b) => b.points - a.points || b.population - a.population || a.name.localeCompare(b.name));
  return rows.map(row=>({...row, rank:row.population ? 1 + rows.filter(other=>
    other.points>row.points || (other.points===row.points && other.population>row.population)).length : null}));
}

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
  return num.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

interface LeaderboardClientProps {
  initialLeaderboard: LeaderboardEntry[];
  initialUnranked: LeaderboardEntry[];
  initialEditors: Editor[];
  initialSelected: number;
  initialProfile?: boolean;
  initialQuery: string;
  initialGovFilter: string | null;
  initialSortBy: 'score' | 'completions';
  initialSortOrder: 'asc' | 'desc';
}

export default function LeaderboardClient({ 
  initialLeaderboard, 
  initialUnranked, 
  initialEditors,
  initialSelected,
  initialProfile = false,
  initialQuery,
  initialGovFilter,
  initialSortBy,
  initialSortOrder
}: LeaderboardClientProps) {
  const uiLocale=useUiLocale();
  const leaderboard = initialLeaderboard;
  const unrankedPlayers = initialUnranked;

  const lang=useLanguage();
  const rtl=lang==='ar';
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(initialSelected);
  const [err, setErr] = useState<string[]>([]);
  const [query, setQuery] = useState(initialQuery);
  const [activeGovFilter, setActiveGovFilter] = useState<string | null>(initialGovFilter);
  const [sortBy, setSortBy] = useState<'score' | 'completions'>(initialSortBy);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>(initialSortOrder);
  const [selectedRegion,setSelectedRegion] = useState('');
  const [regionsOpen, setRegionsOpen] = useState(false);
  const standings = useMemo(() => governorateStandings(leaderboard, unrankedPlayers), [leaderboard, unrankedPlayers]);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const editors = initialEditors;
  const [mobileTab, setMobileTab] = useState<'board' | 'profile'>(initialProfile ? 'profile' : 'board');
  const [dragLeft, setDragLeft] = useState<number | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);
  const switcherRef = useRef<HTMLDivElement | null>(null);
  const switcherTouchStartX = useRef<number | null>(null);
  const switcherStartPosition = useRef(0);
  const dragPosition = useRef<number | null>(null);
  const initializedFromUrl = useRef(false);
  const hasInteracted = useRef(false);
  const searchInput = useSearchShortcut();

  const router = useRouter();

  useEffect(() => {
    if (initialProfile) {
      setSelected(initialSelected);
      setMobileTab('profile');
    }
  }, [initialProfile, initialSelected]);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 1024);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const updateQueryParams = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    if (query.trim()) params.set('q', query.trim());
    else params.delete('q');
    if (activeGovFilter) params.set('gov', activeGovFilter);
    else params.delete('gov');
    if (sortBy !== 'score') params.set('sort', sortBy);
    else params.delete('sort');
    if (sortOrder !== 'desc') params.set('order', sortOrder);
    else params.delete('order');
    const queryString = params.toString();
    const newUrl = queryString ? `?${queryString}` : window.location.pathname;
    window.history.replaceState(null, '', newUrl);
  }, [query, activeGovFilter, sortBy, sortOrder]);

  useEffect(() => { if (hasInteracted.current) updateQueryParams(); }, [query]);
  useEffect(() => { if (hasInteracted.current) updateQueryParams(); }, [activeGovFilter]);
  useEffect(() => { if (hasInteracted.current) updateQueryParams(); }, [sortBy]);
  useEffect(() => { if (hasInteracted.current) updateQueryParams(); }, [sortOrder]);

  const getCompletionsCount = (player: LeaderboardEntry | null) => {
    if (!player) return 0;
    const verifiedCount = player.verified ? player.verified.length : 0;
    const completedCount = player.completed ? player.completed.length : 0;
    return verifiedCount + completedCount;
  };

  const filterAndSortList = (list: LeaderboardEntry[]) => {
    let result = [...list];

    if (activeGovFilter) {
      const targetGov = activeGovFilter.toLowerCase().trim();
      result = result.filter(player => {
        return player.governorate && region(player.governorate).toLowerCase() === targetGov;
      });
    }

    if (query.trim()) {
      const q = query.toLowerCase().trim();
      result = result.filter(player => {
        const nameMatch = player.user && player.user.toLowerCase().includes(q);
        const tagMatch = player.discord_tag && player.discord_tag.toLowerCase().includes(q);
        return nameMatch || tagMatch;
      });
    }

    result.sort((a, b) => {
      let valA = a.total;
      let valB = b.total;

      if (sortBy === 'completions') {
        valA = getCompletionsCount(a);
        valB = getCompletionsCount(b);
      }

      if (Math.abs(valB - valA) > 0.0001) {
        return sortOrder === 'desc' ? valB - valA : valA - valB;
      }
      return a.user.localeCompare(b.user);
    });

    return result;
  };

  const filteredLeaderboard = useMemo(() => {
    return filterAndSortList(leaderboard);
  }, [leaderboard, activeGovFilter, query, sortBy, sortOrder]);

  const filteredUnranked = useMemo(() => {
    return filterAndSortList(unrankedPlayers);
  }, [unrankedPlayers, activeGovFilter, query, sortBy, sortOrder]);

  const allFilteredPlayers = useMemo(() => [...filteredLeaderboard, ...filteredUnranked], [filteredLeaderboard, filteredUnranked]);

  useEffect(() => {
    const pathParts = window.location.pathname.split('/');
    const usernameFromPath = pathParts[pathParts.length - 1];
    if (pathParts.includes('leaderboard') && (usernameFromPath === 'leaderboard' || !usernameFromPath)) {
      const top = allFilteredPlayers[0]?.user;
      if (top) {
        document.title = `${top}'s Profile`;
        window.history.replaceState(null, '', `/leaderboard/${encodeURIComponent(top)}${window.location.search}`);
      }
    }
  }, [allFilteredPlayers]);

  const selectedUser = allFilteredPlayers[selected]?.user ?? null;
  const previousData = useRef(initialLeaderboard);
  useEffect(() => {
    if (previousData.current === initialLeaderboard) return;
    previousData.current = initialLeaderboard;
    const name = decodeURIComponent(window.location.pathname.split('/').at(-1) || '').toLowerCase();
    setSelected(Math.max(0, allFilteredPlayers.findIndex(p => p.user.toLowerCase() === name)));
  }, [initialLeaderboard, allFilteredPlayers]);

  useEffect(() => {
    const handlePopState = () => {
      const pathParts = window.location.pathname.split('/');
      const usernameFromPath = pathParts[pathParts.length - 1];
      if (pathParts.includes('leaderboard') && usernameFromPath && usernameFromPath !== 'leaderboard') {
        const decoded = decodeURIComponent(usernameFromPath).trim().toLowerCase();
        const idx = allFilteredPlayers.findIndex(p => p.user.toLowerCase().trim() === decoded);
        if (idx !== -1 && idx !== selected) {
          setSelected(idx);
          if (isMobile) {
            setMobileTab('profile');
          }
        }
      } else {
        const playerParam = new URLSearchParams(window.location.search).get('player');
        if (!playerParam) return;
        const decoded = decodeURIComponent(playerParam).trim().toLowerCase();
        const idx = allFilteredPlayers.findIndex(p => p.user.toLowerCase().trim() === decoded);
        if (idx !== -1 && idx !== selected) {
          setSelected(idx);
          if (isMobile) {
            setMobileTab('profile');
          }
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [allFilteredPlayers, selected, isMobile]);

  useEffect(() => {
    const playerParam = new URLSearchParams(window.location.search).get('player');
    if (!playerParam || initializedFromUrl.current) return;
    const decoded = decodeURIComponent(playerParam).trim().toLowerCase();
    const idx = allFilteredPlayers.findIndex(p => p.user.toLowerCase().trim() === decoded);
    if (idx !== -1) {
      initializedFromUrl.current = true;
      if (idx !== selected) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSelected(idx);
      }
    }
  }, [allFilteredPlayers, selected, selectedUser]);

  useEffect(() => {
    const pathParts = window.location.pathname.split('/');
    const usernameFromPath = pathParts[pathParts.length - 1];
    if (pathParts.includes('leaderboard') && usernameFromPath && usernameFromPath !== 'leaderboard' && !new URLSearchParams(window.location.search).get('player') && !initializedFromUrl.current) {
      const decoded = decodeURIComponent(usernameFromPath).trim().toLowerCase();
      const idx = allFilteredPlayers.findIndex(p => p.user.toLowerCase().trim() === decoded);
      if (idx !== -1) {
        initializedFromUrl.current = true;
        if (idx !== selected) {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setSelected(idx);
          if (isMobile) {
            setMobileTab('profile');
          }
        }
      }
    }
  }, [allFilteredPlayers, selected, isMobile]);

  const activeGovernorates = useMemo(() => {
    const activeSet = new Set<string>();
    [...leaderboard, ...unrankedPlayers].forEach(player => {
      if (player.governorate) {
        activeSet.add(region(player.governorate).toLowerCase());
      }
    });
    return Array.from(activeSet);
  }, [leaderboard, unrankedPlayers]);

  const isGovActive = (gov: string) => {
    return activeGovernorates.includes(gov.toLowerCase().trim());
  };

  const getEditorInfo = (entry: LeaderboardEntry | null) => {
    if (!entry || !editors) return null;
    const userName = (entry.user || '').toLowerCase().trim();
    return editors.find(e => e.name && e.name.toLowerCase().trim() === userName);
  };

  const getEditorRoleIcons = (entry: LeaderboardEntry | null) => {
    const info = getEditorInfo(entry);
    if (!info) return [];
    const roles = info.roles || (info.role ? [info.role] : ['helper']);
    return roles.map(r => {
      const iconName = roleIconMap[r] || 'user-shield';
      return `/assets/${iconName}.svg`;
    });
  };

  const getEditorRoleTitle = (entry: LeaderboardEntry | null) => {
    const info = getEditorInfo(entry);
    if (!info) return 'Staff';
    if (info.tag) return info.tag;
    const roleLabels: Record<string, string> = {
      owner: 'List Owner',
      admin: 'List Admin',
      dev: 'List Coder',
      coder: 'List Coder',
      helper: 'List Helper',
      trial: 'Trial Editor',
    };
    const roles = info.roles || (info.role ? [info.role] : []);
    return roles.map(role => roleLabels[role] || role).join(' & ') || 'Staff';
  };

  const getHardestLevelName = (entry: LeaderboardEntry | null) => {
    if (!entry) return 'None';
    const allCompletions = [...(entry.verified || []), ...(entry.completed || [])];
    if (allCompletions.length === 0) return 'None';
    allCompletions.sort((a, b) => a.rank - b.rank);
    return allCompletions[0].level;
  };

  const getOriginalRank = (player: LeaderboardEntry | null) => {
    if (!player) return 0;
    const idx = leaderboard.findIndex(p => p.user.toLowerCase() === player.user.toLowerCase());
    return idx !== -1 ? idx + 1 : 1;
  };

  const city = regionsOpen ? standings.find(row=>row.name===selectedRegion) ?? standings[0] : null;
  const openRegion = (name:string, profile=true) => {
    const canonical = region(name);
    if (!SYRIAN_GOVERNORATES.includes(canonical)) return;
    setSelectedRegion(canonical);
    setRegionsOpen(true);
    setShowFilterMenu(false);
    if (profile && isMobile) {
      setMobileTab('profile');
      window.scrollTo({top:0, behavior:'smooth'});
    }
  };
  useEffect(()=>{
    const name = region(new URLSearchParams(window.location.search).get('region'));
    if (SYRIAN_GOVERNORATES.includes(name)) {
      setSelectedRegion(name);
      setRegionsOpen(true);
      setMobileTab('profile');
    }
  },[]);
  useEffect(()=>{
    const url = new URL(window.location.href);
    if (city) url.searchParams.set('region',city.name);
    else if (selectedRegion) url.searchParams.delete('region');
    if (url.href!==window.location.href) window.history.replaceState(window.history.state,'',url);
  },[city,selectedRegion]);
  const handleGovSelect = (govTitle: string | null) => {
    if (govTitle && !isGovActive(govTitle)) return;
    hasInteracted.current = true;
    if (regionsOpen) setQuery('');
    setRegionsOpen(false);
    setActiveGovFilter(govTitle);
    setSelected(0);
    if (isMobile) {
      setMobileTab('board');
    }
  };

  const toggleGovFilter = (gov: string) => {
    if (!isGovActive(gov)) return;
    if (activeGovFilter && activeGovFilter.toLowerCase() === gov.toLowerCase()) {
      setActiveGovFilter(null);
    } else {
      setActiveGovFilter(gov);
    }
    setSelected(0);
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
      backgroundImage: `url('https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/${id}.webp')`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  };

  const selectUser = (index: number) => {
    hasInteracted.current = true;
    setSelected(index);
    const currentUser = allFilteredPlayers[index]?.user;
    if (currentUser) {
      requestAnimationFrame(() => {
        document.title = `${currentUser}'s Profile`;
        window.history.replaceState(null, '', `/leaderboard/${encodeURIComponent(currentUser)}`);
      });
    }
    if (isMobile) {
      setMobileTab('profile');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const cleanDiscordTag = (tag: string | null, username?: string | null): string | null => {
    if (!tag) {
      return username ? username : null;
    }
    const mentionMatch = tag.match(/^<@!?(\d+)>$/);
    if (mentionMatch) {
      return username ? username : null;
    }
    if (/^\d+$/.test(tag.trim())) {
      return username ? username : null;
    }
    const cleaned = tag.trim();
    return cleaned.startsWith('@') ? cleaned.slice(1) : cleaned;
  };

  const setMobileTabHandler = (tab: 'board' | 'profile') => {
    setMobileTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!isMobile || !e.touches || !e.touches[0]) return;
    setTouchStartX(e.touches[0].clientX);
    setTouchStartY(e.touches[0].clientY);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!isMobile || touchStartX === null || touchStartY === null || !e.changedTouches || !e.changedTouches[0]) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const diffX = (touchStartX - touchEndX) * (rtl?-1:1);
    const diffY = Math.abs(touchStartY - touchEndY);

    if (Math.abs(diffX) > 50 && Math.abs(diffX) > diffY * 1.4) {
      if (diffX > 0) {
        if (mobileTab === 'board') setMobileTabHandler('profile');
      } else {
        if (mobileTab === 'profile') setMobileTabHandler('board');
      }
    }
    setTouchStartX(null);
    setTouchStartY(null);
  };

  const handleSwitcherTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (!e.touches || !e.touches[0]) return;
    switcherTouchStartX.current = e.touches[0].clientX;
    switcherStartPosition.current = mobileTab === 'board' ? 0 : 50;
    dragPosition.current = switcherStartPosition.current;
  };

  const handleSwitcherTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (!isMobile || switcherTouchStartX.current === null || !e.touches || !e.touches[0]) return;
    const rect = switcherRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const delta = (e.touches[0].clientX - switcherTouchStartX.current) / rect.width * 100 * (rtl?-1:1);
    const position = Math.max(0, Math.min(50, switcherStartPosition.current + delta));
    dragPosition.current = position;
    setDragLeft(position);
  };

  const handleSwitcherTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (dragPosition.current !== null) setMobileTabHandler(dragPosition.current >= 25 ? 'profile' : 'board');
    dragPosition.current = null;
    setDragLeft(null);
    switcherTouchStartX.current = null;
  };

  const entry = allFilteredPlayers[selected] || null;
  const profileSocials = (entry as (LeaderboardEntry & { socials?: Record<string, string | null> }) | null)?.socials;
  const socialLinks = useMemo(() => collectSocialLinks(entry, profileSocials), [entry, profileSocials]);

  useEffect(() => {
    if (city) { document.title = city.name+' · Syrian Demon List'; return; }
    if (entry) {
      requestAnimationFrame(() => {
        document.title = `${entry.user}'s Profile`;
      });
    } else {
      requestAnimationFrame(() => {
        document.title = 'Syrian Demon List';
      });
    }
  }, [entry,city]);

  if (loading) {
    return (
      <main className="loading-container">
        <div className="spinner"></div>
      </main>
    );
  }

  return (
    <>
      <PageTransition
        className="page-leaderboard-container"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="page-leaderboard leaderboard-container">

          <div className="error-container" style={{ display: err.length > 0 ? 'block' : 'none' }}>
            <p className="error">
              <T text="Leaderboard may be incomplete:"/> {err.join(', ')}
            </p>
          </div>

          <div className="board-and-profile-grid">

            <motion.div
              key={`board-${mobileTab}`}
              className={`board-container ${(!isMobile || mobileTab === 'board') ? 'mobile-tab-active' : ''}`}
              initial={isMobile ? { opacity: 0, y: 8 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >

              <div className="board-fixed-header">
                <div className="top-map-section">
                  <SyriaMap
                    selectedGov={city?.name ?? activeGovFilter}
                    activeGovernorates={regionsOpen ? SYRIAN_GOVERNORATES : activeGovernorates}
                    onSelect={name=>regionsOpen && name ? openRegion(name) : handleGovSelect(name)}
                  />
                </div>

                <div data-board-mode="" role="group" aria-label={uiText("Ranking type",uiLocale)}>
                  <button type="button" aria-pressed={!regionsOpen} onClick={() => setRegionsOpen(false)}><T text={"Players"}/></button>
                  <button type="button" aria-pressed={regionsOpen} onClick={() => openRegion(activeGovFilter || selectedRegion || standings[0].name,false)}><T text={"Governorates"}/></button>
                </div>
                {!regionsOpen && <div className="search-container" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', width: '100%', boxSizing: 'border-box' }}>
                  <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                    <input 
                      ref={searchInput}
                      type="search"
                      aria-label={uiText("Search players or Discord tags",uiLocale)}
                      aria-keyshortcuts="/"
                      onKeyDown={(event) => {
                        if (event.key === 'Escape' && query) {
                          event.preventDefault();
                          setQuery('');
                        }
                      }}
                      className="search-bar type-body" 
                      value={query}
                      onChange={(e) => { hasInteracted.current = true; setQuery(e.target.value); }}
                      placeholder={translate("Search players or discord tag...",lang)} 
                      style={{ width: '100%', paddingRight: '2rem', boxSizing: 'border-box' }}
                    />
                    {!query && <kbd data-search-shortcut="" aria-hidden="true">/</kbd>}
                    {query.length > 0 && (
                      <button 
                        onClick={() => { setQuery(''); searchInput.current?.focus(); }}
                        style={{ position: 'absolute', right: '0.6rem', background: 'none', border: 'none', color: 'inherit', opacity: 0.6, cursor: 'pointer', fontSize: '1rem', fontWeight: 'bold', padding: '0.2rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        aria-label={uiText("Clear search",uiLocale)}
                    title={uiText("Clear search",uiLocale)}
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <button 
                    aria-label={uiText("Leaderboard filters",uiLocale)}
                    aria-expanded={showFilterMenu}
                    onClick={() => { hasInteracted.current = true; setShowFilterMenu((prev) => !prev); }}
                    className="type-body"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0.6rem',
                      borderRadius: '8px',
                      border: '1px solid rgba(185, 167, 121, 0.25)',
                      background: showFilterMenu ? '#b9a779' : 'rgba(0,0,0,0.2)',
                      color: showFilterMenu ? '#002623' : 'inherit',
                      cursor: 'pointer',
                      position: 'relative'
                    }}
                    title={uiText("Toggle Filters",uiLocale)}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="4" y1="21" x2="4" y2="14"></line>
                      <line x1="4" y1="10" x2="4" y2="3"></line>
                      <line x1="12" y1="21" x2="12" y2="12"></line>
                      <line x1="12" y1="8" x2="12" y2="3"></line>
                      <line x1="20" y1="21" x2="20" y2="16"></line>
                      <line x1="20" y1="10" x2="20" y2="3"></line>
                      <line x1="1" y1="14" x2="7" y2="14"></line>
                      <line x1="9" y1="8" x2="15" y2="8"></line>
                      <line x1="17" y1="16" x2="23" y2="16"></line>
                    </svg>
                    {activeGovFilter && (
                      <span style={{ background: '#002623', color: '#b9a779', padding: '0.1rem 0.35rem', borderRadius: '10px', fontSize: '0.7rem', fontWeight: 'bold', marginLeft: '0.3rem' }}>1</span>
                    )}
                  </button>
                </div>}

                <AnimatePresence initial={false}>
                {showFilterMenu && (
                  <motion.div data-filter-panel=""
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    style={{ margin: '0.5rem 0 0 0', padding: '0.75rem', background: 'rgba(0,0,0,0.35)', borderRadius: '8px', border: '1px solid rgba(185, 167, 121, 0.2)', maxHeight: '380px', overflowY: 'auto', width: '100%', boxSizing: 'border-box' }}
                  >
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', paddingBottom: '0.6rem', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span className="type-body" style={{ opacity: 0.7, color: 'inherit', fontSize: '0.85rem' }}><T text={"Sort By:"}/></span>
                        <select value={sortBy} onChange={(e) => { hasInteracted.current = true; setSortBy(e.target.value as 'score' | 'completions'); }} className="type-body" style={{ background: '#181818', color: 'inherit', border: '1px solid rgba(185, 167, 121, 0.3)', padding: '0.25rem 0.4rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.85rem', height: '32px' }}>
                          <option value="score"><T text={"Points / Score"}/></option>
                          <option value="completions"><T text={"Completions Count"}/></option>
                        </select>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span className="type-body" style={{ opacity: 0.7, color: 'inherit', fontSize: '0.85rem' }}><T text={"Order:"}/></span>
                        <button 
                          onClick={() => { hasInteracted.current = true; setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }} 
                          className="type-body"
                          style={{ display: 'inline-flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: '0.3rem', background: 'rgba(255,255,255,0.08)', color: 'inherit', border: '1px solid rgba(185, 167, 121, 0.3)', padding: '0 0.6rem', borderRadius: '6px', cursor: 'pointer', fontSize: '0.82rem', height: '32px', minHeight: '32px', width: 'auto', minWidth: 0, boxShadow: 'none' }}
                        >
                          <span>{sortOrder === 'desc' ? '▼' : '▲'}</span>
                          <span><T text={sortOrder === 'desc' ? 'Descending' : 'Ascending'}/></span>
                        </button>
                      </div>
                    </div>

                    <div style={{ marginBottom: '0.6rem' }}>
                      <div className="type-body" style={{ opacity: 0.7, fontWeight: 'bold', marginBottom: '0.35rem', textTransform: 'uppercase', color: 'inherit', fontSize: '0.8rem' }}><T text={"Governorate Filter"}/></div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                        {SYRIAN_GOVERNORATES.map(gov => (
                          <button 
                            key={gov} aria-pressed={activeGovFilter===gov}
                            disabled={!isGovActive(gov)}
                            onClick={() => { hasInteracted.current = true; toggleGovFilter(gov); }}
                            className="type-body"
                            style={{
                              padding: '0.2rem 0.45rem',
                              borderRadius: '4px',
                              border: activeGovFilter && activeGovFilter.toLowerCase() === gov.toLowerCase() ? '1px solid #b9a779' : '1px solid rgba(255,255,255,0.15)',
                              background: activeGovFilter && activeGovFilter.toLowerCase() === gov.toLowerCase() ? '#b9a779' : 'rgba(255,255,255,0.05)',
                              color: activeGovFilter && activeGovFilter.toLowerCase() === gov.toLowerCase() ? '#002623' : 'inherit',
                              fontWeight: activeGovFilter && activeGovFilter.toLowerCase() === gov.toLowerCase() ? 700 : 'normal',
                              fontSize: '0.8rem',
                              cursor: isGovActive(gov) ? 'pointer' : 'not-allowed',
                              opacity: isGovActive(gov) ? 1 : 0.3
                            }}
                          >
                            <GovernorateIcon name={gov} /><T text={gov}/>
                          </button>
                        ))}
                      </div>
                    </div>

                    {activeGovFilter && (
                      <div style={{ marginTop: '0.5rem', textAlign: 'right' }}>
                        <button onClick={() => handleGovSelect(null)} className="type-body" style={{ background: 'none', border: 'none', color: '#ce1126', cursor: 'pointer', textDecoration: 'underline', fontWeight: 'bold', fontSize: '0.8rem' }}>
                          <T text="Reset Governorate Filter"/> </button>
                      </div>
                    )}
                  </motion.div>
                )}
                </AnimatePresence>
              </div>

              <div className="board-scroll-wrap" key={regionsOpen ? 'regions' : activeGovFilter || 'players'}>
                {regionsOpen ? <table className="players-list" data-region-list="" aria-label={uiText("Governorate rankings",uiLocale)}>
                  <tbody>{standings.map(({name,rank,points,population,records,levels},index)=>(
                    <tr key={name} style={{animationDelay:Math.min(index,8)*25+'ms'}}>
                      <td className="rank"><p className="type-label-lg">{rank ? '#'+rank : '—'}</p></td>
                      <td className={`player ${city?.name===name?'active':''}`}>
                        <button type="button" aria-pressed={city?.name===name} onClick={()=>openRegion(name)}>
                          <div className="player-info">
                            <span className="player-pfp"><GovernorateIcon name={name} size={23}/></span>
                            <div><span className="type-label-lg player-name-wrapper"><T text={name}/></span>
                              <span className="type-body player-subtext">{population} <T text={population===1?'player':'players'}/> · {levels.length} <T text={levels.length===1?'level':'levels'}/></span>
                            </div>
                          </div>
                          <div><span className="type-label-lg player-score">{localize(points)} <T text={"pts"}/></span>
                            <span className="type-body player-subtext">{records} <T text={records===1?'record':'records'}/></span>
                          </div>
                        </button>
                      </td>
                    </tr>
                  ))}</tbody>
                </table> : <>
                {filteredLeaderboard.length === 0 && filteredUnranked.length === 0 && (
                  <div className="no-players-alert type-body" style={{ padding: '1.5rem', textAlign: 'center', opacity: 0.7 }}>
                    <T text={"No registered players found matching current filters."}/>
                  </div>
                )}
                {filteredLeaderboard.length > 0 && (
                  <table className="players-list">
                    <tbody>
                      {filteredLeaderboard.map((ientry, i) => (
                        <tr key={ientry.user}>
<td className="rank">
                             <p className="type-label-lg">#{sortOrder === 'desc' ? i + 1 : filteredLeaderboard.length - i}</p>
                           </td>
                          <td className={`player ${selected === i ? 'active' : ''}`}>
                            <button aria-pressed={selected === i} onClick={() => selectUser(i)}>
                              <div className="player-info" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', height: 'auto', minWidth: 0 }}>
                                <img loading="lazy"
                                  src={ientry.pfp_url || FALLBACK_PFP}
                                  onError={handleImgError}
                                  className="player-pfp"
                                  alt=""
                                  style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                                />
                                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', gap: '2px', height: 'auto', minWidth: 0, overflow: 'visible' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span className="type-label-lg player-name-wrapper" style={{ minWidth: 0 }}>{ientry.user}</span>
{getEditorInfo(ientry) && (
                                        <div className="staff-badge-wrap" onClick={(e) => e.stopPropagation()} style={{ flexShrink: 0 }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            {getEditorRoleIcons(ientry).map((iconSrc, idx) => (
                                  <img loading="lazy"
                                    key={idx}
                                    src={iconSrc}
                                    alt="Staff"
                                                className="staff-icon-only-sm"
                                              />
                                            ))}
                                          </div>
                                          <span className="role-tooltip">{getEditorInfo(ientry)?.tag || getEditorRoleTitle(ientry)}</span>
                                        </div>
                                      )}
                                  </div>
                                  {ientry.governorate && (
                                    <span className="type-body player-subtext"><GovernorateIcon name={ientry.governorate} size={16} /><T text={ientry.governorate}/></span>
                                  )}
                                </div>
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-end', gap: '3px', flexShrink: 0, marginLeft: '0.5rem', overflow: 'visible' }}>
                                <span className="type-label-lg player-score">{localize(ientry.total)} <T text={"pts"}/></span>
                                <span className="type-body player-subtext" style={{ color: '#edebe0' }}>{getCompletionsCount(ientry)} <T text={"completed"}/></span>
                              </div>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {filteredUnranked.length > 0 && (
                  <div className="unranked-section">
                    <h3 className="type-label-lg" style={{ color: '#b9a779', opacity: 0.8, margin: '1.5rem 0 0.75rem 0', fontSize: '1rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      <T text={"Unranked Players"}/> ({filteredUnranked.length})
                    </h3>
                    <table className="players-list">
                      <tbody>
                        {filteredUnranked.map((ientry, i) => (
                          <tr key={ientry.user}>
                            <td className="rank">
                              <p className="type-label-lg" style={{ opacity: 0.4 }}>#-</p>
                            </td>
                            <td className={`player ${selected === (filteredLeaderboard.length + i) ? 'active' : ''}`}>
                              <button onClick={() => selectUser(filteredLeaderboard.length + i)}>
                                <div className="player-info" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', height: 'auto', minWidth: 0 }}>
                                  <img loading="lazy"
                                    src={ientry.pfp_url || FALLBACK_PFP} 
                                    onError={handleImgError}
                                    className="player-pfp" 
                                    alt=""
                                    style={{ opacity: 0.8, width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                                  />
                                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', gap: '3px', minWidth: 0, overflow: 'visible' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span className="type-label-lg player-name-wrapper" style={{ minWidth: 0 }}>{ientry.user}</span>
{getEditorInfo(ientry) && (
                                          <div className="staff-badge-wrap" onClick={(e) => e.stopPropagation()} style={{ flexShrink: 0 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                              {getEditorRoleIcons(ientry).map((iconSrc, idx) => (
                                                 <img loading="lazy"
                                                   key={idx}
                                                   src={iconSrc}
                                                   alt="Staff"
                                                   className="staff-icon-only-sm"
                                                 />
                                               ))}
                                            </div>
                                            <span className="role-tooltip">{getEditorInfo(ientry)?.tag || getEditorRoleTitle(ientry)}</span>
                                          </div>
                                        )}
                                    </div>
                                    {ientry.governorate && (
                                      <span className="type-body player-subtext"><GovernorateIcon name={ientry.governorate} size={16} /><T text={ientry.governorate}/></span>
                                    )}
                                  </div>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-end', gap: '3px', flexShrink: 0, marginLeft: '0.5rem', overflow: 'visible' }}>
                                  <span className="type-label-lg player-score" style={{ opacity: 0.5 }}>0.000 <T text="pts"/></span>
                                  <span className="type-body player-subtext" style={{ color: '#edebe0', opacity: 0.6 }}><T text={"Unranked"}/></span>
                                </div>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                </>}
              </div>

            </motion.div>

            <motion.div
              key={`profile-${mobileTab}`}
              className={`player-container ${(!isMobile || mobileTab === 'profile') ? 'mobile-tab-active' : ''}`}
              initial={isMobile ? { opacity: 0, y: 8 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
              {city ? <div className="player" key={city.name} data-city-profile="">
                <section data-selection="" className="player-profile-card">
                  <ProfileBanner url={cityBanner(city.name)} position={cityFocus[city.name]}/>
                  <div data-city-heading="">
                    <span><GovernorateIcon name={city.name} size={44}/></span>
                    <div>
                      <h1>{city.rank && <span>#{city.rank} </span>}<T text={city.name}/></h1>
                      <button type="button" disabled={!city.population} onClick={()=>handleGovSelect(city.name)}>
                        {city.population ? `${translate('View players',lang)} (${city.population}) ${rtl?'←':'→'}` : translate('No players yet',lang)}
                      </button>
                    </div>
                  </div>
                  <ProfileMetrics points={localize(city.points)} hardest={city.levels[0]?.level ?? '—'} count={city.records} label="Records"/>
                  <details data-profile-stats="">
                    <summary><T text={"Players & records"}/></summary>
                    <div data-city-stats="">
                      <span><T text={"Ranked players"}/> <b>{city.count}</b></span>
                      <span><T text={"Unranked players"}/> <b>{city.unranked}</b></span>
                      <span><T text={"Distinct levels"}/> <b>{city.levels.length}</b></span>
                      <span><T text={"Shared levels"}/> <b>{city.levels.filter(level=>level.holders.length>1).length}</b></span>
                      <span><T text={"Top player"}/> <b>{city.members[0]?.user ?? '—'}</b></span>
                      <span><T text={"Points per ranked player"}/> <b>{city.count ? localize(city.points/city.count) : '—'}</b></span>
                    </div>
                    {city.members.length>0 && <div data-ranks="">
                      <strong><T text={"Top players"}/></strong><strong><T text={"Points"}/></strong><strong><T text={"Records"}/></strong>
                      {city.members.slice(0,3).map(member=><div key={member.user} style={{display:'contents'}}>
                        <span>{member.user}</span><b>{localize(member.total)}</b><b>{getCompletionsCount(member)}</b>
                      </div>)}
                    </div>}
                  </details>
                </section>
                <div className="completions-scroll-wrap" data-selection="">
                  <h3 className="section-title"><span aria-hidden="true">☆</span> <T text={"Completed"}/> ({city.levels.length})</h3>
                  {!city.levels.length && <p><T text={"No completed levels yet."}/></p>}
                  <table className="completed-list"><tbody>
                    {city.levels.map(row=><tr key={row.levelId ?? row.level}>
                      <td className="rank"><p className="type-label-lg">#{row.rank}</p></td>
                      <td className="level"><div data-run-row="">
                        <button type="button" disabled={!row.levelId} style={getThumbnailStyle(row.levelId)}
                          title={row.holders.join(' · ')} onClick={()=>goToLevel(row.levelId)}>
                          <span className="type-label-lg level-name"><LevelName name={row.level}/></span>
                          <span data-holders="">{row.holders.length===1 ? row.holders[0] : <>{row.holders.length} <T text="Records"/></>}</span>
                        </button>
                      </div></td>
                    </tr>)}
                  </tbody></table>
                </div>
              </div> : entry && (
              <div className="player" style={{ display: 'flex' }}>

                <div key={entry.user} data-selection="" className="player-profile-card" style={{ position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: '1.15rem', padding: '1.4rem', backgroundColor: 'rgba(0, 26, 23, 0.95)', backgroundSize: 'cover', backgroundPosition: 'center', border: '1px solid rgba(185, 167, 121, 0.25)', borderRadius: '16px', backdropFilter: 'blur(12px)', boxSizing: 'border-box', width: '100%' }}>
                  {entry.profile_background_url && <ProfileBanner url={entry.profile_background_url}/>}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flex: '1 1 270px', minWidth: 0 }}>
                      <img loading="lazy"
                          src={entry.pfp_url || FALLBACK_PFP} 
                          onError={handleImgError}
                          alt="" 
                          style={{ width: '78px', height: '78px', borderRadius: '50%', objectFit: 'cover', border: '2.5px solid #b9a779', boxShadow: '0 4px 14px rgba(0,0,0,0.4)', flexShrink: 0 }}
                      />
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                          <h1 className="type-label-lg" style={{ margin: 0, fontSize: '1.85rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.2 }}>
                            {entry.total > 0 && <span style={{ color: '#b9a779', marginInlineEnd: '0.35rem' }}>#{getOriginalRank(entry)}</span>}<bdi>{entry.user}</bdi>
                          </h1>

                          {getEditorInfo(entry) && (
                              <div className="staff-badge-wrap" style={{ position: 'relative', display: 'inline-flex', overflow: 'visible', flexShrink: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                {getEditorRoleIcons(entry).map((iconSrc, idx) => (
                                  <img loading="lazy"
                                    key={idx}
                                    src={iconSrc}
                                    alt="Staff"
                                     className="staff-icon-only"
                                   />
                                ))}
                              </div>
                              <span className="role-tooltip">{getEditorInfo(entry)?.tag || getEditorRoleTitle(entry)}</span>
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.15rem' }}>
                          <button type="button" disabled={!entry.governorate} data-region-link=""
                            onClick={()=>openRegion(entry.governorate || '')} style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', background: 'rgba(0, 30, 26, 0.85)', border: '1.5px solid rgba(185, 167, 121, 0.45)', padding: '0.35rem 0.85rem', borderRadius: '9px' }}>

                            <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#edebe0', letterSpacing: '0.2px' }}><GovernorateIcon name={entry.governorate} size={21} /><T text={entry.governorate || 'Syria'}/></span>
                          </button>

                          {cleanDiscordTag(entry.discord_tag, entry.user) && (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', background: 'rgba(18, 24, 48, 0.85)', border: '1.5px solid rgba(88, 101, 242, 0.45)', padding: '0.35rem 0.85rem', borderRadius: '9px' }}>
                              <svg width="17" height="17" viewBox="0 0 24 24" fill="#5865F2" style={{ flexShrink: 0 }}>
                                <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.893.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
                              </svg>
                              <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#edebe0', letterSpacing: '0.2px' }}>{cleanDiscordTag(entry.discord_tag, entry.user)}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {socialLinks.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', background: 'rgba(0,0,0,0.3)', padding: '0.45rem 0.8rem', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.08)' }}>
                        {socialLinks.map((link) => (
                          <a key={link.key} href={link.url} target="_blank" rel="noopener noreferrer" title={link.label} aria-label={link.label} style={{ color: '#ffffff', opacity: 0.85, display: 'flex', alignItems: 'center', transition: 'opacity 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.opacity = '1' }} onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.85' }}>
                            <SocialLinkIcon kind={link.key} size={19} />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  <ProfileMetrics points={localize(entry.total)} hardest={getHardestLevelName(entry)} count={getCompletionsCount(entry)} label="Completed" />

                  <div style={{ background: 'rgba(0, 20, 18, 0.85)', border: '1px solid rgba(185, 167, 121, 0.2)', padding: '0.85rem 1.1rem', borderRadius: '12px' }}>
                    <p className="type-body" style={{ margin: 0, fontSize: '0.95rem', opacity: 0.85, lineHeight: 1.5, fontStyle: entry.bio ? 'italic' : 'normal' }}>
                      {entry.bio ? '"' + entry.bio + '"' : translate('No bio provided.',lang)}
                    </p>
                  </div>
                  <ProfileStats key={entry.user} player={entry} players={leaderboard} onRegion={openRegion} />
                </div>

                <div className="completions-scroll-wrap">


                  {!entry.verified?.length && !entry.completed?.length && (
                    <div style={{ padding: '2.5rem 1rem', textAlign: 'center', opacity: 0.6 }} className="type-body">
                      <T text={"This user has not submitted any verified records yet."}/>
                    </div>
                  )}

                  {entry.verified && entry.verified.length > 0 && (
                    <AnimatePresence initial={false}>
                      <motion.div
                        key="verified"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                      >
                        <div style={{ marginBottom: '1.25rem' }}>
                          <div className="section-header" style={{ marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                            </svg>
                            <h3 className="section-title" style={{ margin: 0, fontFamily: "'Lexend Deca', sans-serif", fontSize: '1.15rem', fontWeight: 800, color: '#edebe0', textTransform: 'uppercase', letterSpacing: '0.5px', lineHeight: 1.45 }}><T text={"Verified"}/></h3>
                          </div>
                          <table className="completed-list">
                            <tbody>
                              {entry.verified.map((s) => (
                                <tr key={s.level}>
                                  <td className="rank"><p className="type-label-lg">#{s.rank}</p></td>
                                  <td className="level">
                                    <div data-run-row="">
                                    <button 
                                      style={getThumbnailStyle(s.levelId)}
                                      onClick={() => goToLevel(s.levelId)}
                                    >
                                      <span className="type-label-lg level-name" style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'left' }}><LevelName name={s.level}/></span>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                                        <span className="type-label-lg" style={{ color: '#b9a779', fontWeight: 800, fontSize: '0.85rem', whiteSpace: 'nowrap', margin: 0 }}>+{localize(s.score)}</span>
                                      </div>
                                    </button>
                                    {s.link && (
                                      <a href={s.link} target="_blank" rel="noopener noreferrer"
                                        title={getVideoPlatformTitle(s.link)} aria-label={getVideoPlatformTitle(s.link) + ' · ' + s.level}>
                                        {getVideoIconComponent(s.link)}
                                      </a>
                                    )}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </motion.div>
                    </AnimatePresence>
                  )}

                  {entry.completed && entry.completed.length > 0 && (
                    <AnimatePresence initial={false}>
                      <motion.div
                        key="completed"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                      >
                        <div style={{ marginBottom: '1.25rem' }}>
                          <div className="section-header" style={{ marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                            </svg>
                            <h3 className="section-title" style={{ margin: 0, fontFamily: "'Lexend Deca', sans-serif", fontSize: '1.15rem', fontWeight: 800, color: '#edebe0', textTransform: 'uppercase', letterSpacing: '0.5px', lineHeight: 1.45 }}><T text={"Completed"}/></h3>
                          </div>
                          <table className="completed-list">
                            <tbody>
                              {entry.completed.map((s) => (
                                <tr key={s.level}>
                                  <td className="rank"><p className="type-label-lg">#{s.rank}</p></td>
                                  <td className="level">
                                    <div data-run-row="">
                                    <button 
                                      style={getThumbnailStyle(s.levelId)}
                                      onClick={() => goToLevel(s.levelId)}
                                    >
                                      <span className="type-label-lg level-name" style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'left' }}><LevelName name={s.level}/></span>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                                        <span className="type-label-lg" style={{ color: '#b9a779', fontWeight: 800, fontSize: '0.85rem', whiteSpace: 'nowrap', margin: 0 }}>+{localize(s.score)}</span>
                                      </div>
                                    </button>
                                    {s.link && (
                                      <a href={s.link} target="_blank" rel="noopener noreferrer"
                                        title={getVideoPlatformTitle(s.link)} aria-label={getVideoPlatformTitle(s.link) + ' · ' + s.level}>
                                        {getVideoIconComponent(s.link)}
                                      </a>
                                    )}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </motion.div>
                    </AnimatePresence>
                  )}


                </div>

              </div>
              )}
            </motion.div>
          </div>

          {isMobile && (
            <div
              className="mobile-tab-switcher"
              onTouchStart={handleSwitcherTouchStart}
              onTouchMove={handleSwitcherTouchMove}
              onTouchEnd={handleSwitcherTouchEnd}
              onTouchCancel={() => { switcherTouchStartX.current = null; dragPosition.current = null; setDragLeft(null); }}
              style={{ position: 'sticky', bottom: 'var(--dock-gap)', width: '88%', maxWidth: 320, background: 'rgba(0, 24, 21, 0.96)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', border: '1.5px solid rgba(185, 167, 121, 0.4)', borderRadius: 9999, padding: '6px 10px', boxShadow: '0 12px 36px rgba(0, 0, 0, 0.85)', zIndex: 9999, boxSizing: 'border-box', touchAction: 'none' }}
            >
              <div className="mobile-tab-switcher__track" ref={switcherRef} style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-around', width: '100%' }}>
                <motion.span
                  animate={{
                    left: `${(rtl?50:0)+(rtl?-1:1)*(dragLeft ?? (mobileTab === 'board' ? 0 : 50))}%`,
                    width: '50%',
                  }}
                  transition={dragLeft === null ? { type: 'spring', stiffness: 450, damping: 35 } : { duration: 0 }}
                  style={{ position: 'absolute', top: 0, bottom: 0, background: '#b9a779', borderRadius: '9999px' }}
                />
                <motion.button
                  onClick={() => setMobileTabHandler('board')}
                  whileTap={{ scale: 0.94 }}
                  style={{
                    position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                    background: 'transparent',
                    color: mobileTab === 'board' ? '#002623' : '#edebe0',
                    border: 'none', borderRadius: '9999px', padding: '6px 0', cursor: 'pointer', fontFamily: 'Lexend Deca, sans-serif', fontSize: '0.72rem', fontWeight: 800
                  }}
                >
                  <span style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={mobileTab === 'board' ? '#002623' : '#edebe0'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
                    <span><T text={"Rankings"}/></span>
                  </span>
                </motion.button>

                <motion.button
                  onClick={() => setMobileTabHandler('profile')}
                  whileTap={{ scale: 0.94 }}
                  style={{
                    position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                    background: 'transparent',
                    color: mobileTab === 'profile' ? '#002623' : '#edebe0',
                    border: 'none', borderRadius: '9999px', padding: '6px 0', cursor: 'pointer', fontFamily: 'Lexend Deca, sans-serif', fontSize: '0.72rem', fontWeight: 800
                  }}
                >
                  <span style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={mobileTab === 'profile' ? '#002623' : '#edebe0'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                    <span><T text={"Profile"}/></span>
                  </span>
                </motion.button>
              </div>
            </div>
          )}


        </div>
      </PageTransition>
    </>
  );
}

function ProfileStats({ player, players, onRegion }: { player: LeaderboardEntry; players: LeaderboardEntry[]; onRegion:(name:string)=>void }) {
  const [view, setView] = useState<'Tags' | 'Devices'>('Tags');
  const wins = [...player.completed, ...player.verified];
  const count = (entry: LeaderboardEntry) => entry.completed.length + entry.verified.length;
  const rank = (entries: LeaderboardEntry[], score: (entry: LeaderboardEntry) => number) =>
    score(player) > 0 ? '#' + (1 + entries.filter(p => score(p) > score(player)).length) : '—';
  const local = players.filter(p => region(p.governorate) === region(player.governorate));
  const totals = new Map<string, number>();
  for (const win of wins) {
    const labels = view === 'Tags' ? win.tags || [] : [win.device === 'pc' ? 'PC' : win.device === 'mobile' ? 'Mobile' : 'Unknown'];
    for (const label of new Set(labels)) totals.set(label, (totals.get(label) || 0) + 1);
  }
  const rows = [...totals].sort(([a,x],[b,y]) => y - x || a.localeCompare(b));
  return <details data-profile-stats="">
    <summary><T text={"Rankings & records"}/></summary>
    <div data-ranks="">
      <strong><T text={"Ranking"}/></strong><strong><T text={"Points"}/></strong><strong><T text="Completions"/></strong>
      <span>SDL</span><b>{rank(players,p => p.total)}</b><b>{rank(players,count)}</b>
      {player.governorate && <><button type="button" onClick={()=>onRegion(player.governorate!)}><GovernorateIcon name={player.governorate} /><T text={player.governorate}/></button><b>{rank(local,p => p.total)}</b><b>{rank(local,count)}</b></>}
    </div>
    <div data-tabs="">
      {(['Tags','Devices'] as const).map(label => <button type="button" key={label} aria-pressed={view === label} onClick={() => setView(label)}><T text={label}/></button>)}
      <small>{wins.length} <T text={"completed"}/></small>
    </div>
    {rows.map(([name,n]) => <div key={name} data-breakdown="">
      <span><T text={name}/></span><div><div style={{ width: `${100 * n / wins.length}%` }} /></div><b>{n}</b>
    </div>)}
    {!rows.length && <p><T text="No"/> {view.toLowerCase()} <T text="recorded for completed levels."/></p>}
  </details>;
}

function ProfileMetrics({points,hardest,count,label}:{points:string;hardest:string;count:number;label:string}) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.4rem', width: '100%', marginTop: '0.25rem' }}>
                    <div style={{ background: 'rgba(0, 20, 18, 0.85)', border: '1px solid rgba(185, 167, 121, 0.25)', padding: '0.65rem 0.2rem 0.55rem 0.2rem', borderRadius: '12px', display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0, boxSizing: 'border-box', textAlign: 'center' }}>
                      <span className="type-label-sm" style={{ fontSize: '0.65rem', fontWeight: 700, color: 'rgba(237, 235, 224, 0.65)', textTransform: 'uppercase', letterSpacing: '0.4px', lineHeight: 1.2, marginBottom: '3px', display: 'block' }}><T text={"Points"}/></span>
                      <span className="type-label-lg" style={{ fontSize: 'clamp(0.72rem, 2.7vw, 1.05rem)', fontWeight: 800, color: '#b9a779', lineHeight: 1.4, margin: 0, paddingBottom: '2px', letterSpacing: '-0.3px', whiteSpace: 'nowrap', display: 'block' }}>{points}</span>
                    </div>
                    <div style={{ background: 'rgba(0, 20, 18, 0.85)', border: '1px solid rgba(185, 167, 121, 0.25)', padding: '0.65rem 0.2rem 0.55rem 0.2rem', borderRadius: '12px', display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0, boxSizing: 'border-box', textAlign: 'center' }}>
                      <span className="type-label-sm" style={{ fontSize: '0.65rem', fontWeight: 700, color: 'rgba(237, 235, 224, 0.65)', textTransform: 'uppercase', letterSpacing: '0.4px', lineHeight: 1.2, marginBottom: '3px', display: 'block' }}><T text={"Hardest"}/></span>
                      <span className="type-label-lg" style={{ fontSize: 'clamp(0.72rem, 2.5vw, 0.95rem)', fontWeight: 800, color: '#edebe0', lineHeight: 1.45, margin: 0, paddingBottom: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }} data-hardest=""><LevelName name={hardest}/></span>
                    </div>
                    <div style={{ background: 'rgba(0, 20, 18, 0.85)', border: '1px solid rgba(185, 167, 121, 0.25)', padding: '0.65rem 0.2rem 0.55rem 0.2rem', borderRadius: '12px', display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0, boxSizing: 'border-box', textAlign: 'center' }}>
                      <span className="type-label-sm" style={{ fontSize: '0.65rem', fontWeight: 700, color: 'rgba(237, 235, 224, 0.65)', textTransform: 'uppercase', letterSpacing: '0.4px', lineHeight: 1.2, marginBottom: '3px', display: 'block' }}><T text={label}/></span>
                      <span className="type-label-lg" style={{ fontSize: 'clamp(0.72rem, 2.7vw, 1.05rem)', fontWeight: 800, color: '#edebe0', lineHeight: 1.4, margin: 0, paddingBottom: '2px', whiteSpace: 'nowrap', display: 'block' }}>{count}</span>
                    </div>
                  </div>;
}

function ProfileBanner({url,position='43%'}:{url:string;position?:string}) {
  return <div aria-hidden="true" data-profile-banner="" style={{
    margin:'-1.4rem -1.4rem -2.9rem',height:'clamp(84px, 13vh, 144px)',flexShrink:0,
    background:`linear-gradient(180deg, transparent 40%, rgba(0,26,23,.18) 62%, #001a17), url("${url}") center ${position} / cover`,
  }}/>;
}
