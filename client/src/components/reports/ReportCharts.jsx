import { HiddenChart, MoneyAmount } from '../dashboard/MoneyAmount.jsx';


const panel = 'min-w-0 rounded-2xl border border-outline-variant bg-surface-card p-4 shadow-card sm:p-6';

export function ReportTrend({ trend, period, visible }) {
  const max = Math.max(0, ...trend.flatMap(b => [b.incomePaise, b.expensesPaise]));
  return <section className={panel} aria-label="Income and expense trends">
    <h3 className="font-headline text-title-lg">Income and expense trends</h3>
    <p className="mt-1 text-body-sm text-on-surface-variant">By {period === 'month' ? 'day' : 'month'} in the selected period</p>
    {!visible ? <HiddenChart /> : max === 0 ? <p className="mt-4 text-on-surface-variant">No activity in this period.</p> : <>
      <div className="mt-5 flex flex-wrap gap-4 text-label-md"><span className="text-income">● Income</span><span className="text-expense">● Expenses</span></div>
      <div aria-hidden="true" className="mt-4 flex h-40 items-end gap-1 border-b border-outline-variant">
        {trend.map(b => <div key={b.bucket} className="flex h-full min-w-0 flex-1 flex-col justify-end">
          <div className="flex h-full items-end justify-center gap-px">
            <div className="w-1/2 rounded-t-sm bg-income" style={{ height: (b.incomePaise / max * 100) + '%' }} />
            <div className="w-1/2 rounded-t-sm bg-expense" style={{ height: (b.expensesPaise / max * 100) + '%' }} />
          </div>
        </div>)}
      </div>
      <div aria-hidden="true" className="mt-1 flex justify-between text-label-sm text-on-surface-variant">
        {[...new Set([1, Math.ceil(trend.length / 2), trend.length])].filter(Boolean).map(bucket =>
          <span key={bucket}>{period === 'month' ? bucket : new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, bucket - 1, 1)))}</span>)}
      </div>
      <details className="mt-4 text-body-sm">
        <summary className="cursor-pointer font-label text-primary">View trend data</summary>
        <div className="mt-2 overflow-x-auto"><table className="w-full text-left">
          <thead><tr><th scope="col">{period === 'month' ? 'Day' : 'Month'}</th><th scope="col">Income</th><th scope="col">Expenses</th></tr></thead>
          <tbody>{trend.map(b => <tr key={b.bucket} className="border-t border-outline-variant">
            <th scope="row">{period === 'month' ? b.bucket : new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, b.bucket - 1, 1)))}</th>
            <td><MoneyAmount paise={b.incomePaise} /></td><td><MoneyAmount paise={b.expensesPaise} /></td>
          </tr>)}</tbody>
        </table></div>
      </details>
    </>}
  </section>;
}
