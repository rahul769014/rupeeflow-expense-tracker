import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SavingsGoalsPage } from '../pages/SavingsGoalsPage.jsx';
import { UpgradePage } from '../pages/UpgradePage.jsx';
import { UpgradeCheckoutPage } from '../pages/UpgradeCheckoutPage.jsx';
import { createAppStore } from '../store/store.js';
import * as savingsService from '../services/savingsGoalService.js';

vi.mock('../services/savingsGoalService.js', () => ({
  createSavingsContribution: vi.fn(), createSavingsGoal: vi.fn(), deleteSavingsContribution: vi.fn(),
  deleteSavingsGoal: vi.fn(), fetchSavingsContributions: vi.fn(), fetchSavingsGoals: vi.fn(),
  updateSavingsContribution: vi.fn(), updateSavingsGoal: vi.fn(),
}));
vi.mock('../services/paymentService.js', () => ({ fetchPaymentHistory: vi.fn().mockResolvedValue([]) }));

const goal = (overrides = {}) => ({
  id: 'goal-1', title: 'Emergency fund', targetPaise: 10000, targetAmount: '100.00',
  contributedPaise: 8000, contributedAmount: '80.00', remainingPaise: 2000, remainingAmount: '20.00',
  overTargetPaise: 0, progressPercent: 80, completed: false, revision: 0, targetDate: '2027-01-01', ...overrides,
});
const contribution = (overrides = {}) => ({
  id: 'contribution-1', amountPaise: 2500, amount: '25.00', contributionDate: '2026-12-15',
  note: 'Monthly transfer', revision: 0, ...overrides,
});

function renderPage({ membership = 'pro' } = {}) {
  const user = membership === 'pro' ? { isPro: true, isProExpired: false }
    : membership === 'expired' ? { isPro: true, isProExpired: true, proExpiresAt: '2026-12-01T00:00:00.000Z' }
      : { isPro: false, isProExpired: false };
  const store = createAppStore({
    auth: { user, isAuthenticated: true, authStatus: 'authenticated' },
    ui: { amountsVisible: true, isMobileDrawerOpen: false },
  });
  const view = render(<Provider store={store}><MemoryRouter><SavingsGoalsPage /></MemoryRouter></Provider>);
  return { ...view, store };
}

beforeEach(() => {
  vi.clearAllMocks();
  savingsService.fetchSavingsGoals.mockResolvedValue({ items: [goal()], nextCursor: null });
  savingsService.fetchSavingsContributions.mockResolvedValue({ items: [contribution()], nextCursor: null });
  savingsService.createSavingsGoal.mockResolvedValue(goal());
  savingsService.updateSavingsGoal.mockResolvedValue(goal());
  savingsService.createSavingsContribution.mockResolvedValue({ contribution: contribution(), goal: goal(), replayed: false });
  savingsService.updateSavingsContribution.mockResolvedValue({ contribution: contribution({ amountPaise: 3000, amount: '30.00' }), goal: goal() });
  savingsService.deleteSavingsContribution.mockResolvedValue({ goal: goal() });
  savingsService.deleteSavingsGoal.mockResolvedValue({ deleted: true, deletedContributions: 1 });
});

