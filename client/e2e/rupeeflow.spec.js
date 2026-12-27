import { expect, test } from '@playwright/test';

test('complete RupeeFlow isolated local user journey without starting payment', async ({ page }) => {
  const uniqueEmail = `pw_${Date.now()}@rupeeflow.test`;
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  // 1. Landing page -> /register
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: /manage your expenses, control your money/i })).toBeVisible();
  await page.locator('a[href="/register"]').first().click();
  await expect(page).toHaveURL(/\/register$/);

  // 2. Register, then explicitly log in
  await page.locator('input[name="name"]').fill('Playwright E2E User');
  await page.locator('input[name="email"]').fill(uniqueEmail);
  await page.locator('input[name="password"]').fill('Password123');
  await page.locator('input[name="confirmPassword"]').fill('Password123');
  await page.locator('form button[type="submit"]').click();

  await expect(page).toHaveURL(/\/login$/, { timeout: 30000 });
  await expect(page.getByText('Account created successfully. Please log in.')).toBeVisible();
  await page.locator('input[name="email"]').fill(uniqueEmail);
  await page.locator('input[name="password"]').fill('Password123');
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
  await dialog.getByRole('button', { name: 'Save income' }).click();
  await expect(dialog).toBeHidden();

  await page.locator('header button[aria-label="Add Expense"]').click();
  await expect(dialog).toBeVisible();
  await dialog.locator('input[name="title"]').fill('Playwright Groceries');
  await dialog.locator('input[name="amount"]').fill('2500');
  await dialog.locator('select[name="categoryId"]').selectOption({ label: 'Food & Dining' });
  await dialog.locator('select[name="paymentMethod"]').selectOption('Cash');
  await dialog.getByRole('button', { name: 'Save expense' }).click();
  await expect(dialog).toBeHidden();

  // Verify KPI totals on /dashboard
  const summarySection = page.locator('section[aria-label="Financial summary"]');
  await expect(summarySection.getByText('₹50,000', { exact: true })).toBeVisible();
  await expect(summarySection.getByText('₹2,500', { exact: true })).toBeVisible();
  await expect(summarySection.getByText('₹47,500', { exact: true })).toBeVisible();

  // 4. Navigate to /transactions, search/filter, and delete one entry
  await page.locator('aside:visible a[href="/transactions"]').click();
  await expect(page).toHaveURL(/\/transactions$/);

  const transactionSummary = page.locator('section[aria-label="Filtered transaction summary"]');
  await expect(transactionSummary.getByText('Matching transactions')).toBeVisible();
  await expect(transactionSummary.getByText('2', { exact: true })).toBeVisible();

  const searchInput = page.locator('input[aria-label="Search transactions"]');
  await searchInput.fill('Groceries');
  await expect(transactionSummary.getByText('1', { exact: true })).toBeVisible();
  await expect(page.getByText('Playwright Groceries')).toBeVisible();
  await searchInput.fill('');
  await expect(transactionSummary.getByText('2', { exact: true })).toBeVisible();

  await page.locator('div[aria-label="Transaction type"]').getByRole('button', { name: 'Expense' }).click();
  await expect(transactionSummary.getByText('1', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(transactionSummary.getByText('2', { exact: true })).toBeVisible();

  await page.locator('button[aria-label="Delete Playwright Groceries"]').click();
  const confirmDialog = page.locator('[role="dialog"]');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.locator('button:has-text("Delete")').click();
  await expect(confirmDialog).toBeHidden();
  await expect(transactionSummary.getByText('1', { exact: true })).toBeVisible();

  // 5. Navigate to /upgrade -> /upgrade/checkout
  await page.locator('aside:visible a[href="/upgrade"]').click();
  await expect(page).toHaveURL(/\/upgrade$/);
  const pricingSection = page.locator('section[aria-label="Pricing plans"]');
  await expect(pricingSection.getByRole('heading', { name: 'Free Plan' })).toBeVisible();
  await expect(pricingSection.getByText(/₹0\s*always/)).toBeVisible();
  await expect(pricingSection.getByRole('heading', { name: 'Pro Plan' })).toBeVisible();
  await expect(pricingSection.getByText(/₹199\s*for 30 days/)).toBeVisible();

  await page.getByRole('button', { name: /continue to test checkout/i }).click();
  await expect(page).toHaveURL(/\/upgrade\/checkout$/);
  const checkoutSection = page.locator('section[aria-label="Razorpay checkout"]');
  await expect(checkoutSection.getByRole('heading', { name: 'Complete your payment' })).toBeVisible();
  await expect(checkoutSection.getByText('RupeeFlow Pro · 30 days')).toBeVisible();
  await expect(checkoutSection.getByText('₹199.00', { exact: true })).toBeVisible();
  await expect(checkoutSection.getByRole('list', { name: 'Available payment methods' })).toContainText('UPI');
  await expect(checkoutSection.getByRole('list', { name: 'Available payment methods' })).toContainText('Cards');
  await expect(checkoutSection.getByRole('list', { name: 'Available payment methods' })).toContainText('Net Banking');
  await expect(checkoutSection.getByRole('button', { name: 'Pay ₹199' })).toBeVisible();
  await expect(checkoutSection.getByText(/Demo payment · No real money charged/)).toBeVisible();
  await expect(checkoutSection.locator('input[name="upiId"]')).toHaveCount(0);
  await expect(checkoutSection.locator('input[name="cardNumber"]')).toHaveCount(0);
  // Do not click Pay ₹199: this suite verifies the local checkout UI only.

  // 6. Navigate to /payments
  await page.locator('aside:visible a[href="/payments"]').click();
  await expect(page).toHaveURL(/\/payments$/);
  await expect(page.locator('header h1')).toHaveText('Payment History');
  await expect(page.locator('section[aria-label="Billing summary"]').getByText('Current Plan')).toBeVisible();
  await expect(page.locator('section[aria-label="Billing summary"]').getByText('Membership expiry')).toBeVisible();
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
