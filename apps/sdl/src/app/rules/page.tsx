import { T } from '@/components/Language';
import { Metadata } from 'next';
import Link from 'next/link';
import PageTransition from '@/components/PageTransition';

export const metadata: Metadata = {
  title: 'Submission Rules - Syrian Demon List',
  description: 'Submission rules and requirements for the Syrian Demon List.',
  openGraph: {
    siteName: 'Syrian Demon List',
    type: 'website',
    title: 'Submission Rules - Syrian Demon List',
    description: 'Submission rules and requirements for the Syrian Demon List.',
    url: 'https://syrian-demon-list.vercel.app/rules',
    images: [{ url: '/list_icon.png', width: 192, height: 192, alt: 'Syrian Demon List' }],
  },
  other: { 'theme-color': '#b9a779' },
};

export const revalidate = 60;

const RULE_SECTIONS = [
  {
    number: '01',
    title: 'Eligibility & Alt Accounts',
    points: [
      'You must be Syrian or of Syrian descent, and the governorate shown on your profile must match your real residence.',
      'No alternate accounts, impersonation, or ban evasion; alt accounts will be deleted and offenders warned or banned.',
      'Records already accepted on Pointercrate or AREDL (except Physics Bypass) waive clicks, cheat indicators, endscreen stats, and raw footage; mention your Pointercrate/AREDL profile in Additional Notes.',
    ],
  },
  {
    number: '02',
    title: 'Top 20 Raw Footage & Endscreen',
    points: [
      'Top 20 completions require unedited, downloadable raw footage (e.g. Google Drive) at 30+ FPS with isolated microphone audio tracks; never upload raw footage to YouTube.',
      'Raw footage stays confidential to staff and can be deleted after review.',
      'Endscreen stats (attempts, orbs, etc.) and all mod-menu cheat indicators must be clearly visible on completion; rebeats should use "Uncomplete" or be noted.',
    ],
  },
  {
    number: '03',
    title: 'Clicks, Video & Platforms',
    points: [
      'Real microphone clicks/taps must be clearly audible throughout the entire run; no clickbots like Click Sounds/ZCB Live and no fake or edited clicks.',
      'Accepted platforms: YouTube, Medal, Twitch, Vimeo, BiliBili, or Outplayed. Public completion videos may be unlisted, never deleted after acceptance.',
      'Digital recordings must be horizontal (external camera liveplays are exempt and required for primarily invisible levels).',
      'Show a full previous attempt and death animation unless beaten on attempt 1.',
    ],
  },
  {
    number: '04',
    title: 'Mods, Versions & Fair Play',
    points: [
      'No disallowed mods, macros, noclip, speedhacks, or Physics Bypass.',
      'Pre-2.2 / 2.1 GDPS runs must show an FPS counter at 360 FPS or lower.',
      'No skips that make any section significantly easier, and no exploiting loopholes in the rules; loopholes are treated the same as rule breaks.',
    ],
  },
  {
    number: '05',
    title: 'Custom Copies, LDM & 2-Player',
    points: [
      'Completions must be on the listed GD Level ID or a staff-approved published LDM/bugfix copy; no local copies, gameplay nerfs, or recolors.',
      'Solo 2P completions require a handcam showing both hands.',
      'Globed 2P / Parsec completions are allowed on approved 2P/Deathlink copies and must include or link both POVs.',
    ],
  },
];

export default function RulesPage() {
  return (
    <PageTransition className="info-page">
      <div className="info-container">
        <div className="info-hero">
          <h1><T text={"Submission Rules"}/></h1>
          <p>
            <T text={"Review every requirement before submitting. Fair, transparent, and verifiable completions keep the list meaningful for everyone."}/>
          </p>
        </div>

        <div className="info-page__rules-grid">
          {RULE_SECTIONS.map((section) => (
            <section className={`info-page__card${section.number === '05' ? ' info-page__card--wide' : ''}`} key={section.title}>
              <h2><span>{section.number}</span> <T text={section.title}/></h2>
              <ul>
                {section.points.map((point) => (
                  <li key={point}><T text={point}/></li>
                ))}
                {section.number === '04' && <li>
                  <a href="https://docs.google.com/spreadsheets/d/1UpSH8wRfmM5NBBnCkXzV5kj2uWyoRjgMcBVBb3xIidc" target="_blank" rel="noopener noreferrer" style={{ color: '#b9a779', textDecoration: 'underline', textUnderlineOffset: '3px' }}><T text={"Check the full list of allowed and disallowed mods ↗"}/></a>
                </li>}
              </ul>
            </section>
          ))}
        </div>

        <section className="info-page__card info-page__cta">
          <div>
            <h2><T text={"Ready to submit your completion?"}/></h2>
            <p><T text="Make sure your video and record details satisfy every requirement above."/></p>
          </div>
          <Link className="info-page__button" href="/submit">
            <T text={"Submit Record"}/>
          </Link>
        </section>
      </div>
    </PageTransition>
  );
}
