"use client";


import {translate as uiText,useLanguage as useUiLocale} from "@/components/Language";
import { translate, useLanguage, T, LevelName } from '@/components/Language';
import { ChangeText } from '@/components/ChangeText';
import { Showcase } from '@/components/Showcase';
import UploadDate,{useDatedRecords} from '@/components/UploadDate';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '@/lib/use-auth';
import { useRouter } from 'next/navigation';
import { positionRows, type Timeline, type PositionRow } from '@/lib/positions';
import { useSearchShortcut } from '@/lib/use-search-shortcut';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import PageTransition from '@/components/PageTransition';
import type { LevelWithRecords } from '@/lib/sdl-data';
import { getVideoIconPath, getVideoPlatformTitle, getVideoIconComponent } from '@/lib/video-icon';

const CATEGORIZED_TAGS = {
  Versions: ['2.2', '2.1', '2.0', '1.9PS', '1.9', '1.8', '1.7', '1.6PS', '1.6', '1.5'],
  Length: ['Medium', 'Long', 'XL', 'XXL', 'XXL+'],
  Gamemodes: ['Cube', 'Ship', 'Ball', 'UFO', 'Wave', 'Robot', 'Spider', 'Old Swing', 'New Swing', 'Duals', '2P'],
  'Gameplay & Style': [
    'NONG', 'Circles', 'Clicksync', 'Fast-Paced', 'Timings', 'Chokepoints', 'Unbalanced',
    'Learny', 'Memory', 'High CPS', 'Gimmicky', 'Flow', 'Slow-Paced',
    'Bossfight', 'Mirror', 'Nerve Control', 'Overall',
  ],
};

const FALLBACK_PFP = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%23b9a779"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="%23002623" font-size="40" font-family="sans-serif">?</text></svg>`;

import type { ActivityItem } from '@/lib/sdl-data';

interface ListClientProps {
  timeline: Timeline;
  initialLevels: LevelWithRecords[];
  initialSelectedIndex: number;
  initialActivity: ActivityItem[];
  initialDetail?: boolean;
}

