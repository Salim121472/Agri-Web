import type { Metadata } from "next";
import ClientOnly from "@/components/ui/ClientOnly";
import UsersView from "@/components/users/UsersView";

export const metadata: Metadata = {
  title: "Users & Roles | Agribusiness",
  description:
    "Manage staff accounts, roles, permissions and activity.",
};

type UsersPageProps = {
  searchParams: Promise<{
    view?: string;
    id?: string;
  }>;
};

export default async function UsersPage({
  searchParams,
}: UsersPageProps) {
  const { view, id } = await searchParams;

  // Staff records are saved in the browser, so the page renders there.
  return (
    <ClientOnly>
      <UsersView key={`${view}|${id}`} view={view} id={id} />
    </ClientOnly>
  );
}