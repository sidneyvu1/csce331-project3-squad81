import React, { createContext, useContext, useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../kiosk/LanguageContext';
import { AccessibilityOptions, KioskAccessibilityContext, useAccessibilitySettings } from './kioskAccessibility';

const OrderSpeechContext = createContext(null);

export function useOrderSpeech() {
  return useContext(OrderSpeechContext);
}

const READABLE = 'button, a, label, h1, h2, h3, h4, p, dt, dd, legend, [data-read-aloud]';
const OMIT = 'input, textarea, select, script, style, svg, [hidden], [aria-hidden="true"], [data-read-aloud-private], [data-read-aloud-controls]';

// Read rendered labels and text only, never form values or private receipt fields.
export function readableText(element) {
  if (!element || element.closest('[data-read-aloud-private], [data-read-aloud-controls], [hidden], [aria-hidden="true"]')) return '';
  if (element.matches('input, textarea, select')) {
    return Array.from(element.labels || []).map(readableText).join('. ');
  }
  if (element.matches(':disabled')) return '';
  const clone = element.cloneNode(true);
  clone.querySelectorAll(OMIT).forEach((node) => node.remove());
  return (element.getAttribute('data-read-aloud') || element.getAttribute('aria-label') || clone.textContent || '').replace(/\s+/g, ' ').trim();
}

// Whole-screen zoom for the kiosk (everything grows together, not just text).
const ZOOM_LEVELS = [75, 90, 100, 125, 150, 175];

function useKioskZoom() {
  const [zoom, setZoom] = useState(100);
  useEffect(() => {
    const root = document.documentElement;
    // From 150% the kiosk switches from fit-to-window to a scrolling page so items keep enough room.
    if (zoom >= 150) root.dataset.kioskZoomScroll = '';
    else delete root.dataset.kioskZoomScroll;
    if (zoom === 100) {
      root.style.removeProperty('zoom');
      root.style.removeProperty('--kiosk-zoom');
      delete root.dataset.kioskZoom;
    } else {
      // CSS zoom also scales viewport-height layouts, so --kiosk-zoom lets the CSS divide them back to fit the window.
      root.style.zoom = String(zoom / 100);
      root.style.setProperty('--kiosk-zoom', String(zoom / 100));
      root.dataset.kioskZoom = String(zoom);
    }
  }, [zoom]);
  // Leaving the kiosk (for example to a staff page) puts the zoom back to normal.
  useEffect(() => () => {
    const root = document.documentElement;
    root.style.removeProperty('zoom');
    root.style.removeProperty('--kiosk-zoom');
    delete root.dataset.kioskZoom;
    delete root.dataset.kioskZoomScroll;
  }, []);
  const index = ZOOM_LEVELS.indexOf(zoom);
  return {
    zoom,
    canZoomOut: index > 0,
    canZoomIn: index < ZOOM_LEVELS.length - 1,
    zoomOut: () => setZoom(ZOOM_LEVELS[Math.max(0, index - 1)]),
    zoomIn: () => setZoom(ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, index + 1)]),
    reset: () => setZoom(100)
  };
}