export default function ListClient({ timeline, initialLevels, initialSelectedIndex, initialActivity, initialDetail = false }: ListClientProps) {
  const uiLocale=useUiLocale();
  const lang=useLanguage();
  const rtl=lang==='ar';

  const [query, setQuery] = useState('');
  const levels = initialLevels;
  const [frameIndex, setFrame] = useState<number | null>(null);
  const frame = frameIndex === null ? null : timeline.frames[frameIndex];
  const live = useMemo(() => levels.map(l => l.gd_level_id ?? l.id), [levels]);
  const ranked = useMemo(() => {
    if (!frame) return [];
    const q = query.trim().toLowerCase();
    const indexById = new Map(live.map((id,index) => [id,index]));
    return frame.order.map((id,index) => ({ id, rank: index+1, index: indexById.get(id) ?? -1,
      name: frame.labels?.[id] || timeline.names[id] || 'Unknown' }))
      .filter(row => row.name.toLowerCase().includes(q));
  }, [frame, live, timeline, query]);
  const [selectedId, setSelectedId] = useState(initialLevels[initialSelectedIndex]?.id);
  const selectedIndex = Math.max(0, levels.findIndex(level => level.id === selectedId));
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'list' | 'aredl'>('list');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileTab, setMobileTab] = useState<'list' | 'level' | 'meta'>(initialDetail ? 'level' : 'list');
  const [dragLeft, setDragLeft] = useState<number | null>(null);
  const [contentTouchStartX, setContentTouchStartX] = useState<number | null>(null);
  const [contentTouchStartY, setContentTouchStartY] = useState<number | null>(null);
  const switcherRef = useRef<HTMLDivElement | null>(null);
  const switcherTouchStartX = useRef<number | null>(null);
  const switcherStartIndex = useRef(0);
  const dragPosition = useRef<number | null>(null);
  const activity = initialActivity;

  const hasInteracted = useRef(false);
  const searchInput = useSearchShortcut();

  useEffect(() => {
    if (initialDetail) {
      setSelectedId(initialLevels[initialSelectedIndex]?.id);
      setMobileTab('level');
    }
  }, [initialDetail, initialSelectedIndex]);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 1200);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    function readFilters() {
      const params = new URLSearchParams(window.location.search);
      setQuery(params.get('q') ?? '');
      setSelectedTags(params.get('tags')?.split(',').filter(Boolean) ?? []);
      setSortBy(params.get('sort') === 'aredl' ? 'aredl' : 'list');
      setSortOrder(params.get('order') === 'desc' ? 'desc' : 'asc');
    }
    if (window.location.search) readFilters();
    window.addEventListener('popstate', readFilters);
    return () => window.removeEventListener('popstate', readFilters);
  }, []);

  const mobileTabs: Array<'list' | 'level' | 'meta'> = ['list', 'level', 'meta'];

  const handleContentTouchStart = (e: React.TouchEvent) => {
    if (!isMobile || !e.touches || !e.touches[0]) return;
    setContentTouchStartX(e.touches[0].clientX);
    setContentTouchStartY(e.touches[0].clientY);
  };

  const handleContentTouchEnd = (e: React.TouchEvent) => {
    if (!isMobile || contentTouchStartX === null || contentTouchStartY === null || !e.changedTouches || !e.changedTouches[0]) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const diffX = (contentTouchStartX - touchEndX) * (rtl?-1:1);
    const diffY = Math.abs(contentTouchStartY - touchEndY);

    if (Math.abs(diffX) > 50 && Math.abs(diffX) > diffY * 1.4) {
      const index = mobileTabs.indexOf(mobileTab);
      if (diffX > 0 && index < mobileTabs.length - 1) {
        setMobileTab(mobileTabs[index + 1]);
      } else if (diffX < 0 && index > 0) {
        setMobileTab(mobileTabs[index - 1]);
      }
    }
    setContentTouchStartX(null);
    setContentTouchStartY(null);
  };

  const handleSwitcherTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (!e.touches || !e.touches[0]) return;
    switcherTouchStartX.current = e.touches[0].clientX;
    switcherStartIndex.current = mobileTabs.indexOf(mobileTab);
    dragPosition.current = switcherStartIndex.current * (100 / 3);
  };

  const handleSwitcherTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (!isMobile || switcherTouchStartX.current === null || !e.touches || !e.touches[0]) return;
    const rect = switcherRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const delta = (e.touches[0].clientX - switcherTouchStartX.current) / rect.width * 100 * (rtl?-1:1);
    const position = Math.max(0, Math.min(200 / 3, switcherStartIndex.current * (100 / 3) + delta));
    dragPosition.current = position;
    setDragLeft(position);
  };

  const handleSwitcherTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (dragPosition.current !== null) {
      setMobileTab(mobileTabs[Math.max(0, Math.min(2, Math.round(dragPosition.current / (100 / 3))))]);
    }
    dragPosition.current = null;
    setDragLeft(null);
    switcherTouchStartX.current = null;
  };

  const updateUrl = () => {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (selectedTags.length > 0) params.set('tags', selectedTags.join(','));
    if (sortBy !== 'list') params.set('sort', sortBy);
    if (sortOrder !== 'asc') params.set('order', sortOrder);
    
    const queryString = params.toString();
    const currentLevel = levels[selectedIndex];
    const levelPath = currentLevel ? `/list/${currentLevel.gd_level_id ?? currentLevel.id}` : '/list';
    const newUrl = queryString ? `${levelPath}?${queryString}` : levelPath;
    
    if (newUrl !== window.location.pathname + window.location.search) window.history.pushState(null, '', newUrl);
  };

  useEffect(() => { if (hasInteracted.current) updateUrl(); }, [query]);
  useEffect(() => { if (hasInteracted.current) updateUrl(); }, [selectedTags]);
  useEffect(() => { if (hasInteracted.current) updateUrl(); }, [sortBy]);
  useEffect(() => { if (hasInteracted.current) updateUrl(); }, [sortOrder]);
  useEffect(() => {
    const currentLevel = levels[selectedIndex];
    if (currentLevel) {
      window.history.replaceState(null, '', `/list/${currentLevel.gd_level_id ?? currentLevel.id}${window.location.search}`);
    }
  }, [selectedIndex, levels]);

  useEffect(() => { if (hasInteracted.current) updateUrl(); }, [selectedIndex, levels]);

  useEffect(() => {
    if (levels[selectedIndex]?.name) {
      requestAnimationFrame(() => {
        document.title = `#${levels[selectedIndex].rank} - ${levels[selectedIndex].name}`;
      });
    } else {
      requestAnimationFrame(() => {
        document.title = 'Syrian Demon List';
      });
    }
  }, [selectedIndex, levels]);

  const toggleTag = (tag: string) => {
    hasInteracted.current = true;
    setSelectedTags((prev) => prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]);
  };

  const selectSingleTag = (tag: string) => {
    hasInteracted.current = true;
    setSelectedTags([tag]);
  };

  const selectLevel = (index: number) => {
    hasInteracted.current = true;
    setSelectedId(levels[index]?.id);
    if (isMobile) {
      setMobileTab('level');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const copyId = (id: number) => {
    navigator.clipboard.writeText(id.toString());
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const formatCreators = (creators: string[], author: string | null): string => {
    if (!creators || !creators.length) return author || 'Unknown';
    return creators.join(', ');
  };

  const filteredLevels = useMemo(() => {
    let result = levels.map((level, i) => ({ level, originalIndex: i }));

    if (selectedTags.length > 0) {
      result = result.filter(({ level }) => selectedTags.every((t) => level.tags.includes(t)));
    }

    if (query.trim()) {
      const q = query.toLowerCase().trim();
      result = result.filter(({ level }) => {
        const nameMatch = level.name?.toLowerCase().includes(q);
        const authorMatch = level.creator?.toLowerCase().includes(q);
        const creatorMatch = level.creators?.some((c) => c.toLowerCase().includes(q));
        return nameMatch || authorMatch || creatorMatch;
      });
    }

    result.sort((a, b) => {
      let rankA = a.originalIndex + 1;
      let rankB = b.originalIndex + 1;
      if (sortBy === 'aredl') {
        rankA = a.level.aredl_rank || 9999;
        rankB = b.level.aredl_rank || 9999;
      }
      return sortOrder === 'asc' ? rankA - rankB : rankB - rankA;
    });

    return result.map((item) => {
      let displayRank: number | null = item.originalIndex + 1;
      if (sortBy === 'aredl') {
        displayRank = item.level.aredl_rank || null;
      } else if (displayRank > 150) {
        displayRank = null;
      }
      return { ...item, displayRank };
    });
  }, [levels, query, selectedTags, sortBy, sortOrder]);

  const selectedLevel = levels[selectedIndex];
  const datedRecords = useDatedRecords(selectedLevel?.records);
  const historicalRank = frame ? frame.order.indexOf(live[selectedIndex]) + 1 : null;
  const rankTitle = historicalRank === null ? '#' + (selectedIndex + 1) : historicalRank ? '#' + historicalRank : 'Unlisted';



  return (
    <>
      <PageTransition
        className="page-list dark"
        style={{ paddingBottom: isMobile ? '5.5rem' : '1rem' }}
        onTouchStart={handleContentTouchStart}
        onTouchEnd={handleContentTouchEnd}
      >
        <motion.div
          key="panel-list"
          className={`list-container${isMobile && mobileTab === 'list' ? ' mobile-tab-active' : ''}`}
          initial={isMobile ? { opacity: 0, y: 8 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column', height: '100%', maxHeight: '100%' }}
        >
          <div className="list-search-wrap" style={{ flexShrink: 0, width: '100%', background: '#002623', padding: '0 0 0.5rem 0', margin: 0 }}>
            <div className="search-container" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                <input
                  ref={searchInput}
                  type="search"
                  aria-label={uiText("Search levels or creators",uiLocale)}
                  aria-keyshortcuts="/"
                  onKeyDown={(event) => {
                    if (event.key === 'Escape' && query) {
                      event.preventDefault();
                      setQuery('');
                    }
                  }}
                  className="search-bar type-label-lg"
                  placeholder={translate(frame ? "Search historical list…" : "Search levels or creators...",lang)}
                  style={{ width: '100%', paddingRight: '2rem' }}
                  value={query}
                  onChange={(e) => { hasInteracted.current = true; setQuery(e.target.value); }}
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
                hidden={!!frame}
                aria-label={uiText("Level filters",uiLocale)}
                aria-expanded={showFilterMenu}
                onClick={() => { hasInteracted.current = true; setShowFilterMenu((prev) => !prev); }}
                className="type-label-lg"
                style={{
                  display: frame ? 'none' : 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0.6rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(0,0,0,0.15)',
                  background: 'rgba(0,0,0,0.04)',
                  color: 'inherit',
                  cursor: 'pointer',
                  position: 'relative',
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
                {selectedTags.length > 0 && (
                  <span style={{ background: '#b9a779', color: '#002623', padding: '0.1rem 0.35rem', borderRadius: '10px', fontSize: '0.7rem', fontWeight: 'bold', marginLeft: '0.3rem' }}>
                    {selectedTags.length}
                  </span>
                )}
              </button>
              <button data-time-toggle="" aria-expanded={!!frame} type="button" aria-label={frame ? 'Return to current list' : 'Open Time Machine'} title={uiText("Time Machine",uiLocale)} aria-pressed={!!frame}
                onClick={() => { setShowFilterMenu(false); setFrame(frame ? null : timeline.frames.length - 1); }}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2" />
                </svg>
              </button>
            </div>
            {frame && frameIndex !== null && <section data-time-controls="">
              <div><strong><T text={"Time Machine"}/></strong><button type="button" onClick={() => setFrame(null)}><T text={"Back to live"}/></button></div>
              <div>
                <button type="button" aria-label={uiText("Previous ranking",uiLocale)} disabled={!frameIndex} onClick={() => setFrame(frameIndex - 1)}>‹</button>
                <input type="date" aria-label={uiText("Ranking at end of day UTC",uiLocale)} value={frame.date.slice(0,10)} min={timeline.frames[0].date.slice(0,10)} max={new Date().toISOString().slice(0,10)}
                  onChange={e => {
                    const day = e.currentTarget.value;
                    if (!day) return;
                    const next = timeline.frames.findIndex(item => item.date.slice(0,10) > day);
                    setFrame(next === -1 ? timeline.frames.length - 1 : Math.max(0, next - 1));
                  }} />
                <button type="button" aria-label={uiText("Next ranking",uiLocale)} disabled={frameIndex === timeline.frames.length - 1} onClick={() => setFrame(frameIndex + 1)}>›</button>
              </div>
              <small aria-live="polite">{frame.order.length} <T text="levels ·"/> {frame.date.slice(11,16)} UTC · {frame.commit
                ? <a href={commitLink(frame.commit, frame.v3)} target="_blank" rel="noopener noreferrer"><T text="GitHub revision ↗"/></a>
                : <T text={frame.saved?'Saved ranking':'Changelog estimate'}/>}</small>
              <small><T text={"Latest change on or before the date. Level details show current records."}/></small>
            </section>}

            <AnimatePresence initial={false}>
            {showFilterMenu && (
              <motion.div data-filter-panel=""
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                style={{ margin: '0.5rem 0', padding: '0.75rem', background: 'rgba(0,0,0,0.04)', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.1)', maxHeight: '320px', overflowY: 'auto' }}
              >
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', paddingBottom: '0.6rem', borderBottom: '1px solid rgba(0,0,0,0.1)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span className="type-label-sm" style={{ opacity: 0.7, color: 'inherit' }}><T text={"Sort By:"}/></span>
                    <select value={sortBy} onChange={(e) => { hasInteracted.current = true; setSortBy(e.target.value as 'list' | 'aredl'); }} className="type-label-sm" style={{ background: 'var(--color-background, #ffffff)', color: 'var(--color-on-background, inherit)', border: '1px solid var(--color-border, rgba(0,0,0,0.15))', padding: '0.25rem 0.4rem', borderRadius: '4px', cursor: 'pointer' }}>
                      <option value="list"><T text={"List Rank"}/></option>
                      <option value="aredl"><T text={"AREDL Rank"}/></option>
                    </select>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span className="type-label-sm" style={{ opacity: 0.7, color: 'inherit' }}><T text={"Order:"}/></span>
                    <button onClick={() => { hasInteracted.current = true; setSortOrder((prev) => prev === 'asc' ? 'desc' : 'asc'); }} className="type-label-sm" style={{ background: 'rgba(0,0,0,0.05)', color: 'inherit', border: '1px solid rgba(0,0,0,0.15)', padding: '0.25rem 0.5rem', borderRadius: '4px', cursor: 'pointer' }}>
                      <T text={sortOrder === 'asc' ? '▲ Ascending' : '▼ Descending'}/>
                    </button>
                  </div>
                </div>

                {Object.entries(CATEGORIZED_TAGS).map(([category, tags]) => (
                  <div key={category} style={{ marginBottom: '0.6rem' }}>
                    <div className="type-label-sm" style={{ opacity: 0.7, fontWeight: 'bold', marginBottom: '0.25rem', textTransform: 'uppercase', color: 'inherit' }}>
                      <T text={category}/>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                      {tags.map((tag) => (
                        <button
                          key={tag} aria-pressed={selectedTags.includes(tag)}
                          onClick={() => toggleTag(tag)}
                          className="type-label-sm"
                          style={{
                            padding: '0.2rem 0.45rem',
                            borderRadius: '4px',
                            border: selectedTags.includes(tag) ? '1px solid #b9a779' : '1px solid rgba(0,0,0,0.15)',
                            background: selectedTags.includes(tag) ? '#b9a779' : 'rgba(0,0,0,0.03)',
                            color: selectedTags.includes(tag) ? '#002623' : 'inherit',
                            fontWeight: selectedTags.includes(tag) ? 700 : 'normal',
                            cursor: 'pointer',
                          }}
                        >
                          {tag && <T text={tag}/>}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

                {selectedTags.length > 0 && (
                  <div style={{ marginTop: '0.5rem', textAlign: 'right' }}>
                    <button onClick={() => setSelectedTags([])} className="type-label-sm" style={{ background: 'none', border: 'none', color: '#ce1126', cursor: 'pointer', textDecoration: 'underline', fontWeight: 'bold' }}>
                      <T text="Reset Tags"/> </button>
                  </div>
                )}
              </motion.div>
            )}
            </AnimatePresence>
          </div>

          <div className="list-scroll-wrap" style={{ flex: '1 1 auto', overflowY: 'auto', overflowX: 'hidden', minHeight: 0, paddingRight: '4px', width: '100%' }}>
            {(frame ? ranked : filteredLevels).length === 0 && (
              <div data-empty-search="" role="status">
                <strong><T text={"No matching levels"}/></strong>
                <span><T text={"Try another search or adjust your filters."}/></span>
              </div>
            )}
            <table className="list">
              <tbody>
                {frame ? ranked.map(row => (
                  <tr key={row.id}>
                    <td className="rank"><p className="type-label-lg">#{row.rank}</p></td>
                    <td className={`level ${row.index === selectedIndex ? 'active' : ''}`}>
                      <button type="button" aria-pressed={row.index === selectedIndex} disabled={row.index < 0}
                        onClick={() => selectLevel(row.index)}
                        style={{ backgroundImage: row.id > 0 ? `url('https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/${row.id}.webp')` : undefined }}>
                        <span className="type-label-lg level-name"><LevelName name={row.name}/>{row.index < 0 && <> · <T text="Archived"/></>}</span>
                      </button>
                    </td>
                  </tr>
                )) : filteredLevels.map(({ level, originalIndex, displayRank }) => (
                  <tr key={level.id}>
                    <td className="rank">
                      <p className="type-label-lg">{displayRank !== null ? `#${displayRank}` : <T text="Legacy"/>}</p>
                    </td>
                    <td className={`level ${originalIndex === selectedIndex ? 'active' : ''}`}>
                      <button
                        aria-pressed={originalIndex === selectedIndex}
                        onClick={() => selectLevel(originalIndex)}
                        style={{
                          backgroundImage: `url('https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/${level.gd_level_id ?? level.id}.webp')`,
                        }}
                      >
                        <span className="type-label-lg level-name">
                          <LevelName name={level.name}/>
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>

        <div key="panel-level" className={`level-container${isMobile && mobileTab === 'level' ? ' mobile-tab-active' : ''}`} style={{ width: '100%' }}>
            <div
              key={isMobile ? `level-${mobileTab}-${selectedIndex}` : selectedIndex}
              data-selection=""
              style={{ width: '100%', minWidth: 0 }}
            >
              <div className="level">
                <div className="hero-level-card">
                  <div className="hero-bg" style={{ backgroundImage: `url('https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/${selectedLevel.gd_level_id ?? selectedLevel.id}.webp')` }}></div>
                  <div className="hero-overlay"></div>
                  <div className="hero-content">
                    {frame && <small data-history-context=""><T text="Time Machine ·"/> {frame.date.slice(0,10)} <T text="· Current rank #"/>{selectedIndex + 1}</small>}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                      <h1 className="hero-title type-label-lg" style={{ margin: 0, fontSize: '2.2rem', fontWeight: 800, textShadow: '0 4px 12px rgba(0, 0, 0, 0.8)', color: '#ffffff', lineHeight: 1.1, fontFamily: "'Lexend Deca', sans-serif !important" }}>
                        <LevelName name={selectedLevel.name}/>
                      </h1>
                      <span className="hero-rank-badge type-label-lg" style={{ fontSize: historicalRank === 0 ? '.85rem' : '1.6rem', fontWeight: 900, color: '#b9a779', background: 'rgba(0,38,35,0.95)', padding: '0.4rem 1.4rem', height: '52px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: '12px', border: '1px solid rgba(185,167,121,0.4)', flexShrink: 0, boxShadow: '0 6px 18px rgba(0,0,0,0.6)', boxSizing: 'border-box' }}>
                        {rankTitle}
                      </span>
                    </div>

                    {selectedLevel.tags.length > 0 && (
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {selectedLevel.tags.map((tag) => (
                          <button
                            key={tag}
                            onClick={() => selectSingleTag(tag)}
                            className="type-label-lg"
                            style={{
                              background: selectedTags.includes(tag) ? '#b9a779' : 'rgba(5, 25, 23, 0.75)',
                              border: '1px solid rgba(185, 167, 121, 0.3)',
                              color: selectedTags.includes(tag) ? '#002623' : '#edebe0',
                              padding: '0.2rem 0.55rem',
                              borderRadius: '6px',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              backdropFilter: 'blur(8px)',
                            }}
                          >
                            {tag && <T text={tag}/>}
                          </button>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%', minWidth:0, boxSizing:'border-box' }} data-level-info="">
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', background: 'rgba(5, 25, 23, 0.75)', backdropFilter: 'blur(12px)', border: '1px solid rgba(185, 167, 121, 0.2)', padding: '9px 14px', borderRadius: '10px' }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: '3px', flexShrink: 0 }}>
                          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                        </svg>
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                          <span className="type-label-sm" style={{ fontSize: '0.65rem', color: 'rgba(237, 235, 224, 0.6)', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 700, marginBottom: '3px' }}><T text={"Creators"}/></span>
                          <CreatorLine key={selectedLevel.id} text={formatCreators(selectedLevel.creators, selectedLevel.creator)} />
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(5, 25, 23, 0.75)', backdropFilter: 'blur(12px)', border: '1px solid rgba(185, 167, 121, 0.2)', padding: '8px 14px', borderRadius: '10px' }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                        </svg>
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                          <span className="type-label-sm" style={{ fontSize: '0.65rem', color: 'rgba(237, 235, 224, 0.6)', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 700, marginBottom: '2px' }}><T text={"Verifier"}/></span>
                          <span className="type-label-lg" style={{ fontSize: '0.95rem', fontWeight: 700, color: '#edebe0', wordBreak: 'break-word' }}>
                            <LevelVerifier key={selectedLevel.id} level={selectedLevel} />
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(5, 25, 23, 0.75)', backdropFilter: 'blur(12px)', border: '1px solid rgba(185, 167, 121, 0.2)', padding: '8px 14px', borderRadius: '10px' }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                          <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line>
                        </svg>
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                          <span className="type-label-sm" style={{ fontSize: '0.65rem', color: 'rgba(237, 235, 224, 0.6)', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 700, marginBottom: '2px' }}><T text={"Publisher"}/></span>
                          <span className="type-label-lg" style={{ fontSize: '0.95rem', fontWeight: 700, color: '#edebe0', wordBreak: 'break-word' }}>
                            {selectedLevel.publisher || selectedLevel.creator || (selectedLevel.creators.length ? selectedLevel.creators[0] : 'Unknown')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="hero-stats-row">
                      <div className="stat-pill">
                        <div style={{ width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(185, 167, 121, 0.25)', color: '#b9a779', flexShrink: 0 }}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                          <span className="type-label-sm" style={{ fontSize: '0.62rem', fontWeight: 700, color: 'rgba(237, 235, 224, 0.6)', marginBottom: '2px' }}><T text={"POINTS"}/></span>
                          <span className="type-label-lg" style={{ fontSize: '0.95rem', fontWeight: 800, color: '#ffffff' }}>
                            {selectedLevel.points_100}
                          </span>
                        </div>
                      </div>

                      <div className="stat-pill copy-id-pill" onClick={() => copyId(selectedLevel.gd_level_id ?? selectedLevel.id)} style={{ cursor: 'pointer' }} title={uiText("Click to copy ID",uiLocale)}>
                        <div style={{ width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(239, 68, 68, 0.25)', color: '#ef4444', flexShrink: 0 }}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 1, minWidth: 0 }}>
                          <span className="type-label-sm" style={{ fontSize: '0.62rem', fontWeight: 700, color: 'rgba(237, 235, 224, 0.6)', marginBottom: '2px', display: 'block', lineHeight: 1.2 }}><T text={"LEVEL ID"}/></span>
                          <span className="type-label-lg" style={{ fontSize: '0.95rem', fontWeight: 800, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'visible', display: 'block', lineHeight: 1.4 }}>
                            {copied ? 'Copied!' : (selectedLevel.gd_level_id ?? selectedLevel.id)}
                          </span>
                        </div>
                      </div>

                      <a
                        href={`https://aredl.net/list/${selectedLevel.gd_level_id ?? selectedLevel.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="stat-pill aredl-pill-link"
                        title={uiText("View this level on AREDL",uiLocale)}
                        style={{ textDecoration: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                      >
                        <img src="https://avatars.githubusercontent.com/u/136633743?s=200&v=4" alt="AREDL Icon" style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span className="type-label-sm" style={{ fontSize: '0.62rem', fontWeight: 700, color: 'rgba(237, 235, 224, 0.6)', marginBottom: '2px' }}><T text={"AREDL RANK"}/></span>
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.85 }}>
                              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                              <polyline points="15 3 21 3 21 9"></polyline>
                              <line x1="10" y1="14" x2="21" y2="3"></line>
                            </svg>
                          </div>
                          <span className="type-label-lg" style={{ fontSize: '0.95rem', fontWeight: 800, color: '#ffffff' }}>
                            {selectedLevel.aredl_rank ? `#${selectedLevel.aredl_rank}` : 'N/A'}
                          </span>
                        </div>
                      </a>
                    </div>

                    <div style={{ width: '100%', borderRadius: '12px', overflow: 'hidden', border: '1px solid rgba(185, 167, 121, 0.25)', position: 'relative', aspectRatio: '16 / 9', background: '#000' }}>
                      <Showcase link={datedRecords[0]?.link ?? selectedLevel.video_url ?? ''}/>
                    </div>
                  </div>
                </div>

                <div data-record-heading="" className="section-header" style={{ marginTop: '1.5rem', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="8" r="7"></circle>
                    <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline>
                  </svg>
                  <h3 className="section-title" style={{ margin: 0, fontFamily: "'Lexend Deca', sans-serif", fontSize: '1.25rem', fontWeight: 800, color: '#edebe0', textTransform: 'uppercase', letterSpacing: '0.5px' }}><T text={"Records"}/></h3>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '1rem' }}>
                  {selectedLevel.records.length === 0 ? (
                    <div style={{ padding: '1.2rem', textAlign: 'center', opacity: 0.5, fontSize: '0.9rem' }} className="type-label-lg">
                      <T text={"No records submitted yet."}/>
                    </div>
                  ) : (
                    datedRecords.map((record) => (
                      <div
                        key={record.id ?? record.link}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.8rem 1rem',
                          background: 'linear-gradient(135deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.01) 100%)',
                          border: '1px solid rgba(255,255,255,0.1)',
                          borderRadius: '12px',
                          gap: '0.75rem',
                        }}
                      >

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, minWidth: 0 }}>
                          <img loading="lazy"
                            src={record.pfp || FALLBACK_PFP}
                            alt="pfp"
                            onError={(e) => { e.currentTarget.src = FALLBACK_PFP; }}
                            style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', border: '2px solid rgba(255,255,255,0.15)', flexShrink: 0 }}
                          />
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0, flex: 1 }}>
                            <div data-record-user=""><a href={`/leaderboard/${encodeURIComponent(record.user)}`} className="type-label-lg link" style={{ fontWeight: 800, fontSize: '0.95rem', textDecoration: 'none', color: 'inherit', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {record.user}
                            </a><UploadDate key={record.link} uploadedAt={record.uploadedAt}/></div>
                            {record.mobile && (
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.75, flexShrink: 0 }}>
                                <title><T text={"Mobile Player"}/></title>
                                <rect x="5" y="2" width="14" height="20" rx="2" ry="2"></rect>
                                <line x1="12" y1="18" x2="12.01" y2="18"></line>
                              </svg>
                            )}
                          </div>
                        </div>

                        <a
                          href={record.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={getVideoPlatformTitle(record.link)}
                          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '34px', height: '34px', color: '#b9a779', flexShrink: 0, textDecoration: 'none' }}
                        >
                          {getVideoIconComponent(record.link)}
                        </a>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
        </div>

        <motion.div
          key="panel-meta"
          className={`meta-container${isMobile && mobileTab === 'meta' ? ' mobile-tab-active' : ''}`}
          initial={isMobile ? { opacity: 0, y: 8 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          <div className="meta">
            {selectedLevel && <PositionHistory key={selectedLevel.id} level={selectedLevel} timeline={timeline} live={live} />}
            <div className="changelog-section">
              <div className="section-header">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"></circle>
                  <polyline points="12 6 12 12 16 14"></polyline>
                </svg>
                <h3 className="section-title"><T text={"Changelog"}/></h3>
              </div>
              <div className="changelog-timeline-container">
                {activity.length > 0 ? (
                  <>
                    {Object.entries(
                      activity.reduce((acc, item) => {
                        const date = new Date(item.date).toLocaleDateString(lang, { timeZone: 'Asia/Damascus', year: 'numeric', month: 'long', day: 'numeric' });
                        if (!acc[date]) acc[date] = [];
                        acc[date].push(item);
                        return acc;
                      }, {} as Record<string, ActivityItem[]>)
                    ).map(([date, items]) => (
                      <div key={date} className="changelog-day-group">
                        <div className="changelog-date-badge">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                            <line x1="16" y1="2" x2="16" y2="6"></line>
                            <line x1="8" y1="2" x2="8" y2="6"></line>
                            <line x1="3" y1="10" x2="21" y2="10"></line>
                          </svg>
                          <span>{date}</span>
                        </div>
                        <div className="changelog-items">
                          {items.map((item, i) => (
                            <div key={item.id || i} className={`changelog-item type-${item.type}`}>
                              <div className="cl-dot" />
                              <div className="cl-body">
                                <div className="cl-header-line">
                                  <span className={`cl-badge badge-${item.type}`}><T text={item.badge}/></span>
                                  <time className="cl-time" dateTime={item.date}>
                                    {new Date(item.date).toLocaleTimeString(lang, { timeZone: 'Asia/Damascus', hour: 'numeric', minute: '2-digit' })}
                                  </time>
                                </div>
                                <p className="cl-message">
                                  {(item.segments && item.segments.length > 0 ? item.segments : [{ text: item.message || item.levelName }]).map((segment, segmentIndex) => (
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
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </>
                ) : (
                  <div className="changelog-empty"><T text={"No list ranking changes recorded yet."}/></div>
                )}
              </div>
            </div>
          </div>
        </motion.div>

        {isMobile && (
          <div
            className="mobile-tab-switcher"
            onTouchStart={handleSwitcherTouchStart}
            onTouchMove={handleSwitcherTouchMove}
            onTouchEnd={handleSwitcherTouchEnd}
            onTouchCancel={() => { switcherTouchStartX.current = null; dragPosition.current = null; setDragLeft(null); }}
            style={{ position: 'sticky', bottom: 'var(--dock-gap)', width: '92%', maxWidth: 380, height: 'auto', maxHeight: 54, background: 'rgba(0, 24, 21, 0.96)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', border: '1.5px solid rgba(185, 167, 121, 0.4)', borderRadius: 9999, padding: '6px 10px', boxShadow: '0 12px 36px rgba(0, 0, 0, 0.85)', zIndex: 9999, boxSizing: 'border-box', touchAction: 'none' }}
          >
            <div className="mobile-tab-switcher__track" ref={switcherRef} style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-around', width: '100%' }}>
              <motion.span
                animate={{
                  left: `${(rtl?200/3:0)+(rtl?-1:1)*(dragLeft ?? (mobileTabs.indexOf(mobileTab) * 100) / 3)}%`,
                  width: 'calc(100% / 3)',
                }}
                transition={dragLeft === null ? { type: 'spring', stiffness: 450, damping: 35 } : { duration: 0 }}
                style={{ position: 'absolute', top: 0, bottom: 0, background: '#b9a779', borderRadius: 9999 }}
              />
            <motion.button
              onClick={() => setMobileTab('list')}
              whileTap={{ scale: 0.94 }}
              style={{
                position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                background: 'transparent',
                color: mobileTab === 'list' ? '#002623' : '#edebe0',
                border: 'none', borderRadius: 9999, padding: '6px 0', cursor: 'pointer',
                fontFamily: 'Lexend Deca, sans-serif', fontSize: '0.72rem', fontWeight: 800
              }}
            >
              <span style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={mobileTab === 'list' ? '#002623' : '#edebe0'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
                <span><T text={"List"}/></span>
              </span>
            </motion.button>
            <motion.button
              onClick={() => setMobileTab('level')}
              whileTap={{ scale: 0.94 }}
              style={{
                position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                background: 'transparent',
                color: mobileTab === 'level' ? '#002623' : '#edebe0',
                border: 'none', borderRadius: 9999, padding: '6px 0', cursor: 'pointer',
                fontFamily: 'Lexend Deca, sans-serif', fontSize: '0.72rem', fontWeight: 800
              }}
            >
              <span style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={mobileTab === 'level' ? '#002623' : '#edebe0'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
                <span><T text={"Level"}/></span>
              </span>
            </motion.button>
            <motion.button
              onClick={() => setMobileTab('meta')}
              whileTap={{ scale: 0.94 }}
              style={{
                position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                background: 'transparent',
                color: mobileTab === 'meta' ? '#002623' : '#edebe0',
                border: 'none', borderRadius: 9999, padding: '6px 0', cursor: 'pointer',
                fontFamily: 'Lexend Deca, sans-serif', fontSize: '0.72rem', fontWeight: 800
              }}
            >
              <span style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={mobileTab === 'meta' ? '#002623' : '#edebe0'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                <span><T text={"History"}/></span>
              </span>
            </motion.button>
            </div>
          </div>
        )}
      </PageTransition>
    </>
  );
}

function CreatorLine({ text }: { text: string }) {
  const label = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [clipped, setClipped] = useState(false);
  useEffect(() => {
    const node = label.current;
    if (!node || open) return;
    const observer = new ResizeObserver(() => setClipped(node.scrollWidth > node.clientWidth));
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, text]);
  return <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
    <span ref={label} style={{ minWidth: 0, flex: 1, fontSize: '0.95rem', fontWeight: 700,
      color: '#edebe0', lineHeight: 1.4, overflowWrap: 'anywhere', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: open ? 'normal' : 'nowrap' }}><bdi>{text}</bdi></span>
    {(open || clipped) && <button type="button" aria-label={open ? 'Collapse creators' : 'Show all creators'} aria-expanded={open}
      data-expand-creators="" onClick={() => setOpen(!open)}>
        <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M3 8h10" />{!open && <path d="M8 3v10" />}
        </svg>
      </button>}
  </div>;
}

const historyDay = (date:string,lang:string) => new Date(date).toLocaleDateString(lang==='en'?'en-GB':lang, {
  day: 'numeric', month: 'short', timeZone: 'UTC',
});
const commitLink = (sha: string, v3 = false) => `https://github.com/malekballer/syrian-demon-list${v3 ? '-v3' : ''}/commit/${sha}`;

function PositionHistory({ level, timeline, live }: { level: LevelWithRecords; timeline: Timeline; live: number[] }) {
  const uiLocale=useUiLocale();
  const { user } = useAuth();
  const router = useRouter();
  const language=useLanguage();
  const canEdit = user?.permissions.includes('*') || (user?.staffRoles?.includes('admin') && user.permissions.includes('manage_changelog'));
  const [editing,setEditing] = useState<PositionRow | null>(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const id = level.gd_level_id ?? level.id;
  async function save(action:'add'|'edit'|'delete'|'restore',data?:FormData,date=editing?.date) {
    if (date===undefined || busy) return;
    if (action==='delete' && !window.confirm('Delete this historical event for '+level.name+'?')) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/admin/positions',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id,date,action,
          target:data ? (date && Date.parse(date)===Date.parse(data.get('when')+'Z') ? date : new Date(data.get('when')+'Z').toISOString()) : undefined,
          rank:Number(data?.get('rank')),cause:data?.get('cause')})});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setEditing(null);
      setMessage(result.auditLogged ? 'History saved.' : 'Saved, but audit logging failed.');
      router.refresh();
    } catch(error) { setMessage(error instanceof Error ? error.message : 'Save failed.'); }
    finally { setBusy(false); }
  }
  const [group, setGroup] = useState(false);
  const [direct, setDirect] = useState(false);
  const changes = useMemo(() => positionRows(timeline, level.gd_level_id ?? level.id, live), [timeline,level,live]);
  const rows: (PositionRow & { count: number })[] = [];
  for (const row of changes) {
    if (direct && !row.own) continue;
    const last = rows.at(-1);
    if (group && last && !last.own && !row.own && last.date.slice(0,10) === row.date.slice(0,10) && Math.sign(last.delta) === Math.sign(row.delta)) {
      last.count++;
      last.delta += row.delta;
      last.cause = `${last.count} ranking changes`;
      last.commit = undefined;
      last.estimated ||= row.estimated;
    } else rows.push({ ...row, count: 1 });
  }
  return <details data-position-history="">
    <summary><T text={"Position history"}/></summary>
    <strong><LevelName name={level.name}/></strong>
    <div data-history-options="">
      <button type="button" aria-pressed={group} onClick={() => setGroup(!group)}><T text={"Group similar"}/></button>
      <button type="button" aria-pressed={direct} onClick={() => setDirect(!direct)}><T text={"This level only"}/></button>
    </div>
    {canEdit && !editing && <button type="button" data-edit-row="" disabled={busy}
      onClick={()=>{setEditing({rank:1,date:'',cause:'',delta:0,own:true,estimated:false});setMessage('')}}><T text="+ Add entry"/></button>}
    {canEdit && !editing && timeline.deleted?.filter(e=>e.id===id).map(e=>
      <button key={e.date} type="button" data-edit-row="" disabled={busy} onClick={()=>void save('restore',undefined,e.date)}><T text="Restore deleted ·"/> {e.date.slice(0,19).replace('T',' ')} UTC</button>)}
    {canEdit && editing && <form key={editing.date} data-edit-position="" onSubmit={event => {
      event.preventDefault(); void save(editing.date ? 'edit':'add',new FormData(event.currentTarget));
    }}>
      <strong><T text={editing.date ? 'Edit entry':'Add entry'}/></strong>
      <label><T text={"Date and time (UTC)"}/><input type="datetime-local" name="when" step="0.001" required
        defaultValue={new Date(editing.date || Date.now()).toISOString().slice(0,-1)} /></label>
      <label><T text={"Rank (0 for removal)"}/><input required type="number" name="rank" min={0} defaultValue={editing.rank} /></label>
      <label><T text={"Event"}/><input required maxLength={160} name="cause" defaultValue={editing.cause}/></label>
      <small><T text={"Updates history and Time Machine. Live ranks stay unchanged."}/></small>
      <div><button disabled={busy}><T text={"Save"}/></button>
        <button type="button" disabled={busy} onClick={()=>setEditing(null)}><T text={"Cancel"}/></button>
         {editing.date && <button type="button" disabled={busy} onClick={()=>void save('delete')}><T text={"Delete"}/></button>}
        {editing.edited && !editing.source?.startsWith('manual:') && <button type="button" disabled={busy} onClick={()=>void save('restore')}><T text={"Restore"}/></button>}
      </div>
    </form>}
    {message && <small role="status">{message && <T text={message}/>}</small>}
    <div data-history-scroll="">
      <table aria-label={level.name + ' position history'}>
        <thead><tr><th><T text={"Rank"}/></th><th aria-label={uiText("Change",uiLocale)}>±</th><th><T text={"Event"}/></th><th><T text={"Date"}/></th></tr></thead>
        <tbody>{rows.map((row,i) => <tr key={i}>
          <td>{row.rank ? '#' + row.rank : '—'}</td>
          <td data-direction={Math.sign(row.delta)}>{row.delta ? (row.delta > 0 ? '↑ ' : '↓ ') + Math.abs(row.delta) : '—'}</td>
          <td><HistoryCause cause={row.cause}/>
            {canEdit && row.date && row.count === 1 && <button type="button" data-edit-row=""
              disabled={busy} onClick={()=>{setEditing(row);setMessage('')}}><T text={"Edit"}/></button>}
          </td>
          <td>{row.date ? <time dateTime={row.date} title={row.date}>
            {row.commit ? <a href={commitLink(row.commit, row.v3)} target="_blank" rel="noopener noreferrer">{historyDay(row.date,language)}</a> : historyDay(row.date,language)}
            <small>{row.date.slice(0,4)}</small></time> : 'Now'}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {!rows.length && <p><T text={"No matching position changes."}/></p>}
  </details>;
}

function LevelVerifier({level}: {level:LevelWithRecords}) {
  const saved = level.verifier?.trim();
  const known = saved && saved.toLowerCase() !== 'unknown';
  const [remote,setRemote] = useState<string | null>();
  useEffect(() => {
    if (known || !level.gd_level_id) return;
    const controller = new AbortController();
    fetch('/api/public/verifier?id=' + level.gd_level_id, {signal:controller.signal})
      .then(res => res.ok ? res.json() : null)
      .then(data => setRemote(data?.verifier || null))
      .catch(() => { if (!controller.signal.aborted) setRemote(null); });
    return () => controller.abort();
  }, [known,level.gd_level_id]);
  if (known) return saved;
  return remote || (level.gd_level_id && remote === undefined ? 'Checking AREDL…' : 'Unknown');
}

function HistoryCause({cause}:{cause:string}){
  const move=cause.match(/^(.+) (placed above|moved above|moved below|removed above)$/);
  if(move)return <><LevelName name={move[1]}/> <T text={move[2]}/></>;
  const count=cause.match(/^([0-9]+) (ranking changes|levels (?:entered|left) the ranks above)$/);
  if(count)return <>{count[1]} <T text={count[2]}/></>;
  return <T text={cause}/>;
}
