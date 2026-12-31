"use client";


import {translate as uiText,useLanguage as useUiLocale} from "@/components/Language";
import { T, LevelName } from '@/components/Language';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import PageTransition from '@/components/PageTransition';
import { useAuth } from '@/lib/use-auth';
import type { LevelWithRecords } from '@/lib/sdl-data';

type HistoryEvent = {
  status: 'pending' | 'approved' | 'rejected';
  note: string;
  author: 'user' | 'reviewer';
  reviewerName?: string;
  date: string;
};

type Submission = {
  id: string;
  demon_id: number | null;
  video_url: string | null;
  raw_footage: string | null;
  notes: string | null;
  mod_category: string | null;
  platform: string | null;
  status: string | null;
  created_at: string | null;
  reject_reason: string | null;
  history: HistoryEvent[] | null;
  unlisted_level_name: string | null;
  unlisted_gd_id: number | null;
  demons: { name: string; gd_level_id: number | null; thumbnail_url: string | null } | null;
  list_entries: { position: number | null } | null;
};

const STATUS_FILTERS = ['All', 'Pending', 'Accepted', 'Denied'] as const;
const DEVICES = ['PC', 'Mobile', 'Other'];
const MODS = ['Mega Hack v8/v9', 'Eclipse / Geode', 'QOLMod', 'Vanilla / None', 'Other'];
const PAGE_SIZE = 6;

