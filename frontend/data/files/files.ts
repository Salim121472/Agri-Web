/*
 * Uploaded files: product images (Module 5), supplier invoices (9) and expense receipts (15).
 * The API saves the file and answers with its path, e.g. "/files/expenses/<id>.pdf".
 * That path is saved in the product, purchase or expense.
 */

/** Each kind of file has its own folder and permission in the API. */
export type FileArea = "products" | "purchases" | "expenses";

/** Same limit as MAX_FILE_BYTES in the backend. */
export const MAX_FILE_MB = 5;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** What each file field accepts (also used for the "accept" attribute). */
export const acceptedTypes: Record<FileArea, string[]> = {
  products: IMAGE_TYPES,
  purchases: [...IMAGE_TYPES, "application/pdf"],
  expenses: [...IMAGE_TYPES, "application/pdf"],
};

/** Quick check before uploading. Returns an error message or null. The API checks the file again. */
export function checkFile(file: File, area: FileArea): string | null {
  if (!acceptedTypes[area].includes(file.type)) {
    return `${file.name}: use a JPG, PNG or WEBP picture${area === "products" ? "" : ", or a PDF"}.`;
  }
  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    return `${file.name} is larger than ${MAX_FILE_MB} MB. Please use a smaller file.`;
  }
  return null;
}

/** Full address of a product image. Other links and paths stay as they are. */
export function getImageUrl(path: string | undefined) {
  if (!path?.startsWith("/files/")) return path ?? "";
  return `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api"}${path}`;
}