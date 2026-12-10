import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { db } from '../utils/db';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { useEscapeKey, isPrimaryModifier, isEditableTarget, hasOpenModalOverlay } from '../utils/keyboardShortcuts';
import { 
  ChevronIcon, 
  EditIcon,
  DeleteIcon,
  WorkIcon,
  InfoIcon,
  NotesIcon,
  FileIcon,
  CopyIcon,
  CheckIcon
} from '../components/Icons';
import ImageViewer from '../components/ImageViewer';
import PDFViewer from '../components/PDFViewer';
import NotFound from './NotFound';
import './JobDetail.css';

function ConfirmationModal({ title, message, confirmLabel, isDestructive, onConfirm, onCancel, hideCancel = false }) {
  useBodyScrollLock(true);
  useEscapeKey(onCancel, !hideCancel);

  return (
    <div className="modal-overlay" onClick={hideCancel ? undefined : onCancel}>
      <div className="modal-content-card" style={{ maxWidth: '400px' }} onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title" style={{ margin: 0, color: isDestructive ? 'var(--error-red)' : 'var(--brand-primary)' }}>
          {title}
        </h3>
        <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%', margin: '8px 0' }}></div>
        <p className="modal-text" style={{ fontSize: '0.85rem', lineHeight: '1.6', color: 'var(--text-primary)', margin: '12px 0 20px' }}>
          {message}
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          {!hideCancel && (
            <button onClick={onCancel} className="btn-secondary" style={{ padding: '8px 16px', fontSize: '0.85rem' }}>
              Cancel
            </button>
          )}
          <button 
            onClick={onConfirm} 
            className="btn-primary" 
            style={{ 
              padding: '8px 16px', 
              fontSize: '0.85rem', 
              backgroundColor: isDestructive ? 'var(--error-red)' : undefined,
              borderColor: isDestructive ? 'var(--error-red)' : undefined,
              color: isDestructive ? '#FFFFFF' : undefined
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function CopyIconButton({ text, ariaLabel }) {
  const [copied, setCopied] = useState(false);
  const timerRef = React.useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    if (!text) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked by browser permissions
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`copy-icon-btn${copied ? ' copied' : ''}`}
      aria-label={ariaLabel}
      title={ariaLabel}
    >
      <span className="copy-icon-stack" aria-hidden="true">
        <span className="copy-icon-layer copy-default">
          <CopyIcon />
        </span>
        <span className="copy-icon-layer copy-check">
          <CheckIcon />
        </span>
      </span>
    </button>
  );
}

function InfoRow({ label, value, isLink, href }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--brand-outline-light, rgba(0,0,0,0.03))' }}>
      <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', fontWeight: 500 }}>{label}</span>
      {isLink ? (
        <a 
          href={href} 
          target="_blank" 
          rel="noopener noreferrer" 
          style={{ 
            color: 'var(--link-blue)', 
            fontSize: '0.85rem', 
            fontWeight: 600, 
            textDecoration: 'underline',
            maxWidth: '65%',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {value}
        </a>
      ) : (
        <span style={{ color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 600, maxWidth: '65%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {value}
        </span>
      )}
    </div>
  );
}

// Helper component to render thumbnail images with loader spinner and error handling
function ThumbnailImage({ src, alt }) {
  const [loaded, setLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', backgroundColor: 'var(--bg-surface-variant)' }}>
      {!loaded && !hasError && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          <div className="signin-spinner-container" style={{ width: '18px', height: '18px', margin: 0 }}>
            <div className="signin-spinner-ring" style={{ borderWidth: '2px', borderColor: 'var(--brand-primary) transparent transparent transparent' }} />
          </div>
        </div>
      )}
      {hasError ? (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <FileIcon style={{ width: '20px', height: '20px', fill: 'var(--text-secondary)' }} />
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(true);
            setHasError(true);
          }}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: loaded ? 1 : 0,
            transition: 'opacity 0.2s ease-in-out'
          }}
        />
      )}
    </div>
  );
}

