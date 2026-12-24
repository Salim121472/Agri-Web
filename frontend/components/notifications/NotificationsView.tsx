"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Settings2, CheckCheck, ArrowLeft } from "lucide-react";

import {
  defaultNotificationPreferences,
  type NotificationPreferences,
} from "@/data/notifications/notifications";
import { useNotifications } from "@/hooks/useNotifications";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useUpdateNotificationPreferencesMutation,
} from "@/redux/services/notificationsApi";

type StatusFilter = "All" | "Unread" | "Read";

export default function NotificationsView() {
  const searchParams = useSearchParams();
  const isPreferences =
    searchParams.get("view") === "preferences";

  // Alerts, read marks and settings come from the API (Module 18).
  const {
    notifications,
    unreadCount,
    inAppEnabled,
    preferences: savedPreferences,
    isLoading,
    error,
  } = useNotifications();
  const [markOne, { isLoading: isMarking }] = useMarkNotificationReadMutation();
  const [markAll, { isLoading: isMarkingAll }] = useMarkAllNotificationsReadMutation();
  const [updatePreferences, { isLoading: isSaving }] = useUpdateNotificationPreferencesMutation();

  const [draft, setDraft] =
    useState<NotificationPreferences | null>(null);
  const preferences = draft ?? savedPreferences ?? defaultNotificationPreferences;

  const [filter, setFilter] =
    useState<StatusFilter>("All");

  const [message, setMessage] = useState("");

  /** POST /api/notifications/:id/read */
  async function markAsRead(id: string) {
    setMessage("");
    try {
      await markOne(id).unwrap();
    } catch (markError) {
      setMessage(getApiErrorMessage(markError));
    }
  }

  /** POST /api/notifications/read-all */
  async function markAllAsRead() {
    setMessage("");
    try {
      await markAll().unwrap();
    } catch (markError) {
      setMessage(getApiErrorMessage(markError));
    }
  }

  function updatePreference(
    key: keyof NotificationPreferences,
    value: boolean | number
  ) {
    setDraft({
      ...preferences,
      [key]: value,
    });
    setMessage("");
  }

  /** PATCH /api/notifications/preferences */
  async function savePreferences() {
    if (
      !Number.isInteger(preferences.expiryDays) ||
      preferences.expiryDays < 1 ||
      preferences.expiryDays > 365
    ) {
      setMessage(
        "Expiry alert window must be between 1 and 365 days."
      );
      return;
    }

    try {
      await updatePreferences(preferences).unwrap();
      setDraft(null);
      setMessage("Preferences saved. The inbox now follows these settings.");
    } catch (saveError) {
      setMessage(getApiErrorMessage(saveError));
    }
  }

  const filteredNotifications = useMemo(() => {
    return notifications
      .filter((notification) => {
        if (filter === "Unread") {
          return !notification.readAt;
        }

        if (filter === "Read") {
          return !!notification.readAt;
        }

        return true;
      })
      .sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
  }, [notifications, filter]);

  const preferenceFields: {
    key: keyof Omit<
      NotificationPreferences,
      "expiryDays"
    >;
    label: string;
    description: string;
  }[] = [
    {
      key: "emailEnabled",
      label: "Email notifications",
      description: "Receive supported alerts by email",
    },
    {
      key: "inAppEnabled",
      label: "In-app notifications",
      description: "Show supported alerts inside the dashboard",
    },
    {
      key: "dailySummary",
      label: "Daily summary",
      description: "Daily activity and important alerts",
    },
    {
      key: "lowStockAlerts",
      label: "Low-stock alerts",
      description: "Notify when available stock reaches its threshold",
    },
    {
      key: "expiryAlerts",
      label: "Expiry alerts",
      description: "Notify when batches approach their expiry date",
    },
    {
      key: "creditReminders",
      label: "Customer credit reminders",
      description: "Notify about overdue customer balances",
    },
    {
      key: "supplierReminders",
      label: "Supplier payment reminders",
      description: "Notify about outstanding supplier payments",
    },
    {
      key: "orderAlerts",
      label: "Online order notifications",
      description: "Notify about new customer orders",
    },
  ];

  if (isPreferences) {
    return (
      <main className="w-full space-y-6">
        <div>
          <Link
            href="/dashboard/notifications"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E5A3B]"
          >
            <ArrowLeft size={15} />
            Back to notifications
          </Link>

          <h1 className="mt-4 text-[26px] font-semibold text-[#192B20]">
            Notification preferences
          </h1>

          <p className="mt-1 text-xs text-[#718075]">
            Configure which business events generate alerts
            and how notifications are delivered.
          </p>
        </div>

        <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
          <div className="space-y-1">
            {preferenceFields.map((field) => (
              <label
                key={field.key}
                className="flex items-center justify-between gap-5 border-b border-[#EDF0EC] py-4 last:border-0"
              >
                <div>
                  <p className="text-sm font-semibold text-[#192B20]">
                    {field.label}
                  </p>
                  <p className="mt-1 text-xs text-[#718075]">
                    {field.description}
                  </p>
                </div>

                <input
                  type="checkbox"
                  checked={preferences[field.key]}
                  onChange={(event) =>
                    updatePreference(
                      field.key,
                      event.target.checked
                    )
                  }
                  className="h-5 w-5 shrink-0 accent-[#1E5A3B]"
                />
              </label>
            ))}
          </div>

          <div className="mt-5 border-t border-[#EDF0EC] pt-5">
            <label className="block max-w-[280px] space-y-2">
              <span className="text-sm font-semibold">
                Expiry alert window (days)
              </span>
              <input
                type="number"
                min={1}
                max={365}
                value={preferences.expiryDays}
                onChange={(event) =>
                  updatePreference(
                    "expiryDays",
                    Number(event.target.value)
                  )
                }
                className="h-10 w-full rounded-lg border border-[#DCE4DC] px-3 text-sm outline-none focus:border-[#1E5A3B]"
              />
              <span className="block text-xs text-[#718075]">
                Generate expiry warnings before the selected
                number of days.
              </span>
            </label>
          </div>

          {message && (
            <p role="status" className="mt-4 text-sm text-[#1E5A3B]">
              {message}
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!savedPreferences || isSaving}
              onClick={savePreferences}
              className="rounded-lg bg-[#1E5A3B] px-6 py-3 text-xs font-semibold text-white disabled:opacity-50"
            >
              Save preferences
            </button>

            <Link
              href="/dashboard/notifications"
              className="rounded-lg border border-[#DCE4DC] px-6 py-3 text-xs font-semibold"
            >
              Cancel
            </Link>
          </div>
        </section>

        <p className="text-xs text-[#718075]">
          Alert types switched off here are hidden from the inbox.
          Security alerts are always shown. No emails are sent yet.
        </p>
      </main>
    );
  }

  return (
    <main className="w-full space-y-6">
      {/* Heading */}
      <div>
        <h1 className="text-[26px] font-semibold text-[#192B20]">
          Notifications
        </h1>
        <p className="mt-1 text-xs text-[#718075]">
          Central inbox for inventory, financial,
          security and order alerts.
        </p>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-[#E8F3EA] px-3 py-2 text-xs font-semibold text-[#1E5A3B]">
            {unreadCount} unread
          </span>

          <select
            value={filter}
            onChange={(event) =>
              setFilter(
                event.target.value as StatusFilter
              )
            }
            aria-label="Filter notifications"
            className="h-10 rounded-lg border border-[#DCE4DC] bg-white px-3 text-xs"
          >
            <option value="All">All notifications</option>
            <option value="Unread">Unread</option>
            <option value="Read">Read</option>
          </select>
        </div>

        <button
          type="button"
          disabled={unreadCount === 0 || isMarkingAll}
          onClick={markAllAsRead}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#DCE4DC] px-4 text-xs font-semibold text-[#1E5A3B] disabled:opacity-50"
        >
          <CheckCheck size={16} />
          Mark all as read
        </button>
      </div>

      {/* Notification inbox */}
      <section className="overflow-hidden rounded-xl border border-[#DCE4DC] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="bg-[#F5F7F5]">
              <tr>
                {[
                  "Type",
                  "Message",
                  "Area",
                  "Status",
                  "Action",
                ].map((heading) => (
                  <th
                    key={heading}
                    scope="col"
                    className="px-4 py-4 text-xs font-semibold text-[#68776C]"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {filteredNotifications.map((notification) => {
                const unread = !notification.readAt;

                return (
                  <tr
                    key={notification.id}
                    className="border-t border-[#EEF1ED]"
                  >
                    <td className="px-4 py-6 text-xs">
                      {notification.type}
                    </td>

                    <td className="px-4 py-6">
                      <p className={`text-xs ${
                        unread
                          ? "font-semibold text-[#192B20]"
                          : "text-[#526255]"
                      }`}>
                        {notification.message}
                      </p>

                      <p className="mt-1 text-[11px] text-[#87948A]">
                        {notification.createdAt
                          .replace("T", " ")
                          .slice(0, 16)}
                      </p>
                    </td>

                    <td className="px-4 py-6 text-xs">
                      {notification.area}
                    </td>

                    <td className="px-4 py-6">
                      <span className={`inline-flex min-w-[85px] justify-center rounded-full px-3 py-1.5 text-[11px] font-semibold ${
                        unread
                          ? "bg-[#E7F3EA] text-[#1E5A3B]"
                          : "bg-[#F0F1EF] text-[#667368]"
                      }`}>
                        {unread ? "Unread" : "Read"}
                      </span>
                    </td>

                    <td className="px-4 py-6">
                      <div className="flex items-center gap-3">
                        {unread && (
                          <button
                            type="button"
                            disabled={isMarking}
                            onClick={() =>
                              markAsRead(notification.id)
                            }
                            className="text-xs font-semibold text-[#1E5A3B] hover:underline disabled:opacity-50"
                          >
                            Mark read
                          </button>
                        )}

                        {notification.targetUrl && (
                          <Link
                            href={notification.targetUrl}
                            className="text-xs text-[#526255] hover:underline"
                          >
                            View
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredNotifications.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-12 text-center text-sm text-[#718075]"
                  >
                    {error
                      ? getApiErrorMessage(error)
                      : isLoading
                        ? "Loading notifications..."
                        : filter !== "All" && notifications.length > 0
                          ? `No ${filter.toLowerCase()} notifications.`
                          : inAppEnabled
                            ? "No alerts. Everything looks fine."
                            : "In-app notifications are switched off in your preferences."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Preferences summary */}
      <section className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] p-5">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <strong className="text-sm">Preferences</strong>

          <span className="text-xs font-semibold text-[#1E5A3B]">
            Email: {preferences.emailEnabled ? "ON" : "OFF"}
          </span>

          <span className="text-xs font-semibold text-[#1E5A3B]">
            In-app: {preferences.inAppEnabled ? "ON" : "OFF"}
          </span>

          <span className="text-xs font-semibold text-[#1E5A3B]">
            Daily summary: {preferences.dailySummary ? "ON" : "OFF"}
          </span>
        </div>

        <Link
          href="/dashboard/notifications?view=preferences"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#DCE4DC] bg-white px-5 text-xs font-semibold hover:bg-[#F0F5F0]"
        >
          <Settings2 size={16} />
          Configure
        </Link>
      </section>

      {message && (
        <p role="status" className="text-xs text-[#B42318]">
          {message}
        </p>
      )}

      <p className="text-xs text-[#87948A]">
        Alerts are generated from current stock, batches, credit,
        supplier balances and security events. An alert disappears
        once the problem is fixed. No emails are sent yet.
      </p>
    </main>
  );
}