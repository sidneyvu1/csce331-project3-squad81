import React, { createContext, useContext, useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../kiosk/LanguageContext';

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

export default function ReadAloud({ children }) {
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
        Read aloud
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
        {children}
      </OrderSpeechContext.Provider>
    </div>
  </div>;
}
