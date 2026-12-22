import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../components/common/Button.jsx';
import { Card } from '../components/common/Card.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { EyeIcon } from '../components/dashboard/EyeIcon.jsx';
import { MoneyAmount } from '../components/dashboard/MoneyAmount.jsx';
import { setAmountsVisible } from '../store/slices/uiSlice.js';
import {
  createSavingsContribution, createSavingsGoal, deleteSavingsContribution, deleteSavingsGoal,
  fetchSavingsContributions, fetchSavingsGoals, updateSavingsContribution, updateSavingsGoal,
} from '../services/savingsGoalService.js';
import { formatDisplayDate } from '../utils/formatDate.js';

const AMOUNT_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const FIELD_CLASS = 'min-h-11 w-full rounded-xl border border-outline-variant bg-surface-card px-3 text-body-md text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const HELP_COPY = 'Contributions are self-reported progress entries, not verified bank transfers. They do not change transactions, Money Left, budgets or reports.';

function utcToday() { return new Date().toISOString().slice(0, 10); }

function dateLabel(value) {
  if (!value) return 'No target date';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(Date.UTC(year, month - 1, day)));
  }
  return formatDisplayDate(value);
}

function apiMessage(error, fallback) {
  return error?.errors?.[0]?.message || error?.message || fallback;
}

function makeIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}

function GoalForm({ goal, saving, onClose, onSave }) {
  const [title, setTitle] = useState(goal?.title || '');
  const [targetAmount, setTargetAmount] = useState(goal?.targetAmount || '');
  const [targetDate, setTargetDate] = useState(goal?.targetDate || '');
  const [error, setError] = useState('');

  const submit = async event => {
    event.preventDefault(); setError('');
    if (!title.trim() || title.trim().length > 80) { setError('Enter a goal name with up to 80 characters.'); return; }
    if (!AMOUNT_PATTERN.test(targetAmount) || Number(targetAmount) <= 0) { setError('Enter a target greater than ₹0, with up to 2 decimal places.'); return; }
    try {
      await onSave({ title: title.trim(), targetAmount, targetDate: targetDate || null, ...(goal ? { revision: goal.revision } : {}) });
    } catch (saveError) { setError(apiMessage(saveError, 'Could not save this goal. Please try again.')); }
  };

  return <Modal isOpen onClose={onClose} title={goal ? 'Edit savings goal' : 'Create a savings goal'} footer={<>
    <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
    <Button type="submit" form="savings-goal-form" loading={saving}>{goal ? 'Save changes' : 'Create goal'}</Button>
  </>}>
    <form id="savings-goal-form" onSubmit={submit} className="flex flex-col gap-4 p-5 sm:p-6" noValidate>
      {error && <StatusBanner variant="error" message={error} />}
      <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface" htmlFor="goal-title">Goal name
        <input id="goal-title" autoFocus maxLength={80} required value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Emergency fund" className={FIELD_CLASS} />
      </label>
      <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface" htmlFor="goal-target">Target amount
        <div className="flex min-h-11 items-center rounded-xl border border-outline-variant bg-surface-card px-3 focus-within:ring-2 focus-within:ring-primary"><span className="text-on-surface-variant" aria-hidden="true">₹</span><input id="goal-target" required inputMode="decimal" type="text" value={targetAmount} onChange={event => setTargetAmount(event.target.value)} placeholder="e.g. 25000" className="min-w-0 flex-1 border-0 bg-transparent text-body-md text-on-surface focus:outline-none focus:ring-0" /></div>
        <span className="font-body text-body-sm text-on-surface-variant">Use rupees and up to 2 decimal places.</span>
      </label>
      <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface" htmlFor="goal-target-date">Target date <span className="font-body text-body-sm text-on-surface-variant">Optional</span>
        <input id="goal-target-date" type="date" value={targetDate} onChange={event => setTargetDate(event.target.value)} className={FIELD_CLASS} />
      </label>
      <p className="rounded-xl bg-primary-container/50 p-3 font-body text-body-sm text-on-primary-container">A goal tracks your own progress. RupeeFlow does not move or verify money.</p>
    </form>
  </Modal>;
}

