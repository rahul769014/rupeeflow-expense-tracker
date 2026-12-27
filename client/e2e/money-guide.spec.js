import { expect, test } from '@playwright/test';

test('Money Guide layouts and internal chat states use isolated synthetic fixtures', async ({ page }) => {
  if (process.env.RUPEEFLOW_E2E_ISOLATED !== '1' ||
      process.env.RUPEEFLOW_E2E_DB_NAME !== 'rupeeflow_test') {
    throw new Error('Money Guide test requires the guarded isolated harness');
  }
  await page.goto('/register');
  await page.locator('input[name="name"]').fill('Money Guide Synthetic');
  const email = 'guide_' + Date.now() + '@rupeeflow.test';
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill('SyntheticUser123');
  await page.locator('input[name="confirmPassword"]').fill('SyntheticUser123');
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText('Account created successfully. Please log in.')).toBeVisible();
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill('SyntheticUser123');
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // The internal UI uses scripted responses only. The real internal API stays disabled.
  await page.route('**/api/money-guide/chat/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let data;
    if (path.endsWith('/conversations')) data = { items: [], nextCursor: null };
    else if (path.endsWith('/session')) data = {
      conversationId: 'a'.repeat(24), scriptId: 'purchase-decisions', title: 'Purchase decision',
      sessionToken: 's'.repeat(40), turnToken: 't'.repeat(40),
      scriptedTurn: { id: 'opening', question: 'Compare the fictional purchase options.' },
    };
    else if (path.endsWith('/turn')) data = {
      mode: 'rule_based', points: ['The lower price leaves a larger cushion.'],
      fallbackReason: 'global_cap_unverified', quota: { plan: 'free', used: 1, limit: 2 },
      nextTurn: { turnToken: 'n'.repeat(40) },
    };
    else throw new Error('Unexpected internal chat request');
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto('/internal-chat');
  await page.getByRole('button', { name: /Purchase decision/ }).click();
  await page.getByRole('button', { name: 'Ask this fictional question' }).click();
  await expect(page.getByText('The lower price leaves a larger cushion.')).toBeVisible();
  await expect(page.getByText('1 of 2 daily AI requests reserved · resets at UTC midnight')).toBeVisible();
  for (const width of [320, 390, 680, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth, document: document.documentElement.scrollWidth,
    }));
    expect(dimensions.document, 'horizontal overflow at ' + width).toBeLessThanOrEqual(dimensions.viewport + 1);
    await expect(page.getByRole('textbox', { name: 'Ask a local Money Guide question' })).toBeVisible();
    if (width < 1024) {
      await page.getByRole('button', { name: /Show saved chats/ }).click();
      await expect(page.getByText('No saved conversations yet.')).toBeVisible();
      await page.getByRole('button', { name: /Hide saved chats/ }).click();
    }
  }
  await page.getByRole('button', { name: 'Hide amounts' }).click();
  await expect(page.getByText('Conversation guidance and amounts are hidden while privacy mode is on.')).toBeVisible();
  await expect(page.getByText('The lower price leaves a larger cushion.')).toHaveCount(0);
});