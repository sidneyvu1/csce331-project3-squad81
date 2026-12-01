import React, { useEffect, useRef } from 'react';
import { translate as t } from './kioskText';
import DrinkIllustration from './DrinkIllustration';

const money = (cents) => `$${(cents / 100).toFixed(2)}`;

export default function KioskRedeem({ points, redeemPoints, freeItem, discountCents, onRedeem, onSkip, onBack, language = 'en' }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);

  return (
    <section className="kiosk-checkout kiosk-redeem" aria-labelledby="redeem-heading">
      <div className="kiosk-redeem-hero" aria-hidden="true">
        <div className="kiosk-redeem-points">
          <svg viewBox="0 0 120 120" className="kiosk-redeem-ring" focusable="false">
            <defs>
              <linearGradient id="redeem-ring-gradient" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f4a6a6" />
                <stop offset="100%" stopColor="#722929" />
              </linearGradient>
            </defs>
            <circle cx="60" cy="60" r="52" fill="#fff7f7" stroke="#edc9c5" strokeWidth="10" />
            <circle cx="60" cy="60" r="52" fill="none" stroke="url(#redeem-ring-gradient)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${Math.min(1, points / (redeemPoints * 2)) * 326.7} 326.7`} transform="rotate(-90 60 60)" />
            <path d="M60 22l5.6 11.4 12.6 1.8-9.1 8.9 2.1 12.5L60 50.6l-11.2 6 2.1-12.5-9.1-8.9 12.6-1.8L60 22Z" fill="#e8a43c" stroke="#b9782a" strokeWidth="2" strokeLinejoin="round" transform="translate(27 6) scale(.55)" />
          </svg>
          <strong>{points}</strong>
          <span>pts</span>
        </div>
        <span className="kiosk-redeem-arrow">→</span>
        <div className="kiosk-redeem-prize">
          <DrinkIllustration className="kiosk-redeem-drink" name={freeItem.name} />
          <span className="kiosk-redeem-ribbon">FREE</span>
        </div>
      </div>
      <p className="kiosk-eyebrow">{t(language, 'rewards')}</p>
      <h2 id="redeem-heading" ref={heading} tabIndex={-1}>{t(language, 'pointsAvailable', { points })}</h2>
      <p>
        {t(language, 'redeemDescription', {
          redeem: redeemPoints,
          drink: freeItem.name,
          discount: money(discountCents),
          remaining: points - redeemPoints
        })}
      </p>
      <ul className="kiosk-redeem-steps" aria-hidden="true">
        <li><strong>-{redeemPoints}</strong><span>points</span></li>
        <li><strong>{money(discountCents)}</strong><span>off {freeItem.name}</span></li>
        <li><strong>{points - redeemPoints}</strong><span>points left</span></li>
      </ul>
      <div className="kiosk-checkout-actions kiosk-redeem-actions">
        <button type="button" className="submit-order-button" onClick={onRedeem}>{t(language, 'redeemPoints', { points: redeemPoints, discount: money(discountCents) })}</button>
        <button type="button" className="kiosk-secondary-button" onClick={onSkip}>{t(language, 'keepPoints')}</button>
        <button type="button" className="kiosk-back-button" onClick={onBack}>{t(language, 'back')}</button>
      </div>
    </section>
  );
}
