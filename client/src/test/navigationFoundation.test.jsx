import { fireEvent, render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import { createAppStore } from '../store/store.js';

function renderShell() {
  return render(
    <Provider store={createAppStore()}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<p>Home content</p>} />
            <Route path="/transactions" element={<p>Ledger content</p>} />
          <Route path="/budgets" element={<p>Budgets content</p>} />
            <Route path="/savings-goals" element={<p>Savings goals content</p>} />
          <Route path="/insights" element={<p>Money guide content</p>} />
            <Route path="/internal-chat" element={<p>Internal chat content</p>} />
            <Route path="/settings" element={<p>Account content</p>} />
            <Route path="/payments" element={<p>Payment content</p>} />
            <Route path="/upgrade" element={<p>Upgrade content</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </Provider>
  );
}

describe('V3 navigation shell', () => {
  it('labels navigation and marks the current route', () => {
    renderShell();
    const desktop = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(desktop).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(within(desktop).getByRole('link', { name: 'AI Money Guide' })).toBeInTheDocument();
    expect(within(desktop).getByRole('link', { name: 'Budgets (Pro)' })).toBeInTheDocument();
    expect(within(desktop).getByRole('link', { name: 'Savings Goals (Pro)' })).toBeInTheDocument();
    expect(within(desktop).getByRole('link', { name: 'Internal Chat (Dev)' })).toBeInTheDocument();
    const mobile = screen.getByRole('navigation', { name: 'Mobile bottom navigation' });
    const goalsLink = within(mobile).getByRole('link', { name: 'Savings Goals' });
    expect(within(goalsLink).getByText('Goals')).toBeInTheDocument();
    fireEvent.click(goalsLink);
    expect(screen.getByText('Savings goals content')).toBeInTheDocument();
    expect(within(mobile).getByRole('link', { name: 'Savings Goals' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('button', { name: 'More navigation' }));
    const drawer = screen.getByRole('dialog', { name: 'More navigation' });
    fireEvent.click(within(drawer).getByRole('link', { name: 'Budgets (Pro)' }));
    expect(screen.getByText('Budgets content')).toBeInTheDocument();
    fireEvent.click(within(mobile).getByRole('link', { name: 'Transactions' }));
    expect(within(mobile).getByRole('link', { name: 'Transactions' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Ledger content')).toBeInTheDocument();
  });

  it('opens the mobile menu, closes with Escape, and restores focus', () => {
    renderShell();
    const more = screen.getByRole('button', { name: 'More navigation' });
    fireEvent.click(more);
    const dialog = screen.getByRole('dialog', { name: 'More navigation' });
    expect(within(dialog).getByRole('button', { name: 'Close navigation' })).toHaveFocus();
    expect(within(dialog).getByRole('link', { name: 'Payment History' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'More navigation' })).not.toBeInTheDocument();
    expect(more).toHaveFocus();
  });

  it('closes the menu when navigating to an existing route', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'More navigation' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'More navigation' })).getByRole('link', { name: 'Payment History' }));
    expect(screen.getByText('Payment content')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'More navigation' })).not.toBeInTheDocument();
  });

  it('keeps the internal prototype route reachable from development navigation', () => {
    renderShell();
    const desktop = screen.getByRole('navigation', { name: 'Main navigation' });
    fireEvent.click(within(desktop).getByRole('link', { name: 'Internal Chat (Dev)' }));
    expect(screen.getByText('Internal chat content')).toBeInTheDocument();
  });
});
