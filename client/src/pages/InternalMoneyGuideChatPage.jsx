import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../components/common/Button.jsx';
import { EyeIcon } from '../components/dashboard/EyeIcon.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { NavIcon } from '../components/layout/NavIcon.jsx';
import { sendInternalMoneyGuideChatTurn, startInternalMoneyGuideChat, listInternalMoneyGuideConversations,
  resumeInternalMoneyGuideConversation, deleteInternalMoneyGuideConversation,
  deleteAllInternalMoneyGuideConversations } from '../services/moneyGuideService.js';
import { formatInrFromPaise } from '../utils/formatCurrency.js';
import { setAmountsVisible } from '../store/slices/uiSlice.js';

const panel = 'rounded-2xl border border-outline-variant bg-surface-card p-4 shadow-card sm:p-5';
const LOCAL_SUGGESTIONS = {
  'purchase-decisions': ['What about the expensive option?', 'What should I check before buying?'],
  'expense-reduction': ['Which spending area should the student review first?', 'What small change could help?'],
  'savings-planning': ['How long might the savings goal take?', 'What if the timeline is longer?'],
  'budget-planning': ['How much is left in the budget?', 'What if the spending limit changes?'],
  'monthly-summary': ['How much money is left this month?', 'Which category changed most?'],
  'student-monthly-review': ['Which spending area is largest?', 'What should the student review next?'],
};
const FICTIONAL_SCENARIOS = [
  { id: 'expense-reduction', title: 'Reduce flexible expenses', description: 'Find small changes while protecting essentials.' },
  { id: 'purchase-decisions', title: 'Purchase decision', description: 'Review a planned purchase and upcoming costs.' },
  { id: 'savings-planning', title: 'Savings plan', description: 'Check a goal against the fictional recorded pace.' },
  { id: 'budget-planning', title: 'Budget planning', description: 'Compare fictional limits with spending.' },
  { id: 'monthly-summary', title: 'Monthly financial review', description: 'Review income, spending and money left.' },
];

function safeChatError(error) {
  if (error?.status === 404) return 'The internal chat route is disabled in this backend environment.';
  if (error?.status === 410) return 'This temporary chat session expired. Start a new fictional conversation.';
  return error?.message || 'The fictional chat could not connect. Please try again.';
}
function responseLabel(mode) {
  if (mode === 'ai') return 'Genuine Gemini response';
  if (mode === 'clarification') return 'Local clarification · no AI request';
  return 'Rule-based response';
}

