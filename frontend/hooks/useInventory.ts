import { useMemo } from "react";

import { inventoryStore, type Batch, type InventoryStore, type StockMovement } from "@/data/inventory/ledger";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useGetBatchesQuery } from "@/redux/services/batchesApi";
import type { ApiBatch } from "@/types/batches";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_BATCHES: ApiBatch[] = [];

/**
 * Stock ledger (batches + movements). Re-renders when stock changes anywhere.
 *
 * Batches come from the API (GET /api/batches, Module 6) for roles with "inventory.view".
 * Each API batch is given one movement holding its current balance, because every screen
 * calculates stock from movements (getBatchBalance in data/inventory/ledger.ts).
 *
 * The browser-saved ledger is still added on top, because Purchases, POS, Returns and
 * Stock Adjustments still save their stock movements there until Modules 7, 9, 11 and 14
 * are connected.
 */
export function useInventory(): InventoryStore {
  const local = useLocalStore(inventoryStore);
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("inventory.view");

  const { data } = useGetBatchesQuery(undefined, { skip: !canLoad });
  const apiBatches = data ?? NO_BATCHES;

  return useMemo(() => {
    if (apiBatches.length === 0) return local;

    const batches: Batch[] = apiBatches.map((batch) => ({
      id: batch.id,
      productId: batch.productId,
      batchNumber: batch.batchNumber,
      supplierId: batch.supplierId,
      purchaseId: batch.purchaseId,
      manufacturingDate: batch.manufacturingDate,
      expiryDate: batch.expiryDate,
      receivedDate: batch.receivedDate,
      // Roles without "products.cost" do not receive the cost.
      unitCost: batch.unitCost ?? 0,
    }));

    const movements: StockMovement[] = apiBatches
      .filter((batch) => batch.balance !== 0)
      .map((batch) => ({
        id: `api-${batch.id}`,
        date: batch.receivedDate,
        productId: batch.productId,
        batchId: batch.id,
        type: "Opening stock",
        quantity: batch.balance,
        reference: "—",
      }));

    return {
      batches: [...batches, ...local.batches],
      movements: [...movements, ...local.movements],
    };
  }, [apiBatches, local]);
}