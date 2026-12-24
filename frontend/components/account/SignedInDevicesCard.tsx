"use client";

import { useState } from "react";
import { MonitorSmartphone } from "lucide-react";

import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { getDeviceName } from "@/lib/deviceName";
import {
  useGetDeviceSessionsQuery,
  useSignOutDeviceMutation,
  useSignOutOtherDevicesMutation,
} from "@/redux/services/accountApi";

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export default function SignedInDevicesCard() {
  // GET /api/auth/sessions, DELETE /api/auth/sessions/:id and POST /api/auth/sessions/revoke-others
  const { data: devices = [], isLoading, error: loadError } = useGetDeviceSessionsQuery();
  const [signOutDevice, one] = useSignOutDeviceMutation();
  const [signOutOtherDevices, others] = useSignOutOtherDevicesMutation();

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const pending = one.isLoading || others.isLoading;

  /** With an id: that device. Without: every device except this one. */
  async function handleSignOut(id?: string) {
    if (pending) return;
    setError("");
    setMessage("");

    try {
      const result = id
        ? await signOutDevice(id).unwrap()
        : await signOutOtherDevices().unwrap();
      setMessage(result.message);
    } catch (apiError) {
      setError(getApiErrorMessage(apiError));
    }
  }

  return (
    <section className="rounded-xl border border-[#DCE4DC] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#192B20]">Signed-in devices</h2>
          <p className="mt-1 text-xs leading-5 text-[#718075]">
            If you don&apos;t recognise a device, sign it out and change your password.
          </p>
        </div>

        {devices.length > 1 && (
          <button
            type="button"
            onClick={() => handleSignOut()}
            disabled={pending}
            className="h-10 shrink-0 rounded-lg bg-[#A34E45] px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Sign out all other devices
          </button>
        )}
      </div>

      {(error || loadError) && (
        <p role="alert" className="mt-4 text-sm text-red-600">{error || getApiErrorMessage(loadError)}</p>
      )}
      {message && (
        <p role="status" className="mt-4 rounded-lg border border-[#C9DFCE] bg-[#EFF7F0] px-3 py-2 text-sm text-[#1E5A3B]">
          {message}
        </p>
      )}
      {isLoading && <p className="mt-4 text-sm text-[#718075]">Loading...</p>}

      <ul className="mt-4 divide-y divide-[#E8EDE8]">
        {devices.map((device) => (
          <li key={device.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E8F3EA] text-[#1E5A3B]">
                <MonitorSmartphone size={19} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#192B20]">{getDeviceName(device.userAgent)}</p>
                <p className="mt-1 text-xs leading-5 text-[#718075]">
                  Last used {dateTime.format(new Date(device.lastUsedAt))} · Signed in{" "}
                  {dateTime.format(new Date(device.createdAt))}
                  {device.ipAddress && ` · IP ${device.ipAddress}`}
                </p>
              </div>
            </div>

            {device.current ? (
              <span className="w-fit shrink-0 rounded-full bg-[#E8F3EA] px-3 py-1 text-xs font-semibold text-[#1E5A3B]">
                This device
              </span>
            ) : (
              <button
                type="button"
                onClick={() => handleSignOut(device.id)}
                disabled={pending}
                className="h-9 w-fit shrink-0 rounded-lg border border-[#DCE4DC] bg-white px-4 text-xs font-semibold text-[#A34E45] hover:bg-[#FBF3F2] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Sign out
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}