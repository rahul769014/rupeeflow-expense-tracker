import { expect, test } from '@playwright/test';

test('complete RupeeFlow live E2E user journey', async ({ page }) => {
  const uniqueEmail = `pw_${Date.now()}@rupeeflow.test`;
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  // 1. Landing page -> /register
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: /manage your expenses/i })).toBeVisible();
  await page.locator('a[href="/register"]').first().click();
  await expect(page).toHaveURL(/\/register$/);

  // 2. Register unique timestamped user -> /dashboard
  await page.locator('input[name="name"]').fill('Playwright E2E User');
  await page.locator('input[name="email"]').fill(uniqueEmail);
  await page.locator('input[name="password"]').fill('Password123');
  await page.locator('input[name="confirmPassword"]').fill('Password123');
  await page.locator('form button[type="submit"]').click();

  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30000 });
  await expect(page.getByText('Hi, Playwright')).toBeVisible();

  // 3. Add Income and Expense entries via UI modals
  await page.locator('header button:has-text("Add Income")').click();
  const dialog = page.locator('[role="dialog"]');
  await expect(dialog).toBeVisible();
  await dialog.locator('input[name="title"]').fill('Playwright Salary');
  await dialog.locator('input[name="amount"]').fill('50000');
  await dialog.locator('select[name="categoryId"]').selectOption({ label: 'Salary' });
  await dialog.locator('select[name="paymentMethod"]').selectOption('Digital / UPI');
  await dialog.locator('button:has-text("Save Transaction")').click();
  await expect(dialog).toBeHidden();

  await page.locator('header button[aria-label="Add Expense"]').click();
  await expect(dialog).toBeVisible();
  await dialog.locator('input[name="title"]').fill('Playwright Groceries');
  await dialog.locator('input[name="amount"]').fill('2500');
  await dialog.locator('select[name="categoryId"]').selectOption({ label: 'Food & Dining' });
  await dialog.locator('select[name="paymentMethod"]').selectOption('Cash');
  await dialog.locator('button:has-text("Save Transaction")').click();
  await expect(dialog).toBeHidden();

  // Verify KPI totals on /dashboard
  const summarySection = page.locator('section[aria-label="Financial summary"]');
  await expect(summarySection.getByText('₹50,000', { exact: true })).toBeVisible();
  await expect(summarySection.getByText('₹2,500', { exact: true })).toBeVisible();
  await expect(summarySection.getByText('₹47,500', { exact: true })).toBeVisible();

  // 4. Navigate to /transactions, search/filter, and delete one entry
  await page.locator('aside:visible a[href="/transactions"]').click();
  await expect(page).toHaveURL(/\/transactions$/);

  const ledgerSummary = page.locator('section[aria-label="Ledger summary"]');
  await expect(ledgerSummary.getByText('2 transactions')).toBeVisible();

  const searchInput = page.locator('input[aria-label="Search transactions"]');
  await searchInput.fill('Groceries');
  await expect(ledgerSummary.getByText('1 transaction')).toBeVisible();
  await expect(page.getByText('Playwright Groceries')).toBeVisible();
  await searchInput.fill('');
  await expect(ledgerSummary.getByText('2 transactions')).toBeVisible();

  await page.locator('select[aria-label="Filter by transaction type"]').selectOption('expense');
  await expect(ledgerSummary.getByText('1 transaction')).toBeVisible();
  await page.locator('button:has-text("Reset Filters")').click();
  await expect(ledgerSummary.getByText('2 transactions')).toBeVisible();

  await page.locator('button[aria-label="Delete Playwright Groceries"]').click();
  const confirmDialog = page.locator('[role="dialog"]');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.locator('button:has-text("Delete")').click();
  await expect(confirmDialog).toBeHidden();
  await expect(ledgerSummary.getByText('1 transaction')).toBeVisible();

  // 5. Navigate to /upgrade -> /upgrade/checkout
  await page.locator('aside:visible a[href="/upgrade"]').click();
  await expect(page).toHaveURL(/\/upgrade$/);
  const pricingSection = page.locator('section[aria-label="Pricing plans"]');
  await expect(pricingSection.getByRole('heading', { name: 'Free Plan' })).toBeVisible();
  await expect(pricingSection.getByText('₹0 /month')).toBeVisible();
  await expect(pricingSection.getByRole('heading', { name: 'Pro Plan' })).toBeVisible();
  await expect(pricingSection.getByText('₹199 /month')).toBeVisible();

  await page.getByRole('button', { name: /pay with razorpay/i }).click();
  await expect(page).toHaveURL(/\/upgrade\/checkout$/);
  const checkoutSection = page.locator('section[aria-label="Razorpay checkout"]');
  await expect(checkoutSection.getByText('RupeeFlow Pro / Monthly Subscription')).toBeVisible();
  await expect(checkoutSection.getByText('₹199.00', { exact: true })).toBeVisible();
  await expect(checkoutSection.getByText('Includes ₹30.36 GST (18%)')).toBeVisible();
  await expect(checkoutSection.locator('input[name="upiId"]')).toHaveValue('success@razorpay');

  await page.getByRole('tab', { name: 'Card' }).click();
  await expect(page.locator('input[name="cardNumber"]')).toBeVisible();
  await page.getByRole('tab', { name: 'NetBanking' }).click();
  await expect(page.locator('select[name="bank"]')).toBeVisible();
  await page.getByRole('tab', { name: 'UPI / QR' }).click();

  // 6. Navigate to /payments
  await page.locator('aside:visible a[href="/payments"]').click();
  await expect(page).toHaveURL(/\/payments$/);
  await expect(page.locator('header h1')).toHaveText('Payment History');
  await expect(page.locator('section[aria-label="Billing summary"]').getByText('Current Plan')).toBeVisible();
  await expect(page.locator('section[aria-label="Billing summary"]').getByText('Next Monthly Charge')).toBeVisible();
  await expect(page.locator('section[aria-label="Billing summary"]').getByText('Total Paid')).toBeVisible();

  // 7. Navigate to /settings
  await page.locator('aside:visible a[href="/settings"]').click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { name: 'Profile Information' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Change Password' })).toBeVisible();
  await expect(page.getByRole('button', { name: /export transactions \(csv\)/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /clear all transactions/i })).toBeVisible();

  expect(pageErrors).toEqual([]);
});
