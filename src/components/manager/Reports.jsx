import React, { useState } from 'react';

function TopDrinksRow({ drink }) {
  return (
    <tr>
      <td>{drink.name}</td>
      <td>{drink.sold}</td>
    </tr>
  );
}

function SalesRow({ sale }) {
  let displayDay = sale.day;
  if (typeof displayDay === "string") {
    try {
      displayDay = new Date(displayDay).toLocaleDateString(); 
    } catch {}
  }

  return (
    <tr>
      <td>{displayDay}</td>
      <td>{sale.orders}</td>
      <td>{sale.sales}</td>
    </tr>
  );
}

export default function Reports({ staffFetch }) {
  // Suggest last week as default range
  const today = new Date();
  const sampleEnd = today.toISOString().slice(0,10);
  const sampleBegin = new Date(today.getTime()-6*24*60*60*1000).toISOString().slice(0,10);

  const [begin, setBegin] = useState(sampleBegin);
  const [end, setEnd] = useState(sampleEnd);

  const [topDrinks, setTopDrinks] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function fetchTopDrinks(date_begin, date_end) {
    const response = await staffFetch(`/api/reports/topdrinks?date_begin=${date_begin}&date_end=${date_end}`);
    if (!response.ok) throw new Error((await response.json()).error || 'Unable to load top drinks');
    return (await response.json()).topDrinks;
  }

  async function fetchSales(date_begin, date_end) {
    const response = await staffFetch(`/api/reports/sales?date_begin=${date_begin}&date_end=${date_end}`);
    if (!response.ok) throw new Error((await response.json()).error || 'Unable to load sales');
    return (await response.json()).sales;
  }

  async function loadReports(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const drinks = await fetchTopDrinks(begin, end);
      const salesData = await fetchSales(begin, end);
      setTopDrinks(drinks);
      setSales(salesData);
    } catch (err) {
      setError(err.message);
      setTopDrinks([]);
      setSales([]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inventory-table-scroll">
      <form onSubmit={loadReports} className="reports-date-form">
        <label>
          Begin date:
          <input type="date" value={begin} onChange={e => setBegin(e.target.value)} />
        </label>
        <label style={{ marginLeft: 16 }}>
          End date:
          <input type="date" value={end} onChange={e => setEnd(e.target.value)} />
        </label>
        <button className="manager-small-button" type="submit" disabled={loading}>Load Reports</button>
      </form>
      {error && <p className="reports-error">{error}</p>}
      {loading ? <p>Loading reports...</p> : (
        <>
        <header className="cashier-cart-header"><h2>Top Drinks</h2></header>
          <table className="inventory-table">
            
            <thead>
              <tr><th>Name</th><th>Sold</th></tr>
            </thead>
            <tbody>
              {topDrinks.map(drink => <TopDrinksRow key={drink.name} drink={drink} />)}
            </tbody>
          </table>
          <header className="cashier-cart-header"><h2>Sales</h2></header>
          <table className="inventory-table">
            <thead>
              <tr><th>Day</th><th>Orders</th><th>Sales</th></tr>
            </thead>
            <tbody>
              {sales.map(sale => <SalesRow key={sale.day} sale={sale} />)}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}