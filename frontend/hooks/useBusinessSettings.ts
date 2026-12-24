import { useMemo } from "react";

import { defaultBusinessSettings, type BusinessSettings } from "@/data/settings/businessSettings";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetPublicSettingsQuery, useGetSettingsQuery } from "@/redux/services/settingsApi";

/** Shown until the saved settings arrive. No contact details, so nobody sees a wrong phone number or address. */
const LOADING_SETTINGS: BusinessSettings = {
  ...defaultBusinessSettings,
  nextInvoiceNumber: 1,
  address: "",
  phone: "",
  whatsapp: "",
  email: "",
  businessHours: "",
};

/**
 * Current business settings (Module 24). Every screen that uses them re-renders when the Owner saves.
 * - Signed-in staff: all settings, from GET /api/settings.
 * - Website visitors: only the public shop details, from GET /api/public/settings.
 */
export function useBusinessSettings(): BusinessSettings {
  const { status, session } = useAuthSession();
  const isStaff = status === "signed-in" && session?.mfaEnabled === true;

  const staff = useGetSettingsQuery(undefined, { skip: !isStaff });
  const visitor = useGetPublicSettingsQuery(undefined, { skip: isStaff });
  const saved = (isStaff ? staff.data : undefined) ?? visitor.data;

  return useMemo(
    () => ({
      ...LOADING_SETTINGS,
      ...saved,
      // The homepage always has a text under its title.
      tagline: saved?.tagline || defaultBusinessSettings.tagline,
    }),
    [saved]
  );
}