import { ShieldCheck } from "lucide-react";

import ChangePasswordCard from "@/components/account/ChangePasswordCard";
import RecoveryCodesCard from "@/components/account/RecoveryCodesCard";
import SignedInDevicesCard from "@/components/account/SignedInDevicesCard";
import PageHeader from "@/components/ui/PageHeader";

/** /dashboard?view=security — every signed-in person manages their own account here. */
export default function AccountSecurityView() {
  return (
    <div className="w-full">
      <PageHeader
        title="Account security"
        description="Change your password, check where you are signed in, and get new recovery codes."
        eyebrow="My account"
        icon={ShieldCheck}
      />

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <ChangePasswordCard />
        <RecoveryCodesCard />
        <div className="xl:col-span-2">
          <SignedInDevicesCard />
        </div>
      </div>
    </div>
  );
}