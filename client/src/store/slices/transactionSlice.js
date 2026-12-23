import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import {
  clearAllTransactionsApi,
  createTransactionApi,
  deleteTransactionApi,
  fetchTransactionByIdApi,
  fetchTransactionsApi,
  updateTransactionApi,
  restoreTransactionApi,
} from '../../services/transactionService.js';
import { forceSessionExpired, logoutUser } from './authSlice.js';
import { fetchDashboardData } from './dashboardSlice.js';

export const DEFAULT_TRANSACTION_FILTERS = {
  search: '',
  type: '',
  categoryId: '',
  paymentMethod: '',
  startDate: '',
  endDate: '',
  sortBy: 'date',
  sortOrder: 'desc',
  page: 1,
  limit: 10,
};

function extractErrorPayload(err, fallbackMessage) {
  return {
    message: err?.message || fallbackMessage,
    errors: Array.isArray(err?.errors) ? err.errors : [],
  };
}

export const fetchTransactions = createAsyncThunk(
  'transactions/fetchTransactions',
  async (overrideParams, { getState, rejectWithValue }) => {
    try {
      const filters = overrideParams || getState().transactions.filters;
      return await fetchTransactionsApi(filters);
    } catch (err) {
      return rejectWithValue(extractErrorPayload(err, 'Failed to load transactions.'));
    }
  }
);

export const fetchTransactionById = createAsyncThunk(
  'transactions/fetchTransactionById',
  async (id, { rejectWithValue }) => {
    try {
      return await fetchTransactionByIdApi(id);
    } catch (err) {
      return rejectWithValue(extractErrorPayload(err, 'Failed to load transaction details.'));
    }
  }
);

async function syncAfterMutation(dispatch, getState) {
  const state = getState();
  const dashboardMonth = state.dashboard?.selectedMonth;
  const tasks = [
    dispatch(fetchDashboardData(dashboardMonth ? { month: dashboardMonth } : undefined)),
  ];
  if (state.transactions?.hasLoaded) {
    tasks.push(dispatch(fetchTransactions(state.transactions.filters)));
  }
  await Promise.all(tasks);
}

export const createTransaction = createAsyncThunk(
  'transactions/createTransaction',
  async (payload, { dispatch, getState, rejectWithValue }) => {
    try {
      const created = await createTransactionApi(payload);
      await syncAfterMutation(dispatch, getState);
      return created;
    } catch (err) {
      return rejectWithValue(extractErrorPayload(err, 'Failed to save transaction.'));
    }
  }
);

export const updateTransaction = createAsyncThunk(
  'transactions/updateTransaction',
  async ({ id, updates }, { dispatch, getState, rejectWithValue }) => {
    try {
      const updated = await updateTransactionApi(id, updates);
      await syncAfterMutation(dispatch, getState);
      return updated;
    } catch (err) {
      return rejectWithValue(extractErrorPayload(err, 'Failed to update transaction.'));
    }
  }
);

export const deleteTransaction = createAsyncThunk(
  'transactions/deleteTransaction',
  async (id, { dispatch, getState, rejectWithValue }) => {
    try {
      const target = typeof id === 'object' ? id : { id };
      const deleted = await deleteTransactionApi(target.id, target.revision);
      const { filters, items, pagination } = getState().transactions;
      // If deleting the last remaining row on a page > 1, step back one page
      if (items.length === 1 && pagination.page > 1 && filters.page > 1) {
        dispatch(setTransactionFilters({ page: filters.page - 1 }));
      }
      await syncAfterMutation(dispatch, getState);
      return deleted;
    } catch (err) {
      return rejectWithValue(extractErrorPayload(err, 'Failed to delete transaction.'));
    }
  }
);

export const restoreTransaction = createAsyncThunk(
  'transactions/restoreTransaction',
  async ({ id, revision }, { dispatch, getState, rejectWithValue }) => {
    try {
      const restored = await restoreTransactionApi(id, revision);
      await syncAfterMutation(dispatch, getState);
      return restored;
    } catch (err) {
      return rejectWithValue(extractErrorPayload(err, 'Failed to restore transaction.'));
    }
  }
);

export const clearAllTransactions = createAsyncThunk(
  'transactions/clearAllTransactions',
  async (_, { dispatch, getState, rejectWithValue }) => {
    try {
      const result = await clearAllTransactionsApi();
      dispatch(resetTransactionFilters());
      await syncAfterMutation(dispatch, getState);
      return result;
    } catch (err) {
      return rejectWithValue(extractErrorPayload(err, 'Failed to clear transactions.'));
    }
  }
);

const initialState = {
  items: [],
  pagination: {
    page: 1,
    limit: 10,
    totalItems: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  },
  summary: {
    filteredCount: 0,
    totalInflowPaise: 0,
    totalInflow: 0,
    totalOutflowPaise: 0,
    totalOutflow: 0,
    netPaise: 0,
    net: 0,
  },
  filters: { ...DEFAULT_TRANSACTION_FILTERS },
  selectedTransaction: null,
  detailLoading: false,
  loading: false,
  listRequestId: null,
  hasLoaded: false,
  mutating: false,
  deletingId: null,
  lastRestoredId: null,
  mutationRevision: 0,
  error: null,
  mutationError: null,
  mutationFieldErrors: [],
};

