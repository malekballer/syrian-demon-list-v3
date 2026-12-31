import { T } from '@/components/Language';
import { Metadata } from 'next';
import PageTransition from '@/components/PageTransition';

export const metadata: Metadata = {
  title: 'Terms of Service - Syrian Demon List',
  description: 'Terms governing use of the Syrian Demon List.',
  other: { 'theme-color': '#b9a779' },
};

const TERMS_SECTIONS = [
  {
    title: 'Acceptance & Age Eligibility',
    content:
      'By using the Syrian Demon List, you agree to these Terms and confirm that you are at least 13 years old or meet Discord\'s minimum age in your country.',
  },
  {
    title: 'Accounts & Security',
    content:
      'Login is handled through Discord OAuth 2.0. You are responsible for the security of your account. Account sharing and multiple or alternate accounts are forbidden without explicit staff permission.',
  },
  {
    title: 'Submissions & Community Conduct',
    content:
      'Do not submit false, manipulated, or stolen records, spam, malicious files, or offensive content. Do not harass users or staff, or attempt to exploit or disrupt the site.',
  },
  {
    title: 'Moderation & Appeals',
    content:
      'SDL staff may verify, edit, hide, reject, or remove any submission or profile that violates these Terms or the Guidelines, or that contains unsuitable public content. Appeals and deletion or unrank requests go through the SDL Discord server.',
  },
  {
    title: 'Disclaimers & Non-Affiliation',
    content:
      'The Syrian Demon List is provided on an as-available basis. Geometry Dash is a trademark of RobTop Games AB. Syrian Demon List is not affiliated with or endorsed by RobTop Games AB.',
  },
];

export default function TermsPage() {
  return (
    <PageTransition className="info-page">
      <div className="info-container">
        <div className="info-hero">
          <h1><T text={"Terms of Service"}/></h1>
          <p><T text="Clear expectations for using the list, contributing records, and engaging with its community."/></p>
          <small><T text="Last updated: December 2026"/></small>
        </div>

        <div className="info-document">
          <nav className="info-contents" aria-label="On this page"><strong><T text="On this page"/></strong>{TERMS_SECTIONS.map((section, index) => <a href={`#section-${index + 1}`} key={section.title}><T text={section.title}/></a>)}</nav>
          <div className="info-page__sections">
          {TERMS_SECTIONS.map((section, index) => (
            <section className="info-page__card" id={`section-${index + 1}`} key={section.title}>
              <h2><T text={section.title}/></h2>
              <p><T text={section.content}/></p>
            </section>
          ))}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
