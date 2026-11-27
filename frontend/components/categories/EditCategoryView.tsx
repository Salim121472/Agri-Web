"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CategoryParentSelect from "./CategoryParentSelect";
import {
  createSlug,
  getChildren,
  countCategoryProducts,
  validateParent,
  type CategoryStatus,
} from "@/data/categories/categories";
import { useProducts } from "@/hooks/useProducts";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import {
  useGetCategoriesQuery,
  useUpdateCategoryMutation,
} from "@/redux/services/categoriesApi";

const inputClass =
  "h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm text-[#1C2A20] outline-none focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10";

type Props = {
  categoryId: string;
};

export default function EditCategoryView({
  categoryId,
}: Props) {
  const router = useRouter();
  const products = useProducts();

  // GET /api/categories — all categories (also needed for the parent and duplicate checks).
  const { data: categories = [], isLoading } = useGetCategoriesQuery();
  // PATCH /api/categories/:id
  const [updateCategory, { isLoading: saving }] = useUpdateCategoryMutation();
  const saved = categories.find((item) => item.id === categoryId);

  const [error, setError] = useState("");

  const [name, setName] = useState(saved?.name ?? "");
  const [group, setGroup] = useState(saved?.group ?? "");
  const [parentId, setParentId] = useState(saved?.parentId ?? "");
  const [slug, setSlug] = useState(
    saved ? saved.slug ?? createSlug(saved.name) : ""
  );
  const [sortOrder, setSortOrder] = useState(String(saved?.sortOrder ?? 0));
  const [image, setImage] = useState(saved?.image ?? "");
  const [status, setStatus] =
    useState<CategoryStatus>(saved?.status ?? "Active");

  // After a page reload the categories arrive a moment later: fill the form once they do.
  const [filledFor, setFilledFor] = useState(saved?.id ?? "");
  if (saved && filledFor !== saved.id) {
    setFilledFor(saved.id);
    setName(saved.name);
    setGroup(saved.group);
    setParentId(saved.parentId ?? "");
    setSlug(saved.slug ?? createSlug(saved.name));
    setSortOrder(String(saved.sortOrder ?? 0));
    setImage(saved.image ?? "");
    setStatus(saved.status);
  }

  const category = categories.find(
    (item) => item.id === categoryId
  );

  const groups = Array.from(
    new Set(categories.map((item) => item.group))
  );

  const selectedParent = categories.find(
    (item) => item.id === parentId
  );

  const subcategories = getChildren(categoryId, categories);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (saving) return;
    setError("");

    if (!category) return;

    const cleanName = name.trim();
    // A subcategory always uses its parent's group.
    const cleanGroup = selectedParent
      ? selectedParent.group
      : group.trim();
    const cleanSlug = createSlug(slug);
    const order = Number(sortOrder);

    if (!cleanName || !cleanGroup || !cleanSlug) {
      setError(
        "Category name, group and slug are required."
      );
      return;
    }

    if (
      !Number.isInteger(order) ||
      order < 0
    ) {
      setError(
        "Sort order must be a non-negative whole number."
      );
      return;
    }

    const duplicateName = categories.some(
      (item) =>
        item.id !== categoryId &&
        item.name.toLowerCase() ===
          cleanName.toLowerCase()
    );

    if (duplicateName) {
      setError(
        "Another category already uses this name."
      );
      return;
    }

    const duplicateSlug = categories.some(
      (item) =>
        item.id !== categoryId &&
        createSlug(
          item.slug ?? item.name
        ) === cleanSlug
    );

    if (duplicateSlug) {
      setError(
        "Another category already uses this slug."
      );
      return;
    }

    const parentError = validateParent(
      categoryId,
      parentId,
      categories
    );

    if (parentError) {
      setError(parentError);
      return;
    }

    // The API also moves the subcategories to the new group.
    try {
      await updateCategory({
        id: categoryId,
        name: cleanName,
        group: cleanGroup,
        parentId: parentId || null,
        slug: cleanSlug,
        sortOrder: order,
        image: image.trim(),
        status,
      }).unwrap();

      router.push(
        "/dashboard/products?view=categories"
      );
    } catch (apiError) {
      setError(getApiErrorMessage(apiError));
    }
  }

  // Wait for the categories before deciding "not found".
  if (isLoading) return null;

  if (!category) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">
          Category not found
        </h1>
        <p className="text-sm text-[#718075]">
          This category does not exist.
        </p>
        <Link
          href="/dashboard/products?view=categories"
          className="text-sm font-semibold text-[#1E5A3B]"
        >
          Back to categories
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full space-y-7">
      {/* Heading */}
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight text-[#192B20]">
          Edit category
        </h1>

        <p className="mt-1 text-xs text-[#718075]">
          Manage the category information used by
          products and the public catalog.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6"
      >
        {/* Form fields */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-[1.5fr_1.2fr_0.7fr]">
          <label className="space-y-2">
            <span className="text-xs font-semibold text-[#667368]">
              Category name *
            </span>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(event) =>
                setName(event.target.value)
              }
              className={inputClass}
            />
          </label>

          <label className="space-y-2">
            <span className="text-xs font-semibold text-[#667368]">
              Parent category
            </span>
            <CategoryParentSelect
              value={parentId}
              onChange={setParentId}
              categories={categories}
              categoryId={categoryId}
              className={inputClass}
            />
          </label>

          <label className="space-y-2">
            <span className="text-xs font-semibold text-[#667368]">
              Category group *
            </span>

            <input
              type="text"
              required
              list="category-groups"
              disabled={Boolean(selectedParent)}
              value={selectedParent ? selectedParent.group : group}
              onChange={(event) =>
                setGroup(event.target.value)
              }
              className={`${inputClass} disabled:bg-[#F5F7F5]`}
            />

            <datalist id="category-groups">
              {groups.map((item) => (
                <option
                  key={item}
                  value={item}
                />
              ))}
            </datalist>
          </label>

          <label className="space-y-2">
            <span className="text-xs font-semibold text-[#667368]">
              Sort order *
            </span>
            <input
              type="number"
              required
              min={0}
              step={1}
              value={sortOrder}
              onChange={(event) =>
                setSortOrder(event.target.value)
              }
              className={inputClass}
            />
          </label>

          <label className="space-y-2">
            <span className="text-xs font-semibold text-[#667368]">
              Slug *
            </span>
            <input
              type="text"
              required
              value={slug}
              onChange={(event) =>
                setSlug(event.target.value)
              }
              className={inputClass}
              placeholder="e.g. fungicides"
            />
          </label>

          <label className="space-y-2">
            <span className="text-xs font-semibold text-[#667368]">
              Icon / image reference
            </span>
            <input
              type="text"
              value={image}
              onChange={(event) =>
                setImage(event.target.value)
              }
              className={inputClass}
              placeholder="e.g. fungicides.png"
            />
          </label>

          <label className="space-y-2">
            <span className="text-xs font-semibold text-[#667368]">
              Status
            </span>
            <select
              value={status}
              onChange={(event) =>
                setStatus(
                  event.target.value as CategoryStatus
                )
              }
              className={inputClass}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </label>
        </div>

        {/* Storefront preview */}
        <section className="rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] p-5">
          <h2 className="text-sm font-semibold text-[#192B20]">
            Storefront preview
          </h2>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm font-semibold text-[#1E5A3B]">
            <span>
              {selectedParent ? `${selectedParent.name} › ` : ""}
              {name || "Category name"}
            </span>
            <span>·</span>
            <span>{selectedParent?.group ?? (group || "Category group")}</span>
            <span>·</span>
            <span>
              {countCategoryProducts(category, categories, products)} products
            </span>
          </div>

          {subcategories.length > 0 && (
            <p className="mt-3 text-xs text-[#526858]">
              Subcategories: {subcategories.map((item) => item.name).join(", ")}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-3 text-xs text-[#718075]">
            <span>Slug: /{createSlug(slug)}</span>
            <span>Sort order: {sortOrder}</span>
            <span>Status: {status}</span>
          </div>

          {status === "Inactive" && (
            <p className="mt-3 text-xs text-[#A66A14]">
              Inactive: hidden from the website
              {subcategories.length > 0 ? " together with its subcategories" : ""}
              . Product records are kept.
            </p>
          )}

          {status === "Active" && selectedParent?.status === "Inactive" && (
            <p className="mt-3 text-xs text-[#A66A14]">
              The parent category is inactive, so this
              subcategory stays hidden from the website.
            </p>
          )}
        </section>

        {error && (
          <p
            role="alert"
            className="text-sm text-red-600"
          >
            {error}
          </p>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 min-w-[145px] items-center justify-center rounded-lg bg-[#1E5A3B] px-5 text-xs font-semibold text-white hover:bg-[#174A31]"
          >
            Save category
          </button>

          <Link
            href="/dashboard/products?view=categories"
            className="inline-flex h-10 min-w-[100px] items-center justify-center rounded-lg border border-[#DCE4DC] bg-white px-5 text-xs font-semibold text-[#26352B] hover:bg-[#F5F8F5]"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}