import React from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from './Icons';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { isMacPlatform, useEscapeKey } from '../utils/keyboardShortcuts';
import './KeyboardShortcutsModal.css';

function KeyCombo({ keys }) {
  return (
    <span className="shortcuts-key-combo">
      {keys.map((key, index) => (
        <React.Fragment key={`${key}-${index}`}>
          {index > 0 && <span className="shortcuts-key-plus">+</span>}
          <kbd className="shortcuts-kbd">{key}</kbd>
        </React.Fragment>
      ))}
    </span>
  );
}

export default function KeyboardShortcutsModal({ isOpen, onClose }) {
  useBodyScrollLock(isOpen);
  useEscapeKey(onClose, isOpen);

  if (!isOpen) return null;

  const isMac = isMacPlatform();
  const modKey = isMac ? '⌘' : 'Ctrl';
  const deleteKey = isMac ? '⌫' : 'Del';

  const sections = [
    {
      title: 'Navigation',
      items: [
        { label: 'Go to Dashboard', combos: [['1']] },
        { label: 'Go to Applications', combos: [['2']] },
        { label: 'Go to Settings', combos: [['3']] },
        { label: 'Search applications', combos: [['/'], [modKey, 'K']] },
      ],
    },
    {
      title: 'Actions',
      items: [
        { label: 'New application (Dashboard / Applications)', combos: [['N']] },
        { label: 'Edit application (Job Detail)', combos: [['E']] },
        { label: 'Delete application (Job Detail)', combos: [[modKey, deleteKey]] },
        { label: 'Save application (Add / Edit Job)', combos: [[modKey, 'S']] },
      ],
    },
    {
      title: 'General',
      items: [
        { label: 'Close modal or unfocus search', combos: [['Esc']] },
        { label: 'Show or hide keyboard shortcuts', combos: [['?']] },
      ],
    },
  ];

  const modalContent = (
    <div
      className="modal-overlay shortcuts-modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
    >
      <div
        className="modal-content-card shortcuts-modal-card animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shortcuts-modal-header">
          <div>
            <h3 id="shortcuts-modal-title" className="shortcuts-modal-title">
              Keyboard Shortcuts
            </h3>
            <p className="shortcuts-modal-subtitle">
              Navigate ApplyTrack faster without leaving the keyboard.
            </p>
          </div>
          <button
            type="button"
            className="shortcuts-modal-close-btn"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            title="Close (Esc)"
          >
            <CloseIcon style={{ width: '18px', height: '18px' }} />
          </button>
        </div>

        <div className="shortcuts-modal-body">
          {sections.map((section) => (
            <div key={section.title} className="shortcuts-section">
              <div className="shortcuts-section-title">{section.title}</div>
              <div className="shortcuts-list">
                {section.items.map((item) => (
                  <div key={item.label} className="shortcuts-row">
                    <span className="shortcuts-label">{item.label}</span>
                    <span className="shortcuts-combos">
                      {item.combos.map((combo, idx) => (
                        <React.Fragment key={idx}>
                          {idx > 0 && <span className="shortcuts-or">or</span>}
                          <KeyCombo keys={combo} />
                        </React.Fragment>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
