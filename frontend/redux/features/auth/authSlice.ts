import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { AuthSession, AuthStatus } from "@/data/auth/auth";

type AuthState = {
  session: AuthSession | null;
  accessToken: string | null;
  accessTokenExpiresAt: string | null;
  status: AuthStatus;
  /** Short-lived token between "password correct" and "MFA code correct". */
  mfaToken: string | null;
};

const initialState: AuthState = {
  session: null,
  accessToken: null,
  accessTokenExpiresAt: null,
  status: "loading",
  mfaToken: null,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setCredentials: (
      state,
      action: PayloadAction<{
        session: AuthSession;
        accessToken: string;
        accessTokenExpiresAt: string;
      }>
    ) => {
      state.session = action.payload.session;
      state.accessToken = action.payload.accessToken;
      state.accessTokenExpiresAt = action.payload.accessTokenExpiresAt;
      state.status = "signed-in";
      state.mfaToken = null;
    },

    clearCredentials: (state) => {
      state.session = null;
      state.accessToken = null;
      state.accessTokenExpiresAt = null;
      state.status = "signed-out";
      state.mfaToken = null;
    },

    setAuthLoading: (state) => {
      state.status = "loading";
    },

    setMfaToken: (state, action: PayloadAction<string | null>) => {
      state.mfaToken = action.payload;
    },

    /** Called after POST /auth/mfa/enable (true) or /auth/mfa/disable (false). */
    setMfaEnabled: (state, action: PayloadAction<boolean>) => {
      if (state.session) state.session.mfaEnabled = action.payload;
    },
  },
});

export const {
  setCredentials,
  clearCredentials,
  setAuthLoading,
  setMfaToken,
  setMfaEnabled,
} = authSlice.actions;

export default authSlice.reducer;