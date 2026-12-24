import type { BusinessSettings } from "@/data/settings/businessSettings";
import { authApi } from "@/redux/services/authApi";
import type { PublicSettings, UpdateSettingsRequest } from "@/types/settings";

/*
 * Module 24 — Settings API.
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: saving settings reloads them on every screen. A new sale uses the next invoice
 * number, so the staff settings also carry the "Sale" tag.
 */
export const settingsApi = authApi
  .enhanceEndpoints({ addTagTypes: ["BusinessSetting", "Sale"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      /** All settings (every signed-in role). */
      getSettings: builder.query<BusinessSettings, void>({
        query: () => "/settings",
        providesTags: ["BusinessSetting", "Sale"],
      }),

      /** Shop details for the public website (no sign-in needed). */
      getPublicSettings: builder.query<PublicSettings, void>({
        query: () => "/public/settings",
        providesTags: ["BusinessSetting"],
      }),

      /** Needs "settings.manage" (Owner). Answers with all settings. */
      updateSettings: builder.mutation<BusinessSettings, UpdateSettingsRequest>({
        query: (body) => ({ url: "/settings", method: "PATCH", body }),
        invalidatesTags: ["BusinessSetting"],
      }),
    }),
  });

export const { useGetSettingsQuery, useGetPublicSettingsQuery, useUpdateSettingsMutation } = settingsApi;