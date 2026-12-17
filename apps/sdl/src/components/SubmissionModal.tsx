"use client";

import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { createBrowserClient } from '@supabase/ssr';
import type { LevelWithRecords } from '@/lib/sdl-data';

interface SubmissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  levels: LevelWithRecords[];
  user: any;
  profile: any;
}

export default function SubmissionModal({ isOpen, onClose, levels, user, profile }: SubmissionModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({
    level_id: '',
    custom_level_name: '',
    percent: 100,
    device: 'PC',
    video_link: '',
    raw_link: '',
  });

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    setErrorMsg('');

    let levelIdToSubmit = form.level_id;
    let levelNameToSubmit = '';

    if (form.level_id === 'custom') {
      levelIdToSubmit = 'custom';
      levelNameToSubmit = form.custom_level_name.trim();
    } else {
      const selectedItem = levels.find((l) => l.id.toString() === form.level_id);
      levelNameToSubmit = selectedItem ? selectedItem.name : 'Unknown Level';
    }

    // 1. Check banned players
    const { data: banned } = await supabase
      .from('banned_players')
      .select('username')
      .ilike('username', profile?.username || '');

    if (banned && banned.length > 0) {
      setErrorMsg('You are banned from submitting records.');
      setSubmitting(false);
      return;
    }

    const notes = `Device: ${form.device}` + (form.raw_link ? ` | Raw: ${form.raw_link}` : '');

    const { error } = await supabase.from('gd_records').insert([
      {
        list_id: 'syrian',
        player_id: user.id,
        demon_id: form.level_id === 'custom' ? 0 : parseInt(levelIdToSubmit, 10),
        progress: form.percent,
        video_url: form.video_link,
        raw_footage: form.raw_link || null,
        platform: form.device.toLowerCase(),
        notes: notes,
        status: 'pending',
      },
    ]);

    setSubmitting(false);

    if (error) {
      setErrorMsg(error.message);
    } else {
      setSubmitted(true);
    }
  };

  const handleClose = () => {
    setSubmitted(false);
    setErrorMsg('');
    setForm({ level_id: '', custom_level_name: '', percent: 100, device: 'PC', video_link: '', raw_link: '' });
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <motion.div
        className="modal-card dark"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Submit Record</h2>
          <button onClick={handleClose} style={{ background: 'none', border: 'none', color: 'inherit', fontSize: '1.2rem', cursor: 'pointer', opacity: 0.7 }}>✕</button>
        </div>

        {submitted ? (
          <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
            <p style={{ fontSize: '1.1rem', fontWeight: 700, color: '#00FF80', marginBottom: '0.5rem' }}>Record Submitted!</p>
            <p style={{ opacity: 0.8, fontSize: '0.9rem' }}>Your record is now in the editor review queue.</p>
            <button onClick={handleClose} className="syrian-cta" style={{ marginTop: '1rem', padding: '0.5rem 1.2rem', borderRadius: '8px' }}>Close</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label className="type-label-sm" style={{ display: 'block', marginBottom: '0.35rem', opacity: 0.8 }}>Leaderboard Display Name</label>
              <div className="modal-input" style={{ opacity: 0.85, display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(0,0,0,0.06)' }}>
                <span style={{ fontWeight: 700 }}>{profile?.username || user?.user_metadata?.full_name || 'Player'}</span>
                <span style={{ fontSize: '0.75rem', opacity: 0.6, textTransform: 'uppercase', fontWeight: 'bold' }}>(From Profile)</span>
              </div>
            </div>

            <div>
              <label className="type-label-sm" style={{ display: 'block', marginBottom: '0.35rem', opacity: 0.8 }}>Which level did you beat or get progress on? *</label>
              <select value={form.level_id} onChange={(e) => setForm({ ...form, level_id: e.target.value })} required className="modal-input">
                <option value="" disabled>Select a level...</option>
                {levels.map((item, index) => (
                  <option key={item.id} value={item.id} className="dark-option">
                    #{index + 1} - {item.name}
                  </option>
                ))}
                <option value="custom" className="dark-option">Other / Level Not on List</option>
              </select>
            </div>

            {form.level_id === 'custom' && (
              <div>
                <label className="type-label-sm" style={{ display: 'block', marginBottom: '0.35rem', opacity: 0.8 }}>Level Name or ID *</label>
                <input type="text" value={form.custom_level_name} onChange={(e) => setForm({ ...form, custom_level_name: e.target.value })} required className="modal-input" placeholder="e.g. Bloodbath" />
              </div>
            )}

            <div>
              <label className="type-label-sm" style={{ display: 'block', marginBottom: '0.35rem', opacity: 0.8 }}>What percentage did you achieve? *</label>
              <input type="number" min="1" max="100" value={form.percent} onChange={(e) => setForm({ ...form, percent: parseInt(e.target.value) || 0 })} required className="modal-input" placeholder="100" />
            </div>

            <div>
              <label className="type-label-sm" style={{ display: 'block', marginBottom: '0.35rem', opacity: 0.8 }}>What device did you play on? *</label>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, device: 'PC' })}
                  style={{
                    flex: 1,
                    padding: '0.55rem',
                    borderRadius: '8px',
                    border: form.device === 'PC' ? '2px solid #b9a779' : '1px solid rgba(255,255,255,0.15)',
                    background: form.device === 'PC' ? 'rgba(185,167,121,0.2)' : 'transparent',
                    color: 'inherit',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  PC
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, device: 'Mobile' })}
                  style={{
                    flex: 1,
                    padding: '0.55rem',
                    borderRadius: '8px',
                    border: form.device === 'Mobile' ? '2px solid #b9a779' : '1px solid rgba(255,255,255,0.15)',
                    background: form.device === 'Mobile' ? 'rgba(185,167,121,0.2)' : 'transparent',
                    color: 'inherit',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Mobile
                </button>
              </div>
            </div>

            <div>
              <label className="type-label-sm" style={{ display: 'block', marginBottom: '0.35rem', opacity: 0.8 }}>Link to Completion (YouTube, Twitch, etc.) *</label>
              <input type="url" value={form.video_link} onChange={(e) => setForm({ ...form, video_link: e.target.value })} required className="modal-input" placeholder="https://youtube.com/watch?v=..." />
            </div>

            <div>
              <label className="type-label-sm" style={{ display: 'block', marginBottom: '0.35rem', opacity: 0.8 }}>Link to Raw Footage (Google Drive - Required for Top 20)</label>
              <input type="url" value={form.raw_link} onChange={(e) => setForm({ ...form, raw_link: e.target.value })} className="modal-input" placeholder="https://drive.google.com/file/d/..." />
            </div>

            {errorMsg && <p style={{ color: '#ce1126', fontSize: '0.85rem', margin: 0, fontWeight: 600 }}>{errorMsg}</p>}

            <button type="submit" disabled={submitting} className="syrian-cta" style={{ padding: '0.75rem', borderRadius: '8px', fontSize: '1rem', marginTop: '0.5rem' }}>
              {submitting ? 'Submitting...' : 'Submit Record'}
            </button>
          </form>
        )}
      </motion.div>
    </div>
  );
}
