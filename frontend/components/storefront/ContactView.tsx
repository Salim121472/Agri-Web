"use client";

import { MapPin, Phone, Mail, Clock, MessageCircle, Globe } from "lucide-react";

import { getWhatsAppLink } from "@/data/settings/businessSettings";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";

/** Public contact page (Module 20). All details come from Business Settings. */
export default function ContactView() {
  const settings = useBusinessSettings();

  const details = [
    { icon: MapPin, label: "Address", value: settings.address },
    { icon: Phone, label: "Phone", value: settings.phone, href: `tel:${settings.phone.replace(/\s/g, "")}` },
    { icon: MessageCircle, label: "WhatsApp", value: settings.whatsapp, href: getWhatsAppLink(settings, "Assalam o Alaikum") },
    { icon: Mail, label: "Email", value: settings.email, href: `mailto:${settings.email}` },
    { icon: Clock, label: "Business hours", value: settings.businessHours },
    { icon: Globe, label: "Facebook", value: settings.facebookUrl, href: settings.facebookUrl },
  ].filter((item) => item.value);

  return (
    <main className="mx-auto w-full max-w-[1000px] px-4 pb-20 pt-9 sm:px-7">
      <h1 className="text-[28px] font-bold tracking-tight text-[#192B20]">Contact {settings.shopName}</h1>
      <p className="mt-2 text-sm text-[#718075]">
        Visit the shop, call us or send a WhatsApp message for product questions and orders.
      </p>

      <div className="mt-7 grid gap-4 sm:grid-cols-2">
        {details.map((item) => (
          <section key={item.label} className="flex items-start gap-3 rounded-xl border border-[#DCE4DC] bg-white p-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E8F3EA]">
              <item.icon size={19} className="text-[#1E5A3B]" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#718075]">{item.label}</p>
              {item.href ? (
                <a
                  href={item.href}
                  target={item.href.startsWith("http") ? "_blank" : undefined}
                  rel="noopener noreferrer"
                  className="mt-1 block break-words text-sm font-semibold text-[#1E5A3B] hover:underline"
                >
                  {item.value}
                </a>
              ) : (
                <p className="mt-1 text-sm font-semibold text-[#192B20]">{item.value}</p>
              )}
            </div>
          </section>
        ))}
      </div>

      <a
        href={getWhatsAppLink(settings, "Assalam o Alaikum, I have a question.")}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white hover:bg-[#174A31]"
      >
        <MessageCircle size={17} />
        Chat on WhatsApp
      </a>
    </main>
  );
}