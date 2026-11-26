import { inventoryStore } from "@/data/inventory/ledger";
import { useLocalStore } from "@/hooks/useLocalStore";

/** Stock ledger (batches + movements). Re-renders when stock changes anywhere. */
export function useInventory() {
  return useLocalStore(inventoryStore);
}