describe('Savings Goals page', () => {
  it('shows server-derived progress and masks values, percentages, status and progress geometry', async () => {
    renderPage();
    expect(await screen.findByText('80% complete')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Emergency fund progress' })).toHaveAttribute('aria-valuenow', '80');
    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(screen.getAllByText('••••').length).toBeGreaterThan(1);
    expect(screen.queryByText('80% complete')).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByText('Status hidden')).toBeInTheDocument();
  });

  it('validates and creates goals, and supports editing with the current revision', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Create goal' }));
    let dialog = screen.getByRole('dialog', { name: 'Create a savings goal' });
    fireEvent.change(within(dialog).getByLabelText('Goal name'), { target: { value: 'Travel fund' } });
    fireEvent.change(within(dialog).getByLabelText(/Target amount/), { target: { value: '100.999' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create goal' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('up to 2 decimal places');
    fireEvent.change(within(dialog).getByLabelText(/Target amount/), { target: { value: '100.50' } });
    fireEvent.change(within(dialog).getByLabelText(/Target date/), { target: { value: '2027-01-01' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create goal' }));
    await waitFor(() => expect(savingsService.createSavingsGoal).toHaveBeenCalledWith({ title: 'Travel fund', targetAmount: '100.50', targetDate: '2027-01-01' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Emergency fund' }));
    dialog = screen.getByRole('dialog', { name: 'Edit savings goal' });
    fireEvent.change(within(dialog).getByLabelText('Goal name'), { target: { value: 'Emergency reserve' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(savingsService.updateSavingsGoal).toHaveBeenCalledWith('goal-1', expect.objectContaining({ title: 'Emergency reserve', revision: 0 })));
  });

  it('records contributions with the API idempotency key and lets users reopen history after refresh', async () => {
    const { unmount } = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add contribution' }));
    const form = screen.getByRole('dialog', { name: 'Add contribution' });
    fireEvent.change(within(form).getByLabelText(/Contribution amount/), { target: { value: '25.50' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Record contribution' }));
    await waitFor(() => expect(savingsService.createSavingsContribution).toHaveBeenCalledWith('goal-1', expect.objectContaining({ amount: '25.50', contributionDate: expect.any(String) }), expect.stringMatching(/^[0-9a-f-]{36}$/i)));
    unmount();

    savingsService.fetchSavingsGoals.mockResolvedValue({ items: [goal({ contributedPaise: 10500, contributedAmount: '105.00', remainingPaise: -500, remainingAmount: '0.00', overTargetPaise: 500, progressPercent: 100, completed: true })], nextCursor: null });
    renderPage();
    expect(await screen.findByText('Target reached')).toBeInTheDocument();
    expect(screen.getByText('Over target')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Contribution history' }));
    expect(await screen.findByText(/Monthly transfer/)).toBeInTheDocument();
  });

  it('corrects and removes a contribution after explicit confirmation, then refreshes progress', async () => {
    const historyPages = [
      { items: [contribution()], nextCursor: null },
      { items: [contribution({ amountPaise: 3000, amount: '30.00' })], nextCursor: null },
      { items: [], nextCursor: null },
    ];
    savingsService.fetchSavingsContributions.mockImplementation(() => Promise.resolve(historyPages.shift() || { items: [], nextCursor: null }));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Contribution history' }));
    fireEvent.click(await screen.findByRole('button', { name: /Correct contribution/ }));
    const form = screen.getByRole('dialog', { name: 'Correct contribution' });
    fireEvent.change(within(form).getByLabelText(/Contribution amount/), { target: { value: '30.00' } });
    fireEvent.change(within(form).getByLabelText(/^Note/), { target: { value: '' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save correction' }));
    await waitFor(() => expect(savingsService.updateSavingsContribution).toHaveBeenCalledWith('goal-1', 'contribution-1', expect.objectContaining({ amount: '30.00', note: '', revision: 0 })));
    expect(await screen.findByText('Contribution corrected. Goal progress has been recalculated.')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /Remove contribution from/ }));
    const confirm = screen.getByRole('dialog', { name: 'Remove contribution' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Remove contribution' }));
    await waitFor(() => expect(savingsService.deleteSavingsContribution).toHaveBeenCalledWith('goal-1', 'contribution-1', 0));
  });

  it('paginates contribution history and rejects invalid or future-dated entries', async () => {
    savingsService.fetchSavingsContributions
      .mockResolvedValueOnce({ items: [contribution({ note: 'First page' })], nextCursor: 'cursor-1' })
      .mockResolvedValueOnce({ items: [contribution({ id: 'contribution-2', note: 'Next page' })], nextCursor: null });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Contribution history' }));
    expect(await screen.findByText(/First page/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load more history' }));
    expect(await screen.findByText(/Next page/)).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: /Close dialog/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Add contribution' }));
    const form = screen.getByRole('dialog', { name: 'Add contribution' });
    fireEvent.change(within(form).getByLabelText(/Contribution amount/), { target: { value: '10.001' } });
    fireEvent.change(within(form).getByLabelText('Contribution date'), { target: { value: '2030-01-01' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Record contribution' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent('up to 2 decimal places');
    expect(savingsService.createSavingsContribution).not.toHaveBeenCalled();
  });

  it('requires confirmation for permanent goal deletion', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Emergency fund' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete savings goal' });
    expect(within(dialog).getByText(/and its contribution history/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete goal' }));
    await waitFor(() => expect(savingsService.deleteSavingsGoal).toHaveBeenCalledWith('goal-1', 0));
  });

  it('gates Free and expired-Pro users and handles server authorization errors', async () => {
    const free = renderPage({ membership: 'free' });
    expect(screen.getByRole('heading', { name: 'Savings goals are a Pro feature' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See Pro membership' })).toHaveAttribute('href', '/upgrade');
    expect(savingsService.fetchSavingsGoals).not.toHaveBeenCalled();
    free.unmount();

    renderPage({ membership: 'expired' });
    expect(screen.getByRole('link', { name: 'Renew Pro membership' })).toHaveAttribute('href', '/upgrade');
    expect(savingsService.fetchSavingsGoals).not.toHaveBeenCalled();
    savingsService.fetchSavingsGoals.mockRejectedValueOnce(Object.assign(new Error('Access expired'), { status: 403 }));
    const { unmount } = renderPage();
    expect(await screen.findByRole('heading', { name: 'Savings goals are a Pro feature' })).toBeInTheDocument();
    unmount();
  });

  it('announces loading, empty and retryable error states', async () => {
    let resolve;
    savingsService.fetchSavingsGoals.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const { unmount } = renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Loading savings goals');
    resolve({ items: [], nextCursor: null });
    expect(await screen.findByText('No savings goals yet')).toBeInTheDocument();
    unmount();

    savingsService.fetchSavingsGoals.mockRejectedValueOnce(new Error('Goals unavailable'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Goals unavailable');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('lists implemented Savings Goals and PDF export as available Pro benefits', async () => {
    const store = createAppStore({ auth: { user: { isPro: false, isProExpired: false }, isAuthenticated: true, authStatus: 'authenticated' } });
    const upgrade = render(<Provider store={store}><MemoryRouter><UpgradePage /></MemoryRouter></Provider>);
    const available = screen.getByRole('heading', { name: 'Available with Pro' }).nextElementSibling;
    expect(within(available).getByText('Savings goals')).toBeInTheDocument();
    expect(within(available).getByText('PDF report export')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Upcoming Pro benefits' })).not.toBeInTheDocument();
    upgrade.unmount();

    render(<Provider store={store}><MemoryRouter><UpgradeCheckoutPage /></MemoryRouter></Provider>);
    const checkoutAvailable = screen.getByRole('heading', { name: 'Available with Pro' }).nextElementSibling;
    expect(within(checkoutAvailable).getByText('Savings goals')).toBeInTheDocument();
    expect(within(checkoutAvailable).getByText('PDF report export')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Upcoming Pro benefits' })).not.toBeInTheDocument();
  });
});
