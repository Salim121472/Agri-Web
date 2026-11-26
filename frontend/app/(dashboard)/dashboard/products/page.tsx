import type { Metadata } from "next";

import ClientOnly from "@/components/ui/ClientOnly";
import ProductsView from "@/components/products/ProductsView";
import AddProductForm from "@/components/products/AddProductForm";
import CategoriesView from "@/components/categories/CategoriesView";
import EditCategoryView from "@/components/categories/EditCategoryView";
import BrandsManufacturersView from "@/components/brands/BrandsManufacturersView";
import ProductDetailsView from "@/components/products/ProductDetailsView";

export const metadata: Metadata = {
  title: "Products | Agribusiness",
  description:
    "Manage agricultural medicines, categories, brands, manufacturers and pricing.",
};

type ProductsPageProps = {
  searchParams: Promise<{
    view?: string;
    id?: string;
    brand?: string;
    manufacturer?: string;
  }>;
};

export default async function ProductsPage({
  searchParams,
}: ProductsPageProps) {
  const { view, id, brand, manufacturer } = await searchParams;

  if (view === "details") {
    return <ProductDetailsView productId={id ?? ""} />;
  }

  // The form reads saved products when it opens, so it renders in the browser only.
  if (view === "new") {
    return (
      <ClientOnly>
        <AddProductForm />
      </ClientOnly>
    );
  }

  if (view === "edit") {
    return (
      <ClientOnly>
        <AddProductForm key={id} productId={id ?? ""} />
      </ClientOnly>
    );
  }

  if (view === "categories") {
    return <CategoriesView />;
  }

  if (view === "edit-category") {
    return (
      <ClientOnly>
        <EditCategoryView key={id} categoryId={id ?? ""} />
      </ClientOnly>
    );
  }

  if (view === "brands") {
    return <BrandsManufacturersView />;
  }

  return (
    <ProductsView
      key={`${brand ?? ""}|${manufacturer ?? ""}`}
      initialBrand={brand}
      initialManufacturer={manufacturer}
    />
  );
}