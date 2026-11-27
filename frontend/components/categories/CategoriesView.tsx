"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import CategoryParentSelect from "./CategoryParentSelect";
import {
  createSlug,
  getParent,
  getChildren,
  getCategoryTree,
  isCategoryPublic,
  countCategoryProducts,
  validateParent,
  type Category,
} from "@/data/categories/categories";
import { useProducts } from "@/hooks/useProducts";
import { useCategories } from "@/hooks/useCategories";
import { useAuthSession } from "@/hooks/useAuthSession";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import {
  useCreateCategoryMutation,
  useSetCategoryStatusMutation,
} from "@/redux/services/categoriesApi";

const fieldClass =
  "h-10 w-full rounded-lg border border-[#DCE3DC] px-3 text-sm outline-none focus:border-[#287B4B]";

export default function CategoriesView() {
  const categories = useCategories();
  const products = useProducts();
  const { can } = useAuthSession();
  const canManage = can("products.manage");

  // POST /api/categories and PATCH /api/categories/:id/status.
  const [createCategory, { isLoading: saving }] = useCreateCategoryMutation();
  const [setCategoryStatus] = useSetCategoryStatusMutation();

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [group, setGroup] = useState("");
  const [parentId, setParentId] = useState("");
  const [error, setError] = useState("");

  const rows = getCategoryTree(categories);
  const groups = Array.from(new Set(categories.map((item) => item.group)));
  const selectedParent = categories.find((item) => item.id === parentId);

  function resetForm() {
    setName("");
    setGroup("");
    setParentId("");
    setError("");
  }

  async function handleAddCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const cleanName = name.trim();
    // A subcategory always uses its parent's group.
    const cleanGroup = selectedParent ? selectedParent.group : group.trim();
    const slug = createSlug(cleanName);

    if (!cleanName || !cleanGroup) {
      setError("Category name and group are required.");
      return;
    }

    if (
      categories.some(
        (category) =>
          category.name.toLowerCase() === cleanName.toLowerCase() ||
          createSlug(category.slug ?? category.name) === slug
      )
    ) {
      setError("This category already exists.");
      return;
    }

    const parentError = validateParent(null, parentId, categories);
    if (parentError) {
      setError(parentError);
      return;
    }

    // The API saves it and puts it at the end of its level (sort order).
    try {
      await createCategory({
        name: cleanName,
        group: cleanGroup,
        parentId: parentId || null,
        slug,
      }).unwrap();
    } catch (apiError) {
      setError(getApiErrorMessage(apiError));
      return;
    }

    resetForm();
    setShowForm(false);
  }

  async function toggleStatus(category: Category) {
    setError("");
    try {
      await setCategoryStatus({
        id: category.id,
        status: category.status === "Active" ? "Inactive" : "Active",
      }).unwrap();
    } catch (apiError) {
      setError(getApiErrorMessage(apiError));
    }
  }

  const headings = ["Category", "Parent", "Group", "Products", "Status"];
  if (canManage) headings.push("Actions");

  return (
    <div className="w-full">
      {/* Heading */}
      <div className="mb-[12px]">
        <h1 className="text-[25px] font-semibold tracking-tight text-[#192B20]">
          Categories
        </h1>
        <p className="mt-1 text-[12px] text-[#718075]">
          Organize medicines and crop inputs without hard-coding
          category names.
        </p>
      </div>

      {/* Add category action */}
      {canManage && (
        <div className="mb-[20px] flex justify-end">
          <button
            type="button"
            onClick={() => {
              setShowForm((value) => !value);
              resetForm();
            }}
            className="inline-flex h-[34px] min-w-[122px] items-center justify-center rounded-[7px] bg-[#1E5A3B] px-5 text-[11px] font-semibold text-white hover:bg-[#174A31]"
          >
            {showForm ? "Close" : "+ Category"}
          </button>
        </div>
      )}

      {/* Add category form */}
      {canManage && showForm && (
        <form
          onSubmit={handleAddCategory}
          className="mb-5 rounded-[11px] border border-[#DCE5DC] bg-white p-5"
        >
          <h2 className="mb-4 text-[14px] font-semibold text-[#192B20]">
            Add category
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="block">
              <span className="mb-2 block text-xs font-medium text-[#637467]">
                Category name
              </span>
              <input
                type="text"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Pesticides"
                className={fieldClass}
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-medium text-[#637467]">
                Parent category
              </span>
              <CategoryParentSelect
                value={parentId}
                onChange={setParentId}
                categories={categories}
                className={fieldClass}
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-medium text-[#637467]">
                Group
              </span>
              <input
                type="text"
                required
                list="category-group-options"
                disabled={Boolean(selectedParent)}
                value={selectedParent ? selectedParent.group : group}
                onChange={(event) => setGroup(event.target.value)}
                placeholder="e.g. Crop protection"
                className={`${fieldClass} disabled:bg-[#F5F7F5]`}
              />
              <datalist id="category-group-options">
                {groups.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </label>
          </div>

          {error && (
            <p role="alert" className="mt-3 text-xs text-red-600">
              {error}
            </p>
          )}

          <div className="mt-5 flex gap-3">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1E5A3B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#174A31]"
            >
              Save category
            </button>

            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="rounded-lg border border-[#DCE3DC] px-5 py-2.5 text-xs font-medium text-[#26352B]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Categories table */}
      <div className="overflow-hidden rounded-[11px] border border-[#DDE5DD] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="bg-[#F5F7F5]">
              <tr>
                {headings.map((heading) => (
                  <th
                    key={heading}
                    scope="col"
                    className="px-[11px] py-[12px] text-[11px] font-semibold text-[#67776B]"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {rows.map((category) => {
                const parent = getParent(category, categories);
                const hiddenByParent =
                  category.status === "Active" && !isCategoryPublic(category, categories);
                const childCount = getChildren(category.id, categories).length;

                return (
                  <tr
                    key={category.id}
                    className="h-[63px] border-t border-[#EEF1ED]"
                  >
                    <td className={`py-4 pr-[11px] text-[11px] text-[#1D2B22] ${parent ? "pl-8" : "pl-[11px]"}`}>
                      {parent && <span className="mr-1 text-[#9AA69C]">↳</span>}
                      {canManage ? (
                        <Link
                          href={`/dashboard/products?view=edit-category&id=${encodeURIComponent(category.id)}`}
                          className="font-semibold text-[#1E5A3B] hover:underline"
                        >
                          {category.name}
                        </Link>
                      ) : (
                        <span className="font-semibold">{category.name}</span>
                      )}
                      {childCount > 0 && (
                        <span className="ml-2 text-[10px] text-[#718075]">
                          {childCount} subcategor{childCount === 1 ? "y" : "ies"}
                        </span>
                      )}
                    </td>

                    <td className="px-[11px] py-4 text-[11px] text-[#1D2B22]">
                      {parent?.name ?? "—"}
                    </td>

                    <td className="px-[11px] py-4 text-[11px] text-[#1D2B22]">
                      {category.group}
                    </td>

                    <td className="px-[11px] py-4 text-[11px] text-[#1D2B22]">
                      {countCategoryProducts(category, categories, products)}
                    </td>

                    <td className="px-[11px] py-4">
                      <span
                        className={`inline-flex min-w-[92px] justify-center rounded-full px-3 py-[6px] text-[10px] font-semibold ${category.status === "Active"
                            ? "bg-[#E7F3EA] text-[#205D38]"
                            : "bg-[#F0F1EF] text-[#647168]"
                          }`}
                      >
                        {category.status}
                      </span>
                      {hiddenByParent && (
                        <span className="mt-1 block text-[10px] text-[#A66A14]">
                          Hidden: parent inactive
                        </span>
                      )}
                    </td>

                    {canManage && (
                      <td className="px-[11px] py-4 text-[11px]">
                        <button
                          type="button"
                          onClick={() => toggleStatus(category)}
                          className="font-semibold text-[#A56811] hover:underline"
                        >
                          {category.status === "Active" ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}

              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={headings.length}
                    className="py-12 text-center text-sm text-[#718075]"
                  >
                    No categories found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Information notice */}
      <div className="mt-[14px] rounded-[10px] bg-[#E8F3EA] px-[17px] py-[20px]">
        <p className="text-[11px] font-semibold text-[#1E5A3B]">
          Subcategories show under their parent on the website. Deactivating a
          category hides it, its subcategories and their products from the
          website; product records and history are kept.
        </p>
      </div>
    </div>
  );
}