export default function ReadAloud({ children }) {
  const kioskZoom = useKioskZoom();
  const accessibility = useAccessibilitySettings();
  const { language } = useLanguage();
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState('');
  const content = useRef(null);
  const timer = useRef(null);
  const active = useRef(null);
  const orderSpeech = useRef(null);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

  const stop = useCallback(() => {
    clearTimeout(timer.current);
    active.current = null;
    orderSpeech.current = null;
    if (supported) window.speechSynthesis.cancel();
  }, [supported]);
  useEffect(() => { stop(); return stop; }, [stop, language]);
  useEffect(() => {
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [stop]);

  function speak(text, readOrder = false) {
    stop();
    if (!supported || !text) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'zh' ? 'zh-CN' : language;
    utterance.rate = 0.9;
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find((candidate) => candidate.lang.toLowerCase() === utterance.lang.toLowerCase()) || voices.find((candidate) => candidate.lang.split('-')[0] === language);
    if (voice) utterance.voice = voice;
    if (readOrder) orderSpeech.current = utterance;
    function finish() {
      if (orderSpeech.current === utterance) orderSpeech.current = null;
    }
    utterance.onend = finish;
    utterance.onerror = (event) => {
      finish();
      if (!['canceled', 'interrupted'].includes(event.error)) setMessage('Audio could not play. Try again.');
    };
    setMessage('');
    window.speechSynthesis.speak(utterance);
  }

  function schedule(element) {
    if (orderSpeech.current || !enabled || !element || active.current === element) return;
    const text = readableText(element);
    stop();
    if (!text) return;
    active.current = element;
    timer.current = setTimeout(() => {
      if (element.isConnected) speak(text);
    }, 500);
  }

  // A new customer starts with the kiosk's default settings.
  function resetForNextCustomer() {
    stop();
    setEnabled(false);
    setMessage('');
    kioskZoom.reset();
    accessibility.resetAll();
  }

  function readScreen() {
    const root = content.current;
    const scope = root.querySelector('[role="dialog"]') || root.querySelector('main') || root;
    const clone = scope.cloneNode(true);
    clone.querySelectorAll(OMIT).forEach((node) => node.remove());
    const lines = Array.from(clone.querySelectorAll(READABLE)).filter((node) => !node.parentElement?.closest(READABLE));
    const text = lines.map(readableText).filter(Boolean).join('. ');
    speak(text || readableText(clone));
  }

  return <div className="read-aloud-kiosk">
    <section className="read-aloud-controls" data-read-aloud-controls aria-label="Read aloud controls">
      <span className="read-aloud-label" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false"><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>
        Audio help
      </span>
      <button type="button" className="read-aloud-toggle" aria-pressed={enabled} disabled={!supported} onClick={() => {
        stop(); setEnabled(!enabled);
        if (!enabled) speak('Read aloud enabled. Hover over text or use the Tab key to hear it.');
      }}>
        <span className="read-aloud-switch" aria-hidden="true" />
        <span className="read-aloud-toggle-text">Read aloud</span>
        <span className="read-aloud-state" aria-hidden="true">{enabled ? 'On' : 'Off'}</span>
      </button>
      <button type="button" aria-label="Read this screen" disabled={!supported || !enabled} onClick={readScreen}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5v14l11-7L8 5Z" /></svg>
        <span className="read-aloud-text">Read screen</span>
      </button>
      <button type="button" aria-label="Stop reading" disabled={!supported} onClick={stop}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
        <span className="read-aloud-text">Stop</span>
      </button>
      <div className="kiosk-zoom" role="group" aria-label="Screen zoom">
        <span className="kiosk-zoom-label" aria-hidden="true">Zoom</span>
        <button type="button" aria-label="Zoom out" disabled={!kioskZoom.canZoomOut} onClick={kioskZoom.zoomOut}>−</button>
        <button type="button" className="kiosk-zoom-value" aria-label={`Zoom ${kioskZoom.zoom} percent. Reset to 100 percent`} disabled={kioskZoom.zoom === 100} onClick={kioskZoom.reset}>
          {kioskZoom.zoom}%
        </button>
        <button type="button" aria-label="Zoom in" disabled={!kioskZoom.canZoomIn} onClick={kioskZoom.zoomIn}>+</button>
        <span className="sr-only" role="status" aria-atomic="true">{kioskZoom.zoom === 100 ? '' : `Zoom ${kioskZoom.zoom} percent`}</span>
      </div>
      <AccessibilityOptions settings={accessibility.settings} toggle={accessibility.toggle} resetAll={accessibility.resetAll} />
      <span className="read-aloud-status" role="status">{!supported ? 'Read aloud is not supported in this browser.' : message || 'Hover over text or use the Tab key to hear it.'}</span>
    </section>
    <div ref={content}
      onPointerOver={(event) => { if (event.pointerType !== 'touch') schedule(event.target.closest(READABLE)); }}
      onPointerOut={(event) => {
        const element = event.target.closest(READABLE);
        if (!orderSpeech.current && element && !element.contains(event.relatedTarget)) stop();
      }}
      onFocusCapture={(event) => schedule(event.target)}
      onBlurCapture={() => { if (!orderSpeech.current) stop(); }}
      onClickCapture={stop}
      onKeyDownCapture={(event) => { if (event.key === 'Escape') stop(); }}>
      <OrderSpeechContext.Provider value={supported ? (text) => speak(text, true) : null}>
        <KioskAccessibilityContext.Provider value={{ resetForNextCustomer }}>
          {children}
        </KioskAccessibilityContext.Provider>
      </OrderSpeechContext.Provider>
    </div>
  </div>;
}
