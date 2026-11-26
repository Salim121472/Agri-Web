export type CategoryStatus = "Active" | "Inactive";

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

export const initialCategories: Category[] = [
  { id: "cat-001", name: "Insecticides", group: "Crop protection", status: "Active", parentId: null, slug: "insecticides", sortOrder: 1 },
  { id: "cat-002", name: "Herbicides", group: "Crop protection", status: "Active", parentId: null, slug: "herbicides", sortOrder: 2 },
  { id: "cat-003", name: "Fungicides", group: "Crop protection", status: "Active", parentId: null, slug: "fungicides", sortOrder: 3, image: "fungicides.png" },
  { id: "cat-004", name: "Pesticides", group: "Crop protection", status: "Active", parentId: null, slug: "pesticides", sortOrder: 4 },
  { id: "cat-005", name: "Fertilizers", group: "Nutrition", status: "Active", parentId: null, slug: "fertilizers", sortOrder: 5 },
  { id: "cat-006", name: "Micronutrients", group: "Nutrition", status: "Active", parentId: null, slug: "micronutrients", sortOrder: 6 },
  { id: "cat-007", name: "Plant Growth Regulators", group: "Nutrition", status: "Active", parentId: null, slug: "plant-growth-regulators", sortOrder: 7 },
  { id: "cat-008", name: "Seeds", group: "Seed products", status: "Active", parentId: null, slug: "seeds", sortOrder: 8 },
  { id: "cat-009", name: "Sprays & Equipment", group: "Equipment", status: "Active", parentId: null, slug: "sprays-equipment", sortOrder: 9 },
  { id: "cat-010", name: "Other", group: "Other", status: "Active", parentId: null, slug: "other", sortOrder: 10 },
  // Demo subcategories.
  { id: "cat-011", name: "Sucking Pest Control", group: "Crop protection", status: "Active", parentId: "cat-001", slug: "sucking-pest-control", sortOrder: 1 },
  { id: "cat-012", name: "Foliar Fertilizers", group: "Nutrition", status: "Active", parentId: "cat-005", slug: "foliar-fertilizers", sortOrder: 1 },
];

/*
 * Demo category storage. localStorage is used so the admin Categories page,
 * the product form and the public website all read the same categories.
 * Replace with the NestJS categories API later.
 */
const CATEGORY_STORAGE_KEY = "agribusiness-demo-categories-v2";
const CATEGORY_EVENT = "agribusiness-categories-updated";

export function getStoredCategories(): string | null {
  return localStorage.getItem(CATEGORY_STORAGE_KEY);
}

export function parseCategories(raw: string | null): Category[] {
  if (!raw) return initialCategories;

  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Category[]) : initialCategories;
  } catch {
    return initialCategories;
  }
}

export function loadCategories(): Category[] {
  if (typeof window === "undefined") return initialCategories;
  return parseCategories(getStoredCategories());
}

export function saveCategories(categories: Category[]) {
  localStorage.setItem(CATEGORY_STORAGE_KEY, JSON.stringify(categories));
  window.dispatchEvent(new Event(CATEGORY_EVENT));
}

export function subscribeCategories(callback: () => void) {
  window.addEventListener(CATEGORY_EVENT, callback);
  window.addEventListener("storage", callback);

  return () => {
    window.removeEventListener(CATEGORY_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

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