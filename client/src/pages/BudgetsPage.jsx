import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../components/common/Button.jsx';
import { Card } from '../components/common/Card.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { EyeIcon } from '../components/dashboard/EyeIcon.jsx';
import { MoneyAmount } from '../components/dashboard/MoneyAmount.jsx';
import { setAmountsVisible } from '../store/slices/uiSlice.js';
import { fetchCategoriesApi } from '../services/categoryService.js';
import { createBudget, deleteBudget, fetchBudgets, updateBudget } from '../services/budgetService.js';
import { formatDisplayDate } from '../utils/formatDate.js';

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const WARNING = {
  on_track: { label: 'On track', className: 'bg-income-container text-on-income-container' },
  approaching_limit: { label: 'Approaching budget', className: 'bg-primary-container text-on-primary-container' },
  limit_reached: { label: 'Budget reached', className: 'bg-expense-container text-on-expense-container' },
  over_budget: { label: 'Over budget', className: 'bg-expense-container text-on-expense-container' },
};

function periodLabel(year, month) { return `${MONTHS[month - 1]} ${year}`; }
function sumPaise(rows, field) { return rows.reduce((total, row) => total + (Number.isSafeInteger(row[field]) ? row[field] : 0), 0); }

function BudgetForm({ budget, categories, year, month, onClose, onSaved }) {
  const [categoryId, setCategoryId] = useState(budget?.category?.id || '');
  const [limitAmount, setLimitAmount] = useState(budget?.limitAmount ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async event => {
    event.preventDefault();
    setError('');
    if (!budget && !categoryId) { setError('Choose a spending category.'); return; }
    if (!/^\d+(?:\.\d{1,2})?$/.test(limitAmount) || Number(limitAmount) <= 0) {
      setError('Enter a budget amount greater than ₹0, with up to 2 decimal places.'); return;
    }
    setSaving(true);
    try {
      if (budget) await updateBudget(budget.id, { limitAmount });
      else await createBudget({ categoryId, year, month, limitAmount });
      await onSaved();
    } catch (err) {
      setError(err.errors?.[0]?.message || err.message || 'Could not save this budget. Please try again.');
    } finally { setSaving(false); }
  };

  return <Modal isOpen onClose={onClose} title={budget ? 'Edit category budget' : 'Create category budget'} footer={<>
    <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
    <Button type="submit" form="budget-form" loading={saving}>{budget ? 'Save changes' : 'Create budget'}</Button>
  </>}>
    <form id="budget-form" onSubmit={submit} className="flex flex-col gap-4 p-5 sm:p-6">
      {error && <StatusBanner variant="error" message={error} />}
      {budget ? <div className="rounded-xl bg-surface-subtle p-3 text-body-md text-on-surface">{budget.category.name} · {periodLabel(year, month)}</div> : <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface">
        Spending category
        <select autoFocus required value={categoryId} onChange={event => setCategoryId(event.target.value)} className="min-h-11 rounded-xl border border-outline-variant bg-surface-card px-3 text-body-md text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <option value="">Choose a category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </label>}
      <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface">
        Monthly limit
        <div className="flex min-h-11 items-center rounded-xl border border-outline-variant bg-surface-card px-3 focus-within:ring-2 focus-within:ring-primary"><span className="text-on-surface-variant" aria-hidden="true">₹</span><input autoFocus={Boolean(budget)} required inputMode="decimal" type="text" value={limitAmount} onChange={event => setLimitAmount(event.target.value)} placeholder="e.g. 5,000" aria-label="Monthly budget amount in rupees" className="min-w-0 flex-1 border-0 bg-transparent text-body-md text-on-surface focus:outline-none focus:ring-0" /></div>
        <span className="font-body text-body-sm text-on-surface-variant">Enter an amount in rupees, up to 2 decimal places.</span>
      </label>
    </form>
  </Modal>;
}

export function BudgetsPage() {
  const dispatch = useDispatch();
  const user = useSelector(state => state.auth.user);
  const visible = useSelector(state => state.ui.amountsVisible !== false);
  const activePro = Boolean(user?.isPro && !user?.isProExpired);
  const transactionMutationRevision = useSelector(state => state.transactions?.mutationRevision || 0);
  const now = new Date();
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [budgets, setBudgets] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(activePro);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(!activePro);
  const [formBudget, setFormBudget] = useState(undefined);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState('');
  const previousTransactionMutationRevision = useRef(transactionMutationRevision);

  const load = useCallback(async (signal) => {
    setLoading(true); setError('');
    try {
      const [result] = await Promise.all([fetchBudgets(year, month), fetchCategoriesApi('expense').then(items => {
        if (!signal?.aborted) setCategories(items);
      })]);
      if (signal?.aborted) return;
      setBudgets(result.budgets || []); setLocked(false);
    } catch (err) {
      if (signal?.aborted) return;
      if (err.status === 403) setLocked(true);
      else setError(err.message || 'Could not load budgets. Please try again.');
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [year, month]);

  useEffect(() => {
    if (!activePro) { setLocked(true); setLoading(false); return undefined; }
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [activePro, load]);

  useEffect(() => {
    if (previousTransactionMutationRevision.current !== transactionMutationRevision) {
      previousTransactionMutationRevision.current = transactionMutationRevision;
      if (activePro) load();
    }
  }, [activePro, load, transactionMutationRevision]);

  const totals = useMemo(() => ({
    limit: sumPaise(budgets, 'limitPaise'), spent: sumPaise(budgets, 'spentPaise'), remaining: sumPaise(budgets, 'remainingPaise'),
  }), [budgets]);
  const currentYear = now.getUTCFullYear();
  const resetPeriod = () => { setYear(now.getUTCFullYear()); setMonth(now.getUTCMonth() + 1); };
  const changeMonth = value => {
    const [nextYear, nextMonth] = value.split('-').map(Number);
    setYear(nextYear); setMonth(nextMonth);
  };
  const monthOptions = [];
  for (let offset = 0; offset < 60; offset += 1) {
    const d = new Date(Date.UTC(currentYear, now.getUTCMonth() - offset, 1));
    monthOptions.push({ value: `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`, label: periodLabel(d.getUTCFullYear(), d.getUTCMonth() + 1) });
  }
  const selectedPeriod = `${year}-${month}`;

  const onSaved = async () => { setFormBudget(undefined); setNotice('Budget saved. Spending is calculated from your active expenses.'); await load(); };
  const removeBudget = async () => {
    if (!deleteTarget) return;
    setDeleting(true); setError('');
    try { await deleteBudget(deleteTarget.id); setDeleteTarget(null); setNotice('Budget deleted. Your transactions are unchanged.'); await load(); }
    catch (err) { setError(err.message || 'Could not delete this budget. Please try again.'); }
    finally { setDeleting(false); }
  };

  if (locked) return <div className="mx-auto max-w-2xl py-8">
    <Card className="border-primary/25 bg-primary-container/40 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary text-on-primary"><span className="material-symbols-outlined text-2xl" aria-hidden="true">account_balance_wallet</span></div>
      <h2 className="mt-4 font-headline text-headline-md text-on-surface">Category budgets are a Pro feature</h2>
      <p className="mx-auto mt-2 max-w-lg font-body text-body-md text-on-surface-variant">Set a monthly limit for each spending category. RupeeFlow tracks spending from your active expenses and shows when you are approaching or over a limit.</p>
      {user?.isProExpired && <p className="mt-3 font-label text-label-md text-on-surface">Your Pro access has expired{user.proExpiresAt ? ` · ended ${formatDisplayDate(user.proExpiresAt)}` : ''}.</p>}
      <Link to="/upgrade" className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 font-label text-label-lg text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{user?.isProExpired ? 'Renew Pro membership' : 'See Pro membership'}</Link>
      <p className="mt-3 font-body text-body-sm text-on-surface-variant">₹199 for 30 days · one-time payment · manual renewal</p>
    </Card>
  </div>;

  return <div className="flex flex-col gap-5">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="font-label text-label-md text-primary">Pro feature</p><h2 className="font-headline text-headline-md text-on-surface">Category budgets</h2><p className="mt-1 font-body text-body-md text-on-surface-variant">Set monthly limits and track spending from recorded expenses.</p></div>
      <Button variant="secondary" aria-label={visible ? 'Hide amounts' : 'Show amounts'} aria-pressed={!visible} onClick={() => dispatch(setAmountsVisible(!visible))}><EyeIcon hidden={!visible} />{visible ? 'Hide amounts' : 'Show amounts'}</Button>
    </header>

    <div className="flex flex-col gap-3 rounded-2xl border border-outline-variant bg-surface-card p-4 sm:flex-row sm:items-end sm:justify-between">
      <label className="flex flex-col gap-1 font-label text-label-md text-on-surface" htmlFor="budget-period">Month
        <select id="budget-period" value={selectedPeriod} onChange={event => changeMonth(event.target.value)} aria-label="Select budget month" className="min-h-11 min-w-52 rounded-xl border border-outline-variant bg-surface-card px-3 text-body-md text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          {monthOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-2"><Button variant="secondary" size="sm" onClick={resetPeriod}>Current month</Button><Button onClick={() => { setNotice(''); setFormBudget(null); }}>Add category budget</Button></div>
    </div>

    {notice && <StatusBanner variant="success" message={notice} />}
    {error && <StatusBanner variant="error" message={error} className="flex-wrap" />}
    {error && <Button variant="secondary" className="self-start" onClick={() => load()}>Try again</Button>}

    {!error && <section aria-label={`${periodLabel(year, month)} budget summary`} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {[['Total budget', totals.limit, 'text-on-surface'], ['Spent', totals.spent, 'text-expense'], ['Remaining', totals.remaining, totals.remaining < 0 ? 'text-expense' : 'text-income']].map(([label, amount, color]) => <Card key={label} padding="sm" className="flex flex-col gap-2">
        <h3 className="font-label text-label-md text-on-surface-variant">{label}</h3><p className={`font-headline text-headline-md ${color}`}><MoneyAmount paise={amount} visible={visible} /></p><p className="font-body text-body-sm text-on-surface-variant">{periodLabel(year, month)}</p>
      </Card>)}
    </section>}

    {loading ? <div role="status" aria-live="polite" className="rounded-2xl border border-outline-variant bg-surface-card p-8 text-center text-on-surface-variant"><span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent align-middle" aria-hidden="true" /> <span className="ml-2">Loading budgets…</span></div>
      : !error && budgets.length === 0 ? <Card className="py-10 text-center"><span className="material-symbols-outlined text-4xl text-primary" aria-hidden="true">savings</span><h3 className="mt-2 font-headline text-title-lg text-on-surface">No budgets for {periodLabel(year, month)}</h3><p className="mt-1 font-body text-body-md text-on-surface-variant">Choose a category and set a monthly limit to get started.</p><Button className="mt-4" onClick={() => { setNotice(''); setFormBudget(null); }}>Create your first budget</Button></Card>
      : !error && <section aria-label="Category budgets" className="grid grid-cols-1 gap-4 md:grid-cols-2">{budgets.map(budget => {
        const warning = WARNING[budget.warning] || WARNING.on_track;
        const percentage = Math.max(0, Number(budget.percentage) || 0);
        const progress = Math.min(100, percentage);
        return <Card key={budget.id} className="flex flex-col gap-4" aria-label={`${budget.category.name} budget`}>
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate font-headline text-title-lg text-on-surface">{budget.category.name}</h3><span className={`mt-1 inline-flex rounded-full px-2.5 py-1 font-label text-label-sm ${visible ? warning.className : 'bg-surface-subtle text-on-surface-variant'}`}>{visible ? warning.label : 'Details hidden'}</span></div>
            <div className="flex shrink-0 gap-1"><Button variant="secondary" size="sm" aria-label={`Edit ${budget.category.name} budget`} onClick={() => { setNotice(''); setFormBudget(budget); }}>Edit</Button><Button variant="danger" size="sm" aria-label={`Delete ${budget.category.name} budget`} onClick={() => { setError(''); setDeleteTarget(budget); }}>Delete</Button></div>
          </div>
          <div className="flex items-baseline justify-between gap-2"><p className="font-label text-label-md text-on-surface-variant">Spent</p><p className="font-label text-label-lg text-on-surface"><MoneyAmount paise={budget.spentPaise} visible={visible} /> <span className="text-on-surface-variant">of</span> <MoneyAmount paise={budget.limitPaise} visible={visible} /></p></div>
          {visible ? <div role="progressbar" aria-label={`${budget.category.name} budget used`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress)} className="h-2.5 overflow-hidden rounded-full bg-surface-subtle"><div className={`h-full rounded-full ${budget.warning === 'over_budget' || budget.warning === 'limit_reached' ? 'bg-expense' : budget.warning === 'approaching_limit' ? 'bg-primary' : 'bg-income'}`} style={{ width: `${progress}%` }} /></div> : <div aria-hidden="true" className="h-2.5 rounded-full bg-surface-subtle" />}
          <div className="flex justify-between gap-2 font-body text-body-sm text-on-surface-variant"><span>{visible ? `${Math.round(percentage)}% used` : 'Progress hidden'}</span><span>{visible ? <>{budget.remainingPaise < 0 ? 'Over by ' : 'Remaining '}<MoneyAmount paise={budget.remainingPaise < 0 ? budget.overBudgetPaise : budget.remainingPaise} /></> : 'Budget details hidden'}</span></div>
        </Card>;
      })}</section>}

    {formBudget !== undefined && <BudgetForm budget={formBudget || undefined} categories={categories} year={year} month={month} onClose={() => setFormBudget(undefined)} onSaved={onSaved} />}
    {deleteTarget && <Modal isOpen onClose={() => !deleting && setDeleteTarget(null)} title="Delete category budget" footer={<><Button variant="secondary" onClick={() => setDeleteTarget(null)} disabled={deleting}>Cancel</Button><Button variant="danger" onClick={removeBudget} loading={deleting}>Delete budget</Button></>}>
      <div className="p-5 sm:p-6"><p className="font-body text-body-md text-on-surface">Delete the {deleteTarget.category.name} budget for {periodLabel(year, month)}?</p><p className="mt-2 font-body text-body-sm text-on-surface-variant">This removes only the limit. Your recorded transactions remain unchanged.</p></div>
    </Modal>}
  </div>;
}