export default function JobDetail({ jobId, setActiveTab, setSelectedJobId }) {
  const [app, setApp] = useState(() => jobId ? db.getApplicationById(jobId) : null);
  
  // Description collapse state
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [isDescCollapsible, setIsDescCollapsible] = useState(false);
  const descRef = React.useRef(null);

  // Notes collapse state
  const [isNotesCollapsed, setIsNotesCollapsed] = useState(true);
  const [isNotesCollapsible, setIsNotesCollapsible] = useState(false);
  const notesRef = React.useRef(null);

  // Attachments overlay states
  const [activeImageIndex, setActiveImageIndex] = useState(null);
  const [activePdfFile, setActivePdfFile] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showRemoteDeleteModal, setShowRemoteDeleteModal] = useState(false);
  const isDeletingLocally = React.useRef(false);

  // Cmd/Ctrl + Delete (or Backspace on macOS) opens the delete confirmation modal
  useEffect(() => {
    const handleDeleteShortcut = (event) => {
      if (event.defaultPrevented) return;
      if (
        isPrimaryModifier(event) &&
        (event.key === 'Delete' || event.key === 'Backspace') &&
        !isEditableTarget(event.target) &&
        !hasOpenModalOverlay()
      ) {
        event.preventDefault();
        setShowDeleteModal(true);
      }
    };
    window.addEventListener('keydown', handleDeleteShortcut);
    return () => window.removeEventListener('keydown', handleDeleteShortcut);
  }, []);

  // Load app data
  useEffect(() => {
    const loadData = () => {
      if (jobId) {
        const data = db.getApplicationById(jobId);
        if (data) {
          setApp(data);
        } else {
          setApp(prevApp => {
            if (prevApp !== null && !isDeletingLocally.current) {
              setShowRemoteDeleteModal(true);
              return prevApp; // Keep the app data so the modal shows over the detail screen
            }
            return null;
          });
        }
      }
    };

    loadData();
    window.addEventListener('applytrack_data_change', loadData);
    return () => window.removeEventListener('applytrack_data_change', loadData);
  }, [jobId]);

  // Check if job description overflows 3 lines
  useEffect(() => {
    if (descRef.current && app?.jobDescription && isCollapsed) {
      const hasOverflow = descRef.current.scrollHeight > descRef.current.clientHeight;
      setIsDescCollapsible(hasOverflow);
    }
  }, [app?.jobDescription, isCollapsed]);

  // Check if personal notes overflow 3 lines
  useEffect(() => {
    if (notesRef.current && app?.notes && isNotesCollapsed) {
      const hasOverflow = notesRef.current.scrollHeight > notesRef.current.clientHeight;
      setIsNotesCollapsible(hasOverflow);
    }
  }, [app?.notes, isNotesCollapsed]);

  if (!app) {
    return (
      <NotFound 
        setActiveTab={setActiveTab} 
        setSelectedJobId={setSelectedJobId}
        user={db.getCurrentUser()}
        title="Application Not Found"
        description="This job application may have been permanently removed or the link is invalid."
        isMissingJob={true}
      />
    );
  }

  const handleDelete = () => {
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = () => {
    isDeletingLocally.current = true;
    db.deleteApplication(app.id);
    setShowDeleteModal(false);
    
    // Navigate away
    setActiveTab('applications');
    setSelectedJobId(null);

    const jobName = app.companyName 
      ? `${app.companyName} - ${app.role || 'Position unassigned'}` 
      : (app.role || 'Application');

    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    const message = isOffline
      ? `'${jobName}' marked for deletion. Will sync when online.`
      : `'${jobName}' deleted`;

    // Trigger undo toast
    window.dispatchEvent(new CustomEvent('applytrack_toast', {
      detail: {
        message,
        action: 'Undo',
        onAction: () => {
          db.undoDelete();
        }
      }
    }));
  };

  const handleAttachmentClick = (file, type) => {
    if (type === 'pdf') {
      setActivePdfFile(file);
    }
  };

  // Status Badge styling helper
  const getStatusColor = (status) => {
    switch (status) {
      case 'Applied': return '#FFB300';
      case 'Saved': return '#78909C';
      case 'Interview': return '#4CAF50';
      case 'Offer': return '#1E88E5';
      case 'Rejected': return '#E53935';
      default: return 'var(--text-secondary)';
    }
  };

  const getHrefUrl = (rawUrl) => {
    const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    if (!trimmed) return undefined;
    if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
      return undefined;
    }
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return undefined;
      }
      return parsed.href;
    } catch {
      return undefined;
    }
  };

  const formatMetadataDate = (timestamp) => {
    if (!timestamp) return 'Unrecorded';
    return new Date(timestamp).toLocaleString(undefined, {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  return (
    <div className="content-container animate-fade-in">
      <div className="detail-container">
        
        {/* Navigation Toolbar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <button onClick={() => setActiveTab('applications')} className="job-card-action-btn" title="Back to list">
            <ChevronIcon direction="left" style={{ width: '24px', height: '24px' }} />
          </button>
          
          <div style={{ display: 'flex', gap: '10px' }}>
            <button 
              onClick={() => setActiveTab('edit-job')} 
              className="btn-secondary" 
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px' }}
            >
              <EditIcon style={{ width: '16px', height: '16px' }} />
              <span>Edit</span>
            </button>
            <button 
              onClick={handleDelete} 
              className="btn-danger" 
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px' }}
            >
              <DeleteIcon style={{ width: '16px', height: '16px' }} />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {app.isPendingDelete && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 14px',
            backgroundColor: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '8px',
            color: 'var(--error-red, #ef4444)',
            fontSize: '0.85rem',
            fontWeight: 600,
            marginBottom: '16px'
          }}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
            <span>This application is marked for deletion and will be removed once reconnected to the internet.</span>
          </div>
        )}

        {/* Card 1: Detail Header Card */}
        <div className="card-base detail-header-card">
          <div className="detail-header-left">
            <div className="detail-icon-wrapper">
              <WorkIcon style={{ width: '28px', height: '28px', color: 'var(--brand-primary)' }} />
            </div>
            <div className="detail-info-group">
              <h2 className="detail-role-title">
                {app.role || "Position unassigned"}
              </h2>
              <span className="detail-company-subtitle">
                {app.companyName || "Unknown Company"}
              </span>
            </div>
          </div>

          <div className="detail-status-section">
            <span className="detail-status-label">Status</span>
            <span 
              className="detail-status-pill"
              style={{ 
                color: getStatusColor(app.status),
                borderColor: getStatusColor(app.status),
                backgroundColor: `${getStatusColor(app.status)}10` // 10% alpha tint
              }}
            >
              {app.status}
            </span>
          </div>
        </div>

        {/* Card 2: Collapsible Job Description */}
        <div className="card-base collapsible-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <InfoIcon style={{ width: '20px', height: '20px', color: 'var(--brand-primary)' }} />
              <span>Job Description</span>
            </h3>
            {app.jobDescription && app.jobDescription.trim() && (
              <CopyIconButton text={app.jobDescription} ariaLabel="Copy job description" />
            )}
          </div>
          <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%', marginBottom: '12px' }}></div>
          <div 
            ref={descRef}
            className={`collapsible-content ${isCollapsed ? 'collapsed' : ''}`}
          >
            {app.jobDescription ? (
              app.jobDescription.trim().toLowerCase().startsWith('http://') || app.jobDescription.trim().toLowerCase().startsWith('https://') ? (
                <a 
                  href={app.jobDescription.trim()} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  style={{ textDecoration: 'underline', color: 'var(--link-blue)', wordBreak: 'break-all' }}
                >
                  {app.jobDescription}
                </a>
              ) : (
                app.jobDescription
              )
            ) : (
              <span style={{ fontStyle: 'italic', color: 'var(--text-secondary)', opacity: 0.8 }}>
                No job description has been recorded. You can add one by editing this application.
              </span>
            )}
          </div>
          {isDescCollapsible && app.jobDescription && (
            <button onClick={() => setIsCollapsed(!isCollapsed)} className="collapsible-toggle-btn">
              <span>{isCollapsed ? 'Show More' : 'Show Less'}</span>
              <ChevronIcon direction={isCollapsed ? 'down' : 'up'} style={{ width: '16px', height: '16px' }} />
            </button>
          )}
        </div>

        {/* Card 3: Personal Notes */}
        <div className="card-base notes-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <NotesIcon style={{ width: '20px', height: '20px', color: 'var(--brand-primary)' }} />
              <span>Personal Notes</span>
            </h3>
            {app.notes && app.notes.trim() && (
              <CopyIconButton text={app.notes} ariaLabel="Copy personal notes" />
            )}
          </div>
          <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%', marginBottom: '12px' }}></div>

          <div 
            ref={notesRef}
            className={`notes-display-area ${isNotesCollapsed ? 'collapsed' : ''}`}
            style={{ cursor: 'default' }}
          >
            {app.notes ? (
              app.notes
            ) : (
              <span className="notes-placeholder" style={{ fontStyle: 'italic' }}>
                No personal notes have been recorded. You can add notes by editing this application.
              </span>
            )}
          </div>
              {isNotesCollapsible && app.notes && (
                <button 
                  onClick={() => setIsNotesCollapsed(!isNotesCollapsed)} 
                  className="collapsible-toggle-btn"
                  style={{ padding: '4px 8px', marginTop: '4px' }}
                >
                  <span>{isNotesCollapsed ? 'Show More' : 'Show Less'}</span>
                  <ChevronIcon direction={isNotesCollapsed ? 'down' : 'up'} style={{ width: '16px', height: '16px' }} />
                </button>
              )}
        </div>

        {/* Card 4: Platform Details Card */}
        <div className="card-base platform-details-card" style={{ padding: '24px' }}>
          <h3 className="section-title" style={{ marginBottom: '12px' }}>Platform Details</h3>
          <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%', marginBottom: '12px' }}></div>
          
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <InfoRow label="Platform" value={app.platform?.trim() || "Other"} />
            {(() => {
              const trimmedUrl = app.url?.trim() || '';
              const safeHref = getHrefUrl(trimmedUrl);
              return (
                <InfoRow
                  label="URL"
                  value={trimmedUrl || "Not specified"}
                  isLink={Boolean(safeHref)}
                  href={safeHref}
                />
              );
            })()}
            {app.email && (
              <InfoRow 
                label="Contact Email" 
                value={app.email} 
                isLink={true} 
                href={`mailto:${app.email}`} 
              />
            )}
          </div>
        </div>

        {/* Card 5: Documents & Attachments */}
        {((app.resume) || (app.coverLetter) || (app.additionalDocument) || (app.screenshots && app.screenshots.length > 0)) && (
          <div className="card-base" style={{ padding: '24px' }}>
            <h3 className="section-title" style={{ marginBottom: '12px' }}>Documents & Attachments</h3>
            <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%', marginBottom: '12px' }}></div>
            <div className="file-upload-slots" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {/* Resume */}
              {app.resume && (
                <div 
                  className="file-slot" 
                  style={{ 
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    borderRadius: 'var(--border-radius-sm)',
                    border: '1px dashed var(--brand-outline)',
                    backgroundColor: 'var(--bg-surface-variant)',
                    gap: '12px'
                  }}
                  onClick={() => handleAttachmentClick(app.resume, 'pdf')}
                >
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text-primary)' }}>Resume / CV</div>
                    <span style={{ 
                      fontSize: '0.75rem', 
                      color: 'var(--brand-primary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      display: 'block',
                      maxWidth: '100%'
                    }}>
                      {app.resume.originalName}
                    </span>
                  </div>
                  <div 
                    style={{ 
                      padding: '6px 12px', 
                      borderRadius: '8px', 
                      backgroundColor: 'rgba(47, 58, 74, 0.08)', 
                      color: 'var(--brand-primary)', 
                      fontSize: '0.75rem', 
                      fontWeight: 700,
                      flexShrink: 0
                    }}
                  >
                    View
                  </div>
                </div>
              )}

              {app.resume && ((app.coverLetter) || (app.additionalDocument)) && (
                <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%' }}></div>
              )}

              {/* Cover Letter */}
              {app.coverLetter && (
                <div 
                  className="file-slot" 
                  style={{ 
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    borderRadius: 'var(--border-radius-sm)',
                    border: '1px dashed var(--brand-outline)',
                    backgroundColor: 'var(--bg-surface-variant)',
                    gap: '12px'
                  }}
                  onClick={() => handleAttachmentClick(app.coverLetter, 'pdf')}
                >
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text-primary)' }}>Cover Letter</div>
                    <span style={{ 
                      fontSize: '0.75rem', 
                      color: 'var(--brand-primary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      display: 'block',
                      maxWidth: '100%'
                    }}>
                      {app.coverLetter.originalName}
                    </span>
                  </div>
                  <div 
                    style={{ 
                      padding: '6px 12px', 
                      borderRadius: '8px', 
                      backgroundColor: 'rgba(47, 58, 74, 0.08)', 
                      color: 'var(--brand-primary)', 
                      fontSize: '0.75rem', 
                      fontWeight: 700,
                      flexShrink: 0
                    }}
                  >
                    View
                  </div>
                </div>
              )}

              {app.coverLetter && app.additionalDocument && (
                <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%' }}></div>
              )}

              {/* Additional Document */}
              {app.additionalDocument && (
                <div 
                  className="file-slot" 
                  style={{ 
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    borderRadius: 'var(--border-radius-sm)',
                    border: '1px dashed var(--brand-outline)',
                    backgroundColor: 'var(--bg-surface-variant)',
                    gap: '12px'
                  }}
                  onClick={() => handleAttachmentClick(app.additionalDocument, 'pdf')}
                >
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text-primary)' }}>Additional Document</div>
                    <span style={{ 
                      fontSize: '0.75rem', 
                      color: 'var(--brand-primary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      display: 'block',
                      maxWidth: '100%'
                    }}>
                      {app.additionalDocument.originalName}
                    </span>
                  </div>
                  <div 
                    style={{ 
                      padding: '6px 12px', 
                      borderRadius: '8px', 
                      backgroundColor: 'rgba(47, 58, 74, 0.08)', 
                      color: 'var(--brand-primary)', 
                      fontSize: '0.75rem', 
                      fontWeight: 700,
                      flexShrink: 0
                    }}
                  >
                    View
                  </div>
                </div>
              )}

              {/* Screenshots list in Android-style grid */}
              {app.screenshots && app.screenshots.length > 0 && (
                <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%', marginBottom: '8px' }}></div>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                    Screenshots / Additional Images
                  </div>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                    {app.screenshots.map((shot, index) => (
                      <div 
                        key={index}
                        onClick={() => {
                          setActiveImageIndex(index);
                        }}
                        style={{
                          width: '70px',
                          height: '70px',
                          borderRadius: '8px',
                          border: '1px solid var(--brand-outline)',
                          overflow: 'hidden',
                          cursor: 'pointer',
                          transition: 'transform var(--transition-fast)'
                        }}
                        className="screenshot-thumbnail-hover"
                      >
                        <ThumbnailImage 
                          src={shot.url || shot.dataUrl} 
                          alt={`Screenshot ${index + 1}`} 
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          </div>
        )}

        {/* Card 5: Stepper Timeline */}
        <div className="card-base timeline-card">
          <h3 className="section-title" style={{ marginBottom: '12px' }}>Status History Timeline</h3>
          <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%', marginBottom: '12px' }}></div>
          <div className="timeline-list">
            {(() => {
              const historyEntries = app.statusHistory && app.statusHistory.length > 0
                ? app.statusHistory
                : [{ status: app.status, timestamp: app.createdAt }];
              
              return [...historyEntries].reverse().map((history, idx) => (
                <div key={idx} className="timeline-item">
                  <div className="timeline-node" style={{ borderColor: getStatusColor(history.status) }}></div>
                  <div className="timeline-content">
                    <span className="timeline-status">{history.status}</span>
                    <span className="timeline-time">
                      {new Date(history.timestamp).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric'
                      })}
                    </span>
                  </div>
                </div>
              ));
            })()}
          </div>
        </div>

        {/* Card 7: Metadata Card */}
        <div className="card-base metadata-card" style={{ padding: '24px' }}>
          <h3 className="section-title" style={{ marginBottom: '12px' }}>Metadata</h3>
          <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%', marginBottom: '12px' }}></div>
          
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <InfoRow label="Created Time" value={formatMetadataDate(app.createdAt)} />
            <InfoRow label="Last Updated" value={formatMetadataDate(app.updatedAt || app.createdAt)} />
          </div>
        </div>

      </div>

      {/* OVERLAY VIEWERS */}
      {activeImageIndex !== null && app.screenshots && createPortal(
        <ImageViewer 
          files={app.screenshots} 
          initialIndex={activeImageIndex} 
          onClose={() => setActiveImageIndex(null)} 
        />,
        document.body
      )}
      {activePdfFile && createPortal(
        <PDFViewer file={activePdfFile} onClose={() => setActivePdfFile(null)} />,
        document.body
      )}
      {showDeleteModal && createPortal(
        <ConfirmationModal 
          title="Delete Application"
          message={`Are you sure you want to delete ${app.role || 'this application'}? This action cannot be undone.`}
          confirmLabel="Delete"
          isDestructive={true}
          onConfirm={handleConfirmDelete}
          onCancel={() => setShowDeleteModal(false)}
        />,
        document.body
      )}
      {showRemoteDeleteModal && createPortal(
        <ConfirmationModal 
          title="Application Deleted"
          message="This job application has been deleted from another device"
          confirmLabel="Go to Applications"
          hideCancel={true}
          onConfirm={() => {
            setShowRemoteDeleteModal(false);
            setActiveTab('applications');
            setSelectedJobId(null);
          }}
        />,
        document.body
      )}
    </div>
  );
}
