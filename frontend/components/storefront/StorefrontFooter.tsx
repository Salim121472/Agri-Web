"use client";

import Link from "next/link";
import { MapPin, Phone, Clock, Mail, MessageCircle } from "lucide-react";

import { getWhatsAppLink } from "@/data/settings/businessSettings";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";

const footerLinks = [
  { label: "Home", href: "/" },
  { label: "Shop", href: "/shop" },
  { label: "Your cart", href: "/cart" },
  { label: "Track your order", href: "/track" },
  { label: "Contact us", href: "/contact" },
  { label: "Staff sign in", href: "/signin" },
];

export default function StorefrontFooter() {
  // Contact details come from Business Settings.
  const settings = useBusinessSettings();
  const contactItems = [
    { icon: MapPin, value: settings.address },
    { icon: Phone, value: settings.phone },
    { icon: Mail, value: settings.email },
    { icon: Clock, value: settings.businessHours },
  ].filter((item) => item.value);

  return (
    <footer id="contact" className="scroll-mt-20 border-t border-[#EDF0EA] bg-[#F7F9F7]">
      <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-8 px-4 py-10 sm:px-7 md:grid-cols-3">
        <div>
          <p className="flex items-center gap-2 text-lg font-bold uppercase text-[#1E5A3B]">
            {settings.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- the logo path or URL comes from Business Settings
              <img src={settings.logoUrl} alt="" className="h-9 w-auto max-w-[120px] object-contain" />
            )}
            {settings.shopName}
          </p>
          <p className="mt-2 max-w-xs text-sm leading-6 text-[#5F7063]">{settings.tagline}</p>
          <a
            href={getWhatsAppLink(settings, "Assalam o Alaikum, I have a question about a product.")}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E5A3B] px-4 text-xs font-semibold text-white hover:bg-[#174A31]"
          >
            <MessageCircle size={16} />
            WhatsApp us
          </a>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-[#192B20]">Contact & store information</h2>
          <ul className="mt-4 space-y-3">
            {contactItems.map((item) => (
              <li key={item.value} className="flex items-start gap-2 text-sm text-[#5F7063]">
                <item.icon size={16} className="mt-0.5 shrink-0 text-[#1E5A3B]" />
                {item.value}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-[#192B20]">Quick links</h2>
          <ul className="mt-4 space-y-3">
            {footerLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-sm text-[#5F7063] hover:text-[#1E5A3B]">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="border-t border-[#E3E8E1] px-4 py-4 text-center text-xs text-[#87948A]">
        © {new Date().getFullYear()} {settings.shopName}. Product information follows manufacturer-approved labels.
      </p>
    </footer>
  );
}