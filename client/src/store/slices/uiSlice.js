import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  isMobileDrawerOpen: false,
  isServerWaking: false,
  isUpgradeModalOpen: false,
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
    openUpgradeModal(state) {
      state.isUpgradeModalOpen = true;
    },
    closeUpgradeModal(state) {
      state.isUpgradeModalOpen = false;
    },
  },
});

export const {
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
  openUpgradeModal,
  closeUpgradeModal,
} = uiSlice.actions;

export default uiSlice.reducer;
