import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const mongoose = require(path.resolve(process.cwd(), '../server/node_modules/mongoose'));

function isolatedMongoUri() {
  if (process.env.RUPEEFLOW_E2E_ISOLATED !== '1' || process.env.RUPEEFLOW_E2E_DB_NAME !== 'rupeeflow_test') {
    throw new Error('Refusing synthetic Pro fixture outside guarded E2E');
  }
  const raw = process.env.RUPEEFLOW_E2E_MONGO_URI;
  const uri = new URL(raw || '');
  const port = Number(uri.port);
  if (uri.protocol !== 'mongodb:' || uri.hostname !== '127.0.0.1' || uri.pathname !== '/rupeeflow_test' ||
      uri.searchParams.get('replicaSet') !== 'rupeeflowE2E' || port < 49152 || port > 65535) {
    throw new Error('Refusing Pro fixture for a non-isolated local test database');
  }
  return uri.toString();
}

async function setSyntheticMembership(email, active) {
  const connection = await mongoose.createConnection(isolatedMongoUri(), {
    serverSelectionTimeoutMS: 5000,
    autoIndex: false,
    autoCreate: false,
  }).asPromise();
  try {
    if (connection.name !== 'rupeeflow_test') throw new Error('E2E database name guard failed');
    const now = new Date();
    const start = active ? now : new Date(now.getTime() - 31 * 86400000);
    const expires = active ? new Date(now.getTime() + 30 * 86400000) : new Date(now.getTime() - 86400000);
    const result = await connection.collection('users').updateOne({ email }, {
      $set: { isPro: true, proUpgradedAt: start, proExpiresAt: expires },
    });
    if (result.matchedCount !== 1) throw new Error('Synthetic E2E user fixture was not found');
  } finally {
    await connection.close();
  }
}

async function seedSyntheticPaidPayment(email) {
  const connection = await mongoose.createConnection(isolatedMongoUri(), {
    serverSelectionTimeoutMS: 5000, autoIndex: false, autoCreate: false,
  }).asPromise();
  try {
    const user = await connection.collection('users').findOne({ email }, { projection: { _id: 1 } });
    if (!user) throw new Error('Synthetic receipt owner was not found');
    const now = new Date();
    const suffix = Date.now().toString(36);
    const paymentId = `pay_phase7c_${suffix}`;
    await connection.collection('payments').insertOne({
      userId: user._id, razorpayOrderId: `order_phase7c_${suffix}`, razorpayPaymentId: paymentId,
      amount: 19900, currency: 'INR', receipt: `rf_phase7c_${suffix}`, status: 'paid',
      verifiedAt: now, lastReconciledAt: now, paymentMethod: 'card', createdAt: now, updatedAt: now,
    });
    return paymentId;
  } finally { await connection.close(); }
}

async function registerSynthetic(page, email) {
  await page.goto('/register');
  await page.locator('input[name="name"]').fill('Phase Seven Synthetic');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill('SyntheticUser123');
  await page.locator('input[name="confirmPassword"]').fill('SyntheticUser123');
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/login$/, { timeout: 30000 });
  await expect(page.getByText('Account created successfully. Please log in.')).toBeVisible();
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill('SyntheticUser123');
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30000 });
}

async function assertNoHorizontalOverflow(page, width) {
  await page.setViewportSize({ width, height: 850 });
  const size = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(size.document, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(size.viewport + 1);
}

function comparisonDateLabel(period) {
  const format = value => new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(value));
  const inclusiveEnd = new Date(new Date(period.effectiveCutoffUtc).getTime() - 86400000);
  return `${format(period.startUtc)} – ${format(inclusiveEnd.toISOString())} UTC`;
}

async function submitRuleGuidance(page, action, label) {
  const pending = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/money-guide/guidance' && response.request().method() === 'POST';
  });
  await action();
  const response = await pending;
  expect(response.status(), `${label} guidance API status`).toBe(200);
  return response.json();
}

