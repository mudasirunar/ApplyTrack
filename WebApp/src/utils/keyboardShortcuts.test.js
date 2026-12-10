import { describe, it, expect, afterEach } from 'vitest';
import {
  isEditableTarget,
  hasDisallowedModifiers,
  isPrimaryModifier,
  hasOpenModalOverlay,
} from './keyboardShortcuts';

function mockElement(tagName, { contentEditable = null, role = null, closestMatch = false, isContentEditable = false } = {}) {
  return {
    tagName,
    isContentEditable,
    getAttribute(attr) {
      if (attr === 'contenteditable') return contentEditable;
      if (attr === 'role') return role;
      return null;
    },
    closest() {
      return closestMatch ? {} : null;
    },
  };
}

describe('keyboardShortcuts utilities', () => {
  const originalDocument = globalThis.document;

  afterEach(() => {
    if (originalDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = originalDocument;
    }
  });

  describe('isEditableTarget', () => {
    it('returns true for input, textarea, and select elements', () => {
      expect(isEditableTarget(mockElement('INPUT'))).toBe(true);
      expect(isEditableTarget(mockElement('TEXTAREA'))).toBe(true);
      expect(isEditableTarget(mockElement('SELECT'))).toBe(true);
    });

    it('returns true for contentEditable elements and nested children', () => {
      expect(isEditableTarget(mockElement('DIV', { contentEditable: 'true' }))).toBe(true);
      expect(isEditableTarget(mockElement('DIV', { isContentEditable: true }))).toBe(true);
      expect(isEditableTarget(mockElement('SPAN', { closestMatch: true }))).toBe(true);
    });

    it('returns true for ARIA textbox/searchbox/combobox roles', () => {
      expect(isEditableTarget(mockElement('DIV', { role: 'textbox' }))).toBe(true);
      expect(isEditableTarget(mockElement('DIV', { role: 'searchbox' }))).toBe(true);
      expect(isEditableTarget(mockElement('DIV', { role: 'combobox' }))).toBe(true);
    });

    it('returns false for regular non-editable elements and null', () => {
      expect(isEditableTarget(mockElement('BUTTON'))).toBe(false);
      expect(isEditableTarget(mockElement('DIV'))).toBe(false);
      expect(isEditableTarget(null)).toBe(false);
      expect(isEditableTarget(undefined)).toBe(false);
    });
  });

  describe('hasDisallowedModifiers', () => {
    it('returns false when no modifiers are pressed', () => {
      expect(hasDisallowedModifiers({ ctrlKey: false, metaKey: false, altKey: false, shiftKey: false })).toBe(false);
    });

    it('returns true when ctrl, meta, alt, or shift is pressed by default', () => {
      expect(hasDisallowedModifiers({ ctrlKey: true, metaKey: false, altKey: false, shiftKey: false })).toBe(true);
      expect(hasDisallowedModifiers({ ctrlKey: false, metaKey: true, altKey: false, shiftKey: false })).toBe(true);
      expect(hasDisallowedModifiers({ ctrlKey: false, metaKey: false, altKey: true, shiftKey: false })).toBe(true);
      expect(hasDisallowedModifiers({ ctrlKey: false, metaKey: false, altKey: false, shiftKey: true })).toBe(true);
    });

    it('allows shift when allowShift is true (e.g. ? shortcut)', () => {
      expect(hasDisallowedModifiers({ ctrlKey: false, metaKey: false, altKey: false, shiftKey: true }, { allowShift: true })).toBe(false);
      expect(hasDisallowedModifiers({ ctrlKey: true, metaKey: false, altKey: false, shiftKey: true }, { allowShift: true })).toBe(true);
    });
  });

  describe('isPrimaryModifier', () => {
    it('returns true for Cmd or Ctrl without Alt/Shift', () => {
      expect(isPrimaryModifier({ metaKey: true, ctrlKey: false, altKey: false, shiftKey: false })).toBe(true);
      expect(isPrimaryModifier({ metaKey: false, ctrlKey: true, altKey: false, shiftKey: false })).toBe(true);
    });

    it('returns false when Alt or Shift is also held or no primary modifier is pressed', () => {
      expect(isPrimaryModifier({ metaKey: true, ctrlKey: false, altKey: true, shiftKey: false })).toBe(false);
      expect(isPrimaryModifier({ metaKey: false, ctrlKey: true, altKey: false, shiftKey: true })).toBe(false);
      expect(isPrimaryModifier({ metaKey: false, ctrlKey: false, altKey: false, shiftKey: false })).toBe(false);
    });
  });

  describe('hasOpenModalOverlay', () => {
    it('detects mounted modal and viewer overlays safely in node or browser', () => {
      delete globalThis.document;
      expect(hasOpenModalOverlay()).toBe(false);

      globalThis.document = { querySelector: () => null };
      expect(hasOpenModalOverlay()).toBe(false);

      globalThis.document = { querySelector: (sel) => (sel.includes('.modal-overlay') ? {} : null) };
      expect(hasOpenModalOverlay()).toBe(true);
    });
  });
});
