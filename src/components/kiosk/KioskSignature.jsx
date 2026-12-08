import React, { useEffect, useRef, useState } from 'react';
import { translate as t } from './kioskText';
import { isBlendedDrink } from '../plainDrinks';
import { DEFAULT_SIZE, DRINK_SIZES, sizeDeltaLabel, sizePriceCents } from '../drinkSizes';

const SUGAR_LEVELS = ['120%', '100%', '70%', '50%', '30%', '0%'];
const ICE_LEVELS = [
  { value: 'Regular', key: 'regularIce' },
  { value: 'Less', key: 'lessIce' },
  { value: 'No Ice', key: 'noIce' }
];
const money = (cents) => `$${(cents / 100).toFixed(2)}`;

export default function KioskSignature({
  info, menuItems, toppings, language = 'en', busy, error,
  onSave, onDelete, onAddToCart, onContinue, onBack
}) {
  const heading = useRef(null);
  const saved = info.signature;
  const [editing, setEditing] = useState(!saved);
  const [name, setName] = useState(saved?.name ?? '');
  const [menuItemId, setMenuItemId] = useState(saved?.menu_item_id ?? menuItems[0]?.menu_item_id ?? '');
  const [size, setSize] = useState(saved?.size ?? DEFAULT_SIZE);
  const [sugar, setSugar] = useState(saved?.sugar_level ?? '100%');
  const [hot, setHot] = useState(saved?.ice_level === 'Hot');
  const [ice, setIce] = useState(saved?.ice_level && saved.ice_level !== 'Hot' ? saved.ice_level : 'Regular');
  const [toppingIds, setToppingIds] = useState(saved?.toppings.map((topping) => topping.inventory_id) ?? []);
  const [added, setAdded] = useState(false);

  useEffect(() => { heading.current?.focus(); }, []);

  const base = menuItems.find((item) => item.menu_item_id === Number(menuItemId));
  // Blended drinks are always cold with regular ice.
  const blended = Boolean(base && isBlendedDrink(base));
  const chosenToppings = toppingIds.map((id) => toppings.find((topping) => topping.inventory_id === id)).filter(Boolean);
  const previewCents = base
    ? Math.round(Number(base.price) * 100) + sizePriceCents(size) + chosenToppings.reduce((total, topping) => total + (topping.price_cents ?? 0), 0)
    : 0;

  function toggleTopping(id) {
    setToppingIds((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  }

  async function submit(event) {
    event.preventDefault();
    const ok = await onSave({
      name: name.trim(),
      menu_item_id: Number(menuItemId),
      size,
      sugar_level: sugar,
      ice_level: blended ? 'Regular' : hot ? 'Hot' : ice,
      toppings: toppingIds
    });
    if (ok) setEditing(false);
  }

  function addSaved() {
    onAddToCart(saved);
    setAdded(true);
  }

  function startEditing() {
    setName(saved.name);
    setMenuItemId(saved.menu_item_id);
    setSize(saved.size ?? DEFAULT_SIZE);
    setSugar(saved.sugar_level);
    setHot(saved.ice_level === 'Hot');
    setIce(saved.ice_level === 'Hot' ? 'Regular' : saved.ice_level);
    setToppingIds(saved.toppings.map((topping) => topping.inventory_id));
    setEditing(true);
  }

  return (
    <section className="kiosk-checkout kiosk-signature" aria-labelledby="signature-heading">
      <p className="kiosk-eyebrow">{t(language, 'rewards')}</p>
      <h2 id="signature-heading" ref={heading} tabIndex={-1}>{t(language, 'signatureTitle')}</h2>
      <p>{t(language, 'signatureUnlocked', { points: info.lifetime_points })}</p>

      {saved && !editing ? (
        <div className="kiosk-signature-card">
          <h3>{saved.name}</h3>
          <p>{saved.base_name} · {t(language, `size${saved.size ?? DEFAULT_SIZE}`)} · {t(language, 'sugar')}: {saved.sugar_level} · {saved.ice_level === 'Hot' ? t(language, 'hot') : `${t(language, 'ice')}: ${t(language, ICE_LEVELS.find((level) => level.value === saved.ice_level)?.key ?? 'regularIce')}`}</p>
          {saved.toppings.length > 0 && <p>{t(language, 'toppings')}: {saved.toppings.map((topping) => topping.name).join(', ')}</p>}
          <p><strong>{money(saved.unit_price_cents)}</strong></p>
          <div className="kiosk-checkout-actions">
            <button type="button" className="submit-order-button" disabled={busy} onClick={addSaved}>{t(language, 'signatureAdd')}</button>
            <button type="button" className="kiosk-secondary-button" disabled={busy} onClick={startEditing}>{t(language, 'signatureEdit')}</button>
            <button type="button" className="kiosk-secondary-button" disabled={busy} onClick={onDelete}>{t(language, 'signatureDelete')}</button>
          </div>
          {added && <p role="status" className="order-submit-success">{t(language, 'signatureAdded', { name: saved.name })}</p>}
        </div>
      ) : (
        <form className="kiosk-signature-form" onSubmit={submit}>
          <label className="kiosk-signature-field">{t(language, 'signatureName')} ({t(language, 'required')})
            <input type="text" value={name} maxLength={30} required disabled={busy} aria-describedby={error ? 'signature-error' : undefined} onChange={(event) => setName(event.target.value)} placeholder={t(language, 'signatureNamePlaceholder')} />
          </label>
          <label className="kiosk-signature-field">{t(language, 'signatureBase')}
            <select value={menuItemId} disabled={busy} onChange={(event) => setMenuItemId(event.target.value)}>
              {menuItems.map((item) => <option key={item.menu_item_id} value={item.menu_item_id}>{item.name} (${Number(item.price).toFixed(2)})</option>)}
            </select>
          </label>
          {info.signature_size_supported && (
            <fieldset className="kiosk-signature-group">
              <legend>{t(language, 'sizeLevel')}</legend>
              {DRINK_SIZES.map(({ value, priceCents }) => (
                <label className="kiosk-signature-chip" key={value}>
                  <input type="radio" name="signature-size" checked={size === value} disabled={busy} onChange={() => setSize(value)} />
                  <span>{t(language, `size${value}`)}{priceCents !== 0 && ` (${sizeDeltaLabel(priceCents)})`}</span>
                </label>
              ))}
            </fieldset>
          )}
          <fieldset className="kiosk-signature-group kiosk-signature-sugar-group">
            <legend>{t(language, 'sugar')}</legend>
            {SUGAR_LEVELS.map((level) => (
              <label className="kiosk-signature-chip" key={level}>
                <input type="radio" name="signature-sugar" checked={sugar === level} disabled={busy} onChange={() => setSugar(level)} />
                <span>{level === '120%' ? t(language, 'extraSugar') : level}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="kiosk-signature-group">
            <legend>{t(language, 'temperature')}</legend>
            {[false, true].map((isHot) => (
              <label className="kiosk-signature-chip" key={String(isHot)}>
                <input type="radio" name="signature-temperature" checked={blended ? !isHot : hot === isHot} disabled={busy || (blended && isHot)} onChange={() => setHot(isHot)} />
                <span>{t(language, isHot ? 'hot' : 'cold')}</span>
              </label>
            ))}
          </fieldset>
          {blended && <p className="blended-note" role="note">{t(language, 'blendedNote')}</p>}
          {(blended || !hot) && <fieldset className="kiosk-signature-group">
            <legend>{t(language, 'ice')}</legend>
            {ICE_LEVELS.map(({ value, key }) => (
              <label className="kiosk-signature-chip" key={value}>
                <input type="radio" name="signature-ice" checked={blended ? value === 'Regular' : ice === value} disabled={busy || (blended && value !== 'Regular')} onChange={() => setIce(value)} />
                <span>{t(language, key)}</span>
              </label>
            ))}
          </fieldset>}
          <fieldset className="kiosk-signature-group">
            <legend>{t(language, 'toppings')}</legend>
            {toppings.filter((topping) => Number.isInteger(topping.price_cents)).map((topping) => (
              <label className="kiosk-signature-chip" key={topping.inventory_id}>
                <input type="checkbox" checked={toppingIds.includes(topping.inventory_id)} disabled={busy || (!toppingIds.includes(topping.inventory_id) && toppingIds.length >= 5)} onChange={() => toggleTopping(topping.inventory_id)} />
                <span>{topping.name} (+{money(topping.price_cents)})</span>
              </label>
            ))}
          </fieldset>
          <p className="kiosk-signature-price">{t(language, 'signaturePrice', { price: money(previewCents) })}</p>
          {error && <p id="signature-error" className="menu-error" role="alert">{error}</p>}
          <div className="kiosk-checkout-actions">
            <button type="submit" className="submit-order-button" disabled={busy || !name.trim() || !menuItemId}>{busy ? t(language, 'signatureSaving') : t(language, 'signatureSave')}</button>
            {saved && <button type="button" className="kiosk-secondary-button" disabled={busy} onClick={() => setEditing(false)}>{t(language, 'signatureCancel')}</button>}
          </div>
        </form>
      )}

      {saved && !editing && error && <p className="menu-error" role="alert">{error}</p>}
      <div className="kiosk-checkout-actions kiosk-signature-nav">
        <button type="button" className="kiosk-secondary-button" disabled={busy} onClick={onContinue}>{t(language, 'signatureContinue')}</button>
        <button type="button" className="kiosk-back-button" disabled={busy} onClick={onBack}>{t(language, 'back')}</button>
      </div>
    </section>
  );
}
