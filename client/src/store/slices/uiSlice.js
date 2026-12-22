import { createSlice } from '@reduxjs/toolkit';
import { forceSessionExpired, logoutUser } from './authSlice.js';

const initialState = {
  isMobileDrawerOpen: false,
  amountsVisible: true,
  isServerWaking: false,
  toast: null, // { id, type: 'success' | 'error' | 'info', message }
  transactionModal: {
    isOpen: false,
    mode: 'create', // 'create' | 'edit'
    initialType: 'expense', // 'expense' | 'income'
    transaction: null,
  },
  detailTransaction: null,
  deleteConfirmTransaction: null,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setAmountsVisible(state, action) {
      state.amountsVisible = Boolean(action.payload);
    },
    setMobileDrawerOpen(state, action) {
      state.isMobileDrawerOpen = Boolean(action.payload);
    },
    toggleMobileDrawer(state) {
      state.isMobileDrawerOpen = !state.isMobileDrawerOpen;
    },
    setServerWaking(state, action) {
      state.isServerWaking = Boolean(action.payload);
    },
    showToast(state, action) {
      state.toast = {
        id: Date.now(),
        type: action.payload?.type || 'info',
        message: action.payload?.message || '',
      };
    },
    clearToast(state) {
      state.toast = null;
    },
    openCreateTransactionModal(state, action) {
      state.transactionModal = {
        isOpen: true,
        mode: 'create',
        initialType: action.payload === 'income' ? 'income' : 'expense',
        transaction: null,
      };
    },
    openEditTransactionModal(state, action) {
      const tx = action.payload || null;
      state.transactionModal = {
        isOpen: true,
        mode: 'edit',
        initialType: tx?.type === 'income' ? 'income' : 'expense',
        transaction: tx,
      };
    },
    closeTransactionModal(state) {
      state.transactionModal = {
        isOpen: false,
        mode: 'create',
        initialType: 'expense',
        transaction: null,
      };
    },
    openDetailModal(state, action) {
      state.detailTransaction = action.payload || null;
    },
    closeDetailModal(state) {
      state.detailTransaction = null;
    },
    openDeleteConfirm(state, action) {
      state.deleteConfirmTransaction = action.payload || null;
    },
    closeDeleteConfirm(state) {
      state.deleteConfirmTransaction = null;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(logoutUser.fulfilled, (state) => { state.amountsVisible = true; });
    builder.addCase(forceSessionExpired, (state) => { state.amountsVisible = true; });
  },
});

export const {
  setAmountsVisible,
  setMobileDrawerOpen,
  toggleMobileDrawer,
  setServerWaking,
  showToast,
  clearToast,
  openCreateTransactionModal,
  openEditTransactionModal,
  closeTransactionModal,
  openDetailModal,
  closeDetailModal,
  openDeleteConfirm,
  closeDeleteConfirm,
} = uiSlice.actions;

export default uiSlice.reducer;
