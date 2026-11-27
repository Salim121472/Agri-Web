import { useMemo } from "react";

import type { BrandStore } from "@/data/brands/brands";
import { useAuthSession } from "@/hooks/useAuthSession";
import {
  useGetBrandsQuery,
  useGetManufacturersQuery,
  useGetPublicBrandsQuery,
  useGetPublicManufacturersQuery,
} from "@/redux/services/brandsApi";

/**
 * Shared brands and manufacturers for the admin page, the product form and the website.
 * Signed-in staff get every record (GET /api/brands + /api/manufacturers); visitors get
 * only active ones (GET /api/public/brands + /api/public/manufacturers).
 * Nothing is loaded until the session is known.
 */
export function useBrands(): BrandStore {
  const { status, session } = useAuthSession();
  const isStaff = status === "signed-in" && session?.mfaEnabled === true;
  const skipPublic = status === "loading" || isStaff;

  const staffBrands = useGetBrandsQuery(undefined, { skip: !isStaff });
  const staffManufacturers = useGetManufacturersQuery(undefined, { skip: !isStaff });
  const publicBrands = useGetPublicBrandsQuery(undefined, { skip: skipPublic });
  const publicManufacturers = useGetPublicManufacturersQuery(undefined, { skip: skipPublic });

  const brands = isStaff ? staffBrands.data : publicBrands.data;
  const manufacturers = isStaff ? staffManufacturers.data : publicManufacturers.data;

  return useMemo(
    () => ({ brands: brands ?? [], manufacturers: manufacturers ?? [] }),
    [brands, manufacturers]
  );
}