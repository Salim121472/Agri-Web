import type { ReactNode } from "react";

import StorefrontHeader from "@/components/storefront/StorefrontHeader";
import StorefrontFooter from "@/components/storefront/StorefrontFooter";

export default function StorefrontLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#192820]">
      <StorefrontHeader />
      <div className="flex-1">{children}</div>
      <StorefrontFooter />
    </div>
  );
}
