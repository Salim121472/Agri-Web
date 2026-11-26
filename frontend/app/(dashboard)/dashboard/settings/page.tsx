import type { Metadata } from "next";

import ClientOnly from "@/components/ui/ClientOnly";
import SettingsView from "@/components/settings/SettingsView";
import BusinessSettingsView from "@/components/settings/BusinessSettingsView";

export const metadata: Metadata = {
  title: "Business Settings | Agribusiness",
  description:
    "Manage business profile, contact details, invoice settings, inventory defaults and tax configuration.",
};

type SettingsPageProps = {
  searchParams: Promise<{
    view?: string;
  }>;
};

export default async function SettingsPage({
  searchParams,
}: SettingsPageProps) {
  const { view } = await searchParams;

  // The form reads the saved settings when it opens, so it renders in the browser only.
  if (view === "business") {
    return (
      <ClientOnly>
        <BusinessSettingsView />
      </ClientOnly>
    );
  }

  return <SettingsView />;
}