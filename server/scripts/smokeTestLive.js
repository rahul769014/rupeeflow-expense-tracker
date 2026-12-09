import assert from 'node:assert/strict';

const API_BASE_URL = (
  process.env.API_BASE_URL || 'https://rupeeflow-expense-tracker.onrender.com/api'
)
  .trim()
  .replace(/\/+$/, '');

const CLIENT_URL = (
  process.env.CLIENT_URL || 'https://rupeeflow-expense-tracker.vercel.app'
)
  .trim()
  .replace(/\/+$/, '');

const cookieJar = new Map();
let latestCsrfToken = '';

function updateCookiesFromResponse(res) {
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [];

  for (const header of setCookies) {
    const firstPair = header.split(';')[0];
    const eqIndex = firstPair.indexOf('=');
    if (eqIndex > 0) {
      const name = firstPair.slice(0, eqIndex).trim();
      const value = firstPair.slice(eqIndex + 1).trim();
      if (value) {
        cookieJar.set(name, value);
      } else {
        cookieJar.delete(name);
      }
      if (name === 'csrfToken' && value) {
        latestCsrfToken = decodeURIComponent(value);
      }
    }
  }
}

function buildCookieHeader() {
  return Array.from(cookieJar.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

async function apiFetch(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = {
    Origin: CLIENT_URL,
    Referer: `${CLIENT_URL}/`,
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  const cookieHeader = buildCookieHeader();
  if (cookieHeader) {
    headers.Cookie = cookieHeader;
  }

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && latestCsrfToken) {
    headers['X-CSRF-Token'] = latestCsrfToken;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(60000),
  });

  updateCookiesFromResponse(res);

  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  if (typeof json?.data?.csrfToken === 'string' && json.data.csrfToken.length > 0) {
    latestCsrfToken = json.data.csrfToken;
  }

  return { res, json };
}

async function runStep(label, fn) {
  try {
    const detail = await fn();
    console.log(`[PASS] ${label}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    console.error(`[FAIL] ${label} — ${err.message}`);
    throw err;
  }
}

async function main() {
  console.log(`Running live smoke tests against:`);
  console.log(`  API_BASE_URL: ${API_BASE_URL}`);
  console.log(`  CLIENT_URL:   ${CLIENT_URL}`);

  // 1. Health check
  await runStep('GET /health', async () => {
    const { res, json } = await apiFetch('/health');
    assert.equal(res.status, 200, `Expected 200, got ${res.status}`);
    assert.equal(json?.success, true, 'Expected success=true');
    assert.equal(json?.data?.status, 'ok', `Expected status="ok", got ${json?.data?.status}`);
    return `database=${json?.data?.database}`;
  });

  // 2. CSRF token endpoint
  await runStep('GET /auth/csrf', async () => {
    const { res, json } = await apiFetch('/auth/csrf');
    assert.equal(res.status, 200, `Expected 200, got ${res.status}`);
    assert.ok(typeof json?.data?.csrfToken === 'string' && json.data.csrfToken.length > 0, 'Missing csrfToken in JSON');
    assert.ok(cookieJar.has('csrfToken'), 'Missing csrfToken cookie in Set-Cookie');
    return 'CSRF token issued in cookie and JSON';
  });

  // 3. Register timestamped smoke test user
  const timestamp = Date.now();
  const smokeEmail = `smoke_${timestamp}@rupeeflow.test`;
  await runStep('POST /auth/register', async () => {
    const { res, json } = await apiFetch('/auth/register', {
      method: 'POST',
      body: {
        name: 'Smoke Test User',
        email: smokeEmail,
        password: 'Password123',
        confirmPassword: 'Password123',
      },
    });
    assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${json?.message}`);
    assert.equal(json?.data?.user?.email, smokeEmail, 'Unexpected registered email');
    assert.equal(json?.data?.user?.isPro, false, 'Expected isPro=false on registration');
    assert.equal(json?.data?.user?.daysRemaining, 0, 'Expected daysRemaining=0 on registration');
    assert.ok(cookieJar.has('token'), 'Expected HttpOnly token cookie');
    return `registered ${smokeEmail} (isPro=false, daysRemaining=0)`;
  });

  // 4. Create income + expense transactions, list both, and clear them
  await runStep('Transactions CRUD (POST, GET, DELETE /transactions)', async () => {
    const { res: catRes, json: catJson } = await apiFetch('/categories');
    assert.equal(catRes.status, 200, `Expected GET /categories 200, got ${catRes.status}`);
    const categories = catJson?.data?.categories || [];
    const incomeCat = categories.find((c) => c.type === 'income');
    const expenseCat = categories.find((c) => c.type === 'expense');
    assert.ok(incomeCat && expenseCat, 'Expected both income and expense categories');

    const today = new Date().toISOString().slice(0, 10);

    const { res: incRes, json: incJson } = await apiFetch('/transactions', {
      method: 'POST',
      body: {
        type: 'income',
        title: 'Smoke Income',
        amount: '5000.00',
        categoryId: incomeCat.id,
        date: today,
        paymentMethod: 'Digital / UPI',
      },
    });
    assert.equal(incRes.status, 201, `Income POST failed (${incRes.status}): ${incJson?.message}`);

    const { res: expRes, json: expJson } = await apiFetch('/transactions', {
      method: 'POST',
      body: {
        type: 'expense',
        title: 'Smoke Expense',
        amount: '1250.50',
        categoryId: expenseCat.id,
        date: today,
        paymentMethod: 'Cash',
      },
    });
    assert.equal(expRes.status, 201, `Expense POST failed (${expRes.status}): ${expJson?.message}`);

    const { res: listRes, json: listJson } = await apiFetch('/transactions');
    assert.equal(listRes.status, 200, `GET /transactions failed (${listRes.status})`);
    assert.equal(
      listJson?.data?.transactions?.length,
      2,
      `Expected 2 transactions, got ${listJson?.data?.transactions?.length}`
    );

    const { res: delRes, json: delJson } = await apiFetch('/transactions', { method: 'DELETE' });
    assert.equal(delRes.status, 200, `DELETE /transactions failed (${delRes.status})`);
    assert.equal(delJson?.data?.deletedCount, 2, `Expected deletedCount=2, got ${delJson?.data?.deletedCount}`);
    return 'created 2, listed 2, cleared 2';
  });

  // 5. Create Razorpay order
  let createdOrderId = '';
  await runStep('POST /payments/create-order', async () => {
    const { res, json } = await apiFetch('/payments/create-order', {
      method: 'POST',
      body: {},
    });
    assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${json?.message}`);
    const data = json?.data || {};
    assert.match(String(data.orderId), /^order_/, `Expected orderId starting with order_, got ${data.orderId}`);
    assert.equal(data.amount, 19900, `Expected amount=19900, got ${data.amount}`);
    assert.equal(data.currency, 'INR', `Expected currency="INR", got ${data.currency}`);
    assert.match(String(data.keyId), /^rzp_test_/, `Expected keyId starting with rzp_test_, got ${data.keyId}`);
    createdOrderId = data.orderId;
    return `orderId=${createdOrderId}, amount=${data.amount} ${data.currency}`;
  });

  // 6. Payment history check
  await runStep('GET /payments/history', async () => {
    const { res, json } = await apiFetch('/payments/history');
    assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${json?.message}`);
    const data = json?.data || {};
    assert.ok(Array.isArray(data.payments), 'Expected payments array');
    const matching = data.payments.find((p) => p.razorpayOrderId === createdOrderId);
    assert.ok(matching, `Expected order ${createdOrderId} in payments history`);
    assert.equal(matching.status, 'created', `Expected status="created", got ${matching.status}`);
    assert.ok('nextBillingDate' in data, 'Expected nextBillingDate in /payments/history response');
    assert.equal(data.daysRemaining, 0, `Expected daysRemaining=0, got ${data.daysRemaining}`);
    return `found pending order ${createdOrderId} (daysRemaining=${data.daysRemaining})`;
  });

  // 7. Frontend reachability check
  await runStep(`GET ${CLIENT_URL}`, async () => {
    const res = await fetch(CLIENT_URL, {
      method: 'GET',
      signal: AbortSignal.timeout(30000),
    });
    assert.equal(res.status, 200, `Expected 200 from frontend, got ${res.status}`);
    return 'Vercel frontend reachable (200 OK)';
  });

  console.log('\nALL LIVE SMOKE TESTS PASSED.');
}

main().catch(() => {
  console.error('\nLIVE SMOKE TESTS FAILED.');
  process.exit(1);
});
