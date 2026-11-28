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

async function fetchReport(staffFetch, report, query) {
  const response = await staffFetch(`/api/reports/${report}?${query}`);
  const data = await response.json().catch(() => null);
  const rows = data?.[report === 'topdrinks' ? 'topDrinks' : 'sales'];
  if (!response.ok || !Array.isArray(rows)) {
    throw new Error(data?.error || 'Unable to load reports. Try again.');
  }
  return rows;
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

function ReportTable({ caption, headers, rows }) {
  return (
    <div className="inventory-table-scroll">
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

export default function Reports({ staffFetch }) {
  const [end, setEnd] = useState(() => dateValue(new Date()));
  const [begin, setBegin] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 6);
    return dateValue(date);
  });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function loadReports(event) {
    event.preventDefault();
    setLoading(true);
    setReport(null);
    setError('');
    try {
      const query = new URLSearchParams({ date_begin: begin, date_end: end });
      const [drinks, sales] = await Promise.all([
        fetchReport(staffFetch, 'topdrinks', query),
        fetchReport(staffFetch, 'sales', query)
      ]);
      setReport({
        begin,
        end,
        drinks: drinks.map(({ name, sold }) => ({ name, sold: Number(sold) })),
        sales: sales.map(({ day, orders, sales }) => ({ day: day.slice(0, 10), orders: Number(orders), sales: Number(sales) }))
      });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  const salesHeaders = ['Date', 'Orders', 'Sales (USD)'];
  const sellerHeaders = ['Drink', 'Units sold'];
  const filenameRange = report && `${report.begin}_to_${report.end}`;
  let status = 'Choose a date range and load reports.';
  if (loading) status = 'Loading reports…';
  else if (error) status = '';
  else if (report) {
    const range = `${dateLabel.format(Date.parse(report.begin))} to ${dateLabel.format(Date.parse(report.end))}`;
    status = report.sales.length || report.drinks.length
      ? `Showing reports for ${range}.`
      : `No sales or top sellers for ${range}.`;
  }

  return (
    <section className="manager-reports" aria-labelledby="reports-title">
      <h2 id="reports-title">Reports</h2>
      <form onSubmit={loadReports} className="reports-date-form">
        <label>Start date<input type="date" value={begin} max={end || undefined} required disabled={loading} onChange={(event) => setBegin(event.target.value)} /></label>
        <label>End date<input type="date" value={end} min={begin || undefined} required disabled={loading} onChange={(event) => setEnd(event.target.value)} /></label>
        <button className="manager-small-button" type="submit" disabled={loading}>Load reports</button>
      </form>
      <p className="reports-status" role="status" aria-atomic="true">{status}</p>
      {error && <p className="menu-error" role="alert">{error}</p>}
      {report && (
        <div className="reports-results">
          <section aria-labelledby="reports-sales">
            <header>
              <h3 id="reports-sales">Sales over time</h3>
              {report.sales.length > 0 && <button className="manager-small-button" type="button" onClick={() => downloadCsv(
                `sales_${filenameRange}.csv`, salesHeaders, report.sales.map(({ day, orders, sales }) => [day, orders, sales.toFixed(2)])
              )}>Download sales CSV</button>}
            </header>
            {report.sales.length ? <>
              <SalesChart rows={report.sales} begin={report.begin} end={report.end} />
              <ReportTable caption="Daily sales data" headers={salesHeaders} rows={report.sales.map(({ day, orders, sales }) => [day, dateLabel.format(Date.parse(day)), orders, currency.format(sales)])} />
            </> : <p>No sales in this date range.</p>}
          </section>
          <section aria-labelledby="reports-sellers">
            <header>
              <h3 id="reports-sellers">Top sellers</h3>
              {report.drinks.length > 0 && <button className="manager-small-button" type="button" onClick={() => downloadCsv(
                `top_sellers_${filenameRange}.csv`, sellerHeaders, report.drinks.map(({ name, sold }) => [name, sold])
              )}>Download top sellers CSV</button>}
            </header>
            {report.drinks.length ? <>
              <TopSellersChart rows={report.drinks} />
              <ReportTable caption="Top sellers data" headers={sellerHeaders} rows={report.drinks.map(({ name, sold }) => [name, name, sold])} />
            </> : <p>No drinks sold in this date range.</p>}
          </section>
        </div>
      )}
    </section>
  );
}
