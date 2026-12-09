import { useStaff, StaffControls } from '../auth/StaffAuth';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import InventoryTable, { inventoryStatus } from '../components/manager/InventoryTable';
import ManageEmployees from '../components/manager/ManageEmployees';
import ManageMenu from '../components/manager/ManageMenu';
import Reports from '../components/manager/Reports';

import './pages.css';

async function inventoryRequest(staffFetch, path = '', options) {
  const response = await staffFetch(`/api/inventory${path}`, options);
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Unable to load inventory.');
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Unable to load inventory.');
  return data;
}

async function employeesRequest(staffFetch, path = '', options) {
  const response = await staffFetch(`/api/employees${path}`, options);
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Unable to load employees.');
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Unable to load employees.');
  return data;
}

async function menuRequest(path = '', options, fetcher = fetch) {
  const response = await fetcher(`/api/menu${path}`, options);
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Unable to load menu.');
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Unable to load menu.');
  return data;
}

export default function ManagerDashboard() {
  const { request: staffFetch } = useStaff();
  const [section, setSection] = useState('Overview');
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [search, setSearch] = useState('');

  const [employees, setEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [employeesError, setEmployeesError] = useState('');

  const [menu, setMenu] = useState([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState('');

  async function loadInventory() {
    setLoading(true);
    setError('');
    try {
      const data = await inventoryRequest(staffFetch);
      if (!Array.isArray(data.inventory)) throw new Error('Invalid inventory response.');
      setInventory(data.inventory);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadEmployees() {
    setEmployeesLoading(true);
    setEmployeesError('');
    try {
      const data = await employeesRequest(staffFetch);
      if (!Array.isArray(data.employees)) throw new Error('Invalid employees response.');
      setEmployees(data.employees);
    } catch (failure) {
      setEmployeesError(failure.message);
    } finally {
      setEmployeesLoading(false);
    }
  }

  async function loadMenu() {
    setMenuLoading(true);
    setMenuError('');
    try {
      const data = await menuRequest();
      if (!Array.isArray(data.menuItems)) throw new Error('Invalid menu response.');
      setMenu(data.menuItems);
    } catch (failure) {
      setMenuError(failure.message);
    } finally {
      setMenuLoading(false);
    }
  }


  useEffect(() => { loadInventory(); }, []);
  useEffect(() => { loadEmployees(); }, []);
  useEffect(() => { loadMenu(); }, []);

  async function updateQuantity(item, quantity) {
    const data = await inventoryRequest(staffFetch, `/${item.inventory_id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity_on_hand: quantity, expected_quantity: item.quantity_on_hand })
    });
    setInventory((current) => current.map((entry) => entry.inventory_id === data.item.inventory_id ? data.item : entry));
    setNotice(`${item.item_name} quantity updated.`);
  }

  async function renameItem(item, name) {
    const data = await inventoryRequest(staffFetch, `/${item.inventory_id}/name`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_name: name })
    });
    setInventory((current) => current.map((entry) => entry.inventory_id === data.item.inventory_id ? data.item : entry));
    setNotice(`${item.item_name} renamed to ${data.item.item_name}.`);
  }

  const restock = inventory.filter((item) => ['Low', 'Critical'].includes(inventoryStatus(item)));
  const criticalCount = restock.filter((item) => inventoryStatus(item) === 'Critical').length;
  const visible = inventory.filter((item) => (!lowOnly || restock.includes(item)) && `${item.item_name} ${item.category}`.toLowerCase().includes(search.toLowerCase()));
  const metrics = [['Inventory Items', inventory.length], ['Low Stock', restock.length - criticalCount, 'warn'], ['Critical Items', criticalCount, 'critical'], ['Need Restock', restock.length]];
  const overviewMetrics = [
    ['Inventory Items', loading || error ? '—' : inventory.length],
    ['Need Restock', loading || error ? '—' : restock.length, restock.length ? 'warn' : ''],
    ['Critical Items', loading || error ? '—' : criticalCount, criticalCount ? 'critical' : ''],
    ['Menu Items', menuLoading || menuError ? '—' : menu.length],
    ['Employees', employeesLoading || employeesError ? '—' : employees.length]
  ];

  async function addMenuItem(newItem) {
    const data = await menuRequest('/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newItem)
    }, staffFetch);
    setMenu(current => [...current, data.item]);
  }

  async function deleteMenuItem(menu_item_id) {
    await menuRequest(`/${menu_item_id}/delete`, { method: 'DELETE' }, staffFetch);
    setMenu(current => current.filter(item => item.menu_item_id !== menu_item_id));
  }

  async function updateMenuItem(menu_item_id, updatedItem) {
    const data = await menuRequest(`/${menu_item_id}/update`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        item_name: updatedItem.name,
        menu_category: updatedItem.category,
        price: updatedItem.price
      })
    }, staffFetch);
    setMenu(current => current.map(item => item.menu_item_id === menu_item_id ? data.item : item));
  }


  return (
    <div className="page-container manager-page">
      <header className="page-header">
        <div><h1>Manager Dashboard</h1><p className="manager-subtitle">Manage inventory, menu items, employees, and reports.</p></div>
        <div className="cashier-header-actions"><StaffControls /><Link to="/" className="home-button">Home</Link></div>
      </header>
      <main className="page-content manager-content">
        <nav className="manager-nav" aria-label="Manager sections">
          {['Overview', 'Inventory', 'Menu', 'Employees', 'Reports'].map((name) => (
            <button type="button" key={name} className={`menu-category${section === name ? ' is-selected' : ''}`} aria-current={section === name ? 'page' : undefined} onClick={() => setSection(name)}>{name}</button>
          ))}
        </nav>
        {section === 'Overview' ? (
          <>
            <div className="manager-metrics manager-metrics-wide">{overviewMetrics.map(([label, value, tone]) => <article className={`manager-metric${tone ? ` is-${tone}` : ''}`} key={label}><strong>{value}</strong><span>{label}</span></article>)}</div>
            <div className="manager-workspace">
              <section className="cashier-menu manager-panel" aria-labelledby="overview-restock-title">
                <div className="cashier-menu-heading"><h2 id="overview-restock-title">Needs Attention</h2><p>Ingredients at or below their reorder level.</p></div>
                {loading ? <p role="status">Loading inventory…</p> : error ? <p className="menu-error" role="alert">{error}</p> : restock.length ? (
                  <ul className="manager-attention-list">
                    {restock.map((item) => {
                      const status = inventoryStatus(item);
                      return <li key={item.inventory_id}><span><strong>{item.item_name}</strong><small>{item.category}</small></span><span>{item.quantity_on_hand.toLocaleString()} {item.unit}</span><span className={`inventory-status status-${status.toLowerCase()}`}>{status}</span></li>;
                    })}
                  </ul>
                ) : <p className="menu-message">All stock levels are above their reorder thresholds.</p>}
              </section>
              <aside className="cashier-cart manager-insights" aria-labelledby="quick-links-title">
                <header className="cashier-cart-header"><h2 id="quick-links-title">Quick Links</h2></header>
                <div className="manager-quick-links">
                  <button type="button" className="manager-small-button" onClick={() => { setLowOnly(true); setSearch(''); setSection('Inventory'); }}>Review low stock</button>
                  <button type="button" className="manager-small-button" onClick={() => setSection('Menu')}>View menu</button>
                  <button type="button" className="manager-small-button" onClick={() => setSection('Employees')}>View employees</button>
                  <button type="button" className="manager-small-button" onClick={() => setSection('Reports')}>Open reports</button>
                </div>
              </aside>
            </div>
          </>
        ) : section === 'Inventory' ? <>
          <div className="manager-metrics">{metrics.map(([label, value, tone]) => <article className={`manager-metric${tone ? ` is-${tone}` : ''}`} key={label}><strong>{loading || error ? '—' : value}</strong><span>{label}</span></article>)}</div>
          <div className="manager-workspace">
            <section className="cashier-menu manager-inventory manager-panel" aria-labelledby="inventory-title" aria-busy={loading}>
              <div className="cashier-menu-heading"><h2 id="inventory-title">Inventory</h2><p>Monitor and update current ingredient and supply levels.</p></div>
              <div className="inventory-toolbar">
                <label>Search inventory<input type="search" placeholder="Search items or categories" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
                <label className="inventory-filter"><input type="checkbox" checked={lowOnly} onChange={(event) => setLowOnly(event.target.checked)} /> Low stock only</label>
                <button type="button" className="manager-small-button" disabled={loading} onClick={loadInventory}>Refresh</button>
              </div>
              {notice && <p role="status" className="order-submit-success">{notice}</p>}
              {error && <p className="menu-error" role="alert">{error}</p>}
              {loading ? <p role="status">Loading inventory…</p> : error ? null : visible.length ? <InventoryTable items={visible} onUpdate={updateQuantity} onRename={renameItem} /> : <p className="menu-message">{inventory.length ? 'No items match your filters.' : 'No inventory items available.'}</p>}
            </section>
            <aside className="cashier-cart manager-insights" aria-labelledby="insights-title">
              <header className="cashier-cart-header"><h2 id="insights-title">Inventory Insights</h2></header>
              <section><h3>Restock Recommendations</h3>
                {loading ? <p>Loading recommendations…</p> : error ? <p>Inventory is unavailable.</p> : restock.length ? <ul className="inventory-restock">{restock.map((item) => <li key={item.inventory_id}><strong>{item.item_name}</strong><span>{item.quantity_on_hand} {item.unit} remaining · {inventoryStatus(item)}</span></li>)}</ul> : <p>All configured stock levels are above their reorder thresholds.</p>}
              </section>
              <button type="button" className="submit-order-button" disabled={loading || Boolean(error)} onClick={() => { setSearch(''); setLowOnly(true); document.getElementById('inventory-title')?.scrollIntoView({ behavior: 'smooth' }); }}>Review Low Stock</button>
            </aside>
          </div>
        </>
          : section === 'Employees' ? (
            <section className="cashier-menu manager-panel" aria-labelledby="employees-title" aria-busy={employeesLoading}>
              <div className="cashier-menu-heading"><h2 id="employees-title">Employees</h2><p>{employeesLoading || employeesError ? 'Everyone on the team.' : `${employees.length} team members on the payroll.`}</p></div>
              {employeesError && <p className="menu-error" role="alert">{employeesError}</p>}
              {employeesLoading ? <p role="status">Loading employees…</p> : employeesError ? null : <ManageEmployees employees={employees} />}
            </section>
          ) : section === 'Menu' ? (
            <section className="cashier-menu manager-panel" aria-labelledby="menu-title" aria-busy={menuLoading}>
              <div className="cashier-menu-heading"><h2 id="menu-title">Menu</h2><p>{menuLoading || menuError ? 'Every drink on the menu.' : `${menu.length} items on the menu.`}</p></div>
              {menuError && <p className="menu-error" role="alert">{menuError}</p>}
              {menuLoading ? <p role="status">Loading menu…</p> : menuError ? null : <ManageMenu menuItems={menu} onAdd={addMenuItem} onUpdate={updateMenuItem} onDelete={deleteMenuItem} />}
            </section>
          ): section === 'Reports' ? (
            <Reports staffFetch={staffFetch} />
          ): null}   
          </main>
       </div>
     );
   }
