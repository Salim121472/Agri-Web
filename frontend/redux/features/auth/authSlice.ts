
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { AuthSession, AuthStatus } from "@/data/auth/auth";

type AuthState = {
  session: AuthSession | null;
  accessToken: string | null;
  accessTokenExpiresAt: string | null;
  status: AuthStatus;
};

const initialState: AuthState = {
  session: null,
  accessToken: null,
  accessTokenExpiresAt: null,
  status: "loading",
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
    },

    clearCredentials: (state) => {
      state.session = null;
      state.accessToken = null;
      state.accessTokenExpiresAt = null;
      state.status = "signed-out";
    },

    setAuthLoading: (state) => {
      state.status = "loading";
    },
  },
});

export const {
  setCredentials,
  clearCredentials,
  setAuthLoading,
} = authSlice.actions;

export default authSlice.reducer;