function ContributionForm({ goal, contribution, saving, onClose, onSave }) {
  const [amount, setAmount] = useState(contribution?.amount || '');
  const [date, setDate] = useState(contribution?.contributionDate || utcToday());
  const [note, setNote] = useState(contribution?.note || '');
  const [error, setError] = useState('');

  const submit = async event => {
    event.preventDefault(); setError('');
    if (!AMOUNT_PATTERN.test(amount) || Number(amount) <= 0) { setError('Enter an amount greater than ₹0, with up to 2 decimal places.'); return; }
    if (!date || date > utcToday()) { setError('Choose today or a past contribution date.'); return; }
    if (note.trim().length > 160) { setError('Keep the note to 160 characters or fewer.'); return; }
    try {
      await onSave({ amount, contributionDate: date, note: note.trim(), ...(contribution ? { revision: contribution.revision } : {}) });
    } catch (saveError) { setError(apiMessage(saveError, 'Could not save this contribution. Please try again.')); }
  };

  return <Modal isOpen onClose={onClose} title={contribution ? 'Correct contribution' : 'Add contribution'} footer={<>
    <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
    <Button type="submit" form="savings-contribution-form" loading={saving}>{contribution ? 'Save correction' : 'Record contribution'}</Button>
  </>}>
    <form id="savings-contribution-form" onSubmit={submit} className="flex flex-col gap-4 p-5 sm:p-6" noValidate>
      {error && <StatusBanner variant="error" message={error} />}
      <p className="rounded-xl bg-surface-subtle p-3 font-body text-body-sm text-on-surface-variant">{HELP_COPY}</p>
      <p className="font-label text-label-md text-on-surface">For: <span className="font-body">{goal.title}</span></p>
      <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface" htmlFor="contribution-amount">Contribution amount
        <div className="flex min-h-11 items-center rounded-xl border border-outline-variant bg-surface-card px-3 focus-within:ring-2 focus-within:ring-primary"><span className="text-on-surface-variant" aria-hidden="true">₹</span><input id="contribution-amount" required inputMode="decimal" type="text" value={amount} onChange={event => setAmount(event.target.value)} placeholder="e.g. 1000" className="min-w-0 flex-1 border-0 bg-transparent text-body-md text-on-surface focus:outline-none focus:ring-0" /></div>
      </label>
      <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface" htmlFor="contribution-date">Contribution date
        <input id="contribution-date" type="date" max={utcToday()} required value={date} onChange={event => setDate(event.target.value)} className={FIELD_CLASS} />
      </label>
      <label className="flex flex-col gap-1.5 font-label text-label-md text-on-surface" htmlFor="contribution-note">Note <span className="font-body text-body-sm text-on-surface-variant">Optional · up to 160 characters</span>
        <input id="contribution-note" maxLength={160} value={note} onChange={event => setNote(event.target.value)} className={FIELD_CLASS} />
      </label>
    </form>
  </Modal>;
}