export default function SubmitClient({ initialLevels }: { initialLevels: Pick<LevelWithRecords, 'id' | 'gd_level_id' | 'rank' | 'name'>[] }) {
  const uiLocale=useUiLocale();
  const { user, loading: authLoading } = useAuth();
  const [queueCount, setQueueCount] = useState(0);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]>('All');
  const [deviceFilter, setDeviceFilter] = useState('All');
  const [historySearch, setHistorySearch] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [selected, setSelected] = useState<Submission | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isUnlisted, setIsUnlisted] = useState(false);
  const [search, setSearch] = useState('');
  const [levelMenuOpen, setLevelMenuOpen] = useState(false);
  const [form, setForm] = useState({
    demonId: '', unlistedLevelName: '', unlistedGdId: '',
    device: 'PC', modCategory: 'Vanilla / None', videoUrl: '', rawFootage: '', notes: '',
  });

  const loadSubmissions = async () => {
    if (!user) return;
    const response = await fetch('/api/submissions/my', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) { setErrorMsg(data.error || 'Unable to load submissions.'); return; }
    setQueueCount(data.queueCount || 0);
    setSubmissions(data.submissions || []);
  };

  useEffect(() => { void loadSubmissions(); }, [user]);

  const levels = useMemo(() => {
    const query = search.trim().toLowerCase();
    return initialLevels.filter((level) => !query || level.name.toLowerCase().includes(query) || String(level.gd_level_id || '').includes(query));
  }, [initialLevels, search]);

  const selectedLevel = initialLevels.find((level) => String(level.id) === form.demonId);
  const filtered = useMemo(() => submissions.filter((submission) => {
    const status = submission.status === 'approved' ? 'Accepted' : submission.status === 'rejected' ? 'Denied' : 'Pending';
    const title = submission.unlisted_level_name || submission.demons?.name || '';
    const query = historySearch.trim().toLowerCase();
    return (filter === 'All' || status === filter)
      && (deviceFilter === 'All' || submission.platform === deviceFilter)
      && (!query || title.toLowerCase().includes(query));
  }), [submissions, filter, deviceFilter, historySearch]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visibleSubmissions = filtered.slice((historyPage - 1) * PAGE_SIZE, historyPage * PAGE_SIZE);

  useEffect(() => {
    setHistoryPage((page) => Math.min(page, totalPages));
  }, [totalPages]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true); setErrorMsg(''); setMessage('');
    try {
      const response = await fetch('/api/submissions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          demonId: isUnlisted ? '' : form.demonId,
          unlistedLevelName: isUnlisted ? form.unlistedLevelName : undefined,
          unlistedGdId: isUnlisted ? form.unlistedGdId : undefined,
          platform: form.device, modCategory: form.modCategory,
          videoUrl: form.videoUrl, rawFootage: form.rawFootage, notes: form.notes,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to submit record.');
      setMessage('Record submitted successfully.');
      setForm({ demonId: '', unlistedLevelName: '', unlistedGdId: '', device: 'PC', modCategory: 'Vanilla / None', videoUrl: '', rawFootage: '', notes: '' });
      setIsUnlisted(false);
      setLevelMenuOpen(false);
      await loadSubmissions();
    } catch (error) { setErrorMsg(error instanceof Error ? error.message : 'Network error.'); }
    finally { setSubmitting(false); }
  };

  const updateSubmission = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setSubmitting(true); setErrorMsg(''); setMessage('');
    try {
      const response = await fetch('/api/submissions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submissionId: selected.id, demonId: selected.demon_id || '',
          videoUrl: selected.video_url, rawFootage: selected.raw_footage, notes: selected.notes,
          platform: selected.platform, modCategory: selected.mod_category,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to update submission.');
      setMessage('Submission updated and returned to the queue.');
      await loadSubmissions();
      setSelected(null);
    } catch (error) { setErrorMsg(error instanceof Error ? error.message : 'Network error.'); }
    finally { setSubmitting(false); }
  };

  const updateSelected = (patch: Partial<Submission>) => setSelected((current) => current ? { ...current, ...patch } : current);
  const statusLabel = (status: string | null) => status === 'approved' ? 'ACCEPTED' : status === 'rejected' ? 'DENIED' : 'PENDING';
  const modalStatusLabel = (status: string | null) => status === 'approved' ? 'RECORD APPROVED' : status === 'rejected' ? 'SUBMISSION DENIED' : 'SUBMISSION PENDING';
  const modalStatusMessage = (status: string | null, rejectReason: string | null) => status === 'approved'
    ? 'This submission has been accepted and is now a record. Updating it will send it back into the queue.'
    : status === 'rejected'
      ? rejectReason || 'This submission was denied. You can edit the details below and resubmit.'
      : 'Your submission is currently in the review queue.';

  return (
    <>
      <PageTransition className="submit-page">
        <div className="submit-layout">
          <div className="submit-column submit-column--main">
            <motion.form onSubmit={submit} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="submit-card">
              <div className="submit-heading">
                <h1><T text={"RECORD SUBMISSION"}/></h1>
                <p><T text={"There are currently"}/> <strong>{queueCount}</strong> <T text={"submissions in the queue."}/></p>
              </div>

              {authLoading ? <div className="submit-state"><T text={"Loading..."}/></div> : !user ? <div className="submit-state submit-state--error"><T text={"You must be logged in with Discord to submit a record."}/></div> : (
                <>
                  <div className="submit-form-row submit-form-row--four">
                    <div className="submit-level-field">
                      <div className="submit-label-row">
                        <span className="submit-label"><T text={"Level"}/> *</span>
                        <label className="submit-check"><input type="checkbox" checked={isUnlisted} onChange={(event) => { setIsUnlisted(event.target.checked); setLevelMenuOpen(false); }} /> <T text={"Level not on list?"}/></label>
                      </div>
                      {isUnlisted ? <input className="submit-unlisted-name-input" required value={form.unlistedLevelName} onChange={(event) => setForm({ ...form, unlistedLevelName: event.target.value })} placeholder={uiText("Exact level name (e.g. Bloodbath)",uiLocale)} aria-label={uiText("Level Name",uiLocale)} /> : <div className="submit-dropdown-wrap">
                        <button id="level-select-button" type="button" className={`submit-select-trigger ${form.demonId ? 'has-value' : ''}`} onClick={() => setLevelMenuOpen((open) => !open)} aria-haspopup="listbox" aria-expanded={levelMenuOpen}>
                          <span>{selectedLevel ? <>#{selectedLevel.rank} <LevelName name={selectedLevel.name}/></> : <T text="Select a level..."/>}</span><span className="submit-select-chevron">⌄</span>
                        </button>
                        {levelMenuOpen && <div className="submit-level-popover">
                          <input className="submit-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={uiText("Search levels...",uiLocale)} autoFocus />
                          <div className="submit-level-options" role="listbox">
                            {levels.map((level) => <button type="button" role="option" aria-selected={String(level.id) === form.demonId} key={level.id} onClick={() => { setForm({ ...form, demonId: String(level.id) }); setLevelMenuOpen(false); }}>#{level.rank} <LevelName name={level.name}/></button>)}
                            {levels.length === 0 && <span><T text={"No levels found."}/></span>}
                          </div>
                        </div>}
                      </div>}
                    </div>
                    <label className="submit-field"><span className="submit-label-row"><span><T text={"Completion Link"}/> *</span></span><input required type="url" value={form.videoUrl} onChange={(event) => setForm({ ...form, videoUrl: event.target.value })} placeholder="https://youtube.com/watch?v=..." /></label>
                    <label className="submit-field"><span className="submit-label-row"><span><T text={"Device"}/> *</span></span><select required value={form.device} onChange={(event) => setForm({ ...form, device: event.target.value })}>{DEVICES.map((item) => <option key={item} value={item}><T text={item}/></option>)}</select></label>
                    <label className="submit-field"><span className="submit-label-row"><span><T text={"Mod Menu"}/> *</span></span><select required value={form.modCategory} onChange={(event) => setForm({ ...form, modCategory: event.target.value })}>{MODS.map((item) => <option key={item} value={item}><T text={item}/></option>)}</select></label>
                  </div>

                  {isUnlisted && <div className="submit-form-row submit-form-row--two submit-unlisted-row">
                    <label className="submit-field"><span><T text={"GD Level ID"}/></span><input type="number" value={form.unlistedGdId} onChange={(event) => setForm({ ...form, unlistedGdId: event.target.value })} placeholder={uiText("GD Level ID (optional, e.g. 10565740)",uiLocale)} /></label>
                    <p className="submit-unlisted-hint"><T text={"Not on SDL yet? Enter the level's exact name and optional GD ID so staff can add it when approving."}/></p>
                  </div>}

                  <div className="submit-form-row submit-form-row--three">
                    <label className="submit-field"><span><T text={"Raw Footage"}/></span><input type="url" value={form.rawFootage} onChange={(event) => setForm({ ...form, rawFootage: event.target.value })} placeholder="https://drive.google.com/..." /></label>
                    <label className="submit-field submit-field--full"><span><T text={"Additional Notes"}/></span><input value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder={uiText("Anything the review team should know?",uiLocale)} /></label>
                  </div>
                  {errorMsg && <p className="submit-error"><T text={errorMsg}/></p>}
                  {message && <p className="submit-success">{message && <T text={message}/>}</p>}
                  <p className="submit-acknowledgment"><T text={"By submitting, you confirm that this attempt complies with all Syrian Demon List rules. Discord shows accepted and denied public records, including the completion link and reviewer feedback."}/></p>
                  <button className="submit-button" disabled={submitting}>{submitting ? <T text={'Submitting...'}/> : <T text={'Submit Record'}/>}</button>
                </>
              )}
            </motion.form>

            <section className="submit-history-section">
              <div className="submit-history-heading"><h2><T text={"Previous Submissions"}/></h2></div>
              <div className="submit-history-toolbar">
                <div className="submit-history-filters">
                  <input className="submit-history-search" value={historySearch} onChange={(event) => { setHistorySearch(event.target.value); setHistoryPage(1); }} placeholder={uiText("Search level...",uiLocale)} />
                  <select value={deviceFilter} onChange={(event) => { setDeviceFilter(event.target.value); setHistoryPage(1); }}><option value="All"><T text={"All"}/></option>{DEVICES.map((item) => <option key={item} value={item}><T text={item}/></option>)}</select>
                  <select value={filter} onChange={(event) => { setFilter(event.target.value as (typeof STATUS_FILTERS)[number]); setHistoryPage(1); }}>{STATUS_FILTERS.map((item) => <option key={item} value={item}><T text={item}/></option>)}</select>
                </div>
                <div className="submit-pagination">
                  <button type="button" onClick={() => setHistoryPage((page) => Math.max(1, page - 1))} disabled={historyPage === 1}><T text={"Previous"}/></button>
                  <span><T text="Page"/> {historyPage} <T text="of"/> {totalPages}</span>
                  <button type="button" onClick={() => setHistoryPage((page) => Math.min(totalPages, page + 1))} disabled={historyPage === totalPages}><T text={"Next"}/></button>
                </div>
              </div>
              <div className="submit-history-list">{visibleSubmissions.map((submission) => {
                const title = submission.unlisted_level_name || `#${submission.list_entries?.position ?? '?'} ${submission.demons?.name || 'Unknown level'}`;
                return <button className={`submit-history-card ${submission.demons?.thumbnail_url ? '' : 'submit-history-card--fallback'}`} key={submission.id} onClick={() => setSelected(submission)} style={submission.demons?.thumbnail_url ? { backgroundImage: `url(${submission.demons.thumbnail_url})` } : undefined}>
                  <span className="submit-history-info"><strong><LevelName name={title}/></strong></span>
                  <span className={`submit-status submit-status--${submission.status === 'approved' ? 'approved' : submission.status === 'rejected' ? 'rejected' : 'pending'}`}><T text={statusLabel(submission.status)}/></span>
                  <span className="submit-history-date"><small><T text={"Last updated on:"}/></small><time>{submission.created_at ? new Date(submission.created_at).toLocaleDateString(uiLocale,{dateStyle:'medium'}) : uiText('Unknown date',uiLocale)}</time></span>
                </button>;
              })}{visibleSubmissions.length === 0 && <div className="submit-empty"><T text={"No submissions match these filters."}/></div>}</div>
            </section>
          </div>

          <aside className="submit-column submit-column--aside">
            <section className="submit-guidelines"><h2><Link href="/rules"><T text={"Submission Guidelines"}/> ↗</Link></h2><p><T text={"Before submitting a record, make sure your attempt follows these requirements."}/></p><ul><li><T text={"Click sounds must be clearly audible throughout the run."}/></li><li><T text={"Top 20 players must provide raw footage."}/></li><li><T text={"Disallowed modifications and macro usage are not accepted."}/></li><li><T text={"The endscreen must show the final attempt statistics."}/></li><li><T text={"Submit one attempt per video and include raw footage when available."}/></li></ul></section>
          </aside>
        </div>
      </PageTransition>

      {selected && <div className="submit-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
        <motion.div className="submit-modal" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
          <button className="submit-modal-close" onClick={() => setSelected(null)} aria-label={uiText("Close",uiLocale)}>×</button>
          <div className={`submit-modal-alert submit-modal-alert--${selected.status === 'approved' ? 'approved' : selected.status === 'rejected' ? 'rejected' : 'pending'}`}><strong><T text={modalStatusLabel(selected.status)}/></strong><span><T text={modalStatusMessage(selected.status, selected.reject_reason)}/></span></div>
          <div className="submit-modal-grid">
            <form onSubmit={updateSubmission} className="submit-modal-form">
              <h2><T text={"Update Submission"}/></h2>
              <label className="submit-field"><span><T text={"Completion Link"}/></span><input type="url" value={selected.video_url || ''} onChange={(event) => updateSelected({ video_url: event.target.value })} /></label>
              <label className="submit-field"><span><T text="Raw Footage URL"/></span><input type="url" value={selected.raw_footage || ''} onChange={(event) => updateSelected({ raw_footage: event.target.value })} /></label>
              <label className="submit-field"><span><T text={"Additional Notes"}/></span><textarea value={selected.notes || ''} onChange={(event) => updateSelected({ notes: event.target.value })} /></label>
              <button className="submit-button" disabled={submitting}><T text={"Update submission"}/></button>
            </form>
            <section className="submit-timeline"><h2><T text={"Submission History"}/></h2>{selected.history?.length ? [...selected.history].reverse().map((event, index) => <article className={`submit-timeline-event submit-timeline-event--${event.status}`} key={`${event.date}-${index}`}><span className="submit-timeline-dot" /><div><strong><T text={statusLabel(event.status)}/>{event.reviewerName ? ` · ${event.reviewerName}` : ''}</strong><p>{event.note}</p><time>{new Date(event.date).toLocaleString(uiLocale)}</time></div></article>) : <article className={`submit-timeline-event submit-timeline-event--${selected.status === 'approved' ? 'approved' : selected.status === 'rejected' ? 'rejected' : 'pending'}`}><span className="submit-timeline-dot" /><div><strong><T text={statusLabel(selected.status)}/></strong><time>{selected.created_at ? new Date(selected.created_at).toLocaleString(uiLocale) : uiText('Date unavailable',uiLocale)}</time></div></article>}</section>
          </div>
        </motion.div>
      </div>}
    </>
  );
}
