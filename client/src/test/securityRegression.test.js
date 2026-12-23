import { describe, expect, it } from 'vitest';
import { buildTransactionsCsv } from '../utils/exportCsv.js';
import authReducer, { logoutUser } from '../store/slices/authSlice.js';
import categoryReducer from '../store/slices/categorySlice.js';
import dashboardReducer from '../store/slices/dashboardSlice.js';
import transactionReducer from '../store/slices/transactionSlice.js';

describe('application security regressions', () => {
  it('neutralizes spreadsheet formulas in all user-controlled CSV fields', () => {
    const csv = buildTransactionsCsv([{ date: '2025-01-01', type: 'expense', title: '=1+1',
      category: { name: '  +SUM(1,1)' }, amountPaise: 12345, paymentMethod: '@example', note: '\t=1+1' }]);
    expect(csv).toContain('"\'=1+1"');
    expect(csv).toContain('"\'  +SUM(1,1)"');
    expect(csv).toContain('"\'@example"');
    expect(csv).toContain('"\'\t=1+1"');
    expect(csv).toContain('"123.45"');
  });

  it('escapes quotes and leaves ordinary text readable', () => {
    const csv = buildTransactionsCsv([{ date: '2025-01-01', title: 'Lunch "special"', note: 'Campus meal' }]);
    expect(csv).toContain('"Lunch ""special"""');
    expect(csv).toContain('"Campus meal"');
  });

  it('keeps authenticated and financial state when logout fails', () => {
    const action = { type: logoutUser.rejected.type, payload: { message: 'Network unavailable' } };
    const user = { id: 'test-user' };
    const auth = authReducer({ ...authReducer(undefined, { type: 'init' }), user, isAuthenticated: true }, action);
    expect(auth.user).toEqual(user);
    expect(auth.isAuthenticated).toBe(true);
    expect(auth.error).toBe('Network unavailable');
    for (const reducer of [categoryReducer, dashboardReducer, transactionReducer]) {
      const initial = reducer(undefined, { type: 'init' });
      expect(reducer(initial, action)).toEqual(initial);
    }
  });
});
