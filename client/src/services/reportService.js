import { apiRequest } from './apiClient.js';

function paramsFor({ period, year, month }) {
  const params = new URLSearchParams({ period, year: String(year) });
  if (period === 'month') params.set('month', String(month));
  return params.toString();
}

export async function fetchSpendingReport(period) {
  return (await apiRequest('/reports/spending?' + paramsFor(period))).data;
}

function comparisonParamsFor(period) {
  const params = new URLSearchParams({ period: period.period });
  if (period.period === 'custom') {
    for (const key of ['startDate', 'endDate', 'compareStartDate', 'compareEndDate']) params.set(key, period[key]);
  } else {
    params.set('year', String(period.year));
    if (period.period === 'month') params.set('month', String(period.month));
  }
  return params.toString();
}

export async function fetchSpendingComparison(period) {
  return (await apiRequest('/reports/spending/compare?' + comparisonParamsFor(period))).data;
}

function pdfDataParamsFor(reportPeriod, comparisonPeriod) {
  const params = new URLSearchParams({ period: reportPeriod.period, year: String(reportPeriod.year) });
  if (reportPeriod.period === 'month') params.set('month', String(reportPeriod.month));
  if (!comparisonPeriod) return params.toString();

  if (comparisonPeriod.period === 'custom') {
    params.set('comparison', 'custom');
    for (const key of ['startDate', 'endDate', 'compareStartDate', 'compareEndDate']) params.set(key, comparisonPeriod[key]);
  }
  return params.toString();
}

export async function fetchSpendingPdfData(reportPeriod, comparisonPeriod) {
  const data = (await apiRequest('/reports/spending/pdf-data?' + pdfDataParamsFor(reportPeriod, comparisonPeriod))).data;
  if (comparisonPeriod && comparisonPeriod.period !== 'custom') {
    data.comparison = await fetchSpendingComparison(comparisonPeriod);
  }
  return data;
}

export async function downloadSpendingReport(period) {
  const blob = await apiRequest('/reports/spending/export?' + paramsFor(period), { responseType: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'rupeeflow-spending.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
