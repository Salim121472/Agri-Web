import type { Metadata } from "next";

import ContactView from "@/components/storefront/ContactView";

export const metadata: Metadata = {
  title: "Contact Us | Agribusiness",
  description: "Shop address, phone, WhatsApp and business hours.",
};

export default function ContactPage() {
  return <ContactView />;
}