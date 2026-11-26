
export type ReturnDraftType = "Customer return" | "Supplier return";

export type ReturnResolution =
  | "Refund"
  | "Credit"
  | "Replacement"
  | "No financial adjustment";

export type ReturnDisposition =
  | "Pending inspection"
  | "Restock after inspection"
  | "Quarantine / damaged";

export type ReturnDraft = {
  id: string;
  returnNumber: string;
  type: ReturnDraftType;
  reference: string;
  productId: string;
  productName: string;
  batchId: string;
  batchNumber: string;
  quantity: number;
  reason: string;
  resolution: ReturnResolution;
  disposition: ReturnDisposition;
  estimatedValue: number | null;
  status: "Pending";
  createdAt: string;
};

export const RETURN_DRAFTS_KEY =
  "agribusiness-return-drafts-v1";

export function getReturnDrafts(): ReturnDraft[] {
  if (typeof window === "undefined") return [];

  try {
    const saved = sessionStorage.getItem(RETURN_DRAFTS_KEY);
    if (!saved) return [];

    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed)
      ? (parsed as ReturnDraft[])
      : [];
  } catch {
    return [];
  }
}

export function saveReturnDraft(draft: ReturnDraft) {
  const existing = getReturnDrafts();

  sessionStorage.setItem(
    RETURN_DRAFTS_KEY,
    JSON.stringify([...existing, draft])
  );
}