export function InternalMoneyGuideChatPage() {
  const dispatch = useDispatch();
  const visible = useSelector(state => state.ui.amountsVisible !== false);
  const [session, setSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [quota, setQuota] = useState(null);

  async function loadHistory(cursor, append = false) {
    setHistoryLoading(true);
    try {
      const result = await listInternalMoneyGuideConversations({ before: cursor, limit: 20 });
      setConversations(previous => append ? [...previous, ...result.items] : result.items);
      setNextCursor(result.nextCursor);
    } catch (requestError) { setError(safeChatError(requestError)); }
    finally { setHistoryLoading(false); }
  }

  useEffect(() => { if (import.meta.env.DEV) void loadHistory(); }, []);

  async function startChat(scriptId) {
    setLoading(true);
    setError(null);
    try {
      const next = await startInternalMoneyGuideChat(scriptId);
      setSession({ conversationId: next.conversationId, scriptId: next.scriptId, title: next.title, sessionToken: next.sessionToken,
        turnToken: next.turnToken, scriptedTurn: next.scriptedTurn });
      setMessages([]);
      setDraft('');
      setQuota(null);
      void loadHistory();
    } catch (requestError) {
      setError(safeChatError(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function sendQuestion(question = draft, retry = false) {
    const cleanQuestion = question.trim();
    if (!session?.turnToken || !cleanQuestion || loading) return;
    setLoading(true);
    setError(null);
    if (!retry) setMessages(previous => [...previous, { role: 'user', content: cleanQuestion, scripted: false }]);
    try {
      const result = await sendInternalMoneyGuideChatTurn({ ...session, question: cleanQuestion });
      if (result.questionRedacted) setMessages(previous => {
        const updated = [...previous];
        const lastUser = updated.map(message => message.role).lastIndexOf('user');
        if (lastUser >= 0) updated[lastUser] = { ...updated[lastUser], content: 'Question hidden for privacy.' };
        return updated;
      });
      setMessages(previous => [...previous, { role: 'assistant', mode: result.mode,
        points: result.points || [], clarification: result.clarification || null,
        facts: result.facts || [], fallbackReason: result.fallbackReason || null,
        content: [result.summary, ...(result.points || []), result.clarification].filter(Boolean).join('\n'),
        createdAt: new Date().toISOString() }]);
      setQuota(result.quota || null);
      setSession(previous => ({ ...previous, turnToken: result.nextTurn?.turnToken || null }));
      setDraft('');
      void loadHistory();
    } catch (requestError) {
      setError(safeChatError(requestError));
      setDraft(cleanQuestion);
    } finally {
      setLoading(false);
    }
  }

  async function sendScriptedTurn(retry = false) {
    const scriptedTurn = session?.scriptedTurn;
    if (!session?.turnToken || !scriptedTurn || loading) return;
    setLoading(true);
    setError(null);
    if (!retry) setMessages(previous => [...previous, { role: 'user', content: scriptedTurn.question, scripted: true }]);
    try {
      const result = await sendInternalMoneyGuideChatTurn({ sessionToken: session.sessionToken,
        turnToken: session.turnToken, scriptedTurnId: scriptedTurn.id });
      setMessages(previous => [...previous, { role: 'assistant', mode: result.mode,
        points: result.points || [], clarification: result.clarification || null,
        facts: result.facts || [], fallbackReason: result.fallbackReason || null,
        content: [result.summary, ...(result.points || []), result.clarification].filter(Boolean).join('\n'),
        createdAt: new Date().toISOString() }]);
      setQuota(result.quota || null);
      setSession(previous => ({ ...previous, turnToken: result.nextTurn?.turnToken || null,
        scriptedTurn: result.nextScriptedTurn || null }));
      void loadHistory();
    } catch (requestError) {
      setError(safeChatError(requestError));
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    void sendQuestion();
  }
  function resetChat() {
    setSession(null);
    setQuota(null);
    setMessages([]);
    setDraft('');
    setError(null);
  }

  async function reopenConversation(id) {
    setLoading(true); setError(null);
    try {
      const resumed = await resumeInternalMoneyGuideConversation(id);
      setSession({ conversationId: resumed.conversationId, scriptId: resumed.scriptId, title: resumed.title,
        sessionToken: resumed.sessionToken, turnToken: resumed.turnToken, scriptedTurn: resumed.scriptedTurn });
      setQuota(null);
      setHistoryExpanded(false);
      setMessages((resumed.messages || []).map(message => ({ ...message,
        points: message.points || [], facts: message.facts || [] }))); setDraft('');
    } catch (requestError) { setError(safeChatError(requestError)); }
    finally { setLoading(false); }
  }

  async function removeConversation(item) {
    if (!window.confirm(`Delete “${item.title}” and its saved messages? This cannot be undone.`)) return;
    try {
      await deleteInternalMoneyGuideConversation(item.id);
      if (session?.conversationId === item.id) resetChat();
      await loadHistory();
    } catch (requestError) { setError(safeChatError(requestError)); }
  }

  async function removeAllConversations() {
    if (!conversations.length || !window.confirm('Delete all saved Money Guide conversations? This cannot be undone.')) return;
    try {
      await deleteAllInternalMoneyGuideConversations(); resetChat(); await loadHistory();
    } catch (requestError) { setError(safeChatError(requestError)); }
  }
  if (!import.meta.env.DEV) return null;

  return <main className="mx-auto grid min-w-0 max-w-6xl grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
    <section className="col-span-full rounded-3xl bg-primary px-5 py-5 text-on-primary shadow-card sm:px-7 sm:py-6">
      <div className="flex flex-wrap items-center gap-2">
        <NavIcon name="guide" />
        <p className="font-label text-label-lg text-white/90">RupeeFlow · Internal prototype</p>
        <span className="rounded-full bg-white/15 px-3 py-1 text-label-md text-white">Development only</span>
      </div>
      <h1 className="mt-2 font-headline text-headline-lg text-white sm:text-display-sm">Conversational Money Guide</h1>
      <p className="mt-2 max-w-2xl text-body-md text-white">Choose a fictional conversation. Gemini receives only developer-written questions and the fixed fictional scenario; backend calculations remain authoritative.</p>
    </section>

    <aside className={panel + ' order-3 lg:order-none lg:col-start-2 lg:row-start-3'} aria-labelledby="conversation-history-heading">
      <div className="flex items-center justify-between gap-2">
        <h2 id="conversation-history-heading" className="font-label text-label-lg">Conversation history</h2>
        <Button variant="secondary" disabled={loading} onClick={resetChat}>New chat</Button>
      </div>
      <button type="button" className="mt-2 min-h-11 w-full rounded-xl border border-outline-variant px-3 text-left font-label text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
        aria-expanded={historyExpanded} aria-controls="saved-chat-list" onClick={() => setHistoryExpanded(!historyExpanded)}>
        {historyExpanded ? 'Hide saved chats' : 'Show saved chats'} ({conversations.length}{nextCursor ? '+' : ''})
      </button>
      <div id="saved-chat-list" className={historyExpanded ? 'block' : 'hidden lg:block'}>
      {conversations.length > 0 && <Button className="mt-2 w-full" variant="secondary" onClick={() => void removeAllConversations()}>Delete all history</Button>}
      <ul className="mt-3 flex max-h-[420px] flex-col gap-2 overflow-y-auto" aria-live="polite">
        {conversations.map(item => <li key={item.id} className="flex items-start gap-1 rounded-xl border border-outline-variant p-2">
          <button type="button" className="min-h-11 min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            onClick={() => void reopenConversation(item.id)} disabled={loading}>
            <span className="block truncate font-label text-label-md">{item.title}</span>
            <span className="text-body-sm text-on-surface-variant">{item.messageCount} messages · {new Date(item.updatedAt).toLocaleDateString()}</span>
          </button>
          <button type="button" aria-label={`Delete ${item.title}`} className="min-h-11 min-w-11 rounded-lg text-on-surface-variant hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            onClick={() => void removeConversation(item)}>×</button>
        </li>)}
      </ul>
      {!conversations.length && !historyLoading && <p className="mt-3 text-body-sm text-on-surface-variant">No saved conversations yet.</p>}
      {historyLoading && <p role="status" className="mt-3 text-body-sm text-on-surface-variant">Loading history…</p>}
      {nextCursor && <Button className="mt-2 w-full" variant="secondary" disabled={historyLoading} onClick={() => void loadHistory(nextCursor, true)}>Load more</Button>}
      </div>
    </aside>

    <section className={panel + ' order-4 col-span-full lg:order-none'} aria-labelledby="prototype-status-heading">
      <h2 id="prototype-status-heading" className="font-label text-label-lg">Privacy and prototype status</h2>
      <p className="mt-1 text-body-sm text-on-surface-variant">Use the fictional student scenario only. Do not enter names, contact details, account information or your personal financial records.</p>
      <p className="mt-2 text-body-sm text-on-surface-variant">Typed questions are saved to your account history so you can reopen or delete them. They remain on the rule-based path and are never sent to Gemini. Only developer-authored fictional prompts can use Gemini.</p>
      <p className="mt-2 text-body-sm text-on-surface-variant">History is private to your account. Demo-account history expires with the temporary account. Use Delete all history to remove saved chats.</p>
    </section>

    {error && <div className="order-1 col-span-full lg:order-none lg:row-start-4">
      <StatusBanner variant="error" message={error} />
      {session?.turnToken && draft.trim() && <Button className="mt-2" variant="secondary" disabled={loading || !visible}
        onClick={() => void sendQuestion(draft, true)}>Retry question</Button>}
      {session?.scriptedTurn && <Button className="mt-2" variant="secondary" disabled={loading}
        onClick={() => void sendScriptedTurn(true)}>Retry scripted question</Button>}
      {!session && <Button className="mt-2" variant="secondary" disabled={loading}
        onClick={() => void startChat('expense-reduction')}>Retry</Button>}
    </div>}

    <section className={panel + ' order-2 col-span-full flex min-h-[360px] min-w-0 flex-col lg:order-none lg:col-start-1 lg:col-span-1 lg:row-start-3'} aria-labelledby="chat-transcript-heading">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-3">
        <div>
          <h2 id="chat-transcript-heading" className="font-headline text-title-lg">Fictional student scenario</h2>
          <p className="text-body-sm text-on-surface-variant">Monthly income, spending and category totals</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" aria-label={visible ? 'Hide amounts' : 'Show amounts'} aria-pressed={!visible}
            onClick={() => dispatch(setAmountsVisible(!visible))}><EyeIcon hidden={!visible} />{visible ? 'Hide amounts' : 'Show amounts'}</Button>
        {!session && <Button loading={loading} onClick={() => void startChat('student-monthly-review')}>Start chat</Button>}
        {session && <Button variant="secondary" disabled={loading} onClick={resetChat}>New chat</Button>}
        </div>
      </div>

      {quota && Number.isSafeInteger(quota.used) && Number.isSafeInteger(quota.limit) &&
        <p className="mt-3 rounded-xl bg-surface-subtle px-3 py-2 text-body-sm text-on-surface-variant" role="status">
          {quota.used} of {quota.limit} daily AI requests reserved · resets at UTC midnight
        </p>}
      <div className="flex flex-1 flex-col gap-3 py-4" aria-live="polite" aria-relevant="additions">
        {!session && !loading && <div className="my-auto rounded-xl border border-dashed border-outline-variant bg-surface-subtle p-4 sm:p-5">
          <div className="flex items-center gap-2"><NavIcon name="guide" className="h-8 w-8 text-primary" />
            <div><p className="font-label text-label-lg">Choose a fictional conversation</p>
              <p className="text-body-sm text-on-surface-variant">Each includes a contextual follow-up and backend-calculated facts.</p></div></div>
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {FICTIONAL_SCENARIOS.map(scenario => <button key={scenario.id} type="button" disabled={loading}
              onClick={() => void startChat(scenario.id)}
              className="min-h-24 rounded-xl border border-outline-variant bg-surface-card p-3 text-left hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60">
              <span className="block font-label text-label-md">{scenario.title}</span>
              <span className="mt-1 block text-body-sm text-on-surface-variant">{scenario.description}</span>
            </button>)}
          </div>
        </div>}

        {messages.map((message, index) => message.role === 'user'
          ? <div key={'user-' + index} className="ml-auto max-w-[90%] rounded-2xl rounded-br-md bg-primary px-4 py-3 text-body-md text-white sm:max-w-[78%]">
            <p className="mb-1 text-label-md text-white/80">{message.scripted ? 'Fictional prompt' : 'You'}</p><p className="whitespace-pre-wrap break-words">{visible ? message.content : 'Question hidden while privacy mode is on.'}</p>
          </div>
          : <article key={'assistant-' + index} className="mr-auto max-w-[96%] rounded-2xl rounded-bl-md border border-primary/20 bg-primary-container px-4 py-3 text-on-primary-container sm:max-w-[86%]">
            <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 font-label text-label-md">
              <NavIcon name="guide" className="h-4 w-4" />{responseLabel(message.mode)}
            </p>
            {!visible && <p className="text-body-sm">Conversation guidance and amounts are hidden while privacy mode is on.</p>}
            {visible && message.points.length > 0 && <ul className="list-inside list-disc space-y-1 text-body-md">{message.points.map((point, pointIndex) => <li key={pointIndex}>{point}</li>)}</ul>}
            {visible && (() => {
              const month = message.facts.find(fact => fact.key === 'currentMonth')?.value;
              const categories = message.facts.find(fact => fact.key === 'categoryComparison')?.value;
              const largest = Array.isArray(categories) ? categories[0] : null;
              const purchase = message.facts.find(fact => fact.key === 'purchaseCalculation')?.value;
              const purchaseComparison = message.facts.find(fact => fact.key === 'purchaseComparison')?.value;
              const budget = message.facts.find(fact => fact.key === 'budgetEstimate')?.value;
              const savings = message.facts.find(fact => fact.key === 'savingsPlan')?.value;
              if (!month && !purchase && !budget && !savings && !largest) return null;
              return <section className="mt-3 rounded-xl bg-white/70 p-3" aria-label="Backend-calculated fictional facts">
                <p className="font-label text-label-md">Fictional scenario facts</p>
                {month && <dl className="mt-2 grid grid-cols-1 gap-1 text-body-sm sm:grid-cols-3">
                  <div><dt className="inline">Received: </dt><dd className="inline">{formatInrFromPaise(month.incomePaise)}</dd></div>
                  <div><dt className="inline">Spent: </dt><dd className="inline">{formatInrFromPaise(month.expensesPaise)}</dd></div>
                  <div><dt className="inline">Money left: </dt><dd className="inline">{formatInrFromPaise(month.remainingPaise)}</dd></div>
                </dl>}
                {largest && <p className="mt-1 text-body-sm">Largest category: {largest.name}, {formatInrFromPaise(largest.totalPaise)}.</p>}
                {purchase && <p className="mt-1 text-body-sm">After recorded upcoming expenses, the planned purchase leaves an estimated {purchase.afterPurchasePaise === null ? 'unavailable amount' : formatInrFromPaise(purchase.afterPurchasePaise)}. The purchase uses {purchase.purchaseShareTenthsPercent === null ? 'an unavailable share' : `${purchase.purchaseShareTenthsPercent / 10}%`} of estimated available money.</p>}
                {purchaseComparison && <p className="mt-1 text-body-sm">The alternative leaves {purchaseComparison.alternativeAfterPurchasePaise === null ? 'an unavailable amount' : formatInrFromPaise(purchaseComparison.alternativeAfterPurchasePaise)} after upcoming expenses; backend-calculated difference: {purchaseComparison.differencePaise === null ? 'unavailable' : formatInrFromPaise(Math.abs(purchaseComparison.differencePaise))}.</p>}
                {budget && <p className="mt-1 text-body-sm">Budget estimate: spent {formatInrFromPaise(budget.spentPaise)}; month-end estimate {budget.projectedMonthEndPaise === null ? 'unavailable' : formatInrFromPaise(budget.projectedMonthEndPaise)}.</p>}
                {savings && <p className="mt-1 text-body-sm">Savings estimate: target {formatInrFromPaise(savings.targetPaise)} over {savings.months} months requires about {formatInrFromPaise(savings.requiredMonthlyPaise)} monthly; recent average remainder {savings.averageMonthlySurplusPaise === null ? 'unavailable' : formatInrFromPaise(savings.averageMonthlySurplusPaise)}.</p>}
              </section>;
            })()}
            {visible && message.clarification && <p className="mt-2 rounded-xl bg-white/70 p-3 text-body-sm">{message.clarification}</p>}
            {message.fallbackReason && <p className="mt-2 text-body-sm">Rule-based fallback · Gemini was not used for this reply.</p>}
          </article>)}

        {loading && <p role="status" className="mr-auto rounded-xl bg-surface-subtle px-4 py-3 text-body-sm text-on-surface-variant">Preparing a reply from the fictional scenario…</p>}
      </div>

      {session?.scriptedTurn && <div className="border-t border-outline-variant pt-4">
        <p className="font-label text-label-md">{session.title}: developer-authored question</p>
        <p className="mt-2 rounded-xl bg-primary-container p-3 text-body-md text-on-primary-container">{visible ? session.scriptedTurn.question : 'Fictional prompt hidden while privacy mode is on.'}</p>
        <Button className="mt-3" loading={loading} disabled={loading} onClick={() => void sendScriptedTurn()}>Ask this fictional question</Button>
      </div>}

      {session?.turnToken && <div className="border-t border-outline-variant py-3">
        <p className="mb-2 text-body-sm font-label">Suggested local follow-ups</p>
        <div className="flex flex-wrap gap-2">
          {(LOCAL_SUGGESTIONS[session.scriptId] || []).map(question =>
            <button key={question} type="button" disabled={loading || !visible} onClick={() => setDraft(question)}
              className="min-h-10 rounded-full border border-primary/30 bg-primary-container px-3 py-2 text-left text-body-sm text-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60">
              {question}
            </button>)}
        </div>
      </div>}
      {session?.turnToken && <form onSubmit={handleSubmit} className="border-t border-outline-variant pt-4">
        <label htmlFor="money-guide-question" className="font-label text-label-md">Ask a local Money Guide question</label>
        <textarea id="money-guide-question" value={visible ? draft : ''} maxLength={240} rows={3}
          aria-describedby="money-guide-question-help"
          onChange={event => setDraft(event.target.value)}
          placeholder="For the fictional student, what does the spending suggest?"
          className="mt-2 min-h-24 w-full resize-y rounded-xl border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25 disabled:opacity-60"
          disabled={loading || !visible} />
        <p id="money-guide-question-help" className="mt-1 text-body-sm text-on-surface-variant">Use up to 240 characters. This text stays local and is never sent to Gemini. Show amounts to enter a question when privacy mode is on. For a Gemini demonstration, use a developer-authored fictional question.</p>
        <div className="mt-3 flex justify-end">
          <Button type="submit" loading={loading} disabled={!draft.trim() || loading || !visible}>Send</Button>
        </div>
      </form>}

      {session && !session.turnToken && <p role="status" className="rounded-xl bg-surface-subtle p-3 text-body-sm text-on-surface-variant">This conversation is complete. Start a new chat to continue.</p>}
    </section>
  </main>;
}
