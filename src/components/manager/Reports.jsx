import React, { useState } from 'react';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dateLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
});
const dayMs = 86_400_000;

function dateValue(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

async function fetchReport(staffFetch, report, key, query) {
  const response = await staffFetch(`/api/reports/${report}?${query}`);
  const data = await response.json().catch(() => null);
  const result = data?.[key];
  if (response.status === 404) {
    throw new Error('This report endpoint is unavailable. Make sure the backend is running the current version.');
  }
  if (!response.ok || !result) {
    throw new Error(data?.error || 'Unable to load reports. Try again.');
  }
  return result;
}

function downloadCsv(filename, headers, rows) {
  const escapeCell = (value) => {
    const text = String(value);
    const safe = typeof value === 'string' && /^(?:\s*[=+@-]|[\t\r\n])/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SalesChart({ rows, begin, end }) {
  const byDay = new Map(rows.map(({ day, sales }) => [Date.parse(day), sales]));
  const start = Date.parse(begin);
  const dayCount = (Date.parse(end) - start) / dayMs + 1;
  const peak = Math.max(1, ...rows.map(({ sales }) => sales));
  return (
    <div className="reports-chart" aria-hidden="true">
      <div className="reports-sales-plot">
        <div className="reports-axis"><span>{currency.format(peak)}</span><span>{currency.format(0)}</span></div>
        <div className="reports-sales-bars" style={{ gap: dayCount > 60 ? 0 : undefined }}>
          {Array.from({ length: dayCount }, (_, i) => {
            const date = start + i * dayMs;
            const amount = byDay.get(date) ?? 0;
            return <div key={date} style={{ height: `${100 * amount / peak}%` }} title={`${dateLabel.format(date)} · ${currency.format(amount)}`} />;
          })}
        </div>
      </div>
      <div className="reports-date-axis">
        <span>{dateLabel.format(start)}</span>
        {begin !== end && <span>{dateLabel.format(Date.parse(end))}</span>}
      </div>
    </div>
  );
}

function TopSellersChart({ rows }) {
  const peak = Math.max(1, ...rows.map(({ sold }) => sold));
  return (
    <div className="reports-chart reports-sellers-bars" aria-hidden="true">
      {rows.map(({ name, sold }) => (
        <div key={name}>
          <div><span>{name}</span><strong>{sold}</strong></div>
          <div className="reports-bar-track"><div style={{ width: `${100 * sold / peak}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

function SalesSummary({ rows }) {
  const total = rows.reduce((sum, row) => sum + row.sales, 0);
  const orders = rows.reduce((sum, row) => sum + row.orders, 0);
  const busiestDay = rows.reduce((highest, row) => row.sales > highest.sales ? row : highest);
  return (
    <p className="reports-summary">
      <strong>{currency.format(total)}</strong> in sales across {orders} {orders === 1 ? 'order' : 'orders'}.
      {' '}Highest daily sales: {currency.format(busiestDay.sales)} on {dateLabel.format(Date.parse(busiestDay.day))}.
    </p>
  );
}

function TopSellersSummary({ rows }) {
  const highest = Math.max(...rows.map(({ sold }) => sold));
  const leaders = rows.filter(({ sold }) => sold === highest);
  if (leaders.length > 1) {
    return <p className="reports-summary"><strong>{leaders.length} drinks tied for first</strong> at {highest} sold each.</p>;
  }
  return <p className="reports-summary"><strong>{leaders[0].name}</strong> sold the most, with {highest} {highest === 1 ? 'drink' : 'drinks'} sold.</p>;
}

function ReportTable({ caption, headers, rows }) {
  return (
    <div className="inventory-table-scroll" role="region" aria-label={caption} tabIndex={0}>
      <table className="inventory-table">
        <caption>{caption}</caption>
        <thead><tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
        <tbody>
          {rows.map(([key, ...cells]) => (
            <tr key={key}>
              <th scope="row">{cells[0]}</th>
              {cells.slice(1).map((cell, index) => <td key={headers[index + 1]}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const rewardMetrics = [
  ['new_members', 'New members'],
  ['points_earned', 'Points earned'],
  ['points_redeemed', 'Points redeemed'],
  ['outstanding_balance', 'Outstanding points at end of range']
];
const inventoryHeaders = ['Inventory item', 'Quantity used', 'Unit'];
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });

function RewardsActivity({ data, filenameRange }) {
  const rows = rewardMetrics.map(([key, label]) => [label, Number(data[key])]);
  const hasActivity = rows.slice(0, 3).some(([, value]) => value !== 0);
  return (
    <section aria-labelledby="reports-rewards">
      <header>
        <h3 id="reports-rewards">Rewards activity</h3>
        <button className="manager-small-button" type="button" onClick={() => downloadCsv(
          `rewards_${filenameRange}.csv`, ['Metric', 'Value'], rows
        )}>Download rewards CSV</button>
      </header>
      {!hasActivity && <p>No new members or points activity in this date range.</p>}
      <ReportTable caption="Rewards totals" headers={['Metric', 'Value']} rows={rows.map(
        ([label, value]) => [label, label, number.format(value)]
      )} />
    </section>
  );
}

function InventoryUsage({ rows, filenameRange }) {
  return (
    <section aria-labelledby="reports-inventory-usage">
      <header>
        <h3 id="reports-inventory-usage">Inventory usage</h3>
        {rows.length > 0 && <button className="manager-small-button" type="button" onClick={() => downloadCsv(
          `inventory_usage_${filenameRange}.csv`, inventoryHeaders,
          rows.map(({ item_name, quantity_used, unit }) => [item_name, Number(quantity_used), unit])
        )}>Download inventory usage CSV</button>}
      </header>
      {rows.length > 0 ? (
        <>
          <p className="reports-summary">Estimated from orders, their recorded toppings, and the current recipes.</p>
          <ReportTable caption="Inventory used by orders" headers={inventoryHeaders} rows={rows.map(
            ({ inventory_id, item_name, quantity_used, unit }) => [inventory_id, item_name, number.format(quantity_used), unit]
          )} />
        </>
      ) : <p>No inventory usage in this date range.</p>}
    </section>
  );
}

function ReportKpis({ sales, drinks, rewards }) {
  const total = sales.reduce((sum, row) => sum + row.sales, 0);
  const orders = sales.reduce((sum, row) => sum + row.orders, 0);
  const best = drinks.length ? [...drinks].sort((a, b) => b.sold - a.sold)[0] : null;
  const earned = rewards.status === 'fulfilled' ? number.format(Number(rewards.value.points_earned)) : '—';
  const tiles = [
    ['Total sales', currency.format(total)],
    ['Orders', orders.toLocaleString()],
    ['Average order', orders ? currency.format(total / orders) : '—'],
    ['Top seller', best ? best.name : '—'],
    ['Reward points earned', earned]
  ];
  return (
    <div className="manager-metrics reports-kpis" role="group" aria-label="Report highlights">
      {tiles.map(([label, value]) => <article className="manager-metric" key={label}><strong>{value}</strong><span>{label}</span></article>)}
    </div>
  );
}

function ReportError({ result }) {
  return <p className="menu-error" role="alert">{result.reason?.message || 'Unable to load this report.'}</p>;
}

export default function Reports({ staffFetch }) {
  const [end, setEnd] = useState(() => dateValue(new Date()));
  const [begin, setBegin] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 6);
    return dateValue(date);
  });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  function applyPreset(days) {
    const to = new Date();
    const from = new Date();
    from.setDate(from.getDate() - (days - 1));
    setBegin(dateValue(from));
    setEnd(dateValue(to));
  }

  async function loadReports(event) {
    event.preventDefault();
    setLoading(true);
    setReport(null);
    try {
      const query = new URLSearchParams({ date_begin: begin, date_end: end });
      const requests = {
        sales: fetchReport(staffFetch, 'sales', 'sales', query).then((rows) => rows.map(
          ({ day, orders, sales }) => ({ day: day.slice(0, 10), orders: Number(orders), sales: Number(sales) })
        )),
        drinks: fetchReport(staffFetch, 'topdrinks', 'topDrinks', query).then((rows) => rows.map(
          ({ name, sold }) => ({ name, sold: Number(sold) })
        )),
        rewards: fetchReport(staffFetch, 'rewards', 'rewards', query),
        inventoryUsage: fetchReport(staffFetch, 'inventory-usage', 'inventoryUsage', query)
      };
      const results = await Promise.allSettled(Object.values(requests));
      const sections = Object.fromEntries(Object.keys(requests).map((key, index) => [key, results[index]]));
      setReport({ begin, end, sections });
    } finally {
      setLoading(false);
    }
  }

  const salesHeaders = ['Date', 'Orders', 'Sales (USD)'];
  const sellerHeaders = ['Drink', 'Units sold'];
  const sales = report?.sections.sales.value ?? [];
  const drinks = report?.sections.drinks.value ?? [];
  const filenameRange = report && `${report.begin}_to_${report.end}`;
  let status = 'Choose a date range and load reports.';
  if (loading) status = 'Loading reports…';
  else if (report) {
    const range = `${dateLabel.format(Date.parse(report.begin))} to ${dateLabel.format(Date.parse(report.end))}`;
    status = `Selected report dates: ${range}.`;
  }

  return (
    <section className="manager-reports cashier-menu manager-panel" aria-labelledby="reports-title">
      <div className="cashier-menu-heading"><h2 id="reports-title">Reports</h2><p>Sales, best sellers, rewards and inventory usage for any date range.</p></div>
      <form onSubmit={loadReports} className="reports-date-form">
        <label>Start date<input type="date" value={begin} max={end || undefined} required disabled={loading} onChange={(event) => setBegin(event.target.value)} /></label>
        <label>End date<input type="date" value={end} min={begin || undefined} required disabled={loading} onChange={(event) => setEnd(event.target.value)} /></label>
        <div className="reports-presets" role="group" aria-label="Quick date ranges">
          <button className="manager-small-button" type="button" disabled={loading} onClick={() => applyPreset(1)}>Today</button>
          <button className="manager-small-button" type="button" disabled={loading} onClick={() => applyPreset(7)}>Last 7 days</button>
          <button className="manager-small-button" type="button" disabled={loading} onClick={() => applyPreset(30)}>Last 30 days</button>
        </div>
        <button className="manager-small-button reports-load" type="submit" disabled={loading}>Load reports</button>
      </form>
      <p className="reports-status" role="status" aria-atomic="true">{status}</p>
      {report && <ReportKpis sales={sales} drinks={drinks} rewards={report.sections.rewards} />}
      {report && (
        <div className="reports-results">
          <section aria-labelledby="reports-sales">
            <header>
              <h3 id="reports-sales">Sales over time</h3>
              {sales.length > 0 && <button className="manager-small-button" type="button" onClick={() => downloadCsv(
                `sales_${filenameRange}.csv`, salesHeaders, sales.map(({ day, orders, sales }) => [day, orders, sales.toFixed(2)])
              )}>Download sales CSV</button>}
            </header>
            {report.sections.sales.status === 'rejected' ? <ReportError result={report.sections.sales} /> : sales.length ? <>
              <SalesSummary rows={sales} />
              <SalesChart rows={sales} begin={report.begin} end={report.end} />
              <ReportTable caption="Daily sales data" headers={salesHeaders} rows={sales.map(({ day, orders, sales }) => [day, dateLabel.format(Date.parse(day)), orders, currency.format(sales)])} />
            </> : <p>No sales in this date range.</p>}
          </section>
          <section aria-labelledby="reports-sellers">
            <header>
              <h3 id="reports-sellers">Top sellers</h3>
              {drinks.length > 0 && <button className="manager-small-button" type="button" onClick={() => downloadCsv(
                `top_sellers_${filenameRange}.csv`, sellerHeaders, drinks.map(({ name, sold }) => [name, sold])
              )}>Download top sellers CSV</button>}
            </header>
            {report.sections.drinks.status === 'rejected' ? <ReportError result={report.sections.drinks} /> : drinks.length ? <>
              <TopSellersSummary rows={drinks} />
              <TopSellersChart rows={drinks} />
              <ReportTable caption="Top sellers data" headers={sellerHeaders} rows={drinks.map(({ name, sold }) => [name, name, sold])} />
            </> : <p>No drinks sold in this date range.</p>}
          </section>
          {report.sections.rewards.status === 'fulfilled'
            ? <RewardsActivity data={report.sections.rewards.value} filenameRange={filenameRange} />
            : <section><h3>Rewards activity</h3><ReportError result={report.sections.rewards} /></section>}
          {report.sections.inventoryUsage.status === 'fulfilled'
            ? <InventoryUsage rows={report.sections.inventoryUsage.value} filenameRange={filenameRange} />
            : <section><h3>Inventory usage</h3><ReportError result={report.sections.inventoryUsage} /></section>}
        </div>
      )}
    </section>
  );
}
