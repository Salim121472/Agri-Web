"use client";

import { useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { authApi } from "@/redux/services/authApi";

/** Renew the access token this long before it expires (it lasts 15 minutes). */
const RENEW_BEFORE_MS = 60_000;

/**
 * Keeps the sign-in alive. Renders nothing.
 * 1. When the app opens (or the page is reloaded) it asks the API for a new
 *    access token with the refresh cookie, so the user stays signed in.
 * 2. While signed in, it renews the access token one minute before it expires.
 * If the API says no (signed out, forced logout, session expired), the status
 * becomes "signed-out" and AuthGuard sends the user to /signin.
 */
export default function AuthSessionSync() {
  const dispatch = useAppDispatch();
  const status = useAppSelector((state) => state.auth.status);
  const expiresAt = useAppSelector((state) => state.auth.accessTokenExpiresAt);

  useEffect(() => {
    dispatch(authApi.endpoints.refresh.initiate(undefined, { fixedCacheKey: "auth-refresh" }));
  }, [dispatch]);

  useEffect(() => {
    if (status !== "signed-in" || !expiresAt) return;

    const delay = Math.max(new Date(expiresAt).getTime() - Date.now() - RENEW_BEFORE_MS, 0);
    const timer = window.setTimeout(() => {
      dispatch(authApi.endpoints.refresh.initiate(undefined, { fixedCacheKey: "auth-refresh" }));
    }, delay);

    return () => window.clearTimeout(timer);
  }, [status, expiresAt, dispatch]);

  return null;
}