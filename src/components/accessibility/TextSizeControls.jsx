import React, { useEffect, useRef, useState } from 'react';

const sizes = ['small', 'medium', 'large'];

export default function TextSizeControls() {
  const [size, setSize] = useState('medium');
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const selectedSize = size[0].toUpperCase() + size.slice(1);

  useEffect(() => {
    document.body.dataset.textSize = size;
    return () => {
      delete document.body.dataset.textSize;
    };
  }, [size]);

  useEffect(() => {
    if (!open) return undefined;

    function dismiss(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (event.type === 'pointerdown' && !containerRef.current?.contains(event.target)) {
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

  function chooseSize(option) {
    setSize(option);
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div
      className="text-size-controls"
      ref={containerRef}
      onBlur={(event) => {
        if (!containerRef.current?.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        className="text-size-trigger"
        type="button"
        aria-label={`Font size, ${selectedSize}`}
        aria-expanded={open}
        aria-controls={open ? 'text-size-options' : undefined}
        onClick={() => setOpen((current) => !current)}
      >
        <span>Font size</span>
        <span className="text-size-current">{selectedSize}</span>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d={open ? 'm3 10 5-5 5 5' : 'm3 6 5 5 5-5'} />
        </svg>
      </button>
      {open && (
        <div id="text-size-options" className="text-size-options" role="group" aria-label="Choose font size">
          {sizes.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={size === option}
              onClick={() => chooseSize(option)}
            >
              {option[0].toUpperCase() + option.slice(1)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
