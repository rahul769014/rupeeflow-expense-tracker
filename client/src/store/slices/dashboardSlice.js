import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { fetchDashboardSummaryApi } from '../../services/dashboardService.js';
import { forceSessionExpired, logoutUser } from './authSlice.js';

export const fetchDashboardData = createAsyncThunk(
  'dashboard/fetchDashboardData',
  async (params = {}, { rejectWithValue }) => {
    try {
      return await fetchDashboardSummaryApi(params);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to load dashboard summary.');
    }
  }
);

const initialState = {
  overall: {
    totalIncomePaise: 0,
    totalIncome: 0,
    totalExpensesPaise: 0,
    totalExpenses: 0,
    availableBalancePaise: 0,
    availableBalance: 0,
  },
  monthlySummary: {
    month: '',
    incomePaise: 0,
    income: 0,
    expensesPaise: 0,
    expenses: 0,
    netPaise: 0,
    net: 0,
    previousMonth: {
      month: '',
      incomePaise: 0,
      income: 0,
      expensesPaise: 0,
      expenses: 0,
    },
    incomeChangePercent: null,
    expenseChangePercent: null,
  },
  monthlyCashFlow: [],
  categoryExpenseBreakdown: [],
  recentTransactions: [],
  selectedMonth: '',
  loading: false,
  loaded: false,
  error: null,
};

const dashboardSlice = createSlice({
  name: 'dashboard',
  initialState,
  reducers: {
    setDashboardMonth(state, action) {
      state.selectedMonth = action.payload || '';
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchDashboardData.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchDashboardData.fulfilled, (state, action) => {
        state.loading = false;
        state.loaded = true;
        state.overall = action.payload.overall;
        state.monthlySummary = action.payload.monthlySummary;
        state.monthlyCashFlow = action.payload.monthlyCashFlow || [];
        state.categoryExpenseBreakdown = action.payload.categoryExpenseBreakdown || [];
        state.recentTransactions = action.payload.recentTransactions || [];
      })
      .addCase(fetchDashboardData.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to load dashboard summary.';
      })
      .addCase(logoutUser.fulfilled, () => initialState)
      .addCase(logoutUser.rejected, () => initialState)
      .addCase(forceSessionExpired, () => initialState);
  },
});

export const { setDashboardMonth } = dashboardSlice.actions;

export default dashboardSlice.reducer;
