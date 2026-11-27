export type CategoryStatus = "Active" | "Inactive";

/** One category, exactly as GET /api/categories sends it (Module 3). */
export type Category = {
  id: string;
  name: string;
  group: string;
  status: CategoryStatus;
  /** Parent category id. Empty for a top-level category. Only two levels are allowed. */
  parentId?: string | null;
  slug?: string;
  sortOrder?: number;
  image?: string;
};

export function createSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const bySortOrder = (a: Category, b: Category) =>
  (a.sortOrder ?? 99) - (b.sortOrder ?? 99) || a.name.localeCompare(b.name);

export function getParent(category: Category, all: Category[]) {
  return category.parentId
    ? all.find((item) => item.id === category.parentId)
    : undefined;
}

export function getChildren(categoryId: string, all: Category[]) {
  return all.filter((item) => item.parentId === categoryId).sort(bySortOrder);
}

/** Top-level categories in sort order, each followed by its subcategories. */
export function getCategoryTree(all: Category[]) {
  return all
    .filter((item) => !item.parentId)
    .sort(bySortOrder)
    .flatMap((parent) => [parent, ...getChildren(parent.id, all)]);
}

/** "Fertilizers › Foliar Fertilizers" for a subcategory, the plain name otherwise. */
export function getCategoryLabel(category: Category, all: Category[]) {
  const parent = getParent(category, all);
  return parent ? `${parent.name} › ${category.name}` : category.name;
}

/** Shown on the website only when the category AND its parent are active. */
export function isCategoryPublic(category: Category, all: Category[]) {
  const parent = getParent(category, all);
  return category.status === "Active" && (!parent || parent.status === "Active");
}

/** Products use the category name. Unknown names stay visible so no product disappears by mistake. */
export function isCategoryNamePublic(name: string, all: Category[]) {
  const category = all.find((item) => item.name === name);
  return !category || isCategoryPublic(category, all);
}

/** A category and its subcategories: filtering by a parent also shows the subcategory products. */
export function getCategoryFamilyNames(name: string, all: Category[]) {
  const category = all.find((item) => item.name === name);
  if (!category) return [name];
  return [category.name, ...getChildren(category.id, all).map((item) => item.name)];
}

/** Product count calculated from real product records, including subcategories. */
export function countCategoryProducts(
  category: Category,
  all: Category[],
  products: { category: string }[]
) {
  const names = getCategoryFamilyNames(category.name, all);
  return products.filter((product) => names.includes(product.category)).length;
}

/**
 * Parent rules: the parent must exist, must not be the category itself,
 * must be a top-level category (two levels only), and a category that
 * already has subcategories cannot become a subcategory.
 */
export function validateParent(
  categoryId: string | null,
  parentId: string,
  all: Category[]
): string | null {
  if (!parentId) return null;

  const parent = all.find((item) => item.id === parentId);

  if (!parent) return "The selected parent category does not exist.";
  if (parent.id === categoryId) return "A category cannot be its own parent.";
  if (parent.parentId) return "A subcategory cannot have its own subcategories.";
  if (categoryId && getChildren(categoryId, all).length > 0) {
    return "This category has subcategories, so it cannot become a subcategory.";
  }

  return null;
}