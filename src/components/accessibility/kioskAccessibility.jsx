import React, { createContext, useContext, useEffect, useId, useRef, useState } from 'react';

// Kiosk accessibility options. Each one is applied as a data attribute on <html> so the CSS can respond,
// and is cleared when the customer leaves the kiosk or the kiosk resets for the next customer.
export const ACCESSIBILITY_OPTIONS = [
  { key: 'contrast', attribute: 'a11yContrast', label: 'High contrast', description: 'Black and white with strong outlines.' },
  { key: 'motion', attribute: 'a11yReduceMotion', label: 'Reduce motion', description: 'Turns off animations and sliding effects.' },
  { key: 'font', attribute: 'a11yReadableFont', label: 'Easy-read font', description: 'A plainer font with wider letter spacing.' },
  { key: 'big', attribute: 'a11yBigTargets', label: 'Bigger buttons', description: 'Larger buttons and cards that are easier to tap.' },
  { key: 'sound', attribute: 'a11ySound', label: 'Sound and vibration cues', description: 'A short sound when you add an item, finish, or hit a problem.' }
];

const DEFAULT_SETTINGS = Object.fromEntries(ACCESSIBILITY_OPTIONS.map((option) => [option.key, false]));

// ------------------------------------------------------------------ sound and vibration cues
let soundEnabled = false;
let audioContext = null;
const CUES = {
  add: { notes: [660], vibrate: 40 },
  success: { notes: [523, 659, 784], vibrate: [40, 60, 40] },
  error: { notes: [330, 220], vibrate: [120, 60, 120] }
};

// Plays a short tone sequence and vibrates where supported. Silent unless the customer turned cues on.
export function playCue(type) {
  if (!soundEnabled) return;
  const cue = CUES[type];
  if (!cue) return;
  try {
    if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(cue.vibrate);
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    audioContext = audioContext || new AudioContextClass();
    const start = audioContext.currentTime;
    cue.notes.forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const at = start + index * 0.12;
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.18, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.12);
    });
  } catch {
    // Audio is a convenience; never let it break ordering.
  }
}

// ------------------------------------------------------------------ settings
export function useAccessibilitySettings() {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  useEffect(() => {
    const root = document.documentElement;
    for (const option of ACCESSIBILITY_OPTIONS) {
      if (settings[option.key]) root.dataset[option.attribute] = '';
      else delete root.dataset[option.attribute];
    }
    soundEnabled = settings.sound;
  }, [settings]);
  useEffect(() => () => {
    const root = document.documentElement;
    for (const option of ACCESSIBILITY_OPTIONS) delete root.dataset[option.attribute];
    soundEnabled = false;
  }, []);
  return {
    settings,
    toggle: (key) => setSettings((current) => ({ ...current, [key]: !current[key] })),
    resetAll: () => setSettings(DEFAULT_SETTINGS)
  };
}

// Lets the kiosk page reset every accessibility choice when it starts over for the next customer.
export const KioskAccessibilityContext = createContext({ resetForNextCustomer: () => {} });
export function useKioskAccessibility() {
  return useContext(KioskAccessibilityContext);
}

// ------------------------------------------------------------------ Options panel
export function AccessibilityOptions({ settings, toggle, resetAll }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const wrapper = useRef(null);
  const trigger = useRef(null);
  const activeCount = Object.values(settings).filter(Boolean).length;

  useEffect(() => {
    if (!open) return undefined;
    function dismiss(event) {
      if (event.type === 'keydown' && event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      } else if (event.type === 'pointerdown' && !wrapper.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    window.addEventListener('pointerdown', dismiss);
    window.addEventListener('keydown', dismiss, true);
    return () => {
      window.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', dismiss, true);
    };
  }, [open]);

  return (
    <div className="a11y-options" ref={wrapper}>
      <button
        ref={trigger}
        type="button"
        className="a11y-options-trigger"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>
        <span className="read-aloud-text">Options</span>
        {activeCount > 0 && <span className="a11y-options-count" aria-label={`${activeCount} on`}>{activeCount}</span>}
      </button>
      {open && (
        <div id={panelId} className="a11y-options-panel" role="group" aria-label="Accessibility options">
          <div className="a11y-options-header">
            <h2>Accessibility options</h2>
            <button type="button" className="a11y-options-close" aria-label="Close accessibility options" onClick={() => { setOpen(false); trigger.current?.focus(); }}>×</button>
          </div>
          <ul>
            {ACCESSIBILITY_OPTIONS.map((option) => (
              <li key={option.key}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings[option.key]}
                  className="a11y-switch-row"
                  onClick={() => toggle(option.key)}
                >
                  <span className="a11y-switch-text">
                    <strong>{option.label}</strong>
                    <span>{option.description}</span>
                  </span>
                  <span className="a11y-switch" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="a11y-options-reset" disabled={activeCount === 0} onClick={resetAll}>Turn all off</button>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ "Are you still there?"
export function IdleWarning({ secondsLeft, onStay, onStartOver }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="idle-warning"
      role="alertdialog"
      aria-labelledby="idle-warning-title"
      aria-describedby="idle-warning-text"
      onCancel={(event) => { event.preventDefault(); onStay(); }}
    >
      <h2 id="idle-warning-title">Are you still there?</h2>
      <p id="idle-warning-text">
        To keep your order private, it will be cleared in <strong>{secondsLeft}</strong> {secondsLeft === 1 ? 'second' : 'seconds'} so the kiosk is ready for the next customer.
      </p>
      <div className="idle-warning-actions">
        {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
        <button type="button" className="submit-order-button" autoFocus onClick={onStay}>I need more time</button>
        <button type="button" className="kiosk-secondary-button" onClick={onStartOver}>Start over</button>
      </div>
    </dialog>
  );
}
