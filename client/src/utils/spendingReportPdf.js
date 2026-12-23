import { jsPDF } from 'jspdf';

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 15;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const FOOTER_Y = 285;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function validPaise(value) {
  return Number.isSafeInteger(value);
}

function amount(value) {
  if (!validPaise(value)) return 'Not available';
  const negative = value < 0;
  const formatted = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .format(Math.abs(value) / 100);
  return `${negative ? '-' : ''}INR ${formatted}`;
}

function signed(value) {
  if (!validPaise(value)) return 'Not available';
  return `${value > 0 ? '+' : ''}${amount(value)}`;
}

function percent(value) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value > 0 ? '+' : ''}${value}%` : 'Not available';
}

function dateLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
}

function reportPeriodLabel(period) {
  return period.period === 'month' ? `${MONTHS[period.month - 1]} ${period.year}` : `${period.year}`;
}

function comparisonWindowLabel(window, todayStart) {
  if (!window) return 'Not available';
  const start = dateLabel(window.startUtc);
  const cutoff = new Date(window.effectiveCutoffUtc).getTime();
  const inProgress = window.incomplete && cutoff > todayStart;
  const through = window.incomplete
    ? dateLabel(new Date(cutoff - 86400000))
    : dateLabel(new Date(new Date(window.endExclusiveUtc).getTime() - 86400000));
  return start + ' - ' + through + ' UTC' + (inProgress ? ' | In progress' : '');
}

function sameWindow(window, startUtc, endExclusiveUtc, effectiveCutoffUtc) {
  return Boolean(window && Date.parse(window.startUtc) === Date.parse(startUtc)
    && Date.parse(window.endExclusiveUtc) === Date.parse(endExclusiveUtc)
    && Date.parse(window.effectiveCutoffUtc) === Date.parse(effectiveCutoffUtc));
}

function duplicatesReportComparison(data) {
  const period = data.report.period;
  const comparison = data.comparison;
  return Boolean(comparison?.periods
    && sameWindow(comparison.periods.current, period.start, period.end, period.cutoff)
    && sameWindow(comparison.periods.comparison, period.previousStart, period.start, period.previousEnd));
}

function periodRangeLabel(startUtc, cutoffUtc, inProgress = false) {
  const start = new Date(startUtc).getTime();
  const cutoff = new Date(cutoffUtc).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(cutoff)) return 'Not available';
  return dateLabel(startUtc) + ' - ' + dateLabel(new Date(cutoff - 1)) + ' UTC' + (inProgress ? ' | In progress' : '');
}

function sentenceCase(value) {
  const text = cleanText(value);
  return text ? text[0].toLocaleUpperCase('en-IN') + text.slice(1) : text;
}

function utcTodayStart() {
  const today = new Date();
  return Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
}
function cleanText(value, fallback = '') {
  return String(value ?? fallback).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, 120);
}

function filenameFor(period) {
  const suffix = period.period === 'month'
    ? `${period.year}-${String(period.month).padStart(2, '0')}` : String(period.year);
  return `RupeeFlow_Report_${suffix}.pdf`;
}

function assertReportData(data) {
  const report = data?.report;
  if (!report?.period || !report.current || !Array.isArray(report.categories) || !Array.isArray(report.trend)) {
    throw new Error('The report data is incomplete. Please try again.');
  }
  for (const value of [report.current.incomePaise, report.current.expensesPaise, report.current.moneyLeftPaise]) {
    if (!validPaise(value)) throw new Error('The report contains an invalid financial amount.');
  }
  if (report.categories.length > 100 || report.trend.length > 366 || (data.comparison?.categories?.length || 0) > 100) {
    throw new Error('This report is larger than the supported PDF size.');
  }
}

export function createSpendingReportPdf(data) {
  assertReportData(data);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const period = data.report.period;
  const title = `${reportPeriodLabel(period)} Spending Report`;
  let y = 0;

  function pageHeader(firstPage = false) {
    doc.setFillColor(237, 233, 254);
    doc.rect(0, 0, PAGE_WIDTH, firstPage ? 44 : 24, 'F');
    doc.setTextColor(91, 33, 182);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(firstPage ? 10 : 9);
    doc.text('RUPEEFLOW  /  SPENDING REPORT', MARGIN, 12);
    doc.setTextColor(35, 31, 45);
    doc.setFontSize(firstPage ? 19 : 12);
    doc.text(firstPage ? title : `${title} | continued`, MARGIN, firstPage ? 25 : 17);
    if (firstPage) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(76, 70, 89);
      doc.text(`Generated ${dateLabel(data.generatedAtUtc)} | UTC`, MARGIN, 36);
      const cutoffText = period.incomplete
        ? `In progress through ${dateLabel(new Date(new Date(period.cutoff).getTime() - 86400000))} UTC`
        : 'Complete period | UTC';
      doc.text(cutoffText, PAGE_WIDTH - MARGIN, 36, { align: 'right' });
      y = 53;
    } else y = 32;
  }

  function newPage() {
    doc.addPage();
    pageHeader(false);
  }

  function ensureSpace(height) {
    if (y + height > FOOTER_Y - 3) newPage();
  }

  function sectionHeading(label) {
    ensureSpace(18);
    doc.setTextColor(35, 31, 45);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(cleanText(label), MARGIN, y);
    y += 8;
  }

  function paragraph(text, options = {}) {
    const lines = doc.splitTextToSize(cleanText(text), CONTENT_WIDTH);
    const lineHeight = options.lineHeight || 4.4;
    ensureSpace(lines.length * lineHeight + 2);
    doc.setFont('helvetica', options.bold ? 'bold' : 'normal');
    doc.setFontSize(options.fontSize || 9);
    doc.setTextColor(76, 70, 89);
    doc.text(lines, MARGIN, y);
    y += lines.length * lineHeight + 3;
  }

  function drawTable(headers, rows, widths) {
    const rowLayouts = rows.map(row => {
      const cellLines = row.map((cell, index) => doc.splitTextToSize(cleanText(cell), widths[index] - 2));
      return { cellLines, rowHeight: Math.max(8.5, ...cellLines.map(lines => lines.length * 3.8 + 4)) };
    });
    const headerHeight = 7.5;
    if (rowLayouts.length && y + headerHeight + rowLayouts[0].rowHeight + 2 > FOOTER_Y - 3) newPage();
    const drawHeader = () => {
      doc.setFillColor(250, 249, 255);
      doc.rect(MARGIN, y - 4, CONTENT_WIDTH, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(52, 45, 69);
      let x = MARGIN + 1;
      headers.forEach((header, index) => {
        doc.text(cleanText(header), x, y + 0.5, { maxWidth: widths[index] - 2 });
        x += widths[index];
      });
      y += headerHeight;
    };
    if (!rowLayouts.length) return;
    drawHeader();
    rowLayouts.forEach(({ cellLines, rowHeight }) => {
      if (y + rowHeight + 2 > FOOTER_Y - 3) {
        newPage();
        drawHeader();
      }
      let x = MARGIN + 1;
      cellLines.forEach((lines, index) => {
        doc.setFont('helvetica', index === 0 ? 'bold' : 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(35, 31, 45);
        doc.text(lines, x, y + 2, { lineHeightFactor: 1.15 });
        x += widths[index];
      });
      y += rowHeight;
      doc.setDrawColor(225, 221, 235);
      doc.line(MARGIN, y - 1, PAGE_WIDTH - MARGIN, y - 1);
      y += 1;
    });
    y += 1;
  }
  pageHeader(true);
  if (!data.report.current.count) paragraph('No transactions were recorded in this period.');

  sectionHeading('Financial summary');
  const metrics = [
    ['Income', amount(data.report.current.incomePaise)],
    ['Expenses', amount(data.report.current.expensesPaise)],
    ['Money Left', amount(data.report.current.moneyLeftPaise)],
    ['Savings rate', data.report.current.savingsRate === null ? 'Not available' : `${data.report.current.savingsRate}%`],
  ];
  const gap = 3;
  const cardWidth = (CONTENT_WIDTH - gap * 3) / 4;
  metrics.forEach(([label, value], index) => {
    const x = MARGIN + index * (cardWidth + gap);
    doc.setFillColor(index === 0 ? 91 : 250, index === 0 ? 33 : 249, index === 0 ? 182 : 255);
    doc.setDrawColor(221, 214, 254);
    doc.roundedRect(x, y, cardWidth, 22, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(index === 0 ? 255 : 76, index === 0 ? 255 : 70, index === 0 ? 255 : 89);
    doc.text(label, x + 3, y + 7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(doc.splitTextToSize(value, cardWidth - 6), x + 3, y + 15, { lineHeightFactor: 1 });
  });
  y += 28;

  sectionHeading('Selected period vs previous period');
  const todayStart = utcTodayStart();
  const reportInProgress = period.incomplete && new Date(period.cutoff).getTime() > todayStart;
  paragraph('Selected period: ' + periodRangeLabel(period.start, period.cutoff, reportInProgress));
  paragraph('Previous period: ' + periodRangeLabel(period.previousStart, period.previousEnd));
  drawTable(['Measure', 'Selected period', 'Previous period', 'Change'], [
    ['Income', amount(data.report.current.incomePaise), amount(data.report.previous.incomePaise), signed(data.report.changes.income.differencePaise)],
    ['Expenses', amount(data.report.current.expensesPaise), amount(data.report.previous.expensesPaise), signed(data.report.changes.expenses.differencePaise)],
    ['Money Left', amount(data.report.current.moneyLeftPaise), amount(data.report.previous.moneyLeftPaise), signed(data.report.changes.moneyLeft.differencePaise)],
    ['Savings rate', data.report.current.savingsRate === null ? 'Not available' : `${data.report.current.savingsRate}%`,
      data.report.previous.savingsRate === null ? 'Not available' : `${data.report.previous.savingsRate}%`, 'See report values'],
  ], [34, 48, 48, CONTENT_WIDTH - 130]);

  sectionHeading('Spending by category');
  if (!data.report.categories.length) paragraph('No expense categories were recorded in this period.');
  else {
    paragraph('Bars show each category share of total expenses.', { fontSize: 8 });
    data.report.categories.forEach(item => {
      ensureSpace(12);
      const name = cleanText(item.name, 'Unknown category');
      const share = typeof item.share === 'number' && Number.isFinite(item.share)
        ? Math.max(0, Math.min(100, item.share)) : 0;
      const barWidth = (CONTENT_WIDTH - 64) * share / 100;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(35, 31, 45);
      doc.text(name, MARGIN, y);
      doc.text(amount(item.totalPaise), PAGE_WIDTH - MARGIN, y, { align: 'right' });
      doc.setFillColor(237, 233, 254); doc.roundedRect(MARGIN, y + 2, CONTENT_WIDTH - 64, 2, 1, 1, 'F');
      if (barWidth > 0) { doc.setFillColor(109, 40, 217); doc.roundedRect(MARGIN, y + 2, barWidth, 2, 1, 1, 'F'); }
      y += 11;
    });
    drawTable(['Category', 'Expense total', 'Share'], data.report.categories.map(item => [
      item.name, amount(item.totalPaise), item.share === null ? 'Not available' : `${item.share}%`,
    ]), [CONTENT_WIDTH * 0.48, CONTENT_WIDTH * 0.3, CONTENT_WIDTH * 0.22]);
  }

  sectionHeading(data.report.period.period === 'month' ? 'Daily income and expense trend' : 'Monthly income and expense trend');
  const trend = data.report.trend;
  const maxTrend = Math.max(0, ...trend.flatMap(item => [item.incomePaise, item.expensesPaise]));
  if (!maxTrend) paragraph('No trend amounts were recorded in this period.');
  else {
    ensureSpace(39);
    const chartY = y + 1;
    const chartHeight = 25;
    const slot = CONTENT_WIDTH / Math.max(trend.length, 1);
    trend.forEach((item, index) => {
      const center = MARGIN + slot * index + slot / 2;
      const barWidth = Math.max(0.6, Math.min(2.5, slot * 0.28));
      const heightFor = value => chartHeight * value / maxTrend;
      const incomeHeight = heightFor(item.incomePaise), expenseHeight = heightFor(item.expensesPaise);
      if (incomeHeight > 0) {
        doc.setFillColor(16, 185, 129);
        doc.rect(center - barWidth - 0.2, chartY + chartHeight - incomeHeight, barWidth, incomeHeight, 'F');
      }
      if (expenseHeight > 0) {
        doc.setFillColor(239, 68, 68);
        doc.rect(center + 0.2, chartY + chartHeight - expenseHeight, barWidth, expenseHeight, 'F');
      }
      if (index === 0 || index === trend.length - 1 || index === Math.floor(trend.length / 2)) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor(76, 70, 89);
        doc.text(String(item.bucket), center, chartY + chartHeight + 4, { align: 'center' });
      }
    });
    y += 37;
    paragraph('Income (green) and expenses (red); see the table for exact values.', { fontSize: 8 });
    drawTable(['Day/month', 'Income', 'Expenses', 'Money Left'], trend.map(item => [
      data.report.period.period === 'month' ? `Day ${item.bucket}` : MONTHS[item.bucket - 1] || `Month ${item.bucket}`,
      amount(item.incomePaise), amount(item.expensesPaise), amount(item.moneyLeftPaise),
    ]), [29, 48, 48, CONTENT_WIDTH - 125]);
  }

  if (data.comparison && !duplicatesReportComparison(data)) {
    sectionHeading('Advanced spending comparison');
    paragraph('Current period: ' + comparisonWindowLabel(data.comparison.periods.current, todayStart));
    paragraph('Comparison period: ' + comparisonWindowLabel(data.comparison.periods.comparison, todayStart));
    drawTable(['Measure', 'Current', 'Compared with', 'Difference'], [
      ['Income', amount(data.comparison.current.incomePaise), amount(data.comparison.comparison.incomePaise), signed(data.comparison.changes.income.differencePaise)],
      ['Expenses', amount(data.comparison.current.expensesPaise), amount(data.comparison.comparison.expensesPaise), signed(data.comparison.changes.expenses.differencePaise)],
      ['Money Left', amount(data.comparison.current.moneyLeftPaise), amount(data.comparison.comparison.moneyLeftPaise), signed(data.comparison.changes.moneyLeft.differencePaise)],
      ['Savings rate', data.comparison.current.savingsRate === null ? 'Not available' : `${data.comparison.current.savingsRate}%`,
        data.comparison.comparison.savingsRate === null ? 'Not available' : `${data.comparison.comparison.savingsRate}%`,
        data.comparison.changes.savingsRate.differencePercentagePoints === null ? 'Not available' : `${data.comparison.changes.savingsRate.differencePercentagePoints} percentage points`],
    ], [32, 45, 45, CONTENT_WIDTH - 122]);
    if (data.comparison.categories.length) {
      sectionHeading('Category changes');
      drawTable(['Category', 'Current', 'Compared with', 'Change'], data.comparison.categories.map(item => [
        item.name, amount(item.currentExpensesPaise), amount(item.comparisonExpensesPaise),
        `${signed(item.differencePaise)} | ${percent(item.percentChange)}`,
      ]), [38, 43, 43, CONTENT_WIDTH - 124]);
    }
    if (data.comparison.insights.length) {
      sectionHeading('Recorded insights');
      data.comparison.insights.slice(0, 3).forEach(item => {
        const value = item.differencePaise === undefined ? '' : ` by ${amount(Math.abs(item.differencePaise))}`;
        const text = item.code === 'NO_ACTIVITY' ? 'No activity was recorded in either comparison period.'
          : item.code === 'NO_CHANGE' ? 'No change was recorded across the compared periods.'
            : item.code === 'EXPENSES_INCREASED' ? 'Recorded expenses increased' + value + '.'
              : item.code === 'EXPENSES_DECREASED' ? 'Recorded expenses decreased' + value + '.'
                : item.code.startsWith('CATEGORY_SPENDING_') ? `${cleanText(item.categoryName, 'Category')} spending ${item.code.endsWith('INCREASED') ? 'increased' : 'decreased'}${value}.`
              : item.code === 'SAVINGS_RATE_INCREASED' || item.code === 'SAVINGS_RATE_DECREASED'
                ? `Savings rate ${item.code.endsWith('INCREASED') ? 'increased' : 'decreased'} by ${Math.abs(item.differencePercentagePoints)} percentage points.`
                : `${item.code.replaceAll('_', ' ').toLowerCase()}${value}.`;
        paragraph(sentenceCase(text));
      });
    }
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(221, 214, 254);
    doc.line(MARGIN, FOOTER_Y, PAGE_WIDTH - MARGIN, FOOTER_Y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(91, 85, 105);
    doc.text(`${reportPeriodLabel(period)} | UTC`, MARGIN, FOOTER_Y + 5);
    doc.text(`Page ${page} of ${pageCount}`, PAGE_WIDTH - MARGIN, FOOTER_Y + 5, { align: 'right' });
  }

  return { doc, filename: filenameFor(period) };
}
