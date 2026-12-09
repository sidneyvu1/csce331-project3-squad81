import React, { useEffect, useRef, useState } from 'react';
import { translate as t } from './kiosk/kioskText';
import DrinkIllustration from './kiosk/DrinkIllustration';
import { choicePriceCents, foodGroupsFor, priceLabel } from './menuOptions';

// Choosing flavor, sauce, portion and similar options for a food item (kiosk and cashier).
export default function FoodOptionsModal({ item, onClose, onAddToCart, language = 'en', showPicture = true }) {
  const dialogRef = useRef(null);
  const closeCallback = useRef(onClose);
  closeCallback.current = onClose;
  const groups = foodGroupsFor(item);
  const [choices, setChoices] = useState(() => Object.fromEntries(groups.map((group) => [group.key, group.default])));
  const [quantity, setQuantity] = useState(1);
  const optionsCents = groups.reduce((total, group) => total + choicePriceCents(group, choices[group.key]), 0);
  const unitPriceCents = Math.round(Number(item.price) * 100) + optionsCents;

  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  function addToCart() {
    onAddToCart({
      menu_item_id: item.menu_item_id,
      name: item.name,
      quantity,
      unit_price: unitPriceCents / 100,
      toppings: [],
      notes: '',
      plain: true,
      options: choices
    });
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => { event.preventDefault(); closeCallback.current(); }}
      className="menu-item-modal food-options-modal"
      aria-labelledby="food-options-title"
    >
      <div className="menu-item-modal-header">
        <h2 id="food-options-title">{item.name}</h2>
        <button className="menu-item-modal-close" type="button" onClick={onClose} aria-label={t(language, 'close')}>×</button>
      </div>
      {showPicture && (
        <div className="drink-customization-preview">
          <DrinkIllustration className="drink-customization-preview-cup" name={item.name} />
        </div>
      )}
      <div className="drink-customization-options">
        {groups.map((group) => (
          <fieldset className="ice-level-control" key={group.key}>
            <legend>{group.label}</legend>
            <div className="ice-level-options">
              {group.choices.map((choice) => (
                <label className={`drink-adjustment-option${choices[group.key] === choice.value ? ' is-selected' : ''}`} key={choice.value}>
                  <input
                    type="radio"
                    name={`food-${group.key}`}
                    value={choice.value}
                    checked={choices[group.key] === choice.value}
                    onChange={() => setChoices((current) => ({ ...current, [group.key]: choice.value }))}
                  />
                  <span>{choice.value}{priceLabel(choice.priceCents)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="cart-add-controls">
          <div className="quantity-control" aria-label={t(language, 'itemQuantity')}>
            <button type="button" onClick={() => setQuantity((current) => Math.max(1, current - 1))} disabled={quantity <= 1} aria-label={t(language, 'decreaseQuantity')}>−</button>
            <output aria-live="polite">{quantity}</output>
            <button type="button" onClick={() => setQuantity((current) => current + 1)} aria-label={t(language, 'increaseQuantity')}>+</button>
          </div>
          <button className="add-to-cart-button" type="button" onClick={addToCart}>
            {t(language, 'addToCart')} · ${(unitPriceCents * quantity / 100).toFixed(2)}
          </button>
        </div>
      </div>
    </dialog>
  );
}