test('Free and Pro synthetic journeys cover financial features, restrictions, exports and mobile layouts', async ({ page }) => {
  test.setTimeout(180000);
  const email = `phase7c_${Date.now()}@rupeeflow.test`;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await registerSynthetic(page, email);

  // Free membership restrictions remain server-backed and existing Free reports work.
  await page.goto('/budgets');
  await expect(page.getByRole('heading', { name: 'Category budgets are a Pro feature' })).toBeVisible();
  await page.goto('/savings-goals');
  await expect(page.getByRole('heading', { name: 'Savings goals are a Pro feature' })).toBeVisible();
  await page.goto('/reports');
  await expect(page.getByRole('region', { name: 'Period summary' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'PDF export · Pro' })).toBeVisible();
  await page.getByRole('button', { name: 'Export CSV' }).click();
  await expect(page.getByRole('heading', { name: 'Download financial data?' })).toBeVisible();
  const csvDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Confirm download' }).click();
  expect((await csvDownload).suggestedFilename()).toMatch(/\.csv$/i);

  // Record synthetic income/expense and verify deterministic guidance from the real backend.
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Add Income', exact: true }).click();
  let dialog = page.getByRole('dialog');
  await dialog.locator('input[name="title"]').fill('Phase 7C Synthetic Income');
  await dialog.locator('input[name="amount"]').fill('5000');
  await dialog.locator('select[name="categoryId"]').selectOption({ label: 'Salary' });
  await dialog.locator('select[name="paymentMethod"]').selectOption('Digital / UPI');
  await dialog.getByRole('button', { name: 'Save income' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Add Expense', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.locator('input[name="title"]').fill('Phase 7C Synthetic Groceries');
  await dialog.locator('input[name="amount"]').fill('800');
  await dialog.locator('select[name="categoryId"]').selectOption({ label: 'Food & Dining' });
  await dialog.locator('select[name="paymentMethod"]').selectOption('Cash');
  const savedExpenseResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/transactions' && response.request().method() === 'POST';
  });
  await dialog.getByRole('button', { name: 'Save expense' }).click();
  const createdExpense = await (await savedExpenseResponse).json();
  const syntheticExpenseId = createdExpense.data.transaction.id;
  await expect(dialog).toBeHidden();
  const summary = page.locator('section[aria-label="Financial summary"]');
  await expect(summary.getByText('₹5,000', { exact: true })).toBeVisible();
  await expect(summary.getByText('₹800', { exact: true })).toBeVisible();
  await expect(summary.getByText('₹4,200', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Hide amounts' }).click();
  await expect(summary.getByText('••••')).toHaveCount(3);
  await page.getByRole('button', { name: 'Show amounts' }).click();

  // A second synthetic account cannot read or delete the first account's transaction.
  const otherContext = await page.context().browser().newContext();
  const otherPage = await otherContext.newPage();
  await registerSynthetic(otherPage, `phase7c_other_${Date.now()}@rupeeflow.test`);
  const ownershipStatuses = await otherPage.evaluate(async transactionId => {
    const csrfResponse = await fetch('/api/auth/csrf-token', { credentials: 'include' });
    const csrfBody = await csrfResponse.json();
    const get = await fetch(`/api/transactions/${transactionId}`, { credentials: 'include' });
    const deletion = await fetch(`/api/transactions/${transactionId}`, { method: 'DELETE', credentials: 'include',
      headers: { 'X-CSRF-Token': csrfBody.data.csrfToken } });
    return { read: get.status, delete: deletion.status };
  }, syntheticExpenseId);
  expect(ownershipStatuses).toEqual({ read: 404, delete: 404 });
  await otherPage.close();
  await otherContext.close();

  await page.goto('/insights');
  await page.getByLabel('Your money question').fill('How much money is left this month?');
  await submitRuleGuidance(page, () => page.getByRole('button', { name: 'Get guidance', exact: true }).click(), 'Ask Money Guide');
  await expect(page.getByText('Rule-based guidance').first()).toBeVisible();
  await expect(page.getByText(/Money received/).first()).toBeVisible();
  for (const tool of ['Spending Insights', 'Budget Planner', 'Purchase Assistant', 'Savings Planner', 'Monthly Review']) {
    await page.getByRole('region', { name: 'More guidance tools' })
      .getByRole('button', { name: new RegExp(`^${tool}`) }).click();
    if (tool === 'Budget Planner') await page.getByLabel('Monthly spending limit (₹)').fill('1500');
    if (tool === 'Purchase Assistant') {
      await page.getByLabel('First purchase price (₹)').fill('3000');
      await page.getByLabel('Alternative purchase price (₹) · optional').fill('2500');
    }
    if (tool === 'Savings Planner') await page.getByLabel('Savings goal (₹)').fill('12000');
    await submitRuleGuidance(page, () => page.getByRole('button', { name: 'Get rule-based guidance' }).click(), tool);
    await expect(page.getByText('Rule-based guidance').first()).toBeVisible();
  }

  // Profile editing is tested on the synthetic account only.
  await page.goto('/settings');
  await page.getByLabel('Full Name').fill('Phase Seven Updated');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.getByText('Profile updated successfully.')).toBeVisible();

  // Set an auditable active Pro entitlement directly in the guarded disposable database;
  // no payment provider or persistent development database is involved.
  await setSyntheticMembership(email, true);
  await page.goto('/dashboard');
  await page.reload();
  await page.goto('/settings');
  await expect(page.getByLabel('Full Name')).toHaveValue('Phase Seven Updated');

  // Budget creation, threshold calculation, edit and delete.
  await page.goto('/budgets');
  await expect(page.getByRole('heading', { name: 'Category budgets' })).toBeVisible();
  await page.getByRole('button', { name: 'Add category budget' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Spending category').selectOption({ label: 'Food & Dining' });
  await dialog.getByLabel('Monthly budget amount in rupees').fill('1000');
  await dialog.getByRole('button', { name: 'Create budget' }).click();
  const foodBudget = page.locator('[aria-label="Food & Dining budget"]');
  await expect(foodBudget.getByText('Approaching budget')).toBeVisible();
  await expect(foodBudget.getByText('80% used')).toBeVisible();
  await page.goto('/transactions');
  await page.getByRole('searchbox', { name: 'Search transactions' }).fill('Phase 7C Synthetic Groceries');
  await page.getByRole('button', { name: 'Correct transaction Phase 7C Synthetic Groceries' }).click();
  dialog = page.getByRole('dialog');
  await dialog.locator('input[name="amount"]').fill('900');
  await dialog.getByRole('button', { name: 'Preview correction' }).click();
  await expect(page.getByRole('heading', { name: 'Review correction' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm correction' }).click();
  await expect(page.getByRole('status').getByText('Transaction corrected successfully.')).toBeVisible();
  await page.goto('/budgets');
  await expect(foodBudget.getByText('90% used')).toBeVisible();
  await page.getByRole('button', { name: 'Edit Food & Dining budget' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Monthly budget amount in rupees').fill('900');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(foodBudget.getByText('Budget reached')).toBeVisible();
  await expect(foodBudget.getByText('100% used')).toBeVisible();
  await page.getByRole('button', { name: 'Edit Food & Dining budget' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Monthly budget amount in rupees').fill('700');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(foodBudget.getByText('Over budget')).toBeVisible();

  // A soft-deleted expense disappears from budget totals; restoring it includes it once.
  await page.goto('/transactions');
  await page.getByRole('searchbox', { name: 'Search transactions' }).fill('Phase 7C Synthetic Groceries');
  await page.getByRole('button', { name: 'Delete Phase 7C Synthetic Groceries' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await page.goto('/budgets');
  const zeroBudget = page.locator('[aria-label="Food & Dining budget"]');
  await expect(zeroBudget.getByText('On track')).toBeVisible();
  await expect(zeroBudget.getByText('0% used')).toBeVisible();
  await page.goto('/transactions');
  await page.getByRole('button', { name: 'Recently Deleted' }).click();
  await expect(page.getByText('Phase 7C Synthetic Groceries')).toBeVisible();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByRole('status').getByText('Transaction restored.')).toBeVisible();
  await page.goto('/budgets');
  await expect(page.locator('[aria-label="Food & Dining budget"]').getByText('Over budget')).toBeVisible();

  await page.getByRole('button', { name: 'Delete Food & Dining budget' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete budget' }).click();
  await expect(page.getByText('No budgets for')).toBeVisible();

  // Savings goals and contributions persist and recalculate through real APIs.
  await page.goto('/savings-goals');
  await page.getByRole('button', { name: 'Create goal' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Goal name').fill('Phase 7C trip fund');
  await dialog.getByLabel('Target amount').fill('1000');
  await dialog.getByRole('button', { name: 'Create goal' }).click();
  const goal = page.locator('[aria-label="Phase 7C trip fund savings goal"]');
  await expect(goal).toBeVisible();
  await goal.getByRole('button', { name: 'Add contribution' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Contribution amount').fill('500');
  await dialog.getByRole('button', { name: 'Record contribution' }).click();
  await goal.getByRole('button', { name: 'Contribution history' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByText('₹500')).toBeVisible();
  await dialog.getByRole('button', { name: /Correct contribution/ }).click();
  const correction = page.getByRole('dialog');
  await correction.getByLabel('Contribution amount').fill('1000');
  await correction.getByRole('button', { name: 'Save correction' }).click();
  await page.keyboard.press('Escape');
  await expect(goal.getByText('Target reached')).toBeVisible();
  await goal.getByRole('button', { name: 'Contribution history' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Remove contribution from/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove contribution', exact: true }).click();
  await expect(goal.getByText('₹0').first()).toBeVisible();
  // Contribution history remains open after the confirmation dialog closes.
  await page.getByRole('dialog', { name: 'Phase 7C trip fund · contribution history' })
    .getByRole('button', { name: 'Close dialog' }).click();
  await goal.getByRole('button', { name: 'Add contribution' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Contribution amount').fill('1000');
  await dialog.getByRole('button', { name: 'Record contribution' }).click();
  await expect(goal.getByText('Target reached')).toBeVisible();
  await page.reload();
  const persistedGoal = page.locator('[aria-label="Phase 7C trip fund savings goal"]');
  await expect(persistedGoal).toBeVisible();
  await persistedGoal.getByRole('button', { name: 'Contribution history' }).click();
  await expect(page.getByRole('dialog').getByText('₹1,000')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('[aria-label="Phase 7C trip fund savings goal"]').getByRole('button', { name: 'Delete Phase 7C trip fund' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete goal' }).click();
  await expect(page.getByRole('heading', { name: 'No savings goals yet' })).toBeVisible();

  // Advanced comparison and privacy-confirmed PDF use the Pro endpoints and generated file.
  await page.goto('/reports');
  await expect(page.getByRole('heading', { name: 'Advanced spending comparisons' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Income and expense comparison' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Category spending changes' })).toBeVisible();
  const compareBy = page.getByLabel('Compare by');
  for (const period of ['year', 'month', 'custom']) {
    const comparisonResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/reports/spending/compare');
    await compareBy.selectOption(period);
    const response = await comparisonResponse;
    expect(response.status(), `${period} comparison API status`).toBe(200);
    const comparison = (await response.json()).data.periods;
    expect(comparison.mode, `${period} date-range mode`).toBe(period);
    const result = page.locator('[aria-live="polite"]').filter({ hasText: 'Current period:' }).last();
    await expect(result.getByText(comparisonDateLabel(comparison.current), { exact: false })).toBeVisible();
    await expect(result.getByText(comparisonDateLabel(comparison.comparison), { exact: false })).toBeVisible();
  }
  const dateRanges = page.locator('input[type="date"]');
  const validDates = await dateRanges.evaluateAll(inputs => inputs.map(input => input.value));
  await dateRanges.nth(2).fill(validDates[0]);
  await dateRanges.nth(3).fill(validDates[1]);
  await expect(page.getByRole('alert').getByText('The two comparison periods cannot overlap.')).toBeVisible();
  await dateRanges.nth(2).fill(validDates[2]);
  await dateRanges.nth(3).fill(validDates[3]);
  await expect(page.getByRole('alert').getByText('The two comparison periods cannot overlap.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Hide amounts' }).click();
  await expect(page.getByText('Comparison and savings rate hidden.')).toBeVisible();
  await page.getByRole('button', { name: 'Show amounts' }).click();
  await page.getByRole('button', { name: 'Download PDF' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/actual financial amounts even when amounts are hidden/)).toBeVisible();
  await dialog.getByLabel(/I understand this PDF/).check();
  const pdfDownload = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download report' }).click();
  expect((await pdfDownload).suggestedFilename()).toMatch(/\.pdf$/i);

  // Seed a synthetic paid record in the disposable DB only; do not call Razorpay or extend Pro.
  const paymentId = await seedSyntheticPaidPayment(email);
  await page.goto('/payments');
  const receiptButton = page.getByRole('button', { name: `View receipt for ${paymentId}` });
  await expect(receiptButton).toBeVisible();
  await receiptButton.click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Demo payment receipt' })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Payment receipt', exact: true })).toBeVisible();
  await expect(dialog.getByText('CARD')).toBeVisible();
  await expect(dialog.getByText('₹199.00')).toBeVisible();
  await expect(dialog.getByText(/not a GST invoice or tax invoice/)).toBeVisible();
  const receiptDownload = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download PDF' }).click();
  expect((await receiptDownload).suggestedFilename()).toBe(`RupeeFlow_Receipt_${paymentId}.pdf`);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Mock one report network outage; explicit retry succeeds, with no automatic retry.
  let allowReportRecovery = false;
  const reportRoute = /\/api\/reports\/spending(?:\?.*)?$/;
  await page.route(reportRoute, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/reports/spending' && !allowReportRecovery) {
      await route.fulfill({ status: 503, contentType: 'application/json',
        body: JSON.stringify({ success: false, message: 'Test-only temporary service error' }) });
    } else await route.continue();
  });
  const failedReportResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/reports/spending');
  await page.goto('/reports');
  expect((await failedReportResponse).status()).toBe(503);
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
  allowReportRecovery = true;
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByRole('region', { name: 'Period summary' })).toBeVisible();
  await page.unroute(reportRoute);

  // Responsive width and visible keyboard focus checks across all signed-in core routes.
  const corePages = ['/dashboard', '/transactions', '/reports', '/insights', '/budgets', '/savings-goals',
    '/settings', '/payments', '/upgrade', '/upgrade/checkout'];
  for (const width of [320, 390, 680, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    for (const route of corePages) {
      await page.goto(route);
      await expect(page.locator('#main-content')).toBeVisible();
      await assertNoHorizontalOverflow(page, width);
      if (route === '/dashboard') {
        const month = page.getByLabel('Dashboard month');
        await month.focus();
        const focusGeometry = await page.evaluate(() => {
          const rect = document.activeElement.getBoundingClientRect();
          const header = document.querySelector('.app-shell-header').getBoundingClientRect();
          return { top: rect.top, headerBottom: header.bottom };
        });
        expect(focusGeometry.top, `Home month focus below fixed header at ${width}px`).toBeGreaterThanOrEqual(focusGeometry.headerBottom - 1);
      }
      await page.keyboard.press('Tab');
      const focused = await page.evaluate(() => {
        const rect = document.activeElement?.getBoundingClientRect();
        return { focusVisible: Boolean(document.activeElement?.matches(':focus-visible')),
          width: rect?.width || 0, height: rect?.height || 0 };
      });
      expect(focused.focusVisible, `${route} keyboard focus at ${width}px`).toBe(true);
      expect(focused.width).toBeGreaterThan(0);
      expect(focused.height).toBeGreaterThan(0);
    }
  }

  await page.setViewportSize({ width: 390, height: 480 });
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Money Left' })).toBeVisible();
  const header = await page.getByRole('banner').boundingBox();
  const mobileNavigation = page.getByRole('navigation', { name: 'Mobile bottom navigation' });
  const navigation = await mobileNavigation.boundingBox();
  expect(header?.height, 'compact header at short mobile height').toBeLessThanOrEqual(60);
  expect(navigation?.height, 'compact bottom navigation at short mobile height').toBeLessThanOrEqual(52);
  const lastHomeControl = page.locator('#main-content').locator('a[href],button:not([disabled]),input,select').last();
  await lastHomeControl.focus();
  const focusedHomeControl = await lastHomeControl.boundingBox();
  const bottomNavigation = await mobileNavigation.boundingBox();
  expect(focusedHomeControl, 'focused Home control has a visible layout box').not.toBeNull();
  expect(bottomNavigation, 'mobile navigation has a visible layout box').not.toBeNull();
  expect(focusedHomeControl.y + focusedHomeControl.height, 'focused Home control above mobile navigation')
    .toBeLessThanOrEqual(bottomNavigation.y + 1);

  // Public authentication screens use a separate unauthenticated browser context.
  const guestContext = await page.context().browser().newContext();
  const guestPage = await guestContext.newPage();
  for (const width of [320, 390, 680, 1366]) {
    await guestPage.setViewportSize({ width, height: 850 });
    for (const route of ['/login', '/register']) {
      await guestPage.goto(route);
      await expect(guestPage.locator('main').first()).toBeVisible();
      await assertNoHorizontalOverflow(guestPage, width);
      await guestPage.keyboard.press('Tab');
      const focused = await guestPage.evaluate(() => {
        const rect = document.activeElement?.getBoundingClientRect();
        return { focusVisible: Boolean(document.activeElement?.matches(':focus-visible')),
          width: rect?.width || 0, height: rect?.height || 0 };
      });
      expect(focused.focusVisible, `${route} keyboard focus at ${width}px`).toBe(true);
      expect(focused.width).toBeGreaterThan(0);
      expect(focused.height).toBeGreaterThan(0);
    }
  }
  await guestContext.close();

  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Add Expense', exact: true }).click();
  dialog = page.getByRole('dialog');
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))).toBe(true);
  for (let index = 0; index < 8; index += 1) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Expiry removes Pro access without deleting the synthetic account's saved data.
  await setSyntheticMembership(email, false);
  await page.goto('/dashboard');
  await page.reload();
  await page.goto('/budgets');
  await expect(page.getByRole('heading', { name: 'Category budgets are a Pro feature' })).toBeVisible();
  await page.goto('/savings-goals');
  await expect(page.getByRole('heading', { name: 'Savings goals are a Pro feature' })).toBeVisible();

  await page.goto('/settings');
  await page.getByRole('textbox', { name: 'Current Password' }).fill('SyntheticUser123');
  await page.getByRole('textbox', { name: 'New Password', exact: true }).fill('SyntheticChanged456');
  await page.getByRole('textbox', { name: 'Confirm New Password' }).fill('SyntheticChanged456');
  await page.getByRole('button', { name: 'Update Password' }).click();
  await expect(page.getByText('Password updated successfully.')).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill('SyntheticUser123');
  await page.getByRole('button', { name: 'Log In' }).click();
  await expect(page.getByText('Invalid email or password')).toBeVisible();
  await page.locator('input[name="password"]').fill('SyntheticChanged456');
  await page.getByRole('button', { name: 'Log In' }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30000 });
  expect(errors).toEqual([]);
});
