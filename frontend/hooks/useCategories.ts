import type { Category } from "@/data/categories/categories";
import { useAuthSession } from "@/hooks/useAuthSession";
import {
  useGetCategoriesQuery,
  useGetPublicCategoriesQuery,
} from "@/redux/services/categoriesApi";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_CATEGORIES: Category[] = [];

/**
 * Shared category list for the admin pages, the product form and the website.
 * Signed-in staff get every category (GET /api/categories); visitors get only the
 * active ones (GET /api/public/categories). Nothing is loaded until the session is known.
 */
export function useCategories() {
  const { status, session } = useAuthSession();
  const isStaff = status === "signed-in" && session?.mfaEnabled === true;

  const staff = useGetCategoriesQuery(undefined, { skip: !isStaff });
  const visitor = useGetPublicCategoriesQuery(undefined, {
    skip: status === "loading" || isStaff,
  });

  return (isStaff ? staff.data : visitor.data) ?? NO_CATEGORIES;
}