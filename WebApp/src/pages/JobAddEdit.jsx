import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { db } from '../utils/db';
import { extractJobFromUrl, formatExtractedFieldsSummary } from '../utils/jobExtractorClient';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { useEscapeKey, isPrimaryModifier, hasOpenModalOverlay } from '../utils/keyboardShortcuts';
import { 
  getLocalDateString, 
  parseLocalDateStringToTimestamp, 
  ymdToDmy, 
  dmyToYmd 
} from '../utils/dateUtils';
import { ChevronIcon, FileIcon, DeleteIcon } from '../components/Icons';
import PDFViewer from '../components/PDFViewer';
import ImageViewer from '../components/ImageViewer';
import NotFound from './NotFound';
import './JobAddEdit.css';

function ConfirmationModal({ title, message, confirmLabel, cancelLabel = 'Cancel', isDestructive, onConfirm, onCancel, hideCancel = false }) {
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
              {cancelLabel}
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


function DatePickerField({ value, onChange, placeholder = "dd/mm/yyyy", className = "form-input", style = {}, disabled = false }) {
  const [tempText, setTempText] = useState('');

  useEffect(() => {
    if (value) {
      setTempText(ymdToDmy(value));
    } else {
      setTempText('');
    }
  }, [value]);

  const handleTextChange = (e) => {
    let inputVal = e.target.value;
    
    // Auto-format dd/mm/yyyy as they type
    let clean = inputVal.replace(/[^0-9]/g, '');
    if (clean.length > 8) clean = clean.substring(0, 8);
    
    let formatted = '';
    if (clean.length > 0) {
      formatted += clean.substring(0, 2);
    }
    if (clean.length > 2) {
      formatted += '/' + clean.substring(2, 4);
    }
    if (clean.length > 4) {
      formatted += '/' + clean.substring(4, 8);
    }
    
    setTempText(formatted);

    const ymd = dmyToYmd(formatted);
    if (ymd) {
      onChange(ymd);
    } else if (formatted === '') {
      onChange('');
    }
  };

  const handleNativeChange = (e) => {
    const ymd = e.target.value;
    onChange(ymd);
  };

  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: '100%' }}>
      <input
        type="text"
        placeholder={placeholder}
        className={className}
        style={{ ...style, width: '100%', paddingRight: '40px', boxSizing: 'border-box' }}
        value={tempText}
        onChange={handleTextChange}
        disabled={disabled}
      />
      
      <div 
        style={{ 
          position: 'absolute', 
          right: '12px', 
          top: '50%', 
          transform: 'translateY(-50%)', 
          width: '20px', 
          height: '20px', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          color: 'var(--text-secondary)',
          pointerEvents: 'none',
          opacity: 0.7
        }}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
          <path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2zm-7 3h5v5h-5z"/>
        </svg>
      </div>

      <input
        type="date"
        value={value || ''}
        onChange={handleNativeChange}
        disabled={disabled}
        style={{
          position: 'absolute',
          right: '8px',
          top: '50%',
          transform: 'translateY(-50%)',
          width: '28px',
          height: '28px',
          opacity: 0,
          cursor: disabled ? 'not-allowed' : 'pointer',
          pointerEvents: disabled ? 'none' : 'auto'
        }}
      />
    </div>
  );
}



function getAttachmentSnapshotKey(att) {
  if (!att) return '';
  return `${att.fileName || ''}|${att.originalName || ''}`;
}

function buildFormSnapshot({
  role,
  companyName,
  platformSelect,
  customPlatformName,
  email,
  url,
  status,
  createdAt,
  jobDescription,
  notes,
  resume,
  coverLetter,
  additionalDocument,
  screenshots
}) {
  return JSON.stringify({
    role: (role || '').trim(),
    companyName: (companyName || '').trim(),
    platformSelect: platformSelect || 'LinkedIn',
    customPlatformName: platformSelect === 'Other' ? (customPlatformName || '').trim() : '',
    email: platformSelect === 'Email' ? (email || '').trim() : '',
    url: (url || '').trim(),
    status: status || 'Applied',
    createdAt: createdAt || '',
    jobDescription: (jobDescription || '').trim(),
    notes: (notes || '').trim(),
    resume: getAttachmentSnapshotKey(resume),
    coverLetter: getAttachmentSnapshotKey(coverLetter),
    additionalDocument: getAttachmentSnapshotKey(additionalDocument),
    screenshots: (Array.isArray(screenshots) ? screenshots : []).map(getAttachmentSnapshotKey)
  });
}

