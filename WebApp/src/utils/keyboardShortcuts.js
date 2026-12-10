import { useEffect } from 'react';

/**
 * Returns true if the current client platform is macOS or iOS.
 */
export function isMacPlatform() {
  if (typeof navigator === 'undefined') return false;
  const platform = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '';
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/**
 * Returns true if the keyboard event originated from an editable element
 * (input, textarea, select, contentEditable, or ARIA text input roles).
 */
export function isEditableTarget(target) {
  if (!target || typeof target !== 'object') return false;

  const tagName = (target.tagName || '').toUpperCase();
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }

  if (target.isContentEditable) {
    return true;
  }

  if (typeof target.getAttribute === 'function') {
    const contentEditable = target.getAttribute('contenteditable');
    if (contentEditable === '' || contentEditable === 'true') {
      return true;
    }
    const role = (target.getAttribute('role') || '').toLowerCase();
    if (role === 'textbox' || role === 'combobox' || role === 'searchbox') {
      return true;
    }
  }

  if (typeof target.closest === 'function') {
    if (target.closest('[contenteditable="true"], [contenteditable=""], [role="textbox"], [role="combobox"], [role="searchbox"]')) {
      return true;
    }
  }

  return false;
}

/**
 * Returns true if modifier keys are held that should suppress single-key shortcuts.
 */
export function hasDisallowedModifiers(event, { allowShift = false } = {}) {
  if (!event) return true;
  if (event.ctrlKey || event.metaKey || event.altKey) return true;
  if (!allowShift && event.shiftKey) return true;
  return false;
}

/**
 * Returns true when Cmd (macOS) or Ctrl (Windows/Linux) is pressed alone
 * without Alt or Shift.
 */
export function isPrimaryModifier(event) {
  if (!event) return false;
  return (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey;
}

/**
 * Returns true if any modal or media viewer overlay is currently mounted in the DOM.
 */
export function hasOpenModalOverlay() {
  if (typeof document === 'undefined') return false;
  return Boolean(document.querySelector('.modal-overlay, .viewer-modal-overlay'));
}

/**
 * Calls `onEscape` when the user presses Escape while `enabled` is true.
 */
export function useEscapeKey(onEscape, enabled = true) {
  useEffect(() => {
    if (!enabled || typeof onEscape !== 'function') return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onEscape();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onEscape, enabled]);
}
