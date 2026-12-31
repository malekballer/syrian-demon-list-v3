"use client";


import {translate as uiText,useLanguage as useUiLocale} from "@/components/Language";
import { T, LevelName } from '@/components/Language';
import { useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import type { LevelWithRecords } from '@/lib/sdl-data';

type RoulettePhase = 'selecting' | 'playing' | 'finished' | 'won' | 'lost';

interface RouletteLevel {
  rank: number;
  id: number;
  name: string;
  video: string;
  thumbnail: string | null;
  gd_level_id: number | null;
}

interface RouletteRun {
  levels: RouletteLevel[];
  progression: number[];
}

interface RouletteClientProps {
  initialLevels: Pick<LevelWithRecords, 'id' | 'gd_level_id' | 'rank' | 'name' | 'thumbnail_url' | 'video_url'>[];
}

const COUNT_OPTIONS = [5, 10, 25, 50, 100];
const STORAGE_KEY = 'roulette';

let cachedRawSave: string | null = null;
let cachedRun: RouletteRun | null = null;

function shuffle<T>(array: T[]): T[] {
  const arr = [...array];
  let currentIndex = arr.length, randomIndex;
  while (currentIndex !== 0) {
    randomIndex = Math.floor(Math.random() * currentIndex);
    currentIndex--;
    [arr[currentIndex], arr[randomIndex]] = [arr[randomIndex], arr[currentIndex]];
  }
  return arr;
}

function isRouletteLevel(value: unknown): value is RouletteLevel {
  if (!value || typeof value !== 'object') return false;
  const lvl = value as Partial<RouletteLevel>;
  return typeof lvl.id === 'number' && typeof lvl.name === 'string' && typeof lvl.rank === 'number';
}

function aredlThumbnailUrl(gdLevelId: number | null | undefined): string | null {
  if (!gdLevelId) return null;
  return `https://raw.githubusercontent.com/All-Rated-Extreme-Demon-List/Thumbnails/main/levels/full/${gdLevelId}.webp`;
}

function parseSavedRun(raw: string | null): RouletteRun | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed?.levels || !parsed?.progression) return null;
    if (!Array.isArray(parsed.levels) || !parsed.levels.every(isRouletteLevel)) return null;
    if (!Array.isArray(parsed.progression)) return null;

    return {
      levels: parsed.levels.map((lvl: RouletteLevel) => ({
        rank: lvl.rank,
        id: lvl.id,
        name: lvl.name,
        video: typeof lvl.video === 'string' ? lvl.video : '',
        thumbnail: typeof lvl.thumbnail === 'string' ? lvl.thumbnail : null,
        gd_level_id: typeof lvl.gd_level_id === 'number' ? lvl.gd_level_id : null,
      })),
      progression: parsed.progression
        .map((p: unknown) => Number(p))
        .filter((p: number) => Number.isFinite(p)),
    };
  } catch {
    return null;
  }
}

function getRunSnapshot(): RouletteRun | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw !== cachedRawSave) {
    cachedRawSave = raw;
    cachedRun = parseSavedRun(raw);
  }
  return cachedRun;
}

function subscribeToRouletteStore(onStoreChange: () => void) {
  window.addEventListener('storage', onStoreChange);
  return () => window.removeEventListener('storage', onStoreChange);
}

function getServerRunSnapshot(): RouletteRun | null {
  return null;
}

function derivePhase(run: RouletteRun | null): RoulettePhase {
  if (!run || run.levels.length === 0) return 'selecting';
  const last = run.progression[run.progression.length - 1] ?? 0;
  if (last >= 100) return 'won';
  if (run.progression.length >= run.levels.length) return 'finished';
  return 'playing';
}