export default function JobAddEdit({ jobId, setActiveTab, setSelectedJobId, editSource }) {
  const isEditMode = !!jobId;
  const initialApp = React.useMemo(() => (isEditMode ? db.getApplicationById(jobId) : null), [jobId, isEditMode]);
  const hasLoadedOnce = React.useRef(!!initialApp);

  const [isSaving, setIsSaving] = useState(false);

  // Cmd/Ctrl + S submits the job form cleanly without opening the browser Save Page dialog
  useEffect(() => {
    const handleSaveShortcut = (event) => {
      if (isPrimaryModifier(event) && event.key.toLowerCase() === 's') {
        if (isSaving || hasOpenModalOverlay()) return;
        event.preventDefault();
        const form = document.getElementById('job-add-edit-form');
        if (form && typeof form.requestSubmit === 'function') {
          form.requestSubmit();
        }
      }
    };
    window.addEventListener('keydown', handleSaveShortcut);
    return () => window.removeEventListener('keydown', handleSaveShortcut);
  }, [isSaving]);
  const [quickFillUrl, setQuickFillUrl] = useState(() => initialApp?.url || '');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractFeedback, setExtractFeedback] = useState(null);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Form Fields State (initialized synchronously from cached application data)
  const [companyName, setCompanyName] = useState(() => initialApp?.companyName || '');
  const [role, setRole] = useState(() => initialApp?.role || '');
  const [platformSelect, setPlatformSelect] = useState(() => {
    if (!initialApp?.platform) return 'LinkedIn';
    const plat = String(initialApp.platform).trim();
    const standardPlatforms = ['LinkedIn', 'Indeed', 'Email', 'Website', 'Other'];
    const matched = standardPlatforms.find(sp => sp.toLowerCase() === plat.toLowerCase());
    return matched || 'Other';
  });
  const [customPlatformName, setCustomPlatformName] = useState(() => {
    if (!initialApp?.platform) return '';
    const plat = String(initialApp.platform).trim();
    const standardPlatforms = ['LinkedIn', 'Indeed', 'Email', 'Website', 'Other'];
    const matched = standardPlatforms.find(sp => sp.toLowerCase() === plat.toLowerCase());
    return matched ? '' : plat;
  });
  const [status, setStatus] = useState(() => initialApp?.status || 'Applied');
  const [createdAt, setCreatedAt] = useState(() => {
    if (!initialApp) return getLocalDateString();
    const lastStatusTimestamp = (Array.isArray(initialApp.statusHistory) && initialApp.statusHistory.length > 0)
      ? initialApp.statusHistory[initialApp.statusHistory.length - 1]?.timestamp || initialApp.createdAt
      : initialApp.createdAt;
    return getLocalDateString(lastStatusTimestamp);
  });
  const [jobDescription, setJobDescription] = useState(() => initialApp?.jobDescription || '');
  const [notes, setNotes] = useState(() => initialApp?.notes || '');
  const [url, setUrl] = useState(() => initialApp?.url || '');
  const [email, setEmail] = useState(() => initialApp?.email || '');
  
  // Attachments State
  const [resume, setResume] = useState(() => initialApp?.resume || null);
  const [coverLetter, setCoverLetter] = useState(() => initialApp?.coverLetter || null);
  const [additionalDocument, setAdditionalDocument] = useState(() => initialApp?.additionalDocument || null);
  const [screenshots, setScreenshots] = useState(() => (Array.isArray(initialApp?.screenshots) ? initialApp.screenshots : []));
  const [showRemoteDeleteModal, setShowRemoteDeleteModal] = useState(false);
  const [showDiscardModal, setShowDiscardModal] = useState(false);
  const [activePdfFile, setActivePdfFile] = useState(null);
  const [activeImageIndex, setActiveImageIndex] = useState(null);

  const currentSnapshot = buildFormSnapshot({
    role,
    companyName,
    platformSelect,
    customPlatformName,
    email,
    url,
    status,
    createdAt,
    jobDescription,
    notes,
    resume,
    coverLetter,
    additionalDocument,
    screenshots
  });
  const initialSnapshotRef = React.useRef(currentSnapshot);
  const hasUnsavedChanges = currentSnapshot !== initialSnapshotRef.current;

  // Sync state if application updates or is deleted remotely
  useEffect(() => {
    const loadData = () => {
      if (isEditMode) {
        const app = db.getApplicationById(jobId);
        if (app) {
          hasLoadedOnce.current = true;
          setCompanyName(app.companyName || '');
          setRole(app.role || '');
          
          const plat = app.platform ? String(app.platform).trim() : '';
          const standardPlatforms = ['LinkedIn', 'Indeed', 'Email', 'Website', 'Other'];
          const matched = standardPlatforms.find(sp => sp.toLowerCase() === plat.toLowerCase());
          if (matched) {
            setPlatformSelect(matched);
            setCustomPlatformName('');
          } else {
            setPlatformSelect('Other');
            setCustomPlatformName(plat);
          }

          setStatus(app.status || 'Applied');
          const lastStatusTimestamp = (Array.isArray(app.statusHistory) && app.statusHistory.length > 0)
            ? app.statusHistory[app.statusHistory.length - 1]?.timestamp || app.createdAt
            : app.createdAt;
          setCreatedAt(getLocalDateString(lastStatusTimestamp));
          setJobDescription(app.jobDescription || '');
          setNotes(app.notes || '');
          setUrl(app.url || '');
          setEmail(app.email || '');
          const loadedCreatedAt = getLocalDateString(lastStatusTimestamp);
          const loadedResume = app.resume || null;
          const loadedCoverLetter = app.coverLetter || null;
          const loadedAdditionalDoc = app.additionalDocument || null;
          const loadedScreenshots = Array.isArray(app.screenshots) ? app.screenshots : [];
          setResume(loadedResume);
          setCoverLetter(loadedCoverLetter);
          setAdditionalDocument(loadedAdditionalDoc);
          setScreenshots(loadedScreenshots);
          initialSnapshotRef.current = buildFormSnapshot({
            role: app.role || '',
            companyName: app.companyName || '',
            platformSelect: matched || 'Other',
            customPlatformName: matched ? '' : plat,
            email: app.email || '',
            url: app.url || '',
            status: app.status || 'Applied',
            createdAt: loadedCreatedAt,
            jobDescription: app.jobDescription || '',
            notes: app.notes || '',
            resume: loadedResume,
            coverLetter: loadedCoverLetter,
            additionalDocument: loadedAdditionalDoc,
            screenshots: loadedScreenshots
          });
        } else if (hasLoadedOnce.current) {
          // If we successfully loaded the job data but now it's gone, it was deleted!
          setShowRemoteDeleteModal(true);
        }
      }
    };

    window.addEventListener('applytrack_data_change', loadData);
    return () => window.removeEventListener('applytrack_data_change', loadData);
  }, [jobId, isEditMode]);

  const compressImage = (file, callback) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 1000;
        const MAX_HEIGHT = 1000;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.75);
        callback(compressedDataUrl);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

  const handleFileUpload = (e, type) => {
    if (isSaving) return;
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      alert(`File size exceeds the 10MB limit (${(file.size / (1024 * 1024)).toFixed(1)}MB). Please upload a file smaller than 10MB.`);
      e.target.value = '';
      return;
    }

    if (type === 'screenshot') {
      if (!file.type.startsWith('image/')) {
        alert('Please upload an image file only.');
        e.target.value = '';
        return;
      }
      if (screenshots.length >= 3) {
        alert('You can upload a maximum of 3 screenshots/images.');
        e.target.value = '';
        return;
      }
      compressImage(file, (compressedDataUrl) => {
        const attachment = {
          fileName: Math.random().toString(36).substring(2, 11) + '_' + file.name.replace(/\.[^/.]+$/, "") + ".jpg",
          originalName: file.name.replace(/\.[^/.]+$/, "") + ".jpg",
          dataUrl: compressedDataUrl
        };
        setScreenshots(prev => [...prev, attachment]);
      });
      e.target.value = '';
    } else {
      if (file.type !== 'application/pdf') {
        alert('Please upload a PDF document only.');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        const attachment = {
          fileName: Math.random().toString(36).substring(2, 11) + '_' + file.name,
          originalName: file.name,
          dataUrl: event.target.result // Base64 Data URL
        };

        if (type === 'resume') setResume(attachment);
        if (type === 'coverLetter') setCoverLetter(attachment);
        if (type === 'additionalDocument') setAdditionalDocument(attachment);
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    }
  };

  const handleDeleteAttachment = (type, index = null) => {
    if (isSaving) return;
    if (type === 'resume') setResume(null);
    if (type === 'coverLetter') setCoverLetter(null);
    if (type === 'additionalDocument') setAdditionalDocument(null);
    if (type === 'screenshot' && index !== null) {
      setScreenshots(prev => prev.filter((_, idx) => idx !== index));
    }
  };

  const handleAutoFill = async () => {
    if (isExtracting || isSaving) return;
    setIsExtracting(true);
    setExtractFeedback(null);

    const result = await extractJobFromUrl(quickFillUrl);
    setIsExtracting(false);

    if (!result.ok) {
      setExtractFeedback({
        type: 'error',
        title: 'Fetch Failed',
        message: result.error
      });
      return;
    }

    const { data, extractedFields = [], warning, notAJobPosting, usedAi, source } = result;
    const isNonProdEnv =
      import.meta.env.DEV ||
      import.meta.env.VITE_DEPLOY_BRANCH === 'staging' ||
      import.meta.env.VITE_DEPLOY_ENV === 'preview';
    const showAiIndicator = Boolean(isNonProdEnv && usedAi);
    if (data) {
      if (data.role) setRole(data.role);
      if (data.companyName) setCompanyName(data.companyName);
      if (data.jobDescription) setJobDescription(data.jobDescription);
      if (data.url) {
        setUrl(data.url);
        setQuickFillUrl(data.url);
      }
      if (!notAJobPosting && data.platform) {
        const standardPlatforms = ['LinkedIn', 'Indeed', 'Email', 'Website'];
        const matched = standardPlatforms.find((sp) => sp.toLowerCase() === data.platform.toLowerCase());
        if (matched) {
          setPlatformSelect(matched);
          setCustomPlatformName('');
        } else {
          setPlatformSelect('Other');
          const extractedCustom = (data.customPlatformName || '').trim();
          const fallbackPlatform = data.platform.trim();
          setCustomPlatformName(
            extractedCustom || (fallbackPlatform.toLowerCase() === 'other' ? '' : fallbackPlatform)
          );
        }
      }
    }

    const filledSummary = formatExtractedFieldsSummary(extractedFields);
    if (notAJobPosting) {
      setExtractFeedback({
        type: 'warning',
        title: 'Not a Job Posting',
        message: warning || 'This link does not look like a specific job posting. Check the URL or enter details manually.',
        showAiIndicator,
        source
      });
    } else if (warning) {
      setExtractFeedback({
        type: 'warning',
        title: filledSummary ? `Partially Filled (${filledSummary})` : 'Partially Filled',
        message: warning,
        showAiIndicator,
        source
      });
    } else {
      setExtractFeedback({
        type: 'success',
        title: 'Details Fetched',
        message: filledSummary ? `Filled ${filledSummary}. Review below before saving.` : 'Fields updated from link.',
        showAiIndicator,
        source
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);

    const finalPlatform = platformSelect === 'Other' ? (customPlatformName.trim() || 'Other') : platformSelect;
    const finalEmail = platformSelect === 'Email' ? email.trim() : '';

    const originalApp = isEditMode ? db.getApplicationById(jobId) : null;
    const originalTimestamp = originalApp
      ? ((originalApp.statusHistory && originalApp.statusHistory.length > 0)
          ? originalApp.statusHistory[originalApp.statusHistory.length - 1].timestamp
          : originalApp.createdAt)
      : null;

    const appData = {
      companyName: companyName.trim() || null,
      role: role.trim() || null,
      platform: finalPlatform || 'Other',
      status,
      createdAt: parseLocalDateStringToTimestamp(createdAt, originalTimestamp),
      jobDescription: jobDescription.trim() || null,
      notes: notes.trim() || null,
      url: url.trim() || null,
      email: finalEmail || null,
      resume,
      coverLetter,
      additionalDocument,
      screenshots
    };

    try {
      if (isEditMode) {
        await db.updateApplication(jobId, appData);
        // Navigate to previous view
        setActiveTab(editSource || 'job-detail');
      } else {
        await db.addApplication(appData);
        // Reset selected job and go to Applications
        setSelectedJobId(null);
        setActiveTab('applications');
      }
    } catch (err) {
      console.error(err);
      alert('Failed to save application. Please try again.');
      setIsSaving(false);
    }
  };

  const exitForm = () => {
    if (isEditMode) {
      setActiveTab(editSource || 'job-detail');
    } else {
      setActiveTab('applications');
    }
  };

  const handleCancel = () => {
    if (isSaving) return;
    if (hasUnsavedChanges) {
      setShowDiscardModal(true);
      return;
    }
    exitForm();
  };

  // Warn before closing/reloading browser tab when form has unsaved changes
  useEffect(() => {
    if (!hasUnsavedChanges || isSaving) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges, isSaving]);

  // Allow Escape key to trigger Back (with unsaved-changes guard) when no overlay is open
  useEscapeKey(
    () => {
      if (hasOpenModalOverlay()) return;
      handleCancel();
    },
    !isSaving && !showDiscardModal && !showRemoteDeleteModal && !activePdfFile && activeImageIndex === null
  );

  if (isEditMode && !initialApp && !hasLoadedOnce.current) {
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

  return (
    <div className="content-container animate-fade-in">
      <div className="form-container">
        
        {/* Header */}
        <div className="form-header">
          <button onClick={handleCancel} disabled={isSaving} className="job-card-action-btn" title="Back">
            <ChevronIcon direction="left" style={{ width: '24px', height: '24px' }} />
          </button>
          <h2 className="dashboard-greeting" style={{ margin: 0 }}>
            {isEditMode ? 'Edit Application' : 'Add Application'}
          </h2>
        </div>

        <form id="job-add-edit-form" onSubmit={handleSubmit} aria-busy={isSaving} className={`form-grid${isSaving ? ' is-saving' : ''}`} style={{ gap: '20px' }}>
          <fieldset disabled={isSaving} className="form-fieldset-lock">

          {/* Import from URL */}
          <div className="card-base form-card quick-fill-card">
            <div className="quick-fill-header">
              <h3 className="form-card-title" style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
                Import from URL
              </h3>
            </div>
            <p className="quick-fill-subtitle">
              Paste any job link to fill in the details automatically.
            </p>
            <div className="quick-fill-row">
              <input
                type="url"
                value={quickFillUrl}
                onChange={(e) => setQuickFillUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAutoFill();
                  }
                }}
                className="form-input quick-fill-input"
                placeholder="Paste job URL here..."
                disabled={isExtracting || isSaving}
              />
              <button
                type="button"
                onClick={handleAutoFill}
                className="btn-primary quick-fill-btn"
                disabled={isExtracting || isSaving || !quickFillUrl.trim()}
              >
                {isExtracting ? (
                  <>
                    <span className="btn-spinner"></span>
                    <span>Fetching...</span>
                  </>
                ) : (
                  <span>Fetch</span>
                )}
              </button>
            </div>
            {extractFeedback && (
              <div className={`quick-fill-feedback ${extractFeedback.type}`} role="status">
                <div className="quick-fill-feedback-header">
                  <strong className="quick-fill-feedback-title">{extractFeedback.title}</strong>
                  {extractFeedback.showAiIndicator && (
                    <span
                      className="quick-fill-ai-sparkle"
                      title={`Extracted with AI${extractFeedback.source ? ` (${extractFeedback.source})` : ''}`}
                      aria-label="Extracted with AI"
                    >
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                        <path d="M12 2l2.2 6.2L20.5 10l-6.3 1.8L12 18l-2.2-6.2L3.5 10l6.3-1.8L12 2zm7 13l1.1 3.1L23 19l-2.9.9L19 23l-1.1-3.1L15 19l2.9-.9L19 15z" />
                      </svg>
                    </span>
                  )}
                </div>
                <span>{extractFeedback.message}</span>
              </div>
            )}
          </div>

          {/* Card 1: Job Details */}
          <div className="card-base form-card">
            <h3 className="form-card-title">Job Details</h3>
            <div className="form-group">
              <label className="form-label">Role / Position</label>
              <input 
                type="text" 
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="form-input"
                placeholder="e.g. Senior Frontend Engineer"
              />
            </div>
            <div className="form-group" style={{ marginTop: '16px' }}>
              <label className="form-label">Company Name</label>
              <input 
                type="text" 
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="form-input"
                placeholder="e.g. Acme Corp"
              />
            </div>
          </div>

          {/* Card 2: Platform & Date Details */}
          <div className="card-base form-card">
            <h3 className="form-card-title">Platform & Date Details</h3>
            
            <div className="form-group">
              <label className="form-label">Application Platform</label>
              <select
                value={platformSelect}
                onChange={(e) => setPlatformSelect(e.target.value)}
                className="form-select"
              >
                <option value="LinkedIn">LinkedIn</option>
                <option value="Indeed">Indeed</option>
                <option value="Email">Email</option>
                <option value="Website">Website</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {platformSelect === 'Other' && (
              <div className="form-group" style={{ marginTop: '16px' }}>
                <label className="form-label">Platform Name</label>
                <input 
                  type="text" 
                  value={customPlatformName}
                  onChange={(e) => setCustomPlatformName(e.target.value)}
                  className="form-input"
                  placeholder="e.g. Glassdoor, CareerBuilder"
                />
              </div>
            )}

            {platformSelect === 'Email' && (
              <div className="form-group" style={{ marginTop: '16px' }}>
                <label className="form-label">Email Address</label>
                <input 
                  type="email" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="form-input"
                  placeholder="e.g. recruiter@company.com"
                />
              </div>
            )}

            <div className="form-group" style={{ marginTop: '16px' }}>
              <label className="form-label">URL</label>
              <input 
                type="text" 
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="form-input"
                placeholder="e.g. company.com/careers or posting link"
              />
            </div>

            <div className="form-group" style={{ marginTop: '16px' }}>
              <label className="form-label">Current Status</label>
              <select 
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="form-select"
              >
                <option value="Applied">Applied</option>
                <option value="Interview">Interview</option>
                <option value="Offer">Offer</option>
                <option value="Rejected">Rejected</option>
                <option value="Saved">Saved</option>
              </select>
            </div>

            <div className="form-group" style={{ marginTop: '16px' }}>
              <label className="form-label">Status Date</label>
              <DatePickerField 
                value={createdAt}
                onChange={(val) => setCreatedAt(val)}
                className="form-input"
                disabled={isSaving}
              />
            </div>
          </div>

          {/* Card 3: Notes & Description */}
          <div className="card-base form-card">
            <h3 className="form-card-title">Description & Notes</h3>
            <div className="form-group">
              <label className="form-label">Job Description / Posting Link</label>
              <textarea 
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                className="form-textarea"
                placeholder="Paste the job description or link here..."
              />
            </div>
            
            <div className="form-group" style={{ marginTop: '16px' }}>
              <label className="form-label">Personal Notes</label>
              <textarea 
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="form-textarea"
                placeholder="Any thoughts, recruiter names, or specific things to remember..."
              />
            </div>
          </div>

          {/* Card 4: Documents & Attachments */}
          <div className="card-base form-card">
            <h3 className="form-card-title">
              Documents & Attachments <span style={{ fontWeight: 500, fontSize: '0.75rem', color: 'var(--text-secondary)' }}>(Max: 10MB each)</span>
            </h3>
            <div className="file-upload-slots" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {/* Resume slot */}
              <div className="file-slot" style={{ gap: '12px', minWidth: 0 }}>
                <div className="file-slot-info" style={{ flex: 1, minWidth: 0 }}>
                  <FileIcon />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.85rem' }}>Resume / CV</div>
                    {resume ? (
                      <span className="file-slot-filename" style={{ display: 'block', maxWidth: '100%' }}>{resume.originalName}</span>
                    ) : (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>No file attached</span>
                    )}
                  </div>
                </div>
                {resume ? (
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexShrink: 0 }}>
                    <button 
                      type="button" 
                      onClick={() => setActivePdfFile(resume)} 
                      className="btn-secondary" 
                      style={{ padding: '4px 10px', fontSize: '0.75rem', height: '30px' }}
                      title="Preview document"
                    >
                      View
                    </button>
                    <button type="button" onClick={() => handleDeleteAttachment('resume')} className="file-delete-btn" title="Delete attachment">
                      <DeleteIcon />
                    </button>
                  </div>
                ) : (
                  <label className="file-upload-btn" style={{ flexShrink: 0 }}>
                    Upload
                    <input 
                      type="file" 
                      accept="application/pdf" 
                      onChange={(e) => handleFileUpload(e, 'resume')}
                      style={{ display: 'none' }}
                    />
                  </label>
                )}
              </div>

              <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%' }}></div>

              {/* Cover Letter slot */}
              <div className="file-slot" style={{ gap: '12px', minWidth: 0 }}>
                <div className="file-slot-info" style={{ flex: 1, minWidth: 0 }}>
                  <FileIcon />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.85rem' }}>Cover Letter</div>
                    {coverLetter ? (
                      <span className="file-slot-filename" style={{ display: 'block', maxWidth: '100%' }}>{coverLetter.originalName}</span>
                    ) : (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>No file attached</span>
                    )}
                  </div>
                </div>
                {coverLetter ? (
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexShrink: 0 }}>
                    <button 
                      type="button" 
                      onClick={() => setActivePdfFile(coverLetter)} 
                      className="btn-secondary" 
                      style={{ padding: '4px 10px', fontSize: '0.75rem', height: '30px' }}
                      title="Preview document"
                    >
                      View
                    </button>
                    <button type="button" onClick={() => handleDeleteAttachment('coverLetter')} className="file-delete-btn" title="Delete attachment">
                      <DeleteIcon />
                    </button>
                  </div>
                ) : (
                  <label className="file-upload-btn" style={{ flexShrink: 0 }}>
                    Upload
                    <input 
                      type="file" 
                      accept="application/pdf" 
                      onChange={(e) => handleFileUpload(e, 'coverLetter')}
                      style={{ display: 'none' }}
                    />
                  </label>
                )}
              </div>

              <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%' }}></div>

              {/* Additional Document slot */}
              <div className="file-slot" style={{ gap: '12px', minWidth: 0 }}>
                <div className="file-slot-info" style={{ flex: 1, minWidth: 0 }}>
                  <FileIcon />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.85rem' }}>Additional Document</div>
                    {additionalDocument ? (
                      <span className="file-slot-filename" style={{ display: 'block', maxWidth: '100%' }}>{additionalDocument.originalName}</span>
                    ) : (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>No file attached</span>
                    )}
                  </div>
                </div>
                {additionalDocument ? (
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexShrink: 0 }}>
                    <button 
                      type="button" 
                      onClick={() => setActivePdfFile(additionalDocument)} 
                      className="btn-secondary" 
                      style={{ padding: '4px 10px', fontSize: '0.75rem', height: '30px' }}
                      title="Preview document"
                    >
                      View
                    </button>
                    <button type="button" onClick={() => handleDeleteAttachment('additionalDocument')} className="file-delete-btn" title="Delete attachment">
                      <DeleteIcon />
                    </button>
                  </div>
                ) : (
                  <label className="file-upload-btn" style={{ flexShrink: 0 }}>
                    Upload
                    <input 
                      type="file" 
                      accept="application/pdf" 
                      onChange={(e) => handleFileUpload(e, 'additionalDocument')}
                      style={{ display: 'none' }}
                    />
                  </label>
                )}
              </div>

              <div style={{ borderBottom: '1px solid var(--brand-outline)', width: '100%' }}></div>

              {/* Screenshots list in Android-style grid */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Screenshots / Additional Images <span style={{ fontWeight: 500, fontSize: '0.72rem' }}>(Max: 10MB each)</span>
                </div>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                  {screenshots.map((shot, index) => (
                    <div 
                      key={index}
                      onClick={() => { if (!isSaving) setActiveImageIndex(index); }}
                      style={{
                        position: 'relative',
                        width: '70px',
                        height: '70px',
                        borderRadius: '8px',
                        border: '1px solid var(--brand-outline)',
                        overflow: 'hidden',
                        cursor: 'pointer'
                      }}
                      className="screenshot-thumbnail-hover"
                      title="Click to preview image"
                    >
                      <img 
                        src={shot.url || shot.dataUrl} 
                        alt="screenshot" 
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAttachment('screenshot', index);
                        }}
                        style={{
                          position: 'absolute',
                          top: '4px',
                          right: '4px',
                          width: '20px',
                          height: '20px',
                          borderRadius: '50%',
                          backgroundColor: 'rgba(0,0,0,0.6)',
                          color: '#FFFFFF',
                          border: 'none',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          padding: '3px',
                          zIndex: 2
                        }}
                        title="Delete image"
                      >
                        <DeleteIcon style={{ width: '14px', height: '14px', fill: 'currentColor' }} />
                      </button>
                    </div>
                  ))}

                  {screenshots.length < 3 && (
                    <label 
                      style={{
                        width: '70px',
                        height: '70px',
                        borderRadius: '8px',
                        border: '1px dashed var(--brand-primary)',
                        backgroundColor: 'var(--bg-surface-variant)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        cursor: 'pointer',
                        color: 'var(--brand-primary)',
                        fontSize: '0.62rem',
                        fontWeight: 700,
                        textAlign: 'center',
                        padding: '4px'
                      }}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" style={{ lineHeight: 1 }}>
                        <path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/>
                      </svg>
                      <span>Add ({screenshots.length}/3)</span>
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={(e) => handleFileUpload(e, 'screenshot')}
                        style={{ display: 'none' }}
                      />
                    </label>
                  )}
                </div>
              </div>

            </div>
          </div>
          </fieldset>
        </form>
      </div>

      {createPortal(
        <div className="form-actions-bar">
          <div className="form-actions-content">
            <button 
              type="submit" 
              form="job-add-edit-form"
              className="form-submit-btn"
              disabled={isSaving}
            >
              {isSaving ? (
                <>
                  <span className="spinner"></span>
                  <span>{isEditMode ? 'Updating...' : 'Saving...'}</span>
                </>
              ) : (
                <>
                  {!isOnline && (
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" opacity="0.3" />
                      <circle cx="12" cy="12" r="7" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  )}
                  <span>{isEditMode ? 'Update Application' : 'Save Application'}</span>
                </>
              )}
            </button>
            {!isOnline && (
              <div className="offline-save-hint">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, color: 'var(--amber-warning, #f59e0b)' }}>
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span className="offline-hint-desktop">Saved locally. Will sync to cloud once reconnected</span>
                <span className="offline-hint-mobile">Saved locally. Syncs when online.</span>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {showDiscardModal && createPortal(
        <ConfirmationModal
          title="Discard changes?"
          message="You have unsaved changes. Leave without saving?"
          confirmLabel="Discard"
          cancelLabel="Keep Editing"
          isDestructive={true}
          onConfirm={() => {
            setShowDiscardModal(false);
            exitForm();
          }}
          onCancel={() => setShowDiscardModal(false)}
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
          onCancel={() => {}}
        />,
        document.body
      )}

      {activeImageIndex !== null && screenshots && screenshots.length > 0 && createPortal(
        <ImageViewer 
          files={screenshots} 
          initialIndex={activeImageIndex} 
          onClose={() => setActiveImageIndex(null)} 
        />,
        document.body
      )}

      {activePdfFile && createPortal(
        <PDFViewer file={activePdfFile} onClose={() => setActivePdfFile(null)} />,
        document.body
      )}
    </div>
  );
}
