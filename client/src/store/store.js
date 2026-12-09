import { configureStore } from '@reduxjs/toolkit';
import { setUnauthorizedHandler } from '../services/apiClient.js';
import authReducer, { forceSessionExpired } from './slices/authSlice.js';
import categoryReducer from './slices/categorySlice.js';
import dashboardReducer from './slices/dashboardSlice.js';
import transactionReducer from './slices/transactionSlice.js';
import uiReducer, { showToast } from './slices/uiSlice.js';

export function createAppStore(preloadedState) {
  const appStore = configureStore({
    reducer: {
      auth: authReducer,
      transactions: transactionReducer,
      dashboard: dashboardReducer,
      categories: categoryReducer,
      ui: uiReducer,
    },
    preloadedState,
  });

  setUnauthorizedHandler(() => {
    appStore.dispatch(forceSessionExpired());
    appStore.dispatch(
      showToast({
        type: 'error',
        message: 'Your session has expired. Please log in again.',
      })
    );
  });

  return appStore;
}

export const store = createAppStore();