export default function RouletteClient({ initialLevels }: RouletteClientProps) {
  const uiLocale=useUiLocale();
  const storedRun = useSyncExternalStore(subscribeToRouletteStore, getRunSnapshot, getServerRunSnapshot);
  const [sessionRun, setSessionRun] = useState<RouletteRun | null>(null);
  const [phaseOverride, setPhaseOverride] = useState<RoulettePhase | null>(null);
  const [selectedCount, setSelectedCount] = useState<number>(25);
  const [percentage, setPercentage] = useState<string>('');
  const [toasts, setToasts] = useState<string[]>([]);
  const [showRemaining, setShowRemaining] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.title = 'SDL Roulette';
  }, []);

  const run = sessionRun ?? storedRun;
  const phase = phaseOverride ?? derivePhase(run);
  const liveLevelsById = useMemo(() => {
    const map = new Map<number, RouletteClientProps["initialLevels"][number]>();
    for (const lvl of initialLevels) map.set(lvl.id, lvl);
    return map;
  }, [initialLevels]);

  const levels = useMemo<RouletteLevel[]>(() => {
    const savedLevels = run?.levels ?? [];
    return savedLevels.map((lvl) => {
      const live = liveLevelsById.get(lvl.id);
      const gdLevelId = lvl.gd_level_id ?? live?.gd_level_id ?? null;
      return {
        ...lvl,
        gd_level_id: gdLevelId,
        thumbnail: lvl.thumbnail || live?.thumbnail_url || aredlThumbnailUrl(gdLevelId),
      };
    });
  }, [run, liveLevelsById]);

  const progression = run?.progression ?? [];
  const currentLevel = levels[progression.length];
  const currentPercentage = progression[progression.length - 1] || 0;
  const placeholder = `${uiText('At least', uiLocale)} ${currentPercentage + 1}%`;
  const isActive = phase === 'playing';
  const totalDrawn = levels.length;
  const isSelecting = phase === 'selecting' && progression.length === 0;
  const progressRatio = totalDrawn > 0 ? Math.min(progression.length / totalDrawn, 1) : 0;

  const showToast = (msg: string) => {
    setToasts((prev) => [...prev, msg]);
    setTimeout(() => {
      setToasts((prev) => prev.slice(1));
    }, 3000);
  };

  const save = (newLevels: RouletteLevel[], newProgression: number[]) => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        levels: newLevels,
        progression: newProgression,
      })
    );
  };

  const onStart = (count: number) => {
    if (isActive) {
      showToast('Give up before starting a new roulette.');
      return;
    }

    if (!initialLevels || initialLevels.length === 0) {
      showToast('List is currently empty.');
      return;
    }

    const list: RouletteLevel[] = initialLevels.map((lvl) => ({
      rank: lvl.rank,
      id: lvl.id,
      name: lvl.name,
      video: lvl.video_url || '',
      thumbnail: lvl.thumbnail_url || aredlThumbnailUrl(lvl.gd_level_id),
      gd_level_id: lvl.gd_level_id,
    }));

    const requested = Math.max(1, Math.min(count, list.length));
    const shuffled = shuffle(list).slice(0, requested);
    setSessionRun({ levels: shuffled, progression: [] });
    setPhaseOverride('playing');
    setShowRemaining(false);
    setPercentage('');
    save(shuffled, []);
  };

  const onDone = (e: React.FormEvent) => {
    e.preventDefault();
    if (percentage === '') return;

    const val = Number(percentage);
    if (!Number.isFinite(val) || val <= currentPercentage || val > 100) {
      showToast('Invalid percentage.');
      return;
    }

    const nextProgression = [...progression, val];
    const nextRun = { levels, progression: nextProgression };
    setSessionRun(nextRun);
    setPercentage('');
    save(levels, nextProgression);

    if (val >= 100) {
      setPhaseOverride('won');
    } else if (nextProgression.length >= levels.length) {
      setPhaseOverride('finished');
    }
  };

  const onGiveUp = () => {
    setPhaseOverride('lost');
    setShowRemaining(false);
    localStorage.removeItem(STORAGE_KEY);
  };

  const onCopyId = async (id: number) => {
    try {
      await navigator.clipboard.writeText(String(id));
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      showToast('Could not copy the level ID.');
    }
  };

  const onReset = () => {
    setSessionRun(null);
    setPhaseOverride('selecting');
    setShowRemaining(false);
    setPercentage('');
    localStorage.removeItem(STORAGE_KEY);
  };

  const onImport = () => {
    if (isActive && !window.confirm(uiText('This will overwrite the currently running roulette. Continue?',uiLocale))) {
      return;
    }
    fileInputRef.current?.showPicker();
  };

  const onImportUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== 'application/json' && !file.name.endsWith('.json')) {
      showToast('Invalid file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const roulette = JSON.parse(event.target?.result as string);
        if (!roulette?.levels || !roulette?.progression) {
          showToast('Invalid file.');
          return;
        }
        if (!Array.isArray(roulette.levels) || !roulette.levels.every(isRouletteLevel)) {
          showToast('Invalid file.');
          return;
        }
        if (!Array.isArray(roulette.progression)) {
          showToast('Invalid file.');
          return;
        }

        const importedLevels: RouletteLevel[] = roulette.levels.map((lvl: RouletteLevel) => ({
          rank: lvl.rank,
          id: lvl.id,
          name: lvl.name,
          video: typeof lvl.video === 'string' ? lvl.video : '',
          thumbnail: typeof lvl.thumbnail === 'string' ? lvl.thumbnail : null,
          gd_level_id: typeof lvl.gd_level_id === 'number' ? lvl.gd_level_id : null,
        }));
        const importedProgression = roulette.progression
          .map((p: unknown) => Number(p))
          .filter((p: number) => Number.isFinite(p));

        const importedRun = { levels: importedLevels, progression: importedProgression };
        setSessionRun(importedRun);
        save(importedLevels, importedProgression);
        setShowRemaining(false);
        setPercentage('');
        setPhaseOverride(derivePhase(importedRun));
      } catch {
        showToast('Invalid file.');
      }
    };
    reader.readAsText(file);
  };

  const onExport = () => {
    const file = new Blob(
      [JSON.stringify({ levels, progression })],
      { type: 'application/json' }
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = 'sdl_roulette.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const maxCount = Math.min(100, initialLevels.length);
  const countOptions = COUNT_OPTIONS.filter((option) => option <= maxCount);
  const effectiveCount = countOptions.length > 0 ? countOptions : [maxCount];

  return (
    <>
      <motion.main className={`page-roulette${isSelecting ? ' is-selecting' : ''}${!isActive && !isSelecting ? ' is-ended' : ''}`}>
        <input
          type="file"
          ref={fileInputRef}
          style={{ display: 'none' }}
          accept=".json"
          onChange={onImportUpload}
        />

        <motion.aside
          className="sidebar roulette-panel"
          layout="position"
          transition={{ layout: { type: 'spring', stiffness: 260, damping: 26 } }}
        >
          <div className="roulette-panel__heading">
            <span className="roulette-eyebrow"><T text="Syrian Demon List"/></span>
            <h1 className="roulette-title"><T text={"Roulette"}/></h1>
            <p className="roulette-subtitle">
              <T text="Random Extreme Demons, one percent at a time. Reach 100% to conquer the list."/>
            </p>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {phase === 'selecting' && (
              <motion.section
                key="selecting"
                className="roulette-state"
                initial={{ opacity: 0, x: -18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 18 }}
                transition={{ type: 'spring', stiffness: 260, damping: 26 }}
              >
                <div className="roulette-state__label"><T text={"Number of demons"}/></div>
                <div className="roulette-counts">
                  {effectiveCount.map((option) => (
                    <motion.button
                      key={option}
                      type="button"
                      className={`roulette-count${selectedCount === option ? ' is-active' : ''}`}
                      onClick={() => setSelectedCount(option)}
                      whileHover={{ scale: 1.06 }}
                      whileTap={{ scale: 0.94 }}
                      animate={
                        selectedCount === option
                          ? { boxShadow: '0 0 18px rgba(185, 167, 121, 0.45)' }
                          : { boxShadow: '0 0 0px rgba(185, 167, 121, 0)' }
                      }
                      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                    >
                      {option}
                    </motion.button>
                  ))}
                </div>
                <motion.button
                  type="button"
                  className="btn roulette-primary"
                  onClick={() => onStart(selectedCount)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                >
                  <T text={"Start Roulette"}/>
                </motion.button>
              </motion.section>
            )}

            {phase === 'playing' && (
              <motion.section
                key="playing"
                className="roulette-state"
                initial={{ opacity: 0, x: -18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 18 }}
                transition={{ type: 'spring', stiffness: 260, damping: 26 }}
              >
                <div className="roulette-state__label"><T text={"Current run"}/></div>
                <div className="roulette-stats">
                  <div className="roulette-stat">
                    <span className="roulette-stat__value">{progression.length}/{totalDrawn}</span>
                    <span className="roulette-stat__caption"><T text={"Drawn"}/></span>
                  </div>
                  <div className="roulette-stat">
                    <span className="roulette-stat__value">{currentPercentage}%</span>
                    <span className="roulette-stat__caption"><T text={"Highest"}/></span>
                  </div>
                </div>
                <div className="roulette-progress" aria-label={uiText("Roulette progress",uiLocale)}>
                  <motion.span
                    className="roulette-progress__fill"
                    initial={false}
                    animate={{ width: `${progressRatio * 100}%` }}
                    transition={{ type: 'spring', stiffness: 180, damping: 24 }}
                  />
                </div>
                <motion.button
                  type="button"
                  className="btn roulette-primary"
                  onClick={onReset}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                >
                  <T text="Restart"/> </motion.button>
                <p className="roulette-note">
                  <T text="Restarting mid-run discards your progress. Give up first to keep it."/> </p>
              </motion.section>
            )}

            {(phase === 'finished' || phase === 'won' || phase === 'lost') && (
              <motion.section
                key="results-state"
                className="roulette-state"
                initial={{ opacity: 0, x: -18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 18 }}
                transition={{ type: 'spring', stiffness: 260, damping: 26 }}
              >
                <div className={`roulette-verdict roulette-verdict--${phase}`}>
                  {phase === 'won' ? 'Conquered' : phase === 'lost' ? 'Gave Up' : 'Run Complete'}
                </div>
                {phase === 'lost' && currentLevel && <p className="roulette-note"><T text={"Gave up on"}/> <Link href={`/list/${currentLevel.gd_level_id ?? currentLevel.id}`}>#{currentLevel.rank} <LevelName name={currentLevel.name}/></Link></p>}
                {currentPercentage < 100 && <button type="button" className="btn roulette-primary" onClick={() => setShowRemaining(prev => !prev)}><T text={showRemaining ? 'Hide remaining levels' : 'Show remaining levels'}/></button>}
                <div className="roulette-stats">
                  <div className="roulette-stat">
                    <span className="roulette-stat__value">{progression.length}</span>
                    <span className="roulette-stat__caption"><T text={"Levels"}/></span>
                  </div>
                  <div className="roulette-stat">
                    <span className="roulette-stat__value">{currentPercentage}%</span>
                    <span className="roulette-stat__caption"><T text={"Highest"}/></span>
                  </div>
                </div>
                <motion.button
                  type="button"
                  className="btn roulette-primary"
                  onClick={onReset}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                >
                  <T text="New Roulette"/> </motion.button>
              </motion.section>
            )}
          </AnimatePresence>

          <div className="roulette-panel__footer">
            <p className="roulette-note">
              <T text="The roulette saves automatically. Based on the Extreme Demon Roulette by"/>{' '}
              <a href="https://matcool.github.io/extreme-demon-roulette/" target="_blank" rel="noopener noreferrer">
                matcool
              </a>
              .
            </p>
            <div className="roulette-save">
              <span className="roulette-state__label"><T text={"Manual load / save"}/></span>
              <div className="roulette-save__buttons">
                <motion.button
                  type="button"
                  className="btn roulette-ghost"
                  onClick={onImport}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                >
                  <T text={"Import"}/>
                </motion.button>
                <motion.button
                  type="button"
                  className="btn roulette-ghost"
                  disabled={levels.length === 0}
                  onClick={onExport}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                >
                  <T text={"Export"}/>
                </motion.button>
              </div>
            </div>
          </div>
        </motion.aside>

        <section className="levels-container">
          <div className="levels">
            {currentLevel && isActive && (
              <motion.article
                key={`roulette-card-${currentLevel.id}`}
                className="roulette-card roulette-card--active"
                initial={{ opacity: 0, scale: 0.9, rotateX: 18, y: 14, filter: 'blur(4px)' }}
                animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0, filter: 'blur(0px)' }}
                transition={{ type: 'spring', stiffness: 420, damping: 24, mass: 0.7 }}
                style={{ transformPerspective: 1200, transformOrigin: 'top center' }}
              >
                  <div
                    className="roulette-card__bg"
                    style={currentLevel.thumbnail ? ({ '--roulette-thumb': `url("${currentLevel.thumbnail}")` } as React.CSSProperties) : undefined}
                  />
                  <div className="roulette-card__overlay" />
                  <div className="roulette-card__body roulette-card__body--active">
                    <div className="roulette-card__meta">
                      <span className="roulette-rank">#{currentLevel.rank}</span>
                      <span className="roulette-percent roulette-percent--active">
                        {currentPercentage}%
                      </span>
                    </div>
                    <div className="roulette-card__content">
                      <h2 className="roulette-card__name">
                        <Link href={`/list/${currentLevel.gd_level_id ?? currentLevel.id}`}><LevelName name={currentLevel.name}/></Link>
                      </h2>
                      <div className="roulette-card__footer">
                        {currentLevel.video && (
                          <a className="roulette-card__video" href={currentLevel.video} target="_blank" rel="noopener noreferrer">
                            <T text="Watch attempt"/> </a>
                        )}
                      </div>
                    </div>

                    <div className="roulette-actions__meta">
                      <motion.button
                        type="button"
                        className={`roulette-card__id roulette-card__id--inline${copiedId === (currentLevel.gd_level_id ?? currentLevel.id) ? ' is-copied' : ''}`}
                        onClick={() => onCopyId(currentLevel.gd_level_id ?? currentLevel.id)}
                        title={uiText("Click to copy the level ID",uiLocale)}
                        whileTap={{ scale: 0.95 }}
                        transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                      >
                        {copiedId === (currentLevel.gd_level_id ?? currentLevel.id)
                          ? 'Copied'
                          : `ID ${currentLevel.gd_level_id ?? currentLevel.id}`}
                      </motion.button>
                    </div>

                    <form className="roulette-actions" onSubmit={onDone}>
                      <motion.input
                        type="number"
                        className="roulette-input"
                        value={percentage}
                        onChange={(e) => setPercentage(e.target.value)}
                        placeholder={placeholder}
                        min={currentPercentage + 1}
                        max={100}
                        whileFocus={{ scale: 1.02 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                      />
                      <motion.button
                        type="submit"
                        className="btn roulette-primary roulette-pulse"
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.95 }}
                      >
                        <T text="Done"/> </motion.button>
                      <motion.button
                        type="button"
                        className="btn roulette-danger"
                        onClick={onGiveUp}
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.95 }}
                      >
                        <T text={"Give Up"}/>
                      </motion.button>
                    </form>
                  </div>
              </motion.article>
            )}

            {levels
                .slice(0, progression.length)
                .map((level, i) => ({ level, progress: progression[i] }))
                .reverse()
                .map(({ level, progress }) => (
               <motion.article
                 key={`done-${level.id}`}
                  className="roulette-card roulette-card--done"
                  initial={{ opacity: 0, y: -22, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 26 }}
               >
                <div
                  className="roulette-card__bg"
                  style={level.thumbnail ? ({ '--roulette-thumb': `url("${level.thumbnail}")` } as React.CSSProperties) : undefined}
                />
                <div className="roulette-card__overlay" />
                <div className="roulette-card__body roulette-card__body--done">
                  <div className="roulette-card__meta">
                    <span className="roulette-rank">#{level.rank}</span>
                    <span className="roulette-percent roulette-percent--done">{progress}%</span>
                  </div>
                  <div className="roulette-card__content">
                    <h2 className="roulette-card__name">
                      <Link href={`/list/${level.gd_level_id ?? level.id}`}><LevelName name={level.name}/></Link>
                    </h2>
                    {level.video && (
                      <a className="roulette-card__video" href={level.video} target="_blank" rel="noopener noreferrer">
                        <T text="Watch attempt"/> </a>
                    )}
                  </div>
                </div>
                 <motion.button
                   type="button"
                   className={`roulette-card__id roulette-card__id--corner${copiedId === (level.gd_level_id ?? level.id) ? ' is-copied' : ''}`}
                   onClick={() => onCopyId(level.gd_level_id ?? level.id)}
                   title={uiText("Click to copy the level ID",uiLocale)}
                   whileTap={{ scale: 0.94 }}
                 >
                   {copiedId === (level.gd_level_id ?? level.id)
                     ? 'Copied!'
                     : `ID ${level.gd_level_id ?? level.id}`}
                 </motion.button>
                </motion.article>
              ))}

             <AnimatePresence mode="wait">
               {(phase === 'finished' || phase === 'won' || phase === 'lost') && (
                <motion.article
                  key="results"
                  className={`roulette-results roulette-results--${phase}`}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ type: 'spring', stiffness: 240, damping: 26 }}
                >
                  <h2 className="roulette-results__title">
                    {phase === 'won' ? 'Roulette Cleared' : phase === 'lost' ? 'Run Ended' : 'Results'}
                  </h2>
                  <p className="roulette-results__line"><T text="Number of levels:"/> {progression.length}</p>
                  <p className="roulette-results__line"><T text="Highest percent:"/> {currentPercentage}%</p>
                </motion.article>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {showRemaining && phase !== 'playing' && (
                <motion.div
                  className="roulette-remaining"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -18 }}
                  transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                >
                  <p className="roulette-note"><T text={"Remaining levels"}/></p>
                  {levels
                    .slice(progression.length + (phase === 'lost' ? 1 : 0))
                    .map((level, i) => (
                       <motion.article
                         key={`remaining-${level.id}`}
                         layout
                         className="roulette-card roulette-card--done"
                         initial={{ opacity: 0, y: 14 }}
                         animate={{ opacity: 1, y: 0 }}
                         transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                       >
                        <div
                          className="roulette-card__bg"
                          style={level.thumbnail ? ({ '--roulette-thumb': `url("${level.thumbnail}")` } as React.CSSProperties) : undefined}
                        />
                        <div className="roulette-card__overlay" />
                        <div className="roulette-card__body roulette-card__body--done">
                          <div className="roulette-card__meta">
                            <span className="roulette-rank">#{level.rank}</span>
                            <span className="roulette-percent roulette-percent--lost">
                              {currentPercentage + 2 + i}%
                            </span>
                          </div>
                          <div className="roulette-card__content">
                            <h2 className="roulette-card__name">
                              <Link href={`/list/${level.gd_level_id ?? level.id}`}><LevelName name={level.name}/></Link>
                            </h2>
                            {level.video && (
                              <a className="roulette-card__video" href={level.video} target="_blank" rel="noopener noreferrer">
                                <T text="Watch attempt"/> </a>
                            )}
                          </div>
                        </div>
                         <motion.button
                           type="button"
                           className={`roulette-card__id roulette-card__id--corner${copiedId === (level.gd_level_id ?? level.id) ? ' is-copied' : ''}`}
                           onClick={() => onCopyId(level.gd_level_id ?? level.id)}
                           title={uiText("Click to copy the level ID",uiLocale)}
                           whileTap={{ scale: 0.94 }}
                         >
                           {copiedId === (level.gd_level_id ?? level.id)
                             ? 'Copied!'
                             : `ID ${level.gd_level_id ?? level.id}`}
                         </motion.button>
                       </motion.article>
                    ))}
             </motion.div>
               )}
             </AnimatePresence>
          </div>
         </section>

        <div className="toasts-container">
          <div className="toasts">
            <AnimatePresence>
              {toasts.map((toast, idx) => (
                <motion.div
                  key={`${toast}-${idx}`}
                  className="toast"
                  initial={{ opacity: 0, x: 30, scale: 0.9 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 30, scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                >
                  <p><T text={toast}/></p>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      </motion.main>
    </>
  );
}
