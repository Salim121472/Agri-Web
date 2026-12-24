import { useMemo } from "react";

import type { Batch, InventoryStore, StockMovement } from "@/data/inventory/ledger";
import { getLongestExpiryWindow } from "@/data/settings/businessSettings";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";
import { useGetBatchesQuery } from "@/redux/services/batchesApi";
import { useGetMovementsQuery } from "@/redux/services/inventoryApi";
import type { ApiBatch } from "@/types/batches";
import type { ApiMovement } from "@/types/inventory";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_BATCHES: ApiBatch[] = [];
const NO_MOVEMENTS: ApiMovement[] = [];

/** The whole movement history is needed, because every screen calculates stock from movements. */
const MOVEMENT_LIMIT = 5000;

/**
 * Stock ledger (batches + movements) from the database, for roles with "inventory.view".
 * Other roles get an empty ledger. Re-renders when stock changes anywhere.
 *
 * - Batches come from GET /api/batches (Module 6).
 * - Movements come from GET /api/inventory/movements (Module 7): opening stock,
 *   adjustments, purchases, sales and returns, with reference, reason and user.
 * - If a batch's movements do not add up to its balance yet (still loading, or more than
 *   MOVEMENT_LIMIT movements), one "earlier movements" row makes up the difference, so
 *   stock figures always match the API.
 *
 * `expiryWarningDays` is the longest expiry alert window in Settings (Module 24).
 */
export function useInventory(): InventoryStore {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("inventory.view");

  const batchesQuery = useGetBatchesQuery(undefined, { skip: !canLoad });
  const movementsQuery = useGetMovementsQuery({ limit: MOVEMENT_LIMIT }, { skip: !canLoad });
  const apiBatches = canLoad ? (batchesQuery.data ?? NO_BATCHES) : NO_BATCHES;
  const apiMovements = canLoad ? (movementsQuery.data ?? NO_MOVEMENTS) : NO_MOVEMENTS;
  const expiryWarningDays = getLongestExpiryWindow(useBusinessSettings());

  return useMemo(() => {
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

    // The API sends newest first; the screens expect oldest first (running balance).
    const movements: StockMovement[] = [...apiMovements].reverse().map((movement) => ({
      id: movement.id,
      date: movement.date,
      productId: movement.productId,
      batchId: movement.batchId,
      type: movement.type,
      quantity: movement.quantity,
      reference: movement.reference,
      reason: movement.reason,
      recordedBy: movement.recordedBy,
    }));

    const loaded = new Map<string, number>();
    for (const movement of movements) {
      loaded.set(movement.batchId, (loaded.get(movement.batchId) ?? 0) + movement.quantity);
    }

    const earlier: StockMovement[] = apiBatches
      .filter((batch) => batch.balance !== (loaded.get(batch.id) ?? 0))
      .map((batch) => ({
        id: `api-earlier-${batch.id}`,
        date: batch.receivedDate,
        productId: batch.productId,
        batchId: batch.id,
        type: "Opening stock",
        quantity: batch.balance - (loaded.get(batch.id) ?? 0),
        reference: "—",
      }));

    return { batches, movements: [...earlier, ...movements], expiryWarningDays };
  }, [apiBatches, apiMovements, expiryWarningDays]);
}