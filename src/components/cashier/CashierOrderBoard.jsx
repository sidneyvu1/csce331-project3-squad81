import React, { useEffect, useMemo, useState } from 'react';
import DrinkIllustration from '../kiosk/DrinkIllustration';
import CartPanel from './CartPanel';
import { isBlendedDrink, isPlainDrink, plainCartItem } from '../plainDrinks';
import { CAFFEINATED_CATEGORY, getMenuCategories, isCoffeeDrink } from './menuCategories';
import { DEFAULT_SIZE, DRINK_SIZES, sizeDeltaLabel, sizePriceCents } from '../drinkSizes';
import FoodOptionsModal from '../FoodOptionsModal';
import { CANNOT_DOUBLE, MAX_TOPPINGS, MILK, SWEETENER, choicePriceCents, foodGroupsFor, includedToppings, isFruitDrink, priceLabel } from '../menuOptions';

const SUGAR_LEVELS = ['120%', '100%', '70%', '50%', '30%', '0%'];
const ICE_LEVELS = [
  { value: 'Extra', label: 'Extra ice' },
  { value: 'Regular', label: 'Regular ice' },
  { value: 'Less', label: 'Less ice' },
  { value: 'No Ice', label: 'No ice' }
];
const POPULAR_COUNT = 5;

function formatPrice(cents) {
  return `$${(cents / 100).toFixed(2)}`;
}

function posColumns() {
  if (typeof window === 'undefined') return undefined;
  if (window.matchMedia('(max-width: 1000px)').matches) return undefined;
  if (window.matchMedia('(max-width: 1250px)').matches) return '140px 210px minmax(0, 1fr) minmax(280px, 340px)';
  return '170px 250px minmax(0, 1fr) minmax(300px, 380px)';
}

