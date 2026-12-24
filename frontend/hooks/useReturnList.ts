import { useMemo } from "react";

import type { ReturnRecord } from "@/data/returns/returns";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetReturnsQuery } from "@/redux/services/returnsApi";
import type { ApiReturn } from "@/types/returns";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_RETURNS: ApiReturn[] = [];

/**
 * Returns (Module 14) from GET /api/returns, newest first, for roles with "returns.view".
 *
 * The screens show one product per row, but an API return can hold several products. Each
 * product becomes its own row: the first row has the return's id, the next ones "<id>#2", "<id>#3"…
 */
export function useReturnList() {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("returns.view");

  const query = useGetReturnsQuery(undefined, { skip: !canLoad });
  const apiReturns = canLoad ? (query.data ?? NO_RETURNS) : NO_RETURNS;

  return useMemo(() => {
    // The same ReturnRecord shape every screen already uses (data/returns/returns.ts).
    const returns: ReturnRecord[] = apiReturns.flatMap((record) =>
      record.items.map((item, index) => ({
        id: index === 0 ? record.id : `${record.id}#${index + 1}`,
        returnNumber: record.returnNumber,
        type: record.type,
        status: record.status,
        sourceId: record.sourceId,
        reference: record.reference,
        partyId: record.partyId,
        partyName: record.partyName,
        productId: item.productId,
        productName: item.productName,
        batchId: item.batchId,
        batchNumber: item.batchNumber,
        quantity: item.quantity,
        unitValue: item.unitValue,
        // Roles without "products.cost" do not receive the cost.
        unitCost: item.unitCost ?? 0,
        value: item.value,
        reason: record.reason,
        resolution: record.resolution,
        refundMethod: record.refundMethod,
        condition: item.condition,
        createdAt: record.createdAt,
        createdBy: record.createdBy,
        completedAt: record.completedAt,
        completedBy: record.completedBy,
        rejectedAt: record.rejectedAt,
        rejectedBy: record.rejectedBy,
        rejectReason: record.rejectReason,
      }))
    );

    return {
      returns,
      /** Also true while the list reloads after a save, so a new return is never shown as "not found". */
      isFetching: status === "loading" || (canLoad && query.isFetching),
      error: query.error,
    };
  }, [apiReturns, status, canLoad, query.isFetching, query.error]);
}