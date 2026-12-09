import React, { useEffect } from 'react';
import { AppIcon } from '../components/Icons';
import './Privacy.css';

export default function Privacy({ setActiveTab, user, fromTab }) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.title = 'Privacy Policy | ApplyTrack';
    return () => {
      document.title = 'ApplyTrack | Modern Job Application, Resume & Career Tracker';
    };
  }, []);

  const getSourceTab = () => {
    if (fromTab && fromTab !== 'privacy') return fromTab;
    try {
      const stored = sessionStorage.getItem('applytrack_privacy_from');
      if (stored && stored !== 'privacy') return stored;
    } catch {
      // ignore
    }
    return user ? 'dashboard' : 'landing';
  };

  const sourceTab = getSourceTab();

  const getReturnLabel = () => {
    switch (sourceTab) {
      case 'landing':
        return 'Back';
      case 'settings':
        return 'Back to Settings';
      case 'dashboard':
        return 'Back to Dashboard';
      case 'applications':
        return 'Back to Applications';
      default:
        return user ? 'Back to Dashboard' : 'Back';
    }
  };

  const handleReturn = () => {
    if (setActiveTab) {
      setActiveTab(sourceTab);
    } else if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.href = sourceTab === 'landing' ? '/' : (user ? '/dashboard' : '/');
    }
  };

  const handleBrandClick = () => {
    if (setActiveTab) {
      setActiveTab(user ? 'dashboard' : 'landing');
    } else {
      window.location.href = user ? '/dashboard' : '/';
    }
  };

  return (
    <div className="privacy-page">
      {/* Top Header */}
      <header className="privacy-header">
        <div className="privacy-header-inner">
          <a 
            href={user ? '/dashboard' : '/'}
            className="privacy-brand" 
            onClick={(e) => {
              e.preventDefault();
              handleBrandClick();
            }}
            style={{ textDecoration: 'none' }}
          >
            <AppIcon size={32} />
            <span className="privacy-brand-name">ApplyTrack</span>
          </a>

          <a 
            href={sourceTab === 'landing' ? '/' : (user ? '/dashboard' : '/')}
            onClick={(e) => {
              e.preventDefault();
              handleReturn();
            }}
            className="privacy-return-btn"
            style={{ textDecoration: 'none' }}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
              <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
            </svg>
            <span>{getReturnLabel()}</span>
          </a>
        </div>
      </header>

      {/* Content Container */}
      <main className="privacy-main-container">
        <div className="privacy-content-card card-base">
          {/* Document Header */}
          <div className="privacy-doc-header">
            <span className="privacy-badge">Privacy &amp; Data Governance</span>
            <h1 className="privacy-title">Privacy Policy</h1>
            <p className="privacy-meta">
              <strong>Effective Date:</strong> December 10, 2026 • <strong>Policy Revision:</strong> v1.1 • <em>Applies to Web &amp; Android</em>
            </p>
          </div>

          <hr className="privacy-divider" />

          {/* Section 1 */}
          <section className="privacy-section">
            <h2 className="privacy-section-heading">1. Overview &amp; Privacy Commitment</h2>
            <p>
              ApplyTrack is a free, privacy-first career and job application tracker designed and engineered by Mudasir Ali. We believe your job hunt is sensitive, personal, and should remain completely under your control.
            </p>
            <p>
              ApplyTrack is <strong>100% free and open-source</strong>. We do <strong>not</strong> display advertisements, do <strong>not</strong> track you across third-party websites, and do <strong>not</strong> sell, rent, monetize, or broker your personal resumes or application history to recruitment agencies or data brokers.
            </p>
          </section>

          {/* Section 2 */}
          <section className="privacy-section">
            <h2 className="privacy-section-heading">2. Information We Collect</h2>
            <p>We collect only the essential data necessary to operate your application tracking dashboard:</p>
            <ul>
              <li>
                <strong>Account Information:</strong> When you sign in using Google Authentication, we receive your Google user identifier (UID), email address, and display name. We do not receive or store your Google password. Guest/Anonymous mode uses a temporary anonymous Firebase UID.
              </li>
              <li>
                <strong>Job Application Records:</strong> Data you manually enter or import via URL, including company names, job titles, application statuses (Saved, Applied, Interview, Offer, Rejected), submission dates, platform sources (e.g. LinkedIn, Indeed), compensation details, job descriptions, and notes.
              </li>
              <li>
                <strong>Document Attachments:</strong> Resumes, cover letters, and document snapshots (PDF and image files) that you explicitly upload to attach to specific job applications.
              </li>
              <li>
                <strong>URLs Submitted to Import from URL:</strong> When you voluntarily paste a job link and click <em>Fetch</em>, only that public job URL is sent to ApplyTrack&apos;s serverless extraction endpoint to populate the form fields. Your resumes, saved applications, notes, and personal profile are never sent to the extractor.
              </li>
              <li>
                <strong>Diagnostics &amp; Anonymous Telemetry:</strong> Aggregated, non-personally identifiable diagnostic and usage metrics via Google Firebase Analytics (which may set standard analytics cookies such as <code>_ga</code>) and Vercel Web Analytics to maintain application reliability. ApplyTrack itself sets no first-party advertising or tracking cookies and does not collect advertising IDs (IDFA/GAID).
              </li>
            </ul>
          </section>

          {/* Section 3 */}
          <section className="privacy-section">
            <h2 className="privacy-section-heading">3. Storage Providers, AI Processing &amp; Architecture</h2>
            <p>ApplyTrack utilizes a multi-service cloud architecture to synchronize data between the native Android app and the Web dashboard and to power optional URL auto-fill:</p>
            <ul>
              <li>
                <strong>Google Firebase Authentication &amp; Cloud Firestore:</strong> Used for managing secure user authentication sessions and synchronizing structured application metadata. All records in Firestore are strictly partitioned by authenticated user ID (under <code>/users/{'{'}userId{'}'}/job_applications</code>). Learn more in the <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="privacy-inline-link">Google Privacy Policy</a>.
              </li>
              <li>
                <strong>Supabase Storage:</strong> Physical resume PDFs and document attachments are stored securely in Supabase Storage. File storage is strictly isolated to your authenticated account directory (under <code>/users/{'{'}userId{'}'}/{'{'}type{'}'}/{'{'}fileName{'}'}</code>). Learn more in the <a href="https://supabase.com/privacy" target="_blank" rel="noopener noreferrer" className="privacy-inline-link">Supabase Privacy Policy</a>.
              </li>
              <li>
                <strong>URL Auto-Fill &amp; Google Gemini API (Optional Feature):</strong> When you use <em>Import from URL</em>, ApplyTrack&apos;s Vercel serverless function first verifies your Firebase Auth token (solely for authentication and per-user rate limiting of 12 requests/minute) and attempts deterministic extraction from public <code>schema.org/JobPosting</code> metadata with zero AI calls. Only when structured metadata is missing or incomplete — and the page appears to be a job posting — is the stripped public webpage text forwarded to the <strong>Google Gemini API</strong> to extract the role, company, platform, and job description. No personal user data, resumes, or saved records are ever sent to Gemini. Extracted results are cached temporarily in memory (up to 30 minutes in serverless RAM and 30 minutes in your browser <code>sessionStorage</code> or Android app RAM) to avoid redundant requests and are not permanently stored on the extraction server. Learn more in the <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noopener noreferrer" className="privacy-inline-link">Gemini API Terms</a>.
              </li>
              <li>
                <strong>Local Device Cache:</strong> To provide instant UI responsiveness and offline capability, copies of your data are cached locally on your device (using browser <code>localStorage</code> / <code>sessionStorage</code> on the Web and Room SQLite database on Android).
              </li>
            </ul>
          </section>

          {/* Section 4 */}
          <section className="privacy-section">
            <h2 className="privacy-section-heading">4. How Your Information Is Used</h2>
            <p>Your data is used solely for the following purposes:</p>
            <ul>
              <li>Displaying and managing your personal job application pipeline.</li>
              <li>Auto-filling job form fields from public job posting URLs when you explicitly request it.</li>
              <li>Computing resume effectiveness metrics and interview callback percentages.</li>
              <li>Synchronizing your career data seamlessly between your Android device and web browser.</li>
              <li>Enabling you to view, download, or export your uploaded resumes and application records.</li>
            </ul>
          </section>

          {/* Section 5 */}
          <section className="privacy-section">
            <h2 className="privacy-section-heading">5. Data Ownership, Export &amp; Deletion Rights</h2>
            <p>You retain 100% ownership of your data at all times (Zero Vendor Lock-in):</p>
            <ul>
              <li>
                <strong>Full Data Export:</strong> Under the Settings tab, you can generate and download a complete ZIP archive containing your entire structured JSON database plus all physical binary attachments (PDF resumes and documents).
              </li>
              <li>
                <strong>Complete Account &amp; Data Erasure:</strong> You can permanently wipe your entire application database and all associated Supabase document attachments at any time via the Settings screen. Once confirmed, your records are deleted from Firestore and Supabase Storage immediately.
              </li>
            </ul>
          </section>

          {/* Section 6 */}
          <section className="privacy-section">
            <h2 className="privacy-section-heading">6. Children's Privacy</h2>
            <p>
              ApplyTrack is designed for job seekers and career professionals. Our services are not directed to children under the age of 13 (or under 16 in the European Economic Area). We do not knowingly collect or solicit personal information from minors.
            </p>
          </section>

          {/* Section 7 */}
          <section className="privacy-section">
            <h2 className="privacy-section-heading">7. Open Source Transparency &amp; Policy Updates</h2>
            <p>
              ApplyTrack is open-source software licensed under the <strong>MIT License</strong>. The complete source code and all changes to this Privacy Policy are transparently tracked via public Git history on GitHub:
            </p>
            <p>
              <a 
                href="https://github.com/mudasirunar/ApplyTrack" 
                target="_blank" 
                rel="noopener noreferrer" 
                className="privacy-inline-link"
              >
                https://github.com/mudasirunar/ApplyTrack &rarr;
              </a>
            </p>
          </section>

          {/* Section 8 */}
          <section className="privacy-section">
            <h2 className="privacy-section-heading">8. Contact Information</h2>
            <p>
              If you have any questions, feedback, or data requests regarding this Privacy Policy, you may contact the developer directly:
            </p>
            <div className="privacy-contact-card">
              <span className="privacy-contact-name">Mudasir Ali</span>
              <span className="privacy-contact-role">Creator &amp; Maintainer of ApplyTrack</span>
              <a href="mailto:unarmudasir@gmail.com" className="privacy-contact-email">
                unarmudasir@gmail.com
              </a>
              <div className="privacy-contact-links">
                <a href="https://mudasir.tech/" target="_blank" rel="noopener noreferrer">Portfolio</a>
                <span>•</span>
                <a href="https://www.linkedin.com/in/mudasir-ali-442196261" target="_blank" rel="noopener noreferrer">LinkedIn</a>
                <span>•</span>
                <a href="https://github.com/mudasirunar" target="_blank" rel="noopener noreferrer">GitHub</a>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
