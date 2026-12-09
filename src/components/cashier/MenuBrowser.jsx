import React, { useMemo, useState } from 'react';
import { translate as t, translateCategory } from '../kiosk/kioskText';
import DrinkIllustration from '../kiosk/DrinkIllustration';
import { CAFFEINATED_CATEGORY, getMenuCategories, isCoffeeDrink } from './menuCategories';

export default function MenuBrowser({ menuItems, loading, error, disabled, onSelectItem, language = 'en' }) {
  const [selectedCategory, setSelectedCategory] = useState('');
  const coffeeItems = useMemo(() => menuItems.filter(isCoffeeDrink), [menuItems]);
  const categories = useMemo(() => getMenuCategories(menuItems), [menuItems]);
  const activeCategory = categories.includes(selectedCategory)
    ? selectedCategory
    : categories[0] || '';
  const categoryItems = activeCategory === CAFFEINATED_CATEGORY
    ? coffeeItems
    : menuItems.filter((item) => item.category === activeCategory);
  // Searching looks across every category, by item name or category name.
  const [query, setQuery] = useState('');
  const search = query.trim().toLowerCase();
  const searching = search.length > 0;
  const visibleItems = searching
    ? menuItems.filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(search))
    : categoryItems;

  if (loading) {
    return (
      <section className="cashier-menu" aria-label={t(language, 'menu')}>
        <MenuHeading language={language} />
        <p className="menu-message" role="status">{t(language, 'loadingMenu')}</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="cashier-menu" aria-label={t(language, 'menu')}>
        <MenuHeading language={language} />
        <p className="menu-message menu-error" role="alert">{error}</p>
      </section>
    );
  }

  if (menuItems.length === 0) {
    return (
      <section className="cashier-menu" aria-label={t(language, 'menu')}>
        <MenuHeading language={language} />
        <p className="menu-message">{t(language, 'noMenuItems')}</p>
      </section>
    );
  }

  return (
    <section className="cashier-menu" aria-label={t(language, 'menu')}>
      <MenuHeading language={language} />
      <div className="menu-search" role="search">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <label className="sr-only" htmlFor="menu-search">{t(language, 'searchMenu')}</label>
        <input
          id="menu-search"
          type="search"
          value={query}
          autoComplete="off"
          spellCheck="false"
          placeholder={t(language, 'searchPlaceholder')}
          disabled={disabled}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Escape') setQuery(''); }}
        />
        {query && (
          <button type="button" className="menu-search-clear" aria-label={t(language, 'clearSearch')} onClick={() => setQuery('')}>×</button>
        )}
      </div>
      <p className="sr-only" role="status" aria-atomic="true">
        {searching ? t(language, visibleItems.length === 1 ? 'searchCountOne' : 'searchCount', { count: visibleItems.length }) : ''}
      </p>
      <div className="cashier-menu-layout">
        <nav className="menu-categories" aria-label={t(language, 'menuCategories')}>
          {categories.map((category) => (
            <button
              className={`menu-category${!searching && activeCategory === category ? ' is-selected' : ''}`}
              type="button"
              key={category}
              disabled={disabled}
              onClick={() => { setQuery(''); setSelectedCategory(category); }}
              aria-pressed={!searching && activeCategory === category}
            >
              <CategoryIcon category={category} />
              {translateCategory(language, category)}
            </button>
          ))}
        </nav>

        <div className="menu-items">
          <h3 id="active-menu-category">
            {searching ? t(language, 'searchResults', { query: query.trim() }) : translateCategory(language, activeCategory)}
          </h3>
          {searching && visibleItems.length === 0 && (
            <p className="menu-message">{t(language, 'noSearchResults', { query: query.trim() })}</p>
          )}
          <div className="menu-item-grid" role="group" aria-labelledby="active-menu-category">
            {visibleItems.map((item) => (
              <button
                className="menu-item-card"
                key={item.menu_item_id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectItem(item)}
              >
                <span className="menu-item-details">
                  <strong className="menu-item-name">{item.name}</strong>
                  <span className="menu-item-price">${Number(item.price).toFixed(2)}</span>
                </span>
                <DrinkIllustration className="menu-item-icon" name={item.name} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function getCategoryIconType(category) {
  const normalizedCategory = category.toLowerCase().replace(/[^a-z]/g, '');

  if (normalizedCategory === 'food') return 'food';
  if (normalizedCategory === 'water') return 'water';
  if (normalizedCategory.includes('special')) return 'star';
  if (normalizedCategory.includes('fresh')) return 'coffee';
  if (normalizedCategory.includes('fruit')) return 'fruit';
  if (normalizedCategory.includes('ice')) return 'ice';
  if (normalizedCategory.includes('milk')) return 'milk';
  if (normalizedCategory.includes('matcha')) return 'leaf';
  if (normalizedCategory.includes('caffeine')) return 'leaf';
  if (normalizedCategory.includes('seasonal')) return 'sparkle';
  return 'tea';
}

function CategoryIcon({ category }) {
  const icon = getCategoryIconType(category);

  return (
    <svg className="menu-category-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {icon === 'coffee' && (
        <>
          <path d="M5 8h12v8a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V8Z" />
          <path d="M17 10h1a3 3 0 1 1 0 6h-1M8 4c0 1 1 1 1 2m3-3c0 1 1 1 1 2" />
        </>
      )}
      {icon === 'fruit' && (
        <>
          <path d="M12 7c-4.4 0-8 2.8-8 6.5S7.6 20 12 20s8-2.8 8-6.5S16.4 7 12 7Z" />
          <path d="M12 7c1-3 3-4 5-4-1 2-2 4-5 4ZM12 8v11M6.5 11c2 1 3.8 1.5 5.5 1.5s3.5-.5 5.5-1.5" />
        </>
      )}
      {icon === 'ice' && (
        <>
          <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9 4.5l3 2 3-2M9 19.5l3-2 3 2M4.8 11l.2-3.6 3.2-1.2M19.2 13l-.2 3.6-3.2 1.2M8.2 18.2 5 17l-.2-3.6M15.8 5.8 19 7l.2 3.6" />
        </>
      )}
      {icon === 'milk' && (
        <>
          <path d="M7 8h10l-1 12H8L7 8ZM9 8l1-4h5l1 4M13 4l3-2" />
          <circle cx="10" cy="15" r="1" />
          <circle cx="14" cy="17" r="1" />
        </>
      )}
      {icon === 'leaf' && (
        <>
          <path d="M20 4C11 4 5 6.5 5 12a5 5 0 0 0 5 5c5.5 0 8-6 10-13Z" />
          <path d="M4 21c3-6 7-9 13-13" />
        </>
      )}
      {icon === 'water' && (
        <>
          <path d="M6 3h12l-1.6 16.2a2 2 0 0 1-2 1.8H9.6a2 2 0 0 1-2-1.8L6 3ZM6.8 10h10.4" />
          <path d="M12 12.8c-1 1.3-1.7 2.2-1.7 3a1.7 1.7 0 0 0 3.4 0c0-.8-.7-1.7-1.7-3Z" />
        </>
      )}
      {icon === 'star' && (
        <path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4l-5.3 3 1.2-6-4.5-4.1 6-.7L12 3Z" />
      )}
      {icon === 'food' && (
        <>
          <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20" />
          <path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
        </>
      )}
      {icon === 'sparkle' && (
        <>
          <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
          <path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16ZM5 3l.6 1.4L7 5l-1.4.6L5 7l-.6-1.4L3 5l1.4-.6L5 3Z" />
        </>
      )}
      {icon === 'tea' && (
        <>
          <path d="M5 8h12v8a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V8ZM17 10h1a3 3 0 1 1 0 6h-1" />
          <path d="M8 5h8" />
        </>
      )}
    </svg>
  );
}

function MenuHeading({ language }) {
  return (
    <div className="cashier-menu-heading">
      <div>
        <h2>{t(language, 'menu')}</h2>
        <p>{t(language, 'menuIntro')}</p>
      </div>
    </div>
  );
}
