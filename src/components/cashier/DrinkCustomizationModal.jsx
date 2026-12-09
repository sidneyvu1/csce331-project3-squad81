import React, { useEffect, useRef, useState } from 'react';
import { translate as t } from '../kiosk/kioskText';
import DrinkIllustration from '../kiosk/DrinkIllustration';
import { DEFAULT_SIZE, DRINK_SIZES, sizeDeltaLabel, sizePriceCents } from '../drinkSizes';
import { isBlendedDrink } from '../plainDrinks';
import { CANNOT_DOUBLE, MAX_TOPPINGS, MILK, SWEETENER, choicePriceCents, includedToppings, isFruitDrink, priceLabel } from '../menuOptions';

export default function DrinkCustomizationModal({
  item,
  toppings,
  toppingsLoading,
  toppingsError,
  onClose,
  onAddToCart,
  customerFacing = false,
  language = 'en'
}) {
  const dialogRef = useRef(null);
  const closeCallback = useRef(onClose);
  closeCallback.current = onClose;
  const [size, setSize] = useState(DEFAULT_SIZE);
  const [sugarLevel, setSugarLevel] = useState('100%');
  const [coldIceLevel, setColdIceLevel] = useState('Regular');
  const [hot, setHot] = useState(false);
  // Blended drinks are always cold with regular ice; a hot drink is recorded as the ice level 'Hot' (no ice).
  // Fruit drinks, lemonades and coolers are only served cold.
  const blended = isBlendedDrink(item);
  const coldOnly = blended || isFruitDrink(item);
  const iceLevel = blended ? 'Regular' : hot && !coldOnly ? 'Hot' : coldIceLevel;
  // Milk and sweetener only apply to drinks whose recipe has them; no sweetener to change at 0% sugar.
  const [milk, setMilk] = useState(MILK.default);
  const [sweetener, setSweetener] = useState(SWEETENER.default);
  const milkApplies = Boolean(item.has_milk);
  const sweetenerApplies = Boolean(item.has_sweetener);
  const sweetenerOff = sugarLevel === '0%';
  const options = {
    ...(milkApplies && milk !== MILK.default && { milk }),
    ...(sweetenerApplies && !sweetenerOff && sweetener !== SWEETENER.default && { sweetener })
  };
  const optionsCents = (options.milk ? choicePriceCents(MILK, options.milk) : 0) + (options.sweetener ? choicePriceCents(SWEETENER, options.sweetener) : 0);
  const included = includedToppings(item);
  const [selectedToppings, setSelectedToppings] = useState([]);
  const [notes, setNotes] = useState('');
  const [quantity, setQuantity] = useState(1);

  const toppingTotalCents = selectedToppings.reduce((total, id) => total + (toppings.find((topping) => topping.inventory_id === id)?.price_cents ?? 0), 0);
  const unitPriceCents = Math.round(Number(item.price) * 100) + sizePriceCents(size) + optionsCents + toppingTotalCents;
  const selectedToppingItems = selectedToppings
    .map((id) => toppings.find((topping) => topping.inventory_id === id))
    .filter(Boolean);

  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  function toggleTopping(toppingId) {
    setSelectedToppings((current) => (
      current.includes(toppingId)
        ? current.filter((id) => id !== toppingId)
        : [...current, toppingId]
    ));
  }

  function addToCart() {
    onAddToCart({
      menu_item_id: item.menu_item_id,
      name: item.name,
      quantity,
      unit_price: unitPriceCents / 100,
      toppings: selectedToppings.map((toppingId) => {
        const topping = toppings.find((candidate) => candidate.inventory_id === toppingId);
        return {
          inventory_id: topping.inventory_id,
          name: topping.name,
          price_cents: topping.price_cents
        };
      }),
      size,
      sugar_level: sugarLevel,
      ice_level: iceLevel,
      ...(Object.keys(options).length > 0 && { options }),
      notes: notes.trim()
    });
  }

  return (
    <dialog
        ref={dialogRef}
        onCancel={(event) => { event.preventDefault(); closeCallback.current(); }}
        className="menu-item-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-item-modal-title"
      >
        <div className="menu-item-modal-header">
          <h2 id="menu-item-modal-title">{item.name}</h2>
          <button
            className="menu-item-modal-close"
            type="button"
            onClick={onClose}
            aria-label={t(language, 'close')}
          >
            ×
          </button>
        </div>
        {customerFacing && (
          <div className="drink-customization-preview">
            <DrinkIllustration
              className="drink-customization-preview-cup"
              name={item.name}
              iceLevel={iceLevel}
              toppings={selectedToppingItems}
            />
          </div>
        )}
        <div className="drink-customization-options">
          <fieldset className="ice-level-control">
            <legend>{t(language, 'sizeLevel')}</legend>
            <div className="ice-level-options">
              {DRINK_SIZES.map(({ value, priceCents }) => (
                <label
                  className={`drink-adjustment-option${size === value ? ' is-selected' : ''}`}
                  key={value}
                >
                  <input
                    type="radio"
                    name="drink-size"
                    value={value}
                    checked={size === value}
                    onChange={() => setSize(value)}
                  />
                  <span>{t(language, `size${value}`)}{priceCents !== 0 && ` (${sizeDeltaLabel(priceCents)})`}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="ice-level-control">
            <legend>{t(language, 'temperature')}</legend>
            <div className="sugar-level-options temperature-options">
              {[false, true].map((isHot) => (
                <label
                  className={`drink-adjustment-option${(iceLevel === 'Hot') === isHot ? ' is-selected' : ''}`}
                  key={String(isHot)}
                >
                  <input
                    type="radio"
                    name="drink-temperature"
                    value={isHot ? 'Hot' : 'Cold'}
                    checked={(iceLevel === 'Hot') === isHot}
                    disabled={coldOnly && isHot}
                    onChange={() => setHot(isHot)}
                  />
                  <span>{t(language, isHot ? 'hot' : 'cold')}</span>
                </label>
              ))}
            </div>
            {blended && <p className="blended-note" role="note">{t(language, 'blendedNote')}</p>}
            {!blended && coldOnly && <p className="blended-note" role="note">{t(language, 'fruitColdNote')}</p>}
          </fieldset>
          {milkApplies && (
            <fieldset className="ice-level-control">
              <legend>{MILK.label}</legend>
              <div className="sugar-level-options milk-options">
                {MILK.choices.map((choice) => (
                  <label className={`drink-adjustment-option${milk === choice.value ? ' is-selected' : ''}`} key={choice.value}>
                    <input type="radio" name="drink-milk" value={choice.value} checked={milk === choice.value} onChange={() => setMilk(choice.value)} />
                    <span>{choice.value}{priceLabel(choice.priceCents)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <fieldset className="drink-adjustment-control">
            <legend>{t(language, 'sugarLevel')}</legend>
            <div className="sugar-level-options sugar-choice-row">
              {['120%', '100%', '70%', '50%', '30%', '0%'].map((level) => (
                <label
                  className={`drink-adjustment-option${sugarLevel === level ? ' is-selected' : ''}`}
                  key={level}
                >
                  <input
                    type="radio"
                    name="sugar-level"
                    value={level}
                    checked={sugarLevel === level}
                    onChange={() => setSugarLevel(level)}
                  />
                  <span>{level === '120%' ? t(language, 'extraSugar') : level}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {sweetenerApplies && (
            <fieldset className="ice-level-control">
              <legend>{SWEETENER.label}</legend>
              <div className="ice-level-options">
                {SWEETENER.choices.map((choice) => (
                  <label className={`drink-adjustment-option${!sweetenerOff && sweetener === choice.value ? ' is-selected' : ''}`} key={choice.value}>
                    <input type="radio" name="drink-sweetener" value={choice.value} checked={!sweetenerOff && sweetener === choice.value} disabled={sweetenerOff} onChange={() => setSweetener(choice.value)} />
                    <span>{choice.value}{priceLabel(choice.priceCents)}</span>
                  </label>
                ))}
              </div>
              {sweetenerOff && <p className="blended-note" role="note">{t(language, 'sweetenerOffNote')}</p>}
            </fieldset>
          )}
          {iceLevel !== 'Hot' && <fieldset className="ice-level-control">
            <legend>{t(language, 'iceLevel')}</legend>
            <div className="sugar-level-options ice-choice-row">
              {['Extra', 'Regular', 'Less', 'No Ice'].map((level) => (
                <label
                  className={`drink-adjustment-option${iceLevel === level ? ' is-selected' : ''}`}
                  key={level}
                >
                  <input
                    type="radio"
                    name="ice-level"
                    value={level}
                    checked={iceLevel === level}
                    disabled={blended && level !== 'Regular'}
                    onChange={() => setColdIceLevel(level)}
                  />
                  <span>{level === 'Extra' ? t(language, 'extraIce') : level === 'Regular' ? t(language, 'regularIce') : level === 'Less' ? t(language, 'lessIce') : t(language, 'noIce')}</span>
                </label>
              ))}
            </div>
          </fieldset>}
          <fieldset className="drink-adjustment-control topping-control">
            <legend>{t(language, 'toppings')}</legend>
            <p className="topping-message" style={{ marginBottom: 12 }}>{t(language, 'optionalToppings')} {t(language, 'toppingLimit', { max: MAX_TOPPINGS })}</p>
            {toppingsLoading ? (
              <p className="topping-message" role="status">{t(language, 'loadingToppings')}</p>
            ) : toppingsError ? (
              <p className="topping-message menu-error" role="alert">{toppingsError}</p>
            ) : toppings.length === 0 ? (
              <p className="topping-message">{t(language, 'noToppings')}</p>
            ) : (
              <div className="topping-options">
                {toppings.map((topping) => {
                  const outOfStock = Number(topping.quantity_on_hand) <= 0;
                  const priceUnavailable = !Number.isInteger(topping.price_cents);
                  const isOn = selectedToppings.includes(topping.inventory_id);
                  // Toppings the drink already comes with: cheese foam cannot be doubled; others are "Extra".
                  const comesWith = included.has(topping.name);
                  const blockedDouble = comesWith && CANNOT_DOUBLE.has(topping.name);
                  const atLimit = !isOn && selectedToppings.length >= MAX_TOPPINGS;
                  return (
                    <label
                      className={`topping-option${selectedToppings.includes(topping.inventory_id) ? ' is-selected' : ''}${outOfStock ? ' is-out-of-stock' : ''}`}
                      key={topping.inventory_id}
                    >
                      <input
                        type="checkbox"
                        checked={selectedToppings.includes(topping.inventory_id)}
                        disabled={outOfStock || priceUnavailable || blockedDouble || atLimit}
                        onChange={() => toggleTopping(topping.inventory_id)}
                      />
                      <span>{comesWith && !blockedDouble ? t(language, 'extraTopping', { name: topping.name }) : topping.name}{!priceUnavailable && !blockedDouble && ` (+$${(topping.price_cents / 100).toFixed(2)})`}</span>
                      <span className="topping-stock">
                        {blockedDouble ? t(language, 'alreadyIncluded') : priceUnavailable ? t(language, 'unavailable') : customerFacing
                          ? (outOfStock ? t(language, 'soldOut') : t(language, 'available'))
                          : (outOfStock ? t(language, 'outOfStock') : `${topping.quantity_on_hand} ${t(language, 'available').toLowerCase()}`)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>
          <div className="drink-notes">
            <label htmlFor="drink-notes">{t(language, 'specialRequests')}</label>
            <textarea
              id="drink-notes"
              name="drink-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder={t(language, 'addRequests')}
              rows={3}
            />
          </div>
          <div className="cart-add-controls">
            <div className="quantity-control" aria-label={t(language, 'drinkQuantity')}>
              <button
                type="button"
                onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                disabled={quantity <= 1}
                aria-label={t(language, 'decreaseQuantity')}
              >
                −
              </button>
              <output aria-live="polite">{quantity}</output>
              <button
                type="button"
                onClick={() => setQuantity((current) => current + 1)}
                aria-label={t(language, 'increaseQuantity')}
              >
                +
              </button>
            </div>
            <button className="add-to-cart-button" type="button" onClick={addToCart}>
              {t(language, 'addToCart')} · ${(unitPriceCents * quantity / 100).toFixed(2)}
            </button>
          </div>
          <p className="topping-message" style={{ marginTop: 12 }} aria-live="polite">
            {quantity} {t(language, quantity === 1 ? 'drink' : 'drinks')} · ${(unitPriceCents * quantity / 100).toFixed(2)} {t(language, 'beforeTax')}. {t(language, 'selectedToppings')}: +${(toppingTotalCents / 100).toFixed(2)} {t(language, 'perDrink')}.
          </p>
        </div>
    </dialog>
  );
}
