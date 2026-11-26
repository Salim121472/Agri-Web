"use client";

import { Provider } from "react-redux";
import { store } from "./store";
import AuthSessionSync from "@/components/auth/AuthSessionSync";

export default function ReduxProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Provider store={store}>
      {/* Restores the sign-in on page load and renews the access token before it expires. */}
      <AuthSessionSync />
      {children}
    </Provider>
  );
}