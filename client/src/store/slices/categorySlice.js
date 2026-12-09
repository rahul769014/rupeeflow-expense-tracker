import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { fetchCategoriesApi } from '../../services/categoryService.js';
import { forceSessionExpired, logoutUser } from './authSlice.js';

export const fetchCategories = createAsyncThunk(
  'categories/fetchCategories',
  async (type, { rejectWithValue }) => {
    try {
      return await fetchCategoriesApi(type);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to load categories.');
    }
  }
);

const initialState = {
  items: [],
  loading: false,
  loaded: false,
  error: null,
};

const categorySlice = createSlice({
  name: 'categories',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchCategories.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.loading = false;
        state.loaded = true;
        state.items = action.payload;
      })
      .addCase(fetchCategories.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to load categories.';
      })
      .addCase(logoutUser.fulfilled, () => initialState)
      .addCase(logoutUser.rejected, () => initialState)
      .addCase(forceSessionExpired, () => initialState);
  },
});

export default categorySlice.reducer;
