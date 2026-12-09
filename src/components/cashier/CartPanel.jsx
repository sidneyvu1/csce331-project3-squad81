import React, { useEffect, useRef, useState } from 'react';
import { useOrderSpeech } from '../accessibility/ReadAloud';
import { cartAnnouncement } from '../accessibility/cartAnnouncement.mjs';
import { translate as t } from '../kiosk/kioskText';
import { EMPLOYEE_DISCOUNT_PERCENTS } from '../discounts';
import { describeOptions } from '../menuOptions';

function formatIceLevel(language, level) {
  if (level === 'Regular') return t(language, 'regularIce');
  if (level === 'Less') return t(language, 'lessIce');
  if (level === 'No Ice') return t(language, 'noIce');
  if (level === 'Hot') return t(language, 'hot');
  return level;
}

export default function CartPanel({
  cart,
  drinkCount,
  subtotalCents,
  taxCents,
  totalCents,
  discountCents = 0,
  discountPercent = 0,
  discountLabel,
  expandable = false,
  onDiscountChange,
  onChangePrice,
  onUpdateQuantity,
  onRemoveItem,
  submitting,
  submitError,
  completedOrder,
  onSubmitOrder,
  submitLabel = 'Submit Order',
  language = 'en'
}) {
  const speakOrder = useOrderSpeech();
  const previousCart = useRef(cart);
  const heading = useRef(null);
  const [announcement, setAnnouncement] = useState('');
  // Full-order pop-up (kiosk): a larger view of everything in the order.
  const reviewRef = useRef(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  useEffect(() => {
    const dialog = reviewRef.current;
    if (!dialog) return;
    if (reviewOpen && !dialog.open) dialog.showModal();
    if (!reviewOpen && dialog.open) dialog.close();
  }, [reviewOpen]);
  // Staff tools (only passed in on the cashier screen): change a drink price by hand.
  const [editingId, setEditingId] = useState(null);
  const [priceDraft, setPriceDraft] = useState('');
  const [priceError, setPriceError] = useState('');

  function startPriceEdit(item) {
    setEditingId(item.id);
    setPriceDraft(Number(item.unit_price).toFixed(2));
    setPriceError('');
  }

  function applyPrice(item) {
    const value = Number(priceDraft);
    if (priceDraft.trim() === '' || !Number.isFinite(value) || value < 0 || value > 1000) {
      setPriceError('Enter a price between $0.00 and $1000.00.');
      return;
    }
    onChangePrice(item.id, Math.round(value * 100));
    setEditingId(null);
  }
  useEffect(() => {
    const message = cartAnnouncement(previousCart.current, cart, totalCents);
    previousCart.current = cart;
    if (message) setAnnouncement(message);
  }, [cart, totalCents]);

  function formatCurrency(cents) {
    return `$${(cents / 100).toFixed(2)}`;
  }

  function formatToppings(item) {
    return item.toppings.map((topping) => `${topping.name}${Number.isInteger(topping.price_cents) ? ` (+${formatCurrency(topping.price_cents)} ${t(language, 'each')})` : ''}`).join(', ');
  }

  function readOrder() {
    const items = cart.map((item) => {
      const unitCents = Math.round(item.unit_price * 100);
      const details = [
        `${item.quantity} × ${item.name}`,
        `${formatCurrency(unitCents)} ${t(language, 'each')}`,
        ...(item.plain ? [] : [
          `${t(language, 'size')}: ${t(language, `size${item.size ?? 'Medium'}`)}`,
          `${t(language, 'sugar')}: ${item.sugar_level}`,
          item.ice_level === 'Hot' ? t(language, 'hot') : `${t(language, 'ice')}: ${formatIceLevel(language, item.ice_level)}`
        ])
      ];
      for (const [label, value] of describeOptions(item.options)) details.push(`${label}: ${value}`);
      if (item.toppings.length) {
        details.push(`${t(language, 'toppings')}: ${formatToppings(item)}`);
      }
      details.push(`${t(language, 'total')}: ${formatCurrency(unitCents * item.quantity)}`);
      return details.join('. ');
    });
    speakOrder([
      t(language, 'currentOrder'),
      ...items,
      `${t(language, 'subtotal')}: ${formatCurrency(subtotalCents)}`,
      `${t(language, 'tax')}: ${formatCurrency(taxCents)}`,
      `${t(language, 'orderTotal')}: ${formatCurrency(totalCents)}`
    ].join('. '));
  }

  // One order line; used in the panel and in the full-order pop-up.
  function renderItem(item) {
    const lineTotalCents = Math.round(item.unit_price * 100) * item.quantity;
    return (
      <li className="cart-item" key={item.id}>
        <div className="cart-item-heading">
          <div>
            <h3>{item.name}</h3>
            <p>{formatCurrency(Math.round(item.unit_price * 100))} {t(language, 'each')}</p>
            {item.original_unit_price !== undefined && (
              <p className="price-changed-note">Price changed (was {formatCurrency(Math.round(item.original_unit_price * 100))})</p>
            )}
          </div>
          <button
            className="cart-item-remove"
            type="button"
            disabled={submitting}
            onClick={() => { onRemoveItem(item.id); heading.current?.focus(); }}
            aria-label={t(language, 'removeItem', { name: item.name })}
            title={t(language, 'removeTitle')}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              focusable="false"
            >
              <path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" />
            </svg>
          </button>
        </div>
        <dl className="cart-item-details">
          {!item.plain && (
            <>
              <div><dt>{t(language, 'size')}</dt><dd>{t(language, `size${item.size ?? 'Medium'}`)}</dd></div>
              <div><dt>{t(language, 'sugar')}</dt><dd>{item.sugar_level}</dd></div>
              <div><dt>{t(language, item.ice_level === 'Hot' ? 'temp' : 'ice')}</dt><dd className={item.ice_level === 'Hot' ? 'temp-hot' : undefined}>{formatIceLevel(language, item.ice_level)}</dd></div>
            </>
          )}
          {describeOptions(item.options).map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
          {item.toppings.length > 0 && (
            <div><dt>{t(language, 'toppings')}</dt><dd>{formatToppings(item)}</dd></div>
          )}
          {item.notes && (
            <div data-read-aloud-private><dt>{t(language, 'notes')}</dt><dd>{item.notes}</dd></div>
          )}
        </dl>
        {onChangePrice && (editingId === item.id ? (
          <form className="price-editor" onSubmit={(event) => { event.preventDefault(); applyPrice(item); }}>
            <label htmlFor={`price-${item.id}`}>New price per drink ($)</label>
            <input
              id={`price-${item.id}`}
              type="number"
              inputMode="decimal"
              min="0"
              max="1000"
              step="0.01"
              value={priceDraft}
              onChange={(event) => { setPriceDraft(event.target.value); setPriceError(''); }}
              autoFocus
            />
            {priceError && <p className="menu-error" role="alert">{priceError}</p>}
            <div className="price-editor-actions">
              <button type="submit" className="manager-small-button">Apply</button>
              {item.original_unit_price !== undefined && (
                <button
                  type="button"
                  className="manager-small-button"
                  onClick={() => { onChangePrice(item.id, null); setEditingId(null); }}
                >
                  Reset to {formatCurrency(Math.round(item.original_unit_price * 100))}
                </button>
              )}
              <button type="button" className="manager-small-button" onClick={() => setEditingId(null)}>Cancel</button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className="manager-small-button price-change-button"
            disabled={submitting}
            aria-label={`Change price of ${item.name}`}
            onClick={() => startPriceEdit(item)}
          >
            Change price
          </button>
        ))}
        <div className="cart-item-footer">
          <div className="cart-quantity-control" aria-label={t(language, 'quantityOf', { name: item.name })}>
            <button
              type="button"
              onClick={() => onUpdateQuantity(item.id, -1)}
              disabled={submitting || item.quantity <= 1}
              aria-label={t(language, 'decreaseItem', { name: item.name })}
            >
              −
            </button>
            <output>{item.quantity}</output>
            <button
              type="button"
              disabled={submitting}
              onClick={() => onUpdateQuantity(item.id, 1)}
              aria-label={t(language, 'increaseItem', { name: item.name })}
            >
              +
            </button>
          </div>
          <strong>{formatCurrency(lineTotalCents)}</strong>
        </div>
      </li>
    );
  }

  return (
    <aside className="cashier-cart" aria-label={t(language, 'currentOrder')} aria-busy={submitting}>
      <header className="cashier-cart-header">
        <h2 ref={heading} tabIndex={-1}>{t(language, 'currentOrder')}</h2>
        {/* Keyed on the count so a new element replaces the old one: Google Translate wraps text in <font>
            tags that React can no longer update, which left this stuck at an old number. */}
        <span key={drinkCount}>{`${drinkCount} ${t(language, drinkCount === 1 ? 'item' : 'items')}`}</span>
      </header>

      {((speakOrder || expandable) && cart.length > 0) && (
      <div className="cart-panel-actions">
      {speakOrder && (
        <button className="home-button" type="button" onClick={readOrder} disabled={submitting}>
          {t(language, 'readMyOrder')}
        </button>
      )}
      {expandable && (
        <button className="cart-expand-button" type="button" onClick={() => setReviewOpen(true)} disabled={submitting}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
          {t(language, 'viewFullOrder')}
        </button>
      )}
      </div>
      )}
      <p className="sr-only" role="status" aria-atomic="true">{announcement}</p>
      {cart.length === 0 ? (
        <p className="cart-empty-message">{t(language, 'emptyOrder')}</p>
      ) : (
        <ul className="cart-items">
          {cart.map(renderItem)}
        </ul>
      )}

      {/* Subtotal and tax scroll with the list; only the total and the action button stay pinned. */}
      {cart.length > 0 && (
        <dl className="cart-totals cart-subtotals">
          <div><dt>{t(language, 'subtotal')}</dt><dd>{formatCurrency(subtotalCents)}</dd></div>
          {discountCents > 0 && (
            <div className="cart-discount"><dt>{discountLabel ?? `Employee discount (${discountPercent}%)`}</dt><dd>-{formatCurrency(discountCents)}</dd></div>
          )}
          <div><dt>{t(language, 'tax')}</dt><dd>{formatCurrency(taxCents)}</dd></div>
        </dl>
      )}
      <div className="cart-footer">
        {onDiscountChange && cart.length > 0 && (
          <div className="employee-discount">
            <label htmlFor="employee-discount">Employee discount</label>
            <select
              id="employee-discount"
              value={discountPercent}
              disabled={submitting}
              onChange={(event) => onDiscountChange(Number(event.target.value))}
            >
              <option value={0}>None</option>
              {EMPLOYEE_DISCOUNT_PERCENTS.map((percent) => (
                <option key={percent} value={percent}>{percent}% off</option>
              ))}
            </select>
          </div>
        )}
        <dl className="cart-totals">
          <div className="cart-total"><dt>{t(language, 'total')}</dt><dd>{formatCurrency(totalCents)}</dd></div>
        </dl>
        {submitError && <p className="order-submit-message menu-error" role="alert">{submitError}</p>}
        {completedOrder && (
          <p className="order-submit-message order-submit-success" role="status">
            {t(language, 'submittedSuccess', { order: completedOrder.order_id, total: completedOrder.total })}
          </p>
        )}
        <button
          className="submit-order-button"
          type="button"
          onClick={onSubmitOrder}
          disabled={cart.length === 0 || submitting}
        >
          {submitting ? t(language, 'submitting') : submitLabel}
        </button>
      </div>

      {expandable && (
        <dialog
          ref={reviewRef}
          className="order-review-dialog"
          aria-labelledby="order-review-title"
          onClose={() => setReviewOpen(false)}
        >
          <div className="order-review-header">
            <h2 id="order-review-title">
              {t(language, 'yourOrder')}
              <span>{`${drinkCount} ${t(language, drinkCount === 1 ? 'item' : 'items')}`}</span>
            </h2>
            <button type="button" className="menu-item-modal-close" aria-label={t(language, 'closeReview')} onClick={() => setReviewOpen(false)}>×</button>
          </div>
          {cart.length === 0 ? (
            <p className="cart-empty-message">{t(language, 'emptyOrder')}</p>
          ) : (
            <ul className="cart-items order-review-items">{cart.map(renderItem)}</ul>
          )}
          <dl className="cart-totals">
            <div><dt>{t(language, 'subtotal')}</dt><dd>{formatCurrency(subtotalCents)}</dd></div>
            {discountCents > 0 && (
              <div className="cart-discount"><dt>{discountLabel ?? `Employee discount (${discountPercent}%)`}</dt><dd>-{formatCurrency(discountCents)}</dd></div>
            )}
            <div><dt>{t(language, 'tax')}</dt><dd>{formatCurrency(taxCents)}</dd></div>
            <div className="cart-total"><dt>{t(language, 'total')}</dt><dd>{formatCurrency(totalCents)}</dd></div>
          </dl>
          <div className="order-review-actions">
            <button type="button" className="kiosk-secondary-button" onClick={() => setReviewOpen(false)}>{t(language, 'keepOrdering')}</button>
            <button
              type="button"
              className="submit-order-button"
              disabled={cart.length === 0 || submitting}
              onClick={() => { setReviewOpen(false); onSubmitOrder(); }}
            >
              {submitLabel}
            </button>
          </div>
        </dialog>
      )}
    </aside>
  );
}
