import { Metadata } from 'next';
import PageTransition from '@/components/PageTransition';

export const metadata: Metadata = {
  title: 'Privacy Policy - Syrian Demon List',
  description: 'Privacy policy for the Syrian Demon List.',
  other: { 'theme-color': '#b9a779' },
};

const PRIVACY_SECTIONS = [
  {
    title: 'Information We Collect',
    content:
      'We collect Discord account information through Discord OAuth 2.0, including your Discord ID, username, roles, and avatar. You may also provide optional profile fields such as your bio and social links.',
  },
  {
    title: 'Submissions & Confidential Raw Footage',
    content:
      'We collect links, device and mod information, and notes that you submit for review. Raw footage is kept strictly confidential and accessible only to Syrian Demon List staff.',
  },
  {
    title: 'Technical Logs & Retention',
    content:
      'Temporary technical logs, including IP addresses and request activity, are kept short-term for security and anti-abuse purposes. Account information and submission history are kept long-term to maintain list rankings and support moderation.',
  },
  {
    title: 'Third-Party Services & Essential Cookies',
    content:
      'We use Discord for authentication and hosting and database providers, including Supabase, to operate the list. We use only essential cookies for login sessions and security; we do not use tracking or advertising cookies.',
  },
  {
    title: 'Age Limit & Your Choices',
    content:
      'The Syrian Demon List is not intended for users under 13, or below Discord\'s local minimum age. You may request removal or redaction of your account data through the SDL Discord server. Historical records or bans may remain where necessary to protect list integrity.',
  },
];

export default function PrivacyPage() {
  return (
    <PageTransition className="info-page">
      <div className="info-container">
        <div className="info-hero">
          <h1>Privacy Policy</h1>
          <p>
            The Syrian Demon List respects your privacy. This policy explains the information collected when you use
            the list and how that information is handled.
          </p>
          <small>Last updated: December 2026</small>
        </div>

        <div className="info-document">
          <nav className="info-contents" aria-label="On this page"><strong>On this page</strong>{PRIVACY_SECTIONS.map((section, index) => <a href={`#section-${index + 1}`} key={section.title}>{section.title}</a>)}</nav>
          <div className="info-page__sections">
          {PRIVACY_SECTIONS.map((section, index) => (
            <section className="info-page__card" id={`section-${index + 1}`} key={section.title}>
              <h2>{section.title}</h2>
              <p>{section.content}</p>
            </section>
          ))}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
