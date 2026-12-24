import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../components/common/Button.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { EyeIcon } from '../components/dashboard/EyeIcon.jsx';
import { MoneyAmount } from '../components/dashboard/MoneyAmount.jsx';
import { NavIcon } from '../components/layout/NavIcon.jsx';
import { requestMoneyGuide } from '../services/moneyGuideService.js';
import { setAmountsVisible } from '../store/slices/uiSlice.js';

const SUGGESTED_QUESTIONS = [
  'Where did I spend the most this month?',
  'How much money is left this month?',
  'How can I plan a savings goal?',
];
const TOOLS = [
  { id: 'spendingInsights', name: 'Spending Insights', icon: 'reports', description: 'See where recorded spending is highest.', fields: [] },
  { id: 'budgetPlanner', name: 'Budget Planner', icon: 'wallet', description: 'Estimate whether your spending pace fits a limit.', fields: ['amount'] },
  { id: 'purchaseAssistant', name: 'Purchase Assistant', icon: 'payments', description: 'Check or compare planned purchases against recorded money.', fields: ['amount', 'comparisonAmount'] },
  { id: 'savingsPlanner', name: 'Savings Planner', icon: 'premium', description: 'Compare a target with your recent recorded pace.', fields: ['amount', 'months'] },
  { id: 'monthlyReview', name: 'Monthly Review', icon: 'home', description: 'Review income, expenses and the difference.', fields: [] },
];
const panel = 'rounded-2xl border border-outline-variant bg-surface-card p-4 shadow-card sm:p-5';
const input = 'min-h-11 w-full rounded-xl border border-outline-variant bg-surface-card px-3 text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const monthLabel = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date());
function fact(data, key) { return data?.facts?.find(item => item.key === key)?.value; }

