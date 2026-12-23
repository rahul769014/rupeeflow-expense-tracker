import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { EyeIcon } from '../components/dashboard/EyeIcon.jsx';
import { MoneyAmount } from '../components/dashboard/MoneyAmount.jsx';
import { ReportTrend } from '../components/reports/ReportCharts.jsx';
import { CategoryBreakdownCard } from '../components/dashboard/CategoryBreakdownCard.jsx';
import { AdvancedComparisonPanel } from '../components/reports/AdvancedComparisonPanel.jsx';
import { setAmountsVisible } from '../store/slices/uiSlice.js';
import { fetchSpendingReport, downloadSpendingReport, fetchSpendingPdfData } from '../services/reportService.js';

const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const current = () => { const d = new Date(); return { period: 'month', year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 }; };
const labelDate = s => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(s));
const selectClass = 'min-h-11 rounded-xl border border-outline-variant bg-surface-card px-3 text-on-surface focus-visible:ring-2 focus-visible:ring-primary';
const panel = 'rounded-2xl border border-outline-variant bg-surface-card p-4 shadow-card sm:p-6';

export function SpendingReportsPage() {
  const dispatch = useDispatch();
  const user = useSelector(s => s.auth.user);
  const visible = useSelector(s => s.ui.amountsVisible !== false);
  const [selection, setSelection] = useState(current);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ loading: true });
  const [confirm, setConfirm] = useState(false);
  const [exportState, setExportState] = useState({});
  const [pdfConfirmation, setPdfConfirmation] = useState(false);
  const [pdfConsent, setPdfConsent] = useState(false);
  const [pdfState, setPdfState] = useState({});
  const [comparisonSelection, setComparisonSelection] = useState(() => {
    const today = new Date();
    return { period: 'month', year: today.getUTCFullYear(), month: today.getUTCMonth() + 1 };
  });
  const [includePdfComparison, setIncludePdfComparison] = useState(true);
  const activePro = Boolean(user?.isPro && !user?.isProExpired);
  const now = current();

  useEffect(() => {
    let active = true;
    setState({ loading: true });
    fetchSpendingReport(selection).then(data => { if (active) setState({ data }); })
      .catch(error => { if (active) setState({ error: error.message || 'Unable to load report.' }); });
    return () => { active = false; };
  }, [selection, revision]);

  function update(next) {
    setConfirm(false);
    setExportState({});
    setState({ loading: true });
    setSelection(next);
  }

  async function exportCsv() {
    setExportState({ loading: true });
    try {
      await downloadSpendingReport(selection);
      setExportState({ success: 'CSV download started.' });
    } catch (error) {
      setExportState({ error: error.message || 'Export failed. Please try again.' });
    } finally { setConfirm(false); }
  }

  async function exportPdf() {
    setPdfState({ loading: true });
    try {
      const [pdfData, pdfModule] = await Promise.all([
        fetchSpendingPdfData(selection, includePdfComparison ? comparisonSelection : null),
        import('../utils/spendingReportPdf.js'),
      ]);
      const { createSpendingReportPdf } = pdfModule;
      const { doc, filename } = createSpendingReportPdf(pdfData);
      doc.save(filename);
      setPdfState({ success: `PDF download started: ${filename}` });
      setPdfConfirmation(false);
      setPdfConsent(false);
    } catch (error) {
      setPdfState({ error: error.message || 'PDF export failed. Please try again.' });
    } finally {
      setPdfState(state => ({ ...state, loading: false }));
    }
  }

  function closePdfConfirmation() {
    if (pdfState.loading) return;
    setPdfConfirmation(false);
    setPdfConsent(false);
  }

  const data = state.data;
  const yearOptions = Array.from({ length: now.year - 1899 }, (_, i) => now.year - i);
  const maxMonth = selection.year === now.year ? now.month : 12;
  const cards = data ? [
    ['Money Left', data.current.moneyLeftPaise, 'bg-primary text-white border-primary'],
    ['Income', data.current.incomePaise, 'bg-income-container text-on-income-container border-income/30'],
    ['Expenses', data.current.expensesPaise, 'bg-expense-container text-on-expense-container border-expense/30'],
  ] : [];
  const rangeLabel = data && (data.period.incomplete
    ? `Through ${labelDate(new Date(new Date(data.period.cutoff).getTime() - 1))} UTC. Comparison uses the equivalent elapsed days.`
    : 'Complete period · UTC calendar dates.');
  const priorLabel = data && `${labelDate(data.period.previousStart)} – ${labelDate(new Date(new Date(data.period.previousEnd).getTime() - 1))}`;

  return <div className="flex min-w-0 flex-col gap-5 sm:gap-6">
    <section className="flex flex-col gap-4">
      <div><h2 className="font-headline text-headline-lg text-on-surface">Spending Reports</h2>
        <p className="text-body-md text-on-surface-variant">Explore where your money went and how your balance changes.</p></div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-label-md">Report period
          <select className={selectClass} value={selection.period} onChange={e => update({ ...selection, period: e.target.value })}>
            <option value="month">Monthly</option><option value="year">Yearly</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-label-md">Year
          <select className={selectClass} value={selection.year} onChange={e => {
            const year = Number(e.target.value);
            update({ ...selection, year, month: year === now.year ? Math.min(selection.month, now.month) : selection.month });
          }}>{yearOptions.map(y => <option key={y} value={y}>{y}</option>)}</select>
        </label>
        {selection.period === 'month' && <label className="flex flex-col gap-1 text-label-md">Month
          <select className={selectClass} value={selection.month} onChange={e => update({ ...selection, month: Number(e.target.value) })}>
            {months.slice(0, maxMonth).map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </label>}
        <Button variant="secondary" onClick={() => update({ ...now, period: selection.period })}>Reset to current period</Button>
        <Button variant="secondary" aria-label={visible ? 'Hide amounts' : 'Show amounts'} aria-pressed={!visible}
          onClick={() => dispatch(setAmountsVisible(!visible))}><EyeIcon hidden={!visible} />{visible ? 'Hide amounts' : 'Show amounts'}</Button>
        <Button disabled={!data || exportState.loading} onClick={() => setConfirm(true)}>Export CSV</Button>
        {activePro ? <Button variant="secondary" disabled={!data || pdfState.loading} onClick={() => {
          setPdfState({}); setPdfConsent(false); setIncludePdfComparison(true); setPdfConfirmation(true);
        }}>Download PDF</Button> : <Link to="/upgrade" className="inline-flex min-h-11 items-center rounded-xl border border-outline-variant bg-surface-card px-4 font-label text-label-lg text-primary hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">PDF export · Pro</Link>}
      </div>
      <p className="max-w-4xl text-body-sm text-on-surface-variant">
        Reports use UTC dates. Current-period totals stop at the UTC cutoff shown below and exclude future-dated entries. Home month totals include all active entries in the selected month; local time zones may place a transaction on a different UTC day.
      </p>
    </section>
    {confirm && <section role="alert" className={panel}>
      <h3 className="font-headline text-title-lg">Download financial data?</h3>
      <p className="my-3">The CSV contains unmasked transaction amounts and titles, even when amounts are hidden. Save it only to a trusted device.</p>
      <div className="flex flex-wrap gap-2"><Button onClick={exportCsv} loading={exportState.loading}>Confirm download</Button>
        <Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button></div>
    </section>}
    {exportState.error && <StatusBanner variant="error" message={exportState.error} />}
    {exportState.success && <StatusBanner variant="success" message={exportState.success} />}
    {pdfState.error && !pdfConfirmation && <StatusBanner variant="error" message={pdfState.error} />}
    {pdfState.success && <StatusBanner variant="success" message={pdfState.success} />}
    {state.loading && <p role="status" className={panel}>Loading spending report…</p>}
    {state.error && <div><StatusBanner variant="error" message={state.error} /><Button variant="secondary" onClick={() => setRevision(r => r + 1)}>Retry</Button></div>}
    {data && <>
      <p className="text-body-sm text-on-surface-variant">{rangeLabel}</p>
      {data.current.count === 0 && <StatusBanner message="No transactions were recorded in this period." />}
      <section aria-label="Period summary" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {cards.map(([title, value, tone], i) => <article key={title} className={`min-w-0 rounded-2xl border p-4 shadow-card sm:p-5 ${i === 0 ? 'col-span-2 lg:col-span-1' : ''} ${tone}`}>
          <h3 className="font-label text-label-lg">{title}</h3>
          <p className="mt-3 break-words font-headline text-headline-md"><MoneyAmount paise={value} visible={visible} /></p>
        </article>)}
      </section>
      <section className={panel} aria-label="Previous period comparison">
        <h3 className="font-headline text-title-lg">Compared with the previous {selection.period}</h3>
        <p className="mt-1 text-body-sm text-on-surface-variant">{priorLabel} · UTC</p>
        {visible ? <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div><p className="font-label">Savings rate</p><p>{data.current.savingsRate === null ? 'N/A — no income' : data.current.savingsRate + '%'}</p>
            <p className="text-body-sm text-on-surface-variant">Money Left divided by income.</p></div>
          <div><p className="font-label">Change in spending</p>
            <p><MoneyAmount paise={data.comparison.expenses.differencePaise} /> {data.comparison.expenses.percent === null ? '(no previous spending)' : `(${data.comparison.expenses.percent}% change)`}</p></div>
          <div><p className="font-label">Income change</p><MoneyAmount paise={data.comparison.income.differencePaise} />
            <p className="text-body-sm text-on-surface-variant">Previous: <MoneyAmount paise={data.previous.incomePaise} /></p></div>
          <div><p className="font-label">Money Left change</p><MoneyAmount paise={data.comparison.moneyLeft.differencePaise} />
            <p className="text-body-sm text-on-surface-variant">Previous: <MoneyAmount paise={data.previous.moneyLeftPaise} /></p></div>
        </div> : <p className="mt-3">Comparison and savings rate hidden.</p>}
      </section>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[1fr_1.5fr]">
        <CategoryBreakdownCard breakdown={data.breakdown.map(item => ({ ...item, percentage: item.share }))} amountsVisible={visible}
          periodLabel="Selected period" emptyTitle="No expenses in this period" emptyDescription="Expenses recorded in this period will appear here." />
        <ReportTrend trend={data.trend} period={selection.period} visible={visible} />
      </div>
    </>}
    <AdvancedComparisonPanel activePro={activePro} expiredPro={Boolean(user?.isProExpired)} visible={visible}
      onSelectionChange={setComparisonSelection} />

    <Modal isOpen={pdfConfirmation} onClose={closePdfConfirmation} title="Download PDF report?" footer={<>
      <Button variant="secondary" onClick={closePdfConfirmation} disabled={pdfState.loading}>Cancel</Button>
      <Button onClick={exportPdf} loading={pdfState.loading} disabled={!pdfConsent || pdfState.loading}>Download report</Button>
    </>}>
      <div className="space-y-4 p-6">
        <p className="text-body-md text-on-surface">The PDF contains unmasked financial totals, category spending and charts for the selected report period{includePdfComparison ? ', plus the selected advanced comparison' : ''}.</p>
        <p className="text-body-sm text-on-surface-variant">The file is saved on this device. Anyone with access to the file may see its financial details. No account name, email, transaction titles or notes are included.</p>
        <label className="flex items-start gap-3 text-body-sm text-on-surface">
          <input type="checkbox" className="mt-1 h-4 w-4 rounded border-outline-variant text-primary focus-visible:ring-primary" checked={includePdfComparison}
            onChange={event => setIncludePdfComparison(event.target.checked)} />
          <span>Include the selected advanced comparison</span>
        </label>
        <label className="flex items-start gap-3 text-body-sm text-on-surface">
          <input type="checkbox" className="mt-1 h-4 w-4 rounded border-outline-variant text-primary focus-visible:ring-primary" checked={pdfConsent}
            onChange={event => setPdfConsent(event.target.checked)} />
          <span>I understand this PDF includes actual financial amounts even when amounts are hidden on screen.</span>
        </label>
        {pdfState.error && <StatusBanner variant="error" message={pdfState.error} />}
      </div>
    </Modal>
  </div>;
}
