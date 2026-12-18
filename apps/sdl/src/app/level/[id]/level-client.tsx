"use client";

import { useState, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import type { LevelWithRecords, Editor, ActivityItem } from '@/lib/sdl-data';
import { getVideoIconPath, getVideoPlatformTitle, getVideoIconComponent } from '@/lib/video-icon';

const CATEGORIZED_TAGS = {
  Versions: ['2.2', '2.1', '2.0', '1.9PS', '1.9', '1.8', '1.7', '1.6PS', '1.6', '1.5'],
  Length: ['Medium', 'Long', 'XL', 'XXL', 'XXL+'],
  Gamemodes: ['Cube', 'Ship', 'Ball', 'UFO', 'Wave', 'Robot', 'Spider', 'Old Swing', 'New Swing', 'Duals', '2P'],
  'Gameplay & Style': [
    'NONG', 'Circles', 'Clicksync', 'Fast-Paced', 'Timings', 'Chokepoints',
    'Learny', 'Memory', 'High CPS', 'Gimmicky', 'Flow', 'Slow-Paced',
    'Bossfight', 'Mirror', 'Nerve Control', 'Overall',
  ],
};

const FALLBACK_PFP = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%23b9a779"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="%23002623" font-size="40" font-family="sans-serif">?</text></svg>`;

interface LevelClientProps {
  initialLevels: LevelWithRecords[];
  initialSelectedIndex: number;
  initialEditors: Editor[];
  initialActivity: ActivityItem[];
}

export default function LevelClient({ initialLevels, initialSelectedIndex, initialEditors, initialActivity }: LevelClientProps) {
  const [levels] = useState<LevelWithRecords[]>(initialLevels);
  const [selectedIndex, setSelectedIndex] = useState(initialSelectedIndex);
  const [query, setQuery] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'list' | 'aredl'>('list');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileTab, setMobileTab] = useState<'list' | 'level' | 'meta'>('level');
  const [editors] = useState<Editor[]>(initialEditors);
  const [activity] = useState<ActivityItem[]>(initialActivity);

  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 1200);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    if (searchParams) {
      const q = searchParams.get('q');
      const tags = searchParams.get('tags');
      const sort = searchParams.get('sort');
      const order = searchParams.get('order');
      const levelParam = searchParams.get('level');

      if (q) setTimeout(() => setQuery(q), 0);
      if (tags) setTimeout(() => setSelectedTags(tags.split(',').filter(Boolean)), 0);
      if (sort) setTimeout(() => setSortBy(sort as 'list' | 'aredl'), 0);
      if (order) setTimeout(() => setSortOrder(order as 'asc' | 'desc'), 0);

      if (levelParam && levels.length > 0) {
        const foundIndex = levels.findIndex((lvl) =>
          (lvl.gd_level_id?.toString() === levelParam) ||
          lvl.id?.toString() === levelParam ||
          lvl.name?.toLowerCase() === levelParam.toLowerCase()
        );
        if (foundIndex !== -1) {
          setTimeout(() => setSelectedIndex(foundIndex), 0);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, levels]);

  const updateQueryParams = () => {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (selectedTags.length > 0) params.set('tags', selectedTags.join(','));
    if (sortBy !== 'list') params.set('sort', sortBy);
    if (sortOrder !== 'asc') params.set('order', sortOrder);
    if (levels[selectedIndex]) params.set('level', (levels[selectedIndex].gd_level_id ?? levels[selectedIndex].id).toString());
    router.replace(`/?${params.toString()}`, { scroll: false });
  };

  useEffect(() => { updateQueryParams(); }, [query]);
  useEffect(() => { updateQueryParams(); }, [selectedTags]);
  useEffect(() => { updateQueryParams(); }, [sortBy]);
  useEffect(() => { updateQueryParams(); }, [sortOrder]);
  useEffect(() => { updateQueryParams(); }, [selectedIndex, levels]);

  useEffect(() => {
    if (levels[selectedIndex]?.name) {
      document.title = `#${selectedIndex + 1} - ${levels[selectedIndex].name}`;
    } else {
      document.title = 'Syrian Demon List';
    }
  }, [selectedIndex, levels]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) => prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]);
  };

  const selectSingleTag = (tag: string) => {
    setSelectedTags([tag]);
  };

  const selectLevel = (index: number) => {
    setSelectedIndex(index);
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

  const showcaseVideoUrl = selectedLevel?.records?.[0]?.link || selectedLevel?.video_url || '';
  const videoUrl = showcaseVideoUrl
    ? `https://www.youtube.com/embed/${showcaseVideoUrl.match(/.*(?:youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=)([^#\&\?]*).*/)?.[1] ?? ''}`
    : '';

  return (
    <>
      <main className="page-list dark" style={{ paddingBottom: isMobile ? '5.5rem' : '1rem' }}>
        <div className="list-container" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column', height: '100%', maxHeight: '100%' }}>
          <div className="list-search-wrap" style={{ flexShrink: 0, width: '100%', background: '#002623', padding: '0 0 0.5rem 0', margin: 0 }}>
            <div className="search-container" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                <input
                  type="text"
                  className="search-bar type-label-lg"
                  placeholder="Search levels or creators..."
                  style={{ width: '100%', paddingRight: '2rem' }}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query.length > 0 && (
                  <button
                    onClick={() => setQuery('')}
                    style={{ position: 'absolute', right: '0.6rem', background: 'none', border: 'none', color: 'inherit', opacity: 0.6, cursor: 'pointer', fontSize: '1rem', fontWeight: 'bold', padding: '0.2rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    title="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>

              <button
                onClick={() => setShowFilterMenu((prev) => !prev)}
                className="type-label-lg"
                style={{
                  display: 'flex',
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
                title="Toggle Filters"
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
                {selectedTags.length && (
                  <span style={{ background: '#b9a779', color: '#002623', padding: '0.1rem 0.35rem', borderRadius: '10px', fontSize: '0.7rem', fontWeight: 'bold', marginLeft: '0.3rem' }}>
                    {selectedTags.length}
                  </span>
                )}
              </button>
            </div>

            {showFilterMenu && (
              <div style={{ margin: '0.5rem 0', padding: '0.75rem', background: 'rgba(0,0,0,0.04)', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.1)', maxHeight: '320px', overflowY: 'auto' }}>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', paddingBottom: '0.6rem', borderBottom: '1px solid rgba(0,0,0,0.1)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span className="type-label-sm" style={{ opacity: 0.7, color: 'inherit' }}>Sort By:</span>
                    <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'list' | 'aredl')} className="type-label-sm" style={{ background: 'var(--color-background, #ffffff)', color: 'var(--color-on-background, inherit)', border: '1px solid var(--color-border, rgba(0,0,0,0.15))', padding: '0.25rem 0.4rem', borderRadius: '4px', cursor: 'pointer' }}>
                      <option value="list">List Rank</option>
                      <option value="aredl">AREDL Rank</option>
                    </select>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span className="type-label-sm" style={{ opacity: 0.7, color: 'inherit' }}>Order:</span>
                    <button onClick={() => setSortOrder((prev) => prev === 'asc' ? 'desc' : 'asc')} className="type-label-sm" style={{ background: 'rgba(0,0,0,0.05)', color: 'inherit', border: '1px solid rgba(0,0,0,0.15)', padding: '0.25rem 0.5rem', borderRadius: '4px', cursor: 'pointer' }}>
                      {sortOrder === 'asc' ? '▲ Ascending' : '▼ Descending'}
                    </button>
                  </div>
                </div>

                {Object.entries(CATEGORIZED_TAGS).map(([category, tags]) => (
                  <div key={category} style={{ marginBottom: '0.6rem' }}>
                    <div className="type-label-sm" style={{ opacity: 0.7, fontWeight: 'bold', marginBottom: '0.25rem', textTransform: 'uppercase', color: 'inherit' }}>
                      {category}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                      {tags.map((tag) => (
                        <button
                          key={tag}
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
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

                {selectedTags.length > 0 && (
                  <div style={{ marginTop: '0.5rem', textAlign: 'right' }}>
                    <button onClick={() => setSelectedTags([])} className="type-label-sm" style={{ background: 'none', border: 'none', color: '#ce1126', cursor: 'pointer', textDecoration: 'underline', fontWeight: 'bold' }}>
                      Reset Tags
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="list-scroll-wrap" style={{ flex: '1 1 auto', overflowY: 'auto', overflowX: 'hidden', minHeight: 0, paddingRight: '4px', width: '100%' }}>
            <table className="list">
              <tbody>
                {filteredLevels.map(({ level, originalIndex, displayRank }) => (
                  <tr key={originalIndex}>
                    <td className="rank">
                      <p className="type-label-lg">{displayRank !== null ? `#${displayRank}` : 'Legacy'}</p>
                    </td>
                    <td className={`level ${originalIndex === selectedIndex ? 'active' : ''}`} style={{ backgroundImage: `url('https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/${level.gd_level_id ?? level.id}.webp')` }}>
                      <button
                        onClick={() => selectLevel(originalIndex)}
                        style={{
                          width: '100%', height: '56px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          padding: '0 1.25rem', borderRadius: '10px', border: originalIndex === selectedIndex ? '1.5px solid #b9a779' : '1px solid rgba(185, 167, 121, 0.25)',
                          background: originalIndex === selectedIndex
                            ? 'linear-gradient(90deg, rgba(185, 167, 121, 0.85) 0%, rgba(185, 167, 121, 0.5) 60%, rgba(0, 38, 35, 0.3) 100%)'
                            : 'linear-gradient(90deg, rgba(0, 24, 22, 0.75) 0%, rgba(0, 38, 35, 0.45) 55%, rgba(0, 38, 35, 0.15) 100%)',
                          cursor: 'pointer', position: 'relative', overflow: 'hidden', textAlign: 'left', boxSizing: 'border-box',
                          boxShadow: originalIndex === selectedIndex ? '0 0 16px rgba(185, 167, 121, 0.3)' : 'none',
                        }}
                      >
                        <span className="type-label-lg level-name" style={{
                          position: 'relative', zIndex: 2,
                          fontFamily: "'Lexend Deca', sans-serif", fontSize: '1.05rem', fontWeight: originalIndex === selectedIndex ? 800 : 700,
                          color: originalIndex === selectedIndex ? '#002623' : '#edebe0',
                          textShadow: originalIndex === selectedIndex ? 'none' : '0 2px 8px rgba(0, 0, 0, 0.9)',
                        }}>
                          {level.name}
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="level-container" style={{ width: '100%' }}>
          <AnimatePresence mode="wait">
            <motion.div
              key={selectedIndex}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
              style={{ width: '100%', minWidth: 0 }}
            >
              <div className="level">
                <div className="hero-level-card">
                  <div className="hero-bg" style={{ backgroundImage: `url('https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/${selectedLevel.gd_level_id ?? selectedLevel.id}.webp')` }}></div>
                  <div className="hero-overlay"></div>
                  <div className="hero-content">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                      <h1 className="hero-title type-label-lg" style={{ margin: 0, fontSize: '2.2rem', fontWeight: 800, textShadow: '0 4px 12px rgba(0, 0, 0, 0.8)', color: '#ffffff', lineHeight: 1.1, fontFamily: "'Lexend Deca', sans-serif !important" }}>
                        {selectedLevel.name}
                      </h1>
                      <span className="hero-rank-badge type-label-lg" style={{ fontSize: '1.6rem', fontWeight: 900, color: '#b9a779', background: 'rgba(0,38,35,0.95)', padding: '0.4rem 1.4rem', height: '52px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: '12px', border: '1px solid rgba(185,167,121,0.4)', flexShrink: 0, boxShadow: '0 6px 18px rgba(0,0,0,0.6)', boxSizing: 'border-box' }}>
                        #{selectedIndex + 1}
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
                            {tag}
                          </button>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' }}>
                      <div style={{ display: 'flex', alignItems: 'flexStart', gap: '12px', background: 'rgba(5, 25, 23, 0.75)', backdropFilter: 'blur(12px)', border: '1px solid rgba(185, 167, 121, 0.2)', padding: '9px 14px', borderRadius: '10px' }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: '3px', flexShrink: 0 }}>
                          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                        </svg>
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                          <span className="type-label-sm" style={{ fontSize: '0.65rem', color: 'rgba(237, 235, 224, 0.6)', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 700, marginBottom: '3px' }}>Creators</span>
                          <span className="type-label-lg" style={{ fontSize: '0.95rem', fontWeight: 700, color: '#edebe0', lineHeight: 1.4, wordBreak: 'break-word' }}>
                            {formatCreators(selectedLevel.creators, selectedLevel.creator)}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(5, 25, 23, 0.75)', backdropFilter: 'blur(12px)', border: '1px solid rgba(185, 167, 121, 0.2)', padding: '8px 14px', borderRadius: '10px' }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                        </svg>
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                          <span className="type-label-sm" style={{ fontSize: '0.65rem', color: 'rgba(237, 235, 224, 0.6)', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 700, marginBottom: '2px' }}>Verifier</span>
                          <span className="type-label-lg" style={{ fontSize: '0.95rem', fontWeight: 700, color: '#edebe0', wordBreak: 'break-word' }}>
                            {selectedLevel.verifier || 'Unknown'}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(5, 25, 23, 0.75)', backdropFilter: 'blur(12px)', border: '1px solid rgba(185, 167, 121, 0.2)', padding: '8px 14px', borderRadius: '10px' }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                          <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line>
                        </svg>
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                          <span className="type-label-sm" style={{ fontSize: '0.65rem', color: 'rgba(237, 235, 224, 0.6)', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 700, marginBottom: '2px' }}>Publisher</span>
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
                          <span className="type-label-sm" style={{ fontSize: '0.62rem', fontWeight: 700, color: 'rgba(237, 235, 224, 0.6)', marginBottom: '2px' }}>POINTS</span>
                          <span className="type-label-lg" style={{ fontSize: '0.95rem', fontWeight: 800, color: '#ffffff' }}>
                            {selectedLevel.points_100}
                          </span>
                        </div>
                      </div>

                      <div className="stat-pill copy-id-pill" onClick={() => copyId(selectedLevel.gd_level_id ?? selectedLevel.id)} style={{ cursor: 'pointer' }} title="Click to copy ID">
                        <div style={{ width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(239, 68, 68, 0.25)', color: '#ef4444', flexShrink: 0 }}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 1, minWidth: 0 }}>
                          <span className="type-label-sm" style={{ fontSize: '0.62rem', fontWeight: 700, color: 'rgba(237, 235, 224, 0.6)', marginBottom: '2px', display: 'block', lineHeight: 1.2 }}>LEVEL ID</span>
                          <span className="type-label-lg" style={{ fontSize: '0.95rem', fontWeight: 800, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'visible', display: 'block', lineHeight: 1.4 }}>
                            {copied ? 'Copied!' : (selectedLevel.gd_level_id ?? selectedLevel.id)}
                          </span>
                        </div>
                      </div>

                      <Link
                        href={`https://aredl.net/list/${selectedLevel.gd_level_id ?? selectedLevel.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="stat-pill aredl-pill-link"
                        title="View this level on AREDL"
                        style={{ textDecoration: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                      >
                        <img src="https://avatars.githubusercontent.com/u/136633743?s=200&v=4" alt="AREDL Icon" style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span className="type-label-sm" style={{ fontSize: '0.62rem', fontWeight: 700, color: 'rgba(237, 235, 224, 0.6)', marginBottom: '2px' }}>AREDL RANK</span>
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
                      </Link>
                    </div>

                    <div style={{ width: '100%', borderRadius: '12px', overflow: 'hidden', border: '1px solid rgba(185, 167, 121, 0.25)', position: 'relative', aspectRatio: '16 / 9', background: '#000' }}>
                      <iframe
                        className="video"
                        id="videoframe"
                        src={videoUrl}
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'block' }}
                      ></iframe>
                    </div>
                  </div>
                </div>

                <div className="section-header" style={{ marginTop: '1.5rem', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="8" r="7"></circle>
                    <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline>
                  </svg>
                  <h3 className="section-title" style={{ margin: 0, fontFamily: "'Lexend Deca', sans-serif", fontSize: '1.25rem', fontWeight: 800, color: '#edebe0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Records</h3>
                </div>
                <p style={{ margin: '0 0 1rem 0', fontSize: '0.9rem', opacity: 0.8, lineHeight: 1.4 }}>
                  <strong>{selectedLevel.percent_to_qualify}%</strong> or better to qualify
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '1rem' }}>
                  {selectedLevel.records.length === 0 ? (
                    <div style={{ padding: '1.2rem', textAlign: 'center', opacity: 0.5, fontSize: '0.9rem' }} className="type-label-lg">
                      No records submitted yet.
                    </div>
                  ) : (
                    selectedLevel.records.map((record) => (
                      <div
                        key={record.link}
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
                        <div style={{ minWidth: '58px', padding: '0.35rem 0.5rem', background: 'rgba(185, 167, 121, 0.2)', border: '1px solid rgba(185, 167, 121, 0.35)', borderRadius: '8px', textAlign: 'center', flexShrink: 0 }}>
                          <span className="type-label-lg" style={{ fontWeight: 800, fontSize: '0.95rem', color: '#b9a779' }}>
                            {record.percent}%
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, minWidth: 0 }}>
                          <img
                            src={record.pfp || FALLBACK_PFP}
                            alt="pfp"
                            onError={(e) => { e.currentTarget.src = FALLBACK_PFP; }}
                            style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', border: '2px solid rgba(255,255,255,0.15)', flexShrink: 0 }}
                          />
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0, flex: 1 }}>
                            <a href={`/leaderboard/${encodeURIComponent(record.user)}`} className="type-label-lg link" style={{ fontWeight: 800, fontSize: '0.95rem', textDecoration: 'none', color: 'inherit', lineHeight: '1.4', paddingBottom: '2px' }}>
                              {record.user}
                            </a>
                            {record.mobile && (
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.75, flexShrink: 0 }}>
                                <title>Mobile Player</title>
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
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="meta-container">
          <div className="meta">
            <div className="editors-section" style={{ marginBottom: '1.75rem' }}>
              <div className="section-header">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                  <circle cx="9" cy="7" r="4"></circle>
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                  <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                </svg>
                <h3 className="section-title">List Editors</h3>
              </div>
              {editors.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'center' }}>
                  {editors.map((editor, i) => (
                    <Link
                      key={editor.name + i}
                      href={`/leaderboard/${encodeURIComponent(editor.name)}`}
                      className="editor-card"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.6rem 1rem',
                        background: 'rgba(0, 38, 35, 0.6)',
                        border: '1px solid rgba(185, 167, 121, 0.3)',
                        borderRadius: '12px',
                        textDecoration: 'none',
                        color: '#edebe0',
                        transition: 'all 0.2s',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = '#b9a779';
                        e.currentTarget.style.background = 'rgba(185, 167, 121, 0.15)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = 'rgba(185, 167, 121, 0.3)';
                        e.currentTarget.style.background = 'rgba(0, 38, 35, 0.6)';
                      }}
                    >
                      <img
                        src={editor.pfp || FALLBACK_PFP}
                        alt={editor.name}
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: '50%',
                          objectFit: 'cover',
                          border: '1.5px solid #b9a779',
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                        <span style={{ fontWeight: 800, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {editor.name}
                        </span>
                        <span style={{ fontSize: '0.7rem', opacity: 0.7, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {editor.tag || editor.roles?.join(', ') || editor.role || 'Editor'}
                        </span>
</div>
                      </Link>
                  ))}
                </div>
              ) : (
                <p style={{ opacity: 0.5, textAlign: 'center', padding: '1rem' }}>No editors found</p>
              )}
            </div>

            <div className="changelog-section">
              <div className="section-header">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b9a779" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"></circle>
                  <polyline points="12 6 12 12 16 14"></polyline>
                </svg>
                <h3 className="section-title">Changelog</h3>
              </div>
              <div className="changelog-timeline-container" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', maxHeight: '520px', overflowY: 'auto', overflowX: 'hidden', paddingRight: '6px' }}>
                {activity.length > 0 ? (
                  activity.map((item, i) => (
                    <div
                      key={item.id || i}
                      className="changelog-item"
                      style={{
                        display: 'flex',
                        gap: '1rem',
                        padding: '1rem',
                        background: 'rgba(0, 38, 35, 0.6)',
                        border: '1px solid rgba(185, 167, 121, 0.2)',
                        borderRadius: '12px',
                        borderLeft: `4px solid ${item.type === 'placed' ? '#22c55e' : item.type === 'raised' ? '#3b82f6' : item.type === 'lowered' ? '#f59e0b' : '#ef4444'}`,
                      }}
                    >
                      <div style={{ flexShrink: 0, width: 8, borderRadius: 2, background: item.type === 'placed' ? '#22c55e' : item.type === 'raised' ? '#3b82f6' : item.type === 'lowered' ? '#f59e0b' : '#ef4444', marginTop: 4 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                          <span
                            className="type-label-sm"
                            style={{
                              fontWeight: 800,
                              fontSize: '0.7rem',
                              padding: '0.15rem 0.5rem',
                              borderRadius: 9999,
                              background:
                                item.type === 'placed'
                                  ? 'rgba(34, 197, 94, 0.2)'
                                  : item.type === 'raised'
                                  ? 'rgba(59, 130, 246, 0.2)'
                                  : item.type === 'lowered'
                                  ? 'rgba(245, 158, 11, 0.2)'
                                  : 'rgba(239, 68, 68, 0.2)',
                              color:
                                item.type === 'placed'
                                  ? '#22c55e'
                                  : item.type === 'raised'
                                  ? '#3b82f6'
                                  : item.type === 'lowered'
                                  ? '#f59e0b'
                                  : '#ef4444',
                              textTransform: 'uppercase',
                            }}
                          >
                            {item.type}
                          </span>
                          <time className="type-label-sm" style={{ opacity: 0.6, fontSize: '0.7rem' }} dateTime={item.date}>
                            {new Date(item.date).toLocaleDateString('en-US', { timeZone: 'Asia/Damascus', year: 'numeric', month: 'short', day: 'numeric' })}
                          </time>
                        </div>
                        <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.5, color: '#edebe0' }}>
                          {item.type === 'placed'
                            ? `<strong>${item.levelName}</strong> placed at #${item.position}`
                            : item.type === 'raised'
                            ? `<strong>${item.levelName}</strong> raised from #${item.oldPosition} to #${item.position}`
                            : item.type === 'lowered'
                            ? `<strong>${item.levelName}</strong> lowered from #${item.oldPosition} to #${item.position}`
                            : `<strong>${item.levelName}</strong> removed from the list`}
                        </p>
                        {item.easier && (
                          <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.8rem', opacity: 0.7, color: '#edebe0' }}>
                            Easier: <strong>{item.easier}</strong>{item.harder ? ` • Harder: <strong>${item.harder}</strong>` : ''}
                          </p>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="changelog-empty" style={{ padding: '1.5rem', textAlign: 'center', opacity: 0.5, fontSize: '0.9rem' }}>
                    No changelog entries
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {isMobile && (
          <div style={{ position: 'fixed', bottom: 14, left: '50%', transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', justifyContent: 'space-around', width: '92%', maxWidth: 380, height: 'auto', maxHeight: 54, background: 'rgba(0, 24, 21, 0.96)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', border: '1.5px solid rgba(185, 167, 121, 0.4)', borderRadius: 9999, padding: '6px 10px', boxShadow: '0 12px 36px rgba(0, 0, 0, 0.85)', zIndex: 9999, boxSizing: 'border-box' }}>
            <button
              onClick={() => setMobileTab('list')}
              style={{
                flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                background: mobileTab === 'list' ? '#b9a779' : 'transparent',
                color: mobileTab === 'list' ? '#002623' : '#edebe0',
                border: 'none', borderRadius: 9999, padding: '6px 0', cursor: 'pointer',
                fontFamily: 'Lexend Deca, sans-serif', fontSize: '0.72rem', fontWeight: 800, transition: 'all 0.2s'
              }}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={mobileTab === 'list' ? '#002623' : '#edebe0'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
              <span>List</span>
            </button>
            <button
              onClick={() => setMobileTab('level')}
              style={{
                flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                background: mobileTab === 'level' ? '#b9a779' : 'transparent',
                color: mobileTab === 'level' ? '#002623' : '#edebe0',
                border: 'none', borderRadius: 9999, padding: '6px 0', cursor: 'pointer',
                fontFamily: 'Lexend Deca, sans-serif', fontSize: '0.72rem', fontWeight: 800, transition: 'all 0.2s'
              }}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={mobileTab === 'level' ? '#002623' : '#edebe0'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
              <span>Level</span>
            </button>
            <button
              onClick={() => setMobileTab('meta')}
              style={{
                flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                background: mobileTab === 'meta' ? '#b9a779' : 'transparent',
                color: mobileTab === 'meta' ? '#002623' : '#edebe0',
                border: 'none', borderRadius: 9999, padding: '6px 0', cursor: 'pointer',
                fontFamily: 'Lexend Deca, sans-serif', fontSize: '0.72rem', fontWeight: 800, transition: 'all 0.2s'
              }}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={mobileTab === 'meta' ? '#002623' : '#edebe0'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
              <span>Updates</span>
            </button>
          </div>
        )}
      </main>
    </>
  );
}