export default function CashierOrderBoard({
  menuItems,
  popularIds,
  loading,
  error,
  toppings,
  toppingsLoading,
  toppingsError,
  disabled,
  onAddToCart,
  cartProps
}) {
  const [selectedCategory, setSelectedCategory] = useState('');
  const [search, setSearch] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);
  const [size, setSize] = useState(DEFAULT_SIZE);
  const [sugarLevel, setSugarLevel] = useState('100%');
  const [coldIceLevel, setColdIceLevel] = useState('Regular');
  const [hot, setHot] = useState(false);
  // Blended drinks are always cold with regular ice; a hot drink is recorded as the ice level 'Hot' (no ice).
  const blended = Boolean(selectedItem && isBlendedDrink(selectedItem));
  // Fruit drinks, lemonades and coolers are only served cold.
  const coldOnly = blended || Boolean(selectedItem && isFruitDrink(selectedItem));
  const iceLevel = blended ? 'Regular' : hot && !coldOnly ? 'Hot' : coldIceLevel;
  const [milk, setMilk] = useState(MILK.default);
  const [sweetener, setSweetener] = useState(SWEETENER.default);
  const [foodItem, setFoodItem] = useState(null);
  const [selectedToppingIds, setSelectedToppingIds] = useState([]);
  const [notes, setNotes] = useState('');
  const [columns, setColumns] = useState(posColumns);

  useEffect(() => {
    const update = () => setColumns(posColumns());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const coffeeItems = useMemo(() => menuItems.filter(isCoffeeDrink), [menuItems]);
  const categories = useMemo(() => getMenuCategories(menuItems), [menuItems]);
  const activeCategory = categories.includes(selectedCategory) ? selectedCategory : categories[0] || '';
  const query = search.trim().toLowerCase();
  const visibleItems = query
    ? menuItems.filter((item) => item.name.toLowerCase().includes(query))
    : activeCategory === CAFFEINATED_CATEGORY
      ? coffeeItems
      : menuItems.filter((item) => item.category === activeCategory);

  // Food and water are served as they are, so adjustments and toppings are locked while browsing them.
  const plainBrowsing = !query && visibleItems.length > 0 && visibleItems.every(isPlainDrink);

  const popularItems = useMemo(() => {
    const byId = new Map(menuItems.map((item) => [item.menu_item_id, item]));
    const ranked = popularIds.map((id) => byId.get(id)).filter(Boolean);
    // Fall back to the first menu items when there is no order history yet.
    return (ranked.length > 0 ? ranked : menuItems).slice(0, POPULAR_COUNT);
  }, [menuItems, popularIds]);

  const selectedToppingItems = selectedToppingIds
    .map((id) => toppings.find((topping) => topping.inventory_id === id))
    .filter(Boolean);
  const toppingTotalCents = selectedToppingItems.reduce((total, topping) => total + (topping.price_cents ?? 0), 0);
  // Milk and sweetener only apply to drinks whose recipe has them; no sweetener to change at 0% sugar.
  const milkApplies = Boolean(selectedItem?.has_milk);
  const sweetenerApplies = Boolean(selectedItem?.has_sweetener);
  const sweetenerOff = sugarLevel === '0%';
  const drinkOptions = {
    ...(milkApplies && milk !== MILK.default && { milk }),
    ...(sweetenerApplies && !sweetenerOff && sweetener !== SWEETENER.default && { sweetener })
  };
  const optionsCents = (drinkOptions.milk ? choicePriceCents(MILK, drinkOptions.milk) : 0) + (drinkOptions.sweetener ? choicePriceCents(SWEETENER, drinkOptions.sweetener) : 0);
  const included = includedToppings(selectedItem);
  const unitPriceCents = selectedItem ? Math.round(Number(selectedItem.price) * 100) + sizePriceCents(size) + optionsCents + toppingTotalCents : 0;

  function selectItem(item) {
    // Plain drinks such as water have nothing to adjust, so they go straight to the cart.
    if (isPlainDrink(item)) {
      setSelectedItem(null);
      if (foodGroupsFor(item).length > 0) setFoodItem(item);
      else onAddToCart(plainCartItem(item));
      return;
    }
    setSelectedItem(item);
  }

  function toggleTopping(toppingId) {
    setSelectedToppingIds((current) => (
      current.includes(toppingId)
        ? current.filter((id) => id !== toppingId)
        : [...current, toppingId]
    ));
  }

  function addSelectedToCart() {
    if (!selectedItem) return;
    onAddToCart({
      menu_item_id: selectedItem.menu_item_id,
      name: selectedItem.name,
      quantity: 1,
      unit_price: unitPriceCents / 100,
      toppings: selectedToppingItems.map((topping) => ({
        inventory_id: topping.inventory_id,
        name: topping.name,
        price_cents: topping.price_cents
      })),
      size,
      sugar_level: sugarLevel,
      ...(Object.keys(drinkOptions).length > 0 && { options: drinkOptions }),
      ice_level: iceLevel,
      notes: notes.trim()
    });
    setSelectedItem(null);
    setSize(DEFAULT_SIZE);
    setSugarLevel('100%');
    setColdIceLevel('Regular');
    setHot(false);
    setMilk(MILK.default);
    setSweetener(SWEETENER.default);
    setSelectedToppingIds([]);
    setNotes('');
  }

  function renderCenter() {
    if (loading) return <p className="menu-message" role="status">Loading menu...</p>;
    if (error) return <p className="menu-message menu-error" role="alert">{error}</p>;
    if (menuItems.length === 0) return <p className="menu-message">No menu items are available.</p>;

    return (
      <>
        <section className="pos-section" aria-labelledby="pos-popular-heading">
          <h2 id="pos-popular-heading">Popular</h2>
          <div className="pos-popular-row">
            {popularItems.map((item) => (
              <button
                className={`pos-popular-item${selectedItem?.menu_item_id === item.menu_item_id ? ' is-selected' : ''}`}
                key={item.menu_item_id}
                type="button"
                disabled={disabled}
                aria-pressed={selectedItem?.menu_item_id === item.menu_item_id}
                onClick={() => selectItem(item)}
              >
                <DrinkIllustration className="pos-popular-icon" name={item.name} />
                <span>{item.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="pos-section" aria-labelledby="pos-adjustments-heading">
          <h2 id="pos-adjustments-heading">Adjustments</h2>
          {plainBrowsing && <p className="pos-plain-note" role="note">Food and water are served as they are. Tap an item to add it to the order.</p>}
          <fieldset className="pos-plain-lock" disabled={plainBrowsing}>
          <div className="pos-adjustments">
            <fieldset className="pos-adjustment-group">
              <legend>Size</legend>
              {DRINK_SIZES.map(({ value, priceCents }) => (
                <label className={`pos-chip${size === value ? ' is-selected' : ''}`} key={value}>
                  <input
                    type="radio"
                    name="pos-size"
                    checked={size === value}
                    onChange={() => setSize(value)}
                  />
                  <span>{value}{priceCents !== 0 && ` ${sizeDeltaLabel(priceCents)}`}</span>
                </label>
              ))}
            </fieldset>
            <fieldset className="pos-adjustment-group pos-sugar-group">
              <legend>Sugar</legend>
              {SUGAR_LEVELS.map((level) => (
                <label className={`pos-chip${sugarLevel === level ? ' is-selected' : ''}`} key={level}>
                  <input
                    type="radio"
                    name="pos-sugar"
                    checked={sugarLevel === level}
                    onChange={() => setSugarLevel(level)}
                  />
                  <span>{level === '120%' ? 'Extra' : level}</span>
                </label>
              ))}
            </fieldset>
            <fieldset className="pos-adjustment-group">
              <legend>Temperature</legend>
              {[false, true].map((isHot) => (
                <label className={`pos-chip${(iceLevel === 'Hot') === isHot ? ' is-selected' : ''}`} key={String(isHot)}>
                  <input
                    type="radio"
                    name="pos-temperature"
                    checked={(iceLevel === 'Hot') === isHot}
                    disabled={coldOnly && isHot}
                    onChange={() => setHot(isHot)}
                  />
                  <span>{isHot ? 'Hot' : 'Cold'}</span>
                </label>
              ))}
            </fieldset>
            {milkApplies && (
              <fieldset className="pos-adjustment-group">
                <legend>{MILK.label}</legend>
                {MILK.choices.map((choice) => (
                  <label className={`pos-chip${milk === choice.value ? ' is-selected' : ''}`} key={choice.value}>
                    <input type="radio" name="pos-milk" checked={milk === choice.value} onChange={() => setMilk(choice.value)} />
                    <span>{choice.value}{priceLabel(choice.priceCents)}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {sweetenerApplies && (
              <fieldset className="pos-adjustment-group">
                <legend>{SWEETENER.label}</legend>
                {SWEETENER.choices.map((choice) => (
                  <label className={`pos-chip${!sweetenerOff && sweetener === choice.value ? ' is-selected' : ''}`} key={choice.value}>
                    <input type="radio" name="pos-sweetener" checked={!sweetenerOff && sweetener === choice.value} disabled={sweetenerOff} onChange={() => setSweetener(choice.value)} />
                    <span>{choice.value}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {blended && <p className="blended-note pos-blended-note" role="note">Blended drinks are always served cold with regular ice.</p>}
            {!blended && coldOnly && <p className="blended-note pos-blended-note" role="note">Fruit drinks, lemonades and coolers are only served cold.</p>}
            {sweetenerApplies && sweetenerOff && <p className="blended-note pos-blended-note" role="note">No sugar was chosen, so there is no sweetener to change.</p>}
            {iceLevel !== 'Hot' && <fieldset className="pos-adjustment-group">
              <legend>Ice</legend>
              {ICE_LEVELS.map(({ value, label }) => (
                <label className={`pos-chip${iceLevel === value ? ' is-selected' : ''}`} key={value}>
                  <input
                    type="radio"
                    name="pos-ice"
                    checked={iceLevel === value}
                    disabled={blended && value !== 'Regular'}
                    onChange={() => setColdIceLevel(value)}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>}
          </div>
          </fieldset>
        </section>

        <section className="pos-section pos-drinks" aria-label="Drinks" aria-live="polite">
          <div className="pos-drinks-grid">
            {visibleItems.length === 0 ? (
              <p className="menu-message">No drinks match "{search.trim()}".</p>
            ) : visibleItems.map((item) => (
              <button
                className={`pos-drink-card${selectedItem?.menu_item_id === item.menu_item_id ? ' is-selected' : ''}`}
                key={item.menu_item_id}
                type="button"
                disabled={disabled}
                aria-pressed={selectedItem?.menu_item_id === item.menu_item_id}
                onClick={() => selectItem(item)}
              >
                <DrinkIllustration className="pos-drink-icon" name={item.name} />
                <span className="pos-drink-name">{item.name}</span>
                <span className="pos-drink-price">${Number(item.price).toFixed(2)}</span>
              </button>
            ))}
          </div>
        </section>
      </>
    );
  }

  return (
    <div className="pos-board" style={columns ? { gridTemplateColumns: columns } : undefined}>
      <div role="group" aria-label="Types and add-ons" style={{ display: 'contents' }}>
      <aside className="pos-sidebar" aria-label="Types">
        <section className="pos-section">
          <h2>Types</h2>
          <nav className="pos-types" aria-label="Drink types">
            {categories.map((category) => (
              <button
                className={`pos-type${!query && activeCategory === category ? ' is-selected' : ''}`}
                type="button"
                key={category}
                disabled={disabled}
                aria-pressed={!query && activeCategory === category}
                onClick={() => {
                  setSearch('');
                  setSelectedCategory(category);
                }}
              >
                {category}
              </button>
            ))}
          </nav>
        </section>
      </aside>

      <aside className="pos-sidebar" aria-label="Add-ons" style={{ borderTop: '4px solid var(--color-accent)' }}>
        <section className="pos-section pos-addons">
          <h2 style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            Add-ons
            {selectedToppingItems.length > 0 && (
              <span
                aria-live="polite"
                style={{ padding: '2px 10px', borderRadius: 999, background: 'var(--color-primary)', color: '#fff', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}
              >
                {selectedToppingItems.length} added
              </span>
            )}
          </h2>
          <p className="topping-message" style={{ margin: '0 0 10px' }}>
            {plainBrowsing ? 'Food and water have no toppings.' : selectedItem ? 'Tap to add or remove toppings.' : 'Pick a drink, then tap toppings.'}
          </p>
          {toppingsLoading ? (
            <p className="topping-message" role="status">Loading toppings...</p>
          ) : toppingsError ? (
            <p className="topping-message menu-error" role="alert">{toppingsError}</p>
          ) : toppings.length === 0 ? (
            <p className="topping-message">No toppings available.</p>
          ) : (
            <ul className="pos-addon-list">
              {toppings.map((topping) => {
                const outOfStock = Number(topping.quantity_on_hand) <= 0;
                const priceUnavailable = !Number.isInteger(topping.price_cents);
                const isOn = selectedToppingIds.includes(topping.inventory_id);
                // Toppings the drink already comes with: cheese foam cannot be doubled; others are "Extra".
                const comesWith = included.has(topping.name);
                const blockedDouble = comesWith && CANNOT_DOUBLE.has(topping.name);
                const atLimit = !isOn && selectedToppingIds.length >= MAX_TOPPINGS;
                const unavailable = outOfStock || priceUnavailable;
                return (
                  <li key={topping.inventory_id}>
                    <button
                      className={`pos-addon${isOn ? ' is-selected' : ''}`}
                      type="button"
                      disabled={unavailable || plainBrowsing || blockedDouble || atLimit}
                      aria-pressed={isOn}
                      onClick={() => toggleTopping(topping.inventory_id)}
                    >
                      <span className="pos-addon-toggle" aria-hidden="true">{isOn ? '−' : '+'}</span>
                      <span className="pos-addon-name">
                        {comesWith && !blockedDouble ? `Extra ${topping.name}` : topping.name}
                        <span className="pos-addon-meta">
                          {blockedDouble ? 'Already included' : priceUnavailable ? 'Unavailable' : outOfStock ? 'Out of stock' : `+${formatPrice(topping.price_cents)}`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </aside>
      </div>

      <div className="pos-center">
        <input
          className="pos-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search drinks"
          aria-label="Search drinks"
        />
        {renderCenter()}
      </div>

      <div className="pos-right">
        <section className="pos-preview" aria-label="Selected drink" aria-live="polite">
          {selectedItem ? (
            <>
              <DrinkIllustration
                className="pos-preview-cup"
                name={selectedItem.name}
                iceLevel={iceLevel}
                toppings={selectedToppingItems}
              />
              <div className="pos-preview-details">
                <h2>{selectedItem.name}</h2>
                <p>{size} · {iceLevel === 'Hot' ? 'hot' : 'cold'} · {sugarLevel} sugar{iceLevel !== 'Hot' && ` · ${ICE_LEVELS.find((level) => level.value === iceLevel).label.toLowerCase()}`}{Object.values(drinkOptions).map((value) => ` · ${value.toLowerCase()}`).join('')}</p>
                {selectedToppingItems.length > 0 && (
                  <p>{selectedToppingItems.map((topping) => topping.name).join(', ')}</p>
                )}
                <input
                  className="pos-notes"
                  type="text"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Special requests"
                  aria-label="Special requests"
                />
                <button
                  className="pos-add-button"
                  type="button"
                  disabled={disabled}
                  onClick={addSelectedToCart}
                >
                  Add to cart · {formatPrice(unitPriceCents)}
                </button>
              </div>
            </>
          ) : (
            <p className="pos-preview-empty">Select a drink to preview it, adjust it, and add it to the cart.</p>
          )}
        </section>

        <CartPanel {...cartProps} submitLabel="Done" />
      </div>
      {foodItem && (
        <FoodOptionsModal
          item={foodItem}
          showPicture={false}
          onClose={() => setFoodItem(null)}
          onAddToCart={(cartItem) => { onAddToCart(cartItem); setFoodItem(null); }}
        />
      )}
    </div>
  );
}