export function MoneyGuidePage() {
  const dispatch = useDispatch();
  const visible = useSelector(state => state.ui.amountsVisible !== false);
  const [selected, setSelected] = useState('askAi');
  const [form, setForm] = useState({ amount: '', comparisonAmount: '', months: '6', question: '' });
  const [state, setState] = useState({ loading: true });
  const [validationError, setValidationError] = useState('');
  const requestId = useRef(0);
  const tool = TOOLS.find(item => item.id === selected);

  async function run(nextTool = selected, values = form) {
    const id = ++requestId.current;
    setState(previous => ({ ...previous, loading: true, error: null }));
    const body = {};
    if (['budgetPlanner', 'purchaseAssistant', 'savingsPlanner'].includes(nextTool)) body.amount = values.amount.trim();
    if (nextTool === 'purchaseAssistant' && values.comparisonAmount.trim()) body.comparisonAmount = values.comparisonAmount.trim();
    if (nextTool === 'savingsPlanner') body.months = Number(values.months);
    if (nextTool === 'askAi') body.question = values.question.trim();
    try {
      const data = await requestMoneyGuide(nextTool, body);
      if (id === requestId.current) setState(previous => ({
        data: { ...data, metrics: data.metrics ?? previous.data?.metrics ?? null }, loading: false,
      }));
    } catch (error) {
      if (id === requestId.current) setState(previous => ({ ...previous, loading: false,
        error: error.message || 'Could not load guidance. Please try again.' }));
    }
  }

  useEffect(() => { run('spendingInsights'); return () => { requestId.current += 1; }; }, []);

  function submit(event) {
    event.preventDefault();
    const amountPattern = /^\d{1,10}(\.\d{1,2})?$/;
    if (selected === 'askAi' && (!form.question.trim() || form.question.trim().length > 300)) {
      setValidationError('Enter a money question of up to 300 characters.'); return;
    }
    if (tool?.fields.includes('amount') && (!amountPattern.test(form.amount.trim()) || Number(form.amount) <= 0)) {
      setValidationError('Enter a positive amount with up to two decimal places.'); return;
    }
    if (selected === 'purchaseAssistant' && form.comparisonAmount.trim() &&
        (!amountPattern.test(form.comparisonAmount.trim()) || Number(form.comparisonAmount) <= 0)) {
      setValidationError('Enter a valid positive alternative price, or leave it blank.'); return;
    }
    if (selected === 'purchaseAssistant' && form.comparisonAmount.trim() &&
        Math.round(Number(form.comparisonAmount) * 100) === Math.round(Number(form.amount) * 100)) {
      setValidationError('Enter two different prices to compare.'); return;
    }
    if (tool?.fields.includes('months') && (!/^\d+$/.test(form.months) || Number(form.months) < 1 || Number(form.months) > 120)) {
      setValidationError('Choose a whole number of months from 1 to 120.'); return;
    }
    setValidationError('');
    run(selected, form);
  }

  const data = state.data;
  const metrics = data?.metrics;
  const entitlement = data?.entitlement;
  const guidance = data?.tool === selected ? data : null;
  function renderGuidance(result) {
    if (!result) return null;
    const resultTool = result.resolvedTool || result.tool;
    const budgetResult = fact(result, 'budgetEstimate');
    const purchaseResult = fact(result, 'purchaseCalculation');
    const comparison = fact(result, 'purchaseComparison');
    const savingsResult = fact(result, 'savingsPlan');
    const monthResult = fact(result, 'currentMonth') || result.metrics?.currentMonth || metrics?.currentMonth;
    const clarification = result.mode === 'clarification';
    return <article className="mt-4 rounded-2xl border border-primary/20 bg-primary-container p-4 sm:p-5" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-white/80 px-3 py-1 font-label text-label-md text-on-primary-container">{clarification ? 'A little more information needed' : 'Rule-based guidance'}</span>
        {!clarification && <span className="text-body-sm text-on-primary-container">{result.intentLabel ? `Question type: ${result.intentLabel}` : 'Uses RupeeFlow calculations · No AI request'}</span>}</div>
      <h4 className="mt-3 font-headline text-title-lg text-on-primary-container">{result.title}</h4>
      <p className="mt-2 text-body-md text-on-primary-container">{visible ? result.summary : 'Guidance details are hidden while privacy mode is on.'}</p>
      {!visible && <p className="mt-2 text-body-sm text-on-primary-container">Use Show amounts to reveal calculations and recommendations.</p>}
      {visible && !clarification && <>
        {(resultTool === 'askAi' || resultTool === 'monthlyReview') && monthResult && <div className="mt-3 rounded-xl bg-white/60 p-3 text-body-sm text-on-primary-container">
          <span className="font-label">Calculation:</span> Money received <MoneyAmount paise={monthResult.incomePaise} /> − money spent <MoneyAmount paise={monthResult.expensesPaise} /> = money left <MoneyAmount paise={monthResult.remainingPaise} />.
        </div>}
        {resultTool === 'budgetPlanner' && budgetResult && <div className="mt-3 rounded-xl bg-white/60 p-3 text-body-sm text-on-primary-container">
          <span className="font-label">Calculation:</span> Limit <MoneyAmount paise={fact(result, 'budgetLimitPaise')} /> − spent <MoneyAmount paise={budgetResult.spentPaise} /> = remaining <MoneyAmount paise={budgetResult.remainingPaise} />.
          {budgetResult.projectedMonthEndPaise !== null && <p className="mt-1">Estimated month-end spending: <MoneyAmount paise={budgetResult.projectedMonthEndPaise} />.</p>}
        </div>}
        {resultTool === 'purchaseAssistant' && purchaseResult && <div className="mt-3 rounded-xl bg-white/60 p-3 text-body-sm text-on-primary-container">
          <p>Recorded spending this month: <MoneyAmount paise={purchaseResult.currentMonthSpentPaise} />. Recorded upcoming expenses: <MoneyAmount paise={purchaseResult.upcomingExpensesPaise} />.</p>
          {purchaseResult.afterPurchasePaise === null
            ? <>Not enough recorded information to calculate what may be left after this purchase.</>
            : <><p className="mt-1"><span className="font-label">Calculation:</span> Available after upcoming expenses <MoneyAmount paise={purchaseResult.availableAfterUpcomingPaise} /> − purchase <MoneyAmount paise={purchaseResult.purchasePaise} /> = estimated money left <MoneyAmount paise={purchaseResult.afterPurchasePaise} />.</p>
              {purchaseResult.purchaseShareTenthsPercent !== null && <p className="mt-1">The purchase uses {purchaseResult.purchaseShareTenthsPercent / 10}% of the estimated available money.</p>}</>}
        </div>}
        {resultTool === 'purchaseAssistant' && comparison && <div className="mt-3 rounded-xl border border-primary/15 bg-white/60 p-3 text-body-sm text-on-primary-container">
          <h5 className="font-label text-label-md">Estimated comparison</h5>
          {comparison.primaryAfterPurchasePaise === null || comparison.alternativeAfterPurchasePaise === null
            ? <p className="mt-1">There is not enough recorded information to compare the amount left after both options.</p>
            : <><p className="mt-1">First option leaves <MoneyAmount paise={comparison.primaryAfterPurchasePaise} />; alternative leaves <MoneyAmount paise={comparison.alternativeAfterPurchasePaise} /> after recorded upcoming expenses.</p>
              <p className="mt-1">Difference: <MoneyAmount paise={Math.abs(comparison.differencePaise)} /> {comparison.differencePaise > 0 ? 'more remains with the alternative' : comparison.differencePaise < 0 ? 'more remains with the first option' : 'the estimates are equal'}.</p></>}
        </div>}
        {resultTool === 'savingsPlanner' && savingsResult && <div className="mt-3 rounded-xl bg-white/60 p-3 text-body-sm text-on-primary-container">
          <span className="font-label">Calculation:</span> Goal <MoneyAmount paise={savingsResult.targetPaise} /> ÷ {savingsResult.months} months = about <MoneyAmount paise={savingsResult.requiredMonthlyPaise} /> per month.
          {savingsResult.averageMonthlySurplusPaise !== null && <p className="mt-1">Recent average remainder: <MoneyAmount paise={savingsResult.averageMonthlySurplusPaise} /> per month.</p>}
        </div>}
        {result.recommendations?.length > 0 && <div className="mt-4 border-t border-on-primary-container/15 pt-3">
          <h5 className="font-label text-label-md text-on-primary-container">What you can try</h5>
          <ul className="mt-1 list-inside list-disc space-y-1 text-body-sm text-on-primary-container">{result.recommendations.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </div>}
        {result.assumptions?.length > 0 && <details className="mt-3 border-t border-on-primary-container/15 pt-3">
          <summary className="min-h-10 cursor-pointer py-2 font-label text-label-md text-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">How this was estimated</summary>
          <ul className="list-inside list-disc space-y-1 text-body-sm text-on-primary-container">{result.assumptions.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </details>}
      </>}
      <p className="mt-3 text-body-sm text-on-primary-container">Suggestions are based on recorded activity. They do not predict future results or change your transactions.</p>
    </article>;
  }

  const summaryCards = metrics ? [
    ['Money Left', metrics.currentMonth.remainingPaise, 'bg-primary text-on-primary border-primary'],
    ['Money Received', metrics.currentMonth.incomePaise, 'bg-income-container text-on-income-container border-income/30'],
    ['Money Spent', metrics.currentMonth.expensesPaise, 'bg-expense-container text-on-expense-container border-expense/30'],
  ] : [];

  return <div className="mx-auto flex min-w-0 max-w-6xl flex-col gap-4 sm:gap-5">
    <section className="rounded-3xl bg-primary px-5 py-5 text-on-primary shadow-card sm:flex sm:items-center sm:justify-between sm:px-7">
      <div className="max-w-2xl"><p className="font-label text-label-lg text-white/90">RupeeFlow Money Guide</p>
        <h2 className="mt-1 font-headline text-headline-lg text-white sm:text-display-sm">Clear answers for everyday money questions</h2>
        <p className="mt-2 text-body-sm text-white/90">Personal guidance uses private, local rules and your active records. Your personal questions and records are never sent to Gemini.</p></div>
      <div className="mt-4 flex flex-wrap items-center gap-2 sm:mt-0 sm:justify-end">
        <span className="inline-flex min-h-9 items-center gap-2 rounded-full bg-white/15 px-3 text-label-lg text-white"><NavIcon name="premium" />
          {entitlement ? `${entitlement.plan === 'pro' ? 'Pro' : 'Free'} plan` : 'Checking plan'}</span>
        {entitlement?.plan === 'free' && <Link to="/upgrade" className="min-h-11 rounded-xl border border-white/60 px-4 py-2.5 font-label text-label-lg text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">See Pro plan</Link>}
      </div>
    </section>

    <section className="rounded-2xl border border-outline-variant bg-surface-card p-3 shadow-card sm:p-4" aria-labelledby="guide-overview-heading">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div><h3 id="guide-overview-heading" className="font-label text-label-lg">{monthLabel} snapshot</h3>
          <p className="text-body-sm text-on-surface-variant">Active records · through today · UTC</p></div>
        <Button size="sm" variant="secondary" aria-label={visible ? 'Hide amounts' : 'Show amounts'} aria-pressed={!visible}
          onClick={() => dispatch(setAmountsVisible(!visible))}><EyeIcon hidden={!visible} />{visible ? 'Hide amounts' : 'Show amounts'}</Button>
      </div>
      {state.loading && !metrics && <p role="status" className="p-2 text-body-sm text-on-surface-variant">Loading your monthly snapshot…</p>}
      {state.error && !metrics && <div><StatusBanner variant="error" message={state.error} /><Button className="mt-2" size="sm" variant="secondary" onClick={() => run('spendingInsights')}>Retry overview</Button></div>}
      {metrics && <>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {summaryCards.map(([label, value, tone]) => <article key={label} className={`min-w-0 rounded-xl border px-2.5 py-3 sm:px-4 ${tone}`}>
            <h4 className="text-xs font-label sm:text-label-md">{label}</h4><p className="mt-1 break-all font-headline text-sm sm:text-headline-sm"><MoneyAmount paise={value} visible={visible} /></p>
          </article>)}
        </div>
        {metrics.currentMonth.incomeCount + metrics.currentMonth.expenseCount === 0 && <p className="mt-2 text-body-sm text-on-surface-variant">No active income or expense records this month yet. The snapshot shows zero recorded this month.</p>}
      </>}
    </section>

    <section className={panel} aria-labelledby="ask-money-guide-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><div className="flex items-center gap-2"><NavIcon name="guide" /><h3 id="ask-money-guide-heading" className="font-headline text-title-lg">Ask Money Guide</h3>
          <span className="rounded-full bg-surface-subtle px-2.5 py-1 text-label-md text-on-surface-variant">Rule-based</span></div>
          <p className="mt-1 text-body-sm text-on-surface-variant">Get a personal, rule-based answer using your recorded totals. Your question is not sent to Gemini.</p></div>
      </div>
      <div className="mt-4">
        <p className="mb-2 text-body-sm font-label">Try a question</p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map(question => <button key={question} type="button" disabled={!visible}
            onClick={() => { setForm(previous => ({ ...previous, question })); setValidationError(''); }}
            className="min-h-10 rounded-full border border-primary/30 bg-primary-container px-3 py-2 text-left text-body-sm text-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60">
            {question}
          </button>)}
        </div>
      </div>
      <form className="mt-4" onSubmit={submit}>
        <label className="block text-label-md" htmlFor="guide-question">Your money question
          <textarea id="guide-question" className={`${input} mt-1 min-h-20 py-3`} maxLength={300} value={visible ? form.question : ''} disabled={!visible}
            onChange={event => { setForm({ ...form, question: event.target.value }); setValidationError(''); }} placeholder="For example: How much money is left this month?" required />
        </label>
        {!visible && <p className="mt-1 text-body-sm text-on-surface-variant">Show amounts to enter a question when privacy mode is on.</p>}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-body-sm text-on-surface-variant">Private rule-based processing · {visible ? form.question.length : 0}/300</span>
          <Button type="submit" loading={state.loading} disabled={!visible}>{state.loading ? 'Preparing…' : 'Get guidance'}</Button></div>
      </form>
      {import.meta.env.DEV && <p className="mt-3 text-body-sm text-on-surface-variant">Internal fictional conversation testing is available in the <Link className="font-label text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" to="/internal-chat">development chat</Link>. It uses a fixed fictional scenario, never your records or questions.</p>}
      {validationError && selected === 'askAi' && <p role="alert" className="mt-2 text-body-sm text-expense">{validationError}</p>}
      {selected === 'askAi' && state.error && <div className="mt-3"><StatusBanner variant="error" message={state.error} /><Button className="mt-2" size="sm" variant="secondary" onClick={() => run('askAi')}>Retry</Button></div>}
      {selected === 'askAi' && state.loading && metrics && <p role="status" className="mt-3 text-body-sm text-on-surface-variant">Preparing local guidance…</p>}
      {selected === 'askAi' && guidance && renderGuidance(guidance)}
    </section>

    <section className={panel} aria-labelledby="guide-tools-heading">
      <div><h3 id="guide-tools-heading" className="font-headline text-title-lg">More guidance tools</h3>
        <p className="text-body-sm text-on-surface-variant">Spending, budget, purchase, savings and monthly review use private rules and backend calculations. Ask Money Guide detects these topics in plain English.</p></div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {TOOLS.map(item => <button key={item.id} type="button" aria-pressed={selected === item.id} onClick={() => { setSelected(item.id); setState(previous => ({ ...previous, error: null })); }}
          className={`flex min-h-[68px] items-center gap-3 rounded-xl border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selected === item.id ? 'border-primary bg-primary-container text-on-primary-container' : 'border-outline-variant bg-surface-card hover:bg-surface-subtle'}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-subtle"><NavIcon name={item.icon} /></span>
          <span><span className="block font-label text-label-lg">{item.name}</span><span className="block text-body-sm opacity-80">{item.description}</span></span>
        </button>)}
      </div>
      {tool && <div className="mt-4 rounded-xl bg-surface-subtle p-4" aria-labelledby="selected-tool-heading">
        <h4 id="selected-tool-heading" className="font-label text-label-lg">{tool.name}</h4>
        <p className="mt-1 text-body-sm text-on-surface-variant">{tool.description} Future-dated and deleted transactions are not counted as active spending.</p>
        <form className="mt-3" onSubmit={submit}>
          {validationError && selected !== 'askAi' && <p role="alert" className="mb-2 text-body-sm text-expense">{validationError}</p>}
          {tool.fields.includes('amount') && <label className="block max-w-sm text-label-md" htmlFor="guide-amount">{selected === 'budgetPlanner' ? 'Monthly spending limit (₹)' : selected === 'purchaseAssistant' ? 'First purchase price (₹)' : 'Savings goal (₹)'}
            <input id="guide-amount" className={`${input} mt-1`} type="text" inputMode="decimal" maxLength={13} value={visible ? form.amount : ''} disabled={!visible} onChange={event => { setForm({ ...form, amount: event.target.value }); setValidationError(''); }} required />
          </label>}
          {selected === 'purchaseAssistant' && <label className="mt-3 block max-w-sm text-label-md" htmlFor="guide-comparison-amount">Alternative purchase price (₹) · optional
            <input id="guide-comparison-amount" className={`${input} mt-1`} type="text" inputMode="decimal" maxLength={13} value={visible ? form.comparisonAmount : ''} disabled={!visible} onChange={event => { setForm({ ...form, comparisonAmount: event.target.value }); setValidationError(''); }} />
          </label>}
          {tool.fields.includes('months') && <label className="mt-3 block max-w-sm text-label-md" htmlFor="guide-months">Months to reach your goal
            <input id="guide-months" className={`${input} mt-1`} type="number" min="1" max="120" step="1" value={form.months} onChange={event => { setForm({ ...form, months: event.target.value }); setValidationError(''); }} required />
          </label>}
          <Button className="mt-3" type="submit" loading={state.loading} disabled={!visible && tool.fields.includes('amount')}>{state.loading ? 'Preparing…' : 'Get rule-based guidance'}</Button>
        </form>
        {state.error && selected !== 'askAi' && <div className="mt-3"><StatusBanner variant="error" message={state.error} /><Button className="mt-2" size="sm" variant="secondary" onClick={() => run()}>Retry</Button></div>}
        {state.loading && metrics && selected !== 'askAi' && <p role="status" className="mt-3 text-body-sm text-on-surface-variant">Preparing rule-based guidance…</p>}
        {guidance && renderGuidance(guidance)}
      </div>}
    </section>

    {entitlement && <section className="rounded-2xl border border-outline-variant bg-surface-card p-4 text-body-sm text-on-surface-variant" aria-labelledby="plan-benefits-heading">
      <div className="flex items-center justify-between gap-3"><h3 id="plan-benefits-heading" className="font-label text-label-lg text-on-surface">{entitlement.plan === 'pro' ? 'Your Pro plan' : 'Free plan'} · Money Guide</h3>
        {entitlement.plan === 'free' && <Link to="/upgrade" className="min-h-10 rounded-lg px-3 py-2 font-label text-label-md text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Pro plan details</Link>}</div>
      <p className="mt-1">Private rule-based guidance is available across the Money Guide tools. Your membership status is shown here; this page does not promise unavailable AI features.</p>
    </section>}
  </div>;
}