const transactionSlice = createSlice({
  name: 'transactions',
  initialState,
  reducers: {
    setTransactionFilters(state, action) {
      const next = { ...state.filters, ...action.payload };
      // Reset to page 1 whenever filter criteria (other than page) change
      if (!Object.prototype.hasOwnProperty.call(action.payload, 'page')) {
        next.page = 1;
      }
      state.filters = next;
    },
    resetTransactionFilters(state) {
      state.filters = { ...DEFAULT_TRANSACTION_FILTERS };
    },
    clearTransactionMutationError(state) {
      state.mutationError = null;
      state.mutationFieldErrors = [];
    },
    clearSelectedTransaction(state) {
      state.selectedTransaction = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTransactions.pending, (state, action) => {
        state.loading = true;
        state.listRequestId = action.meta.requestId;
        state.error = null;
      })
      .addCase(fetchTransactions.fulfilled, (state, action) => {
        if (state.listRequestId !== action.meta.requestId) return;
        state.loading = false;
        state.listRequestId = null;
        state.hasLoaded = true;
        state.items = action.payload.transactions || [];
        state.pagination = action.payload.pagination || initialState.pagination;
        state.summary = action.payload.summary || initialState.summary;
      })
      .addCase(fetchTransactions.rejected, (state, action) => {
        if (state.listRequestId !== action.meta.requestId) return;
        state.loading = false;
        state.listRequestId = null;
        if (action.meta.aborted) return;
        state.error = action.payload?.message || 'Failed to load transactions.';
      })
      .addCase(fetchTransactionById.pending, (state) => {
        state.detailLoading = true;
      })
      .addCase(fetchTransactionById.fulfilled, (state, action) => {
        state.detailLoading = false;
        state.selectedTransaction = action.payload;
      })
      .addCase(fetchTransactionById.rejected, (state) => {
        state.detailLoading = false;
      })
      .addCase(createTransaction.pending, (state) => {
        state.mutating = true;
        state.mutationError = null;
        state.mutationFieldErrors = [];
      })
      .addCase(createTransaction.fulfilled, (state) => {
        state.mutating = false;
        state.mutationRevision += 1;
      })
      .addCase(createTransaction.rejected, (state, action) => {
        state.mutating = false;
        state.mutationError = action.payload?.message || 'Failed to save transaction.';
        state.mutationFieldErrors = action.payload?.errors || [];
      })
      .addCase(updateTransaction.pending, (state) => {
        state.mutating = true;
        state.mutationError = null;
        state.mutationFieldErrors = [];
      })
      .addCase(updateTransaction.fulfilled, (state, action) => {
        state.mutating = false;
        state.mutationRevision += 1;
        if (state.selectedTransaction?.id === action.payload?.id) {
          state.selectedTransaction = action.payload;
        }
      })
      .addCase(updateTransaction.rejected, (state, action) => {
        state.mutating = false;
        state.mutationError = action.payload?.message || 'Failed to update transaction.';
        state.mutationFieldErrors = action.payload?.errors || [];
      })
      .addCase(deleteTransaction.pending, (state, action) => {
        state.mutating = true;
        state.deletingId = typeof action.meta.arg === 'object' ? action.meta.arg.id : action.meta.arg;
        state.mutationError = null;
      })
      .addCase(deleteTransaction.fulfilled, (state, action) => {
        state.mutating = false;
        state.mutationRevision += 1;
        state.deletingId = null;
        state.lastRestoredId = null;
        if (state.selectedTransaction?.id === action.payload?.deletedId) {
          state.selectedTransaction = null;
        }
      })
      .addCase(deleteTransaction.rejected, (state, action) => {
        state.mutating = false;
        state.deletingId = null;
        state.mutationError = action.payload?.message || 'Failed to delete transaction.';
      })
      .addCase(restoreTransaction.pending, (state) => {
        state.mutating = true;
        state.mutationError = null;
      })
      .addCase(restoreTransaction.fulfilled, (state, action) => {
        state.mutating = false;
        state.mutationRevision += 1;
        state.lastRestoredId = action.payload?.id || null;
      })
      .addCase(restoreTransaction.rejected, (state, action) => {
        state.mutating = false;
        state.mutationError = action.payload?.message || 'Failed to restore transaction.';
      })
      .addCase(clearAllTransactions.pending, (state) => {
        state.mutating = true;
        state.mutationError = null;
      })
      .addCase(clearAllTransactions.fulfilled, (state) => {
        state.mutating = false;
        state.mutationRevision += 1;
        state.items = [];
        state.selectedTransaction = null;
      })
      .addCase(clearAllTransactions.rejected, (state, action) => {
        state.mutating = false;
        state.mutationError = action.payload?.message || 'Failed to clear transactions.';
      })
      .addCase(logoutUser.fulfilled, () => initialState)
      .addCase(forceSessionExpired, () => initialState);
  },
});

export const {
  setTransactionFilters,
  resetTransactionFilters,
  clearTransactionMutationError,
  clearSelectedTransaction,
} = transactionSlice.actions;

export default transactionSlice.reducer;
