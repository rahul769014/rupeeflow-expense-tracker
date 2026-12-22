import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import {
  fetchCurrentUserApi,
  loginUserApi,
  logoutUserApi,
  registerUserApi,
} from '../../services/authService.js';
import { changePasswordApi, updateProfileApi } from '../../services/userService.js';

function extractRejectedPayload(err) {
  return {
    message: err?.message || 'Something went wrong. Please try again.',
    errors: Array.isArray(err?.errors) ? err.errors : [],
  };
}

export const fetchCurrentUser = createAsyncThunk(
  'auth/fetchCurrentUser',
  async (_, { rejectWithValue }) => {
    try {
      return await fetchCurrentUserApi();
    } catch (err) {
      return rejectWithValue(extractRejectedPayload(err));
    }
  },
  {
    condition: (_, { getState }) => getState().auth.authStatus !== 'checking',
  }
);

export const registerUser = createAsyncThunk(
  'auth/registerUser',
  async (payload, { rejectWithValue }) => {
    try {
      return await registerUserApi(payload);
    } catch (err) {
      return rejectWithValue(extractRejectedPayload(err));
    }
  }
);

export const loginUser = createAsyncThunk(
  'auth/loginUser',
  async (payload, { rejectWithValue }) => {
    try {
      return await loginUserApi(payload);
    } catch (err) {
      return rejectWithValue(extractRejectedPayload(err));
    }
  }
);

export const logoutUser = createAsyncThunk(
  'auth/logoutUser',
  async (_, { rejectWithValue }) => {
    try {
      await logoutUserApi();
      return null;
    } catch (err) {
      return rejectWithValue(extractRejectedPayload(err));
    }
  }
);

export const updateProfile = createAsyncThunk(
  'auth/updateProfile',
  async (payload, { rejectWithValue }) => {
    try {
      return await updateProfileApi(payload);
    } catch (err) {
      return rejectWithValue(extractRejectedPayload(err));
    }
  }
);

export const changePassword = createAsyncThunk(
  'auth/changePassword',
  async (payload, { rejectWithValue }) => {
    try {
      return await changePasswordApi(payload);
    } catch (err) {
      return rejectWithValue(extractRejectedPayload(err));
    }
  }
);

const initialState = {
  user: null,
  isAuthenticated: false,
  authStatus: 'idle', // 'idle' | 'checking' | 'authenticated' | 'unauthenticated'
  loading: false,
  profileLoading: false,
  passwordLoading: false,
  error: null,
  fieldErrors: [],
  sessionExpiredMessage: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearAuthError(state) {
      state.error = null;
      state.fieldErrors = [];
    },
    clearSessionExpiredMessage(state) {
      state.sessionExpiredMessage = null;
    },
    forceSessionExpired(state) {
      state.user = null;
      state.isAuthenticated = false;
      state.authStatus = 'unauthenticated';
      state.sessionExpiredMessage = 'Your session has expired. Please log in again.';
    },
    setAuthenticatedUser(state, action) {
      state.user = action.payload || state.user;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCurrentUser.pending, (state) => {
        state.authStatus = 'checking';
      })
      .addCase(fetchCurrentUser.fulfilled, (state, action) => {
        state.user = action.payload;
        state.isAuthenticated = true;
        state.authStatus = 'authenticated';
        state.sessionExpiredMessage = null;
      })
      .addCase(fetchCurrentUser.rejected, (state) => {
        state.user = null;
        state.isAuthenticated = false;
        state.authStatus = 'unauthenticated';
      })
      .addCase(registerUser.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.fieldErrors = [];
        state.sessionExpiredMessage = null;
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
        state.isAuthenticated = true;
        state.authStatus = 'authenticated';
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Registration failed';
        state.fieldErrors = action.payload?.errors || [];
      })
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.fieldErrors = [];
        state.sessionExpiredMessage = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
        state.isAuthenticated = true;
        state.authStatus = 'authenticated';
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Login failed';
        state.fieldErrors = action.payload?.errors || [];
      })
      .addCase(logoutUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.loading = false;
        state.user = null;
        state.isAuthenticated = false;
        state.authStatus = 'unauthenticated';
        state.sessionExpiredMessage = null;
      })
      .addCase(logoutUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Logout failed. Please try again.';
      })
      .addCase(updateProfile.pending, (state) => {
        state.profileLoading = true;
        state.error = null;
        state.fieldErrors = [];
      })
      .addCase(updateProfile.fulfilled, (state, action) => {
        state.profileLoading = false;
        state.user = action.payload;
      })
      .addCase(updateProfile.rejected, (state, action) => {
        state.profileLoading = false;
        state.error = action.payload?.message || 'Failed to update profile';
        state.fieldErrors = action.payload?.errors || [];
      })
      .addCase(changePassword.pending, (state) => {
        state.passwordLoading = true;
        state.error = null;
        state.fieldErrors = [];
      })
      .addCase(changePassword.fulfilled, (state) => {
        state.passwordLoading = false;
      })
      .addCase(changePassword.rejected, (state, action) => {
        state.passwordLoading = false;
        state.error = action.payload?.message || 'Failed to change password';
        state.fieldErrors = action.payload?.errors || [];
      });
  },
});

export const {
  clearAuthError,
  clearSessionExpiredMessage,
  forceSessionExpired,
  setAuthenticatedUser,
} = authSlice.actions;

export default authSlice.reducer;
