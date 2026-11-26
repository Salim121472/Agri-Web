import {
  getChildren,
  type Category,
} from "@/data/categories/categories";

type Props = {
  value: string;
  onChange: (parentId: string) => void;
  categories: Category[];
  /** The category being edited (excluded from the list). Empty when adding. */
  categoryId?: string;
  className: string;
};

/** Parent picker shared by Add and Edit category. Only top-level categories can be parents. */
export default function CategoryParentSelect({
  value,
  onChange,
  categories,
  categoryId = "",
  className,
}: Props) {
  const hasChildren = categoryId !== "" && getChildren(categoryId, categories).length > 0;

  const parents = categories
    .filter((item) => !item.parentId && item.id !== categoryId)
    .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));

  return (
    <>
      <select
        value={value}
        disabled={hasChildren}
        onChange={(event) => onChange(event.target.value)}
        className={`${className} disabled:bg-[#F5F7F5]`}
      >
        <option value="">None (top-level category)</option>
        {parents.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
            {item.status === "Inactive" ? " (inactive)" : ""}
          </option>
        ))}
      </select>

      {hasChildren && (
        <span className="mt-1 block text-[11px] text-[#718075]">
          This category has subcategories, so it must stay top-level.
        </span>
      )}
    </>
  );
}