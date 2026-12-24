import { useMemo } from "react";

import { getImageUrl } from "@/data/files/files";
import type { Product } from "@/data/products/products";
import type { StorefrontProduct } from "@/data/storefront/storefront";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useLoadMore } from "@/hooks/useLoadMore";
import { toVisitorStock } from "@/hooks/useProducts";
import {
  useSearchPublicProductsInfiniteQuery,
  useSearchStaffProductsInfiniteQuery,
} from "@/redux/services/searchApi";
import type { PublicSearchFilters, StaffSearchFilters } from "@/types/search";

/**
 * Product search (Module 21). The API searches and sends 24 products at a time.
 * `endRef` goes on an empty element after the list: scrolling near it loads the next products.
 * While a new search loads, the last results stay on the screen. If only a next page fails, the loaded products stay.
 */

/** Shop page: GET /api/public/search. */
export function usePublicProductSearch(filters: PublicSearchFilters) {
  const { data, currentData, error, isFetching, hasNextPage, fetchNextPage } = useSearchPublicProductsInfiniteQuery(filters);
  const endRef = useLoadMore(hasNextPage && !isFetching && !error, fetchNextPage);

  // The same product shape the storefront cards already use. Public products are always active and published.
  const products = useMemo(
    () =>
      (data?.pages ?? []).flatMap((page) =>
        page.items.map(
          (product): StorefrontProduct => ({
            ...product,
            ...toVisitorStock({ ...product.stock, productId: product.id }),
            imageUrl: getImageUrl(product.imageUrl),
            barcode: "",
            costPrice: 0,
            isActive: true,
            isPublished: true,
            labelVerified: true,
          })
        )
      ),
    [data]
  );

  return {
    products,
    total: data?.pages[0]?.total ?? 0,
    isLoading: !data && !error,
    error: currentData ? undefined : error,
    endRef,
  };
}

/** Staff Products page: GET /api/search. */
export function useStaffProductSearch(filters: StaffSearchFilters) {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("products.view");

  const { data, currentData, error, isFetching, hasNextPage, fetchNextPage } = useSearchStaffProductsInfiniteQuery(filters, {
    skip: !canLoad,
  });
  const endRef = useLoadMore(hasNextPage && !isFetching && !error, fetchNextPage);

  const products = useMemo(
    () =>
      (data?.pages ?? []).flatMap((page) =>
        // Roles without "products.cost" do not receive the cost price.
        page.items.map((product): Product => ({ ...product, costPrice: product.costPrice ?? 0 }))
      ),
    [data]
  );

  return {
    products,
    total: data?.pages[0]?.total ?? 0,
    isLoading: !data && !error,
    error: currentData ? undefined : error,
    endRef,
  };
}