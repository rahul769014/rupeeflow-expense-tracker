import { toDateInputValue } from './formatDate.js';

function escapeCsvCell(value) {
  const raw = String(value ?? '');
  // Spreadsheet programs can interpret formula prefixes even inside quoted CSV cells.
  const dangerous = /^[\s\u0000-\u001f\u007f-\u009f]*[=+\-@]/u.test(raw) || /^[\t\r\n]/.test(raw);
  const str = dangerous ? "'" + raw : raw;
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Serializes RupeeFlow transaction DTOs into an RFC 4180 CSV string.
 * @param {Array<any>} transactions
 * @returns {string}
 */
export function buildTransactionsCsv(transactions = []) {
  const headers = ['Date', 'Type', 'Title', 'Category', 'Amount (INR)', 'Payment Method', 'Note'];
  const rows = transactions.map((tx) => {
    const formattedDate = toDateInputValue(tx.date) || '';
    const amountInr = (Number(tx.amountPaise || 0) / 100).toFixed(2);
    return [
      escapeCsvCell(formattedDate),
      escapeCsvCell(tx.type || ''),
      escapeCsvCell(tx.title || ''),
      escapeCsvCell(tx.category?.name || ''),
      escapeCsvCell(amountInr),
      escapeCsvCell(tx.paymentMethod || ''),
      escapeCsvCell(tx.note || ''),
    ].join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

/**
 * Triggers a browser download of transactions as a CSV file.
 * @param {Array<any>} transactions
 * @param {string} [filename]
 */
export function downloadTransactionsCsv(
  transactions,
  filename = `rupeeflow-transactions-${new Date().toISOString().slice(0, 10)}.csv`
) {
  const csvContent = buildTransactionsCsv(transactions);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