function GoalCard({ goal, visible, onEdit, onDelete, onContribute, onHistory }) {
  const progress = Number.isFinite(goal.progressPercent) ? Math.min(100, Math.max(0, goal.progressPercent)) : 0;
  const completed = goal.completed;
  return <Card className="flex flex-col gap-4" aria-label={`${goal.title} savings goal`}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="break-words font-headline text-title-lg text-on-surface">{goal.title}</h3>
        <p className="mt-1 font-body text-body-sm text-on-surface-variant">Target date · {dateLabel(goal.targetDate)}</p>
        <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 font-label text-label-sm ${visible ? completed ? 'bg-income-container text-on-income-container' : 'bg-primary-container text-on-primary-container' : 'bg-surface-subtle text-on-surface-variant'}`}>
          {visible ? completed ? 'Target reached' : 'In progress' : 'Status hidden'}
        </span>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button variant="secondary" size="sm" aria-label={`Edit ${goal.title}`} onClick={() => onEdit(goal)}>Edit</Button>
        <Button variant="danger" size="sm" aria-label={`Delete ${goal.title}`} onClick={() => onDelete(goal)}>Delete</Button>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-3">
      <div className="rounded-xl bg-surface-subtle p-3"><p className="font-label text-label-sm text-on-surface-variant">Target</p><p className="mt-1 font-headline text-title-lg text-on-surface"><MoneyAmount paise={goal.targetPaise} visible={visible} /></p></div>
      <div className="rounded-xl bg-primary-container/50 p-3"><p className="font-label text-label-sm text-on-primary-container">Recorded savings</p><p className="mt-1 font-headline text-title-lg text-on-primary-container"><MoneyAmount paise={goal.contributedPaise} visible={visible} /></p></div>
      <div className="rounded-xl bg-surface-subtle p-3"><p className="font-label text-label-sm text-on-surface-variant">Remaining</p><p className="mt-1 font-label text-label-lg text-on-surface">{visible ? <MoneyAmount paise={Math.max(0, goal.remainingPaise)} /> : <MoneyAmount paise={goal.remainingPaise} visible={false} />}</p></div>
      {visible && goal.overTargetPaise > 0 && <div className="rounded-xl bg-income-container p-3"><p className="font-label text-label-sm text-on-income-container">Over target</p><p className="mt-1 font-label text-label-lg text-on-income-container"><MoneyAmount paise={goal.overTargetPaise} /></p></div>}
      {!visible && <div aria-hidden="true" className="rounded-xl bg-surface-subtle p-3"><p className="font-label text-label-sm text-on-surface-variant">Details hidden</p><p className="mt-1 font-label text-label-lg text-on-surface-variant">••••</p></div>}
    </div>

    {visible ? <div>
      <div role="progressbar" aria-label={`${goal.title} progress`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress)} aria-valuetext={`${progress}%`} className="h-2.5 overflow-hidden rounded-full bg-surface-subtle"><div className={`h-full rounded-full ${completed ? 'bg-income' : 'bg-primary'}`} style={{ width: `${progress}%` }} /></div>
      <p className="mt-1.5 flex justify-between font-body text-body-sm text-on-surface-variant"><span>{progress}% complete</span><span>{completed ? 'Goal completed' : 'Progress'}</span></p>
    </div> : <div className="rounded-xl bg-surface-subtle px-3 py-2 text-center font-body text-body-sm text-on-surface-variant">Progress hidden</div>}

    <div className="flex flex-wrap gap-2 border-t border-outline-variant pt-3">
      <Button onClick={() => onContribute(goal)}>Add contribution</Button>
      <Button variant="secondary" onClick={() => onHistory(goal)}>Contribution history</Button>
    </div>
  </Card>;
}

export function SavingsGoalsPage() {
  const dispatch = useDispatch();
  const user = useSelector(state => state.auth.user);
  const visible = useSelector(state => state.ui.amountsVisible !== false);
  const activePro = Boolean(user?.isPro && !user?.isProExpired);
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(activePro);
  const [locked, setLocked] = useState(!activePro);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [goalForm, setGoalForm] = useState(undefined);
  const [contributionGoal, setContributionGoal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteGoalTarget, setDeleteGoalTarget] = useState(null);
  const [deletingGoal, setDeletingGoal] = useState(false);
  const [historyGoal, setHistoryGoal] = useState(null);
  const [historyItems, setHistoryItems] = useState([]);
  const [historyCursor, setHistoryCursor] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [contributionForm, setContributionForm] = useState(null);
  const [deleteContributionTarget, setDeleteContributionTarget] = useState(null);
  const [deletingContribution, setDeletingContribution] = useState(false);
  const goalRequest = useRef(0);
  const historyRequest = useRef(0);

  const loadGoals = useCallback(async () => {
    const requestId = ++goalRequest.current;
    setLoading(true); setError('');
    try {
      const result = await fetchSavingsGoals();
      if (requestId !== goalRequest.current) return;
      setGoals(result.items || []); setLocked(false);
    } catch (loadError) {
      if (requestId !== goalRequest.current) return;
      if (loadError.status === 403) setLocked(true);
      else setError(apiMessage(loadError, 'Could not load savings goals. Please try again.'));
    } finally { if (requestId === goalRequest.current) setLoading(false); }
  }, []);

  useEffect(() => {
    if (!activePro) { goalRequest.current += 1; setGoals([]); setLocked(true); setLoading(false); return undefined; }
    setLocked(false); void loadGoals();
    return () => { goalRequest.current += 1; };
  }, [activePro, loadGoals]);

  const loadHistory = useCallback(async (goalId, before, append = false) => {
    const requestId = ++historyRequest.current;
    setHistoryLoading(true); setHistoryError('');
    try {
      const result = await fetchSavingsContributions(goalId, { before, limit: 50 });
      if (requestId !== historyRequest.current) return;
      setHistoryItems(current => append ? [...current, ...(result.items || [])] : (result.items || []));
      setHistoryCursor(result.nextCursor || null);
    } catch (loadError) {
      if (requestId !== historyRequest.current) return;
      if (loadError.status === 403) setLocked(true);
      setHistoryError(apiMessage(loadError, 'Could not load contribution history. Please try again.'));
    } finally { if (requestId === historyRequest.current) setHistoryLoading(false); }
  }, []);

  const openHistory = goal => { setHistoryGoal(goal); setHistoryItems([]); setHistoryCursor(null); setHistoryError(''); void loadHistory(goal.id); };
  const closeHistory = () => { historyRequest.current += 1; setHistoryGoal(null); setHistoryItems([]); setHistoryCursor(null); };

  const saveGoal = async payload => {
    setSaving(true); setError('');
    try {
      if (goalForm) await updateSavingsGoal(goalForm.id, payload);
      else await createSavingsGoal(payload);
      setGoalForm(undefined); setNotice(goalForm ? 'Savings goal updated.' : 'Savings goal created.'); await loadGoals();
    } catch (saveError) { if (saveError.status === 403) setLocked(true); throw saveError; }
    finally { setSaving(false); }
  };

  const saveContribution = async payload => {
    setSaving(true); setError('');
    try {
      if (contributionForm?.contribution) {
        const result = await updateSavingsContribution(contributionForm.goal.id, contributionForm.contribution.id, payload);
        if (historyGoal?.id === contributionForm.goal.id) {
          setHistoryItems(items => items.map(item => item.id === result.contribution.id ? result.contribution : item));
        }
        setNotice('Contribution corrected. Goal progress has been recalculated.');
      } else {
        await createSavingsContribution(contributionGoal.id, payload, makeIdempotencyKey());
        setNotice('Contribution recorded. Goal progress has been recalculated.');
      }
      const changedGoalId = contributionForm?.goal.id || contributionGoal?.id;
      setContributionForm(null); setContributionGoal(null); await loadGoals();
      if (historyGoal?.id === changedGoalId) await loadHistory(changedGoalId);
    } catch (saveError) { if (saveError.status === 403) setLocked(true); throw saveError; }
    finally { setSaving(false); }
  };

  const removeGoal = async () => {
    if (!deleteGoalTarget) return;
    setDeletingGoal(true); setError('');
    try {
      await deleteSavingsGoal(deleteGoalTarget.id, deleteGoalTarget.revision);
      if (historyGoal?.id === deleteGoalTarget.id) closeHistory();
      setDeleteGoalTarget(null); setNotice('Goal and its contribution history were deleted.'); await loadGoals();
    } catch (deleteError) { if (deleteError.status === 403) setLocked(true); setError(apiMessage(deleteError, 'Could not delete this goal. Please try again.')); }
    finally { setDeletingGoal(false); }
  };

  const removeContribution = async () => {
    if (!deleteContributionTarget || !historyGoal) return;
    setDeletingContribution(true); setHistoryError('');
    try {
      await deleteSavingsContribution(historyGoal.id, deleteContributionTarget.id, deleteContributionTarget.revision);
      setHistoryItems(items => items.filter(item => item.id !== deleteContributionTarget.id));
      setDeleteContributionTarget(null); setNotice('Contribution removed. Goal progress has been recalculated.'); await loadGoals();
      await loadHistory(historyGoal.id);
    } catch (deleteError) { if (deleteError.status === 403) setLocked(true); setHistoryError(apiMessage(deleteError, 'Could not remove this contribution. Please try again.')); }
    finally { setDeletingContribution(false); }
  };

  if (!activePro || locked) return <div className="mx-auto max-w-2xl py-8">
    <Card className="border-primary/25 bg-primary-container/40 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary text-on-primary"><span className="material-symbols-outlined text-2xl" aria-hidden="true">savings</span></div>
      <p className="mt-4 font-label text-label-md text-primary">Pro feature</p>
      <h2 className="mt-1 font-headline text-headline-md text-on-surface">Savings goals are a Pro feature</h2>
      <p className="mx-auto mt-2 max-w-lg font-body text-body-md text-on-surface-variant">Set targets, record your progress and review contributions. Your goal history stays saved if Pro access expires.</p>
      {user?.isProExpired && <p className="mt-3 font-label text-label-md text-on-surface">Your Pro access has expired{user.proExpiresAt ? ` · ended ${formatDisplayDate(user.proExpiresAt)}` : ''}.</p>}
      <Link to="/upgrade" className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 font-label text-label-lg text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{user?.isProExpired ? 'Renew Pro membership' : 'See Pro membership'}</Link>
      <p className="mt-3 font-body text-body-sm text-on-surface-variant">₹199 for 30 days · one-time payment · manual renewal</p>
    </Card>
  </div>;

  return <div className="flex flex-col gap-5">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="font-label text-label-md text-primary">Pro feature</p><h2 className="font-headline text-headline-md text-on-surface">Savings goals</h2><p className="mt-1 font-body text-body-md text-on-surface-variant">Set a target and record progress at your own pace.</p></div>
      <Button variant="secondary" aria-label={visible ? 'Hide amounts' : 'Show amounts'} aria-pressed={!visible} onClick={() => dispatch(setAmountsVisible(!visible))}><EyeIcon hidden={!visible} />{visible ? 'Hide amounts' : 'Show amounts'}</Button>
    </header>

    <div className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary-container/40 p-4 text-on-primary-container">
      <span className="material-symbols-outlined mt-0.5 shrink-0" aria-hidden="true">info</span>
      <p className="font-body text-body-sm">{HELP_COPY}</p>
    </div>

    {notice && <StatusBanner variant="success" message={notice} />}
    {error && <StatusBanner variant="error" message={error} className="flex-wrap" />}
    {error && <Button variant="secondary" className="self-start" onClick={() => loadGoals()}>Try again</Button>}

    {!error && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline-variant bg-surface-card p-4">
      <div><p className="font-label text-label-lg text-on-surface">Your goals</p><p className="font-body text-body-sm text-on-surface-variant">{goals.length} of 20 goals</p></div>
      <Button onClick={() => { setError(''); setNotice(''); setGoalForm(null); }}>Create goal</Button>
    </div>}

    {loading ? <div role="status" aria-live="polite" className="rounded-2xl border border-outline-variant bg-surface-card p-8 text-center text-on-surface-variant"><span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent align-middle" aria-hidden="true" /> <span className="ml-2">Loading savings goals…</span></div>
      : !error && goals.length === 0 ? <Card className="py-10 text-center"><span className="material-symbols-outlined text-4xl text-primary" aria-hidden="true">savings</span><h3 className="mt-2 font-headline text-title-lg text-on-surface">No savings goals yet</h3><p className="mt-1 font-body text-body-md text-on-surface-variant">Create a goal and record contributions to see your progress.</p><Button className="mt-4" onClick={() => { setNotice(''); setGoalForm(null); }}>Create your first goal</Button></Card>
        : !error && <section aria-label="Savings goals" className="grid grid-cols-1 gap-4 xl:grid-cols-2">{goals.map(goal => <GoalCard key={goal.id} goal={goal} visible={visible} onEdit={selected => { setNotice(''); setGoalForm(selected); }} onDelete={setDeleteGoalTarget} onContribute={selected => { setNotice(''); setContributionGoal(selected); setContributionForm({ goal: selected, contribution: null }); }} onHistory={openHistory} />)}</section>}

    {goalForm !== undefined && <GoalForm goal={goalForm || undefined} saving={saving} onClose={() => !saving && setGoalForm(undefined)} onSave={saveGoal} />}
    {deleteGoalTarget && <Modal isOpen onClose={() => !deletingGoal && setDeleteGoalTarget(null)} title="Delete savings goal" footer={<><Button variant="secondary" onClick={() => setDeleteGoalTarget(null)} disabled={deletingGoal}>Cancel</Button><Button variant="danger" onClick={removeGoal} loading={deletingGoal}>Delete goal</Button></>}>
      <div className="p-5 sm:p-6"><p className="font-body text-body-md text-on-surface">Permanently delete “{deleteGoalTarget.title}” and its contribution history?</p><p className="mt-2 font-body text-body-sm text-on-surface-variant">This cannot be undone. Transactions and reports are not affected.</p></div>
    </Modal>}

    {historyGoal && <Modal isOpen onClose={closeHistory} title={`${historyGoal.title} · contribution history`} maxWidthClass="max-w-3xl">
      <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto p-4 sm:p-6">
        <p className="rounded-xl bg-primary-container/40 p-3 font-body text-body-sm text-on-primary-container">{HELP_COPY}</p>
        {historyError && <><StatusBanner variant="error" message={historyError} /><Button variant="secondary" className="self-start" onClick={() => loadHistory(historyGoal.id, historyItems.length ? historyCursor : undefined, historyItems.length > 0)}>Try again</Button></>}
        {historyLoading && historyItems.length === 0 && <div role="status" className="py-8 text-center font-body text-body-md text-on-surface-variant">Loading contribution history…</div>}
        {!historyLoading && !historyError && historyItems.length === 0 && <div className="rounded-xl bg-surface-subtle p-6 text-center"><h3 className="font-label text-label-lg text-on-surface">No contributions recorded</h3><p className="mt-1 font-body text-body-sm text-on-surface-variant">Add a contribution to start tracking this goal.</p></div>}
        <ul className="flex flex-col gap-3" aria-label="Contribution entries">{historyItems.map(item => <li key={item.id} className="flex flex-col gap-3 rounded-2xl border border-outline-variant bg-surface-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0"><p className="font-headline text-title-md text-on-surface"><MoneyAmount paise={item.amountPaise} visible={visible} /></p><p className="font-body text-body-sm text-on-surface-variant">{dateLabel(item.contributionDate)}{item.note ? ` · ${item.note}` : ''}</p></div>
          <div className="flex shrink-0 gap-2"><Button variant="secondary" size="sm" aria-label={`Correct contribution from ${dateLabel(item.contributionDate)}`} onClick={() => setContributionForm({ goal: historyGoal, contribution: item })}>Correct</Button><Button variant="danger" size="sm" aria-label={`Remove contribution from ${dateLabel(item.contributionDate)}`} onClick={() => setDeleteContributionTarget(item)}>Remove</Button></div>
        </li>)}</ul>
        {historyLoading && historyItems.length > 0 && <p role="status" className="text-center font-body text-body-sm text-on-surface-variant">Loading more history…</p>}
        {historyCursor && !historyLoading && <Button variant="secondary" onClick={() => loadHistory(historyGoal.id, historyCursor, true)}>Load more history</Button>}
      </div>
    </Modal>}

    {contributionForm && <ContributionForm goal={contributionForm.goal} contribution={contributionForm.contribution} saving={saving} onClose={() => !saving && setContributionForm(null)} onSave={saveContribution} />}

    {deleteContributionTarget && historyGoal && <Modal isOpen onClose={() => !deletingContribution && setDeleteContributionTarget(null)} title="Remove contribution" footer={<><Button variant="secondary" onClick={() => setDeleteContributionTarget(null)} disabled={deletingContribution}>Cancel</Button><Button variant="danger" onClick={removeContribution} loading={deletingContribution}>Remove contribution</Button></>}>
      <div className="p-5 sm:p-6"><p className="font-body text-body-md text-on-surface">Remove this recorded contribution?</p><p className="mt-2 font-body text-body-sm text-on-surface-variant">The goal progress will be recalculated. This contribution entry cannot be restored.</p></div>
    </Modal>}
  </div>;
}
