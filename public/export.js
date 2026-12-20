const fields = ['date', 'service', 'region', 'requests', 'errors', 'p95_ms', 'cost_usd'];

function cell(value) {
  if (value == null) return '';
  if (typeof value === 'number') return String(value);
  // Keep text fields literal when opened in a spreadsheet.
  const text = /^\s*[=+@-]/.test(value) ? "'" + value : value;
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function toCSV(rows) {
  const lines = rows.map(row => fields.map(field => cell(row[field])).join(','));
  return [fields.join(','), ...lines].join('\r\n') + '\r\n';
}

export function exportCSV(rows) {
  if (!rows.length) return;
  const file = new Blob([toCSV(rows)], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = `relay-${rows[0].date}-to-${rows.at(-1).date}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
