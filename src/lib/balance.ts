import type { Prisma } from "@prisma/client";
import { roundMoney } from "./format";

export interface BalanceTxShape {
  type: string;
  amount: number;
  accountId: string;
  toAccountId?: string | null;
}

export function getAccountDeltas(
  tx: BalanceTxShape,
  direction: 1 | -1 = 1
): Map<string, number> {
  const deltas = new Map<string, number>();
  const amt = roundMoney(Math.abs(tx.amount)) * direction;

  if (tx.type === "EXPENSE") {
    deltas.set(tx.accountId, roundMoney((deltas.get(tx.accountId) ?? 0) - amt));
  } else if (tx.type === "INCOME") {
    deltas.set(tx.accountId, roundMoney((deltas.get(tx.accountId) ?? 0) + amt));
  } else if (tx.type === "TRANSFER") {
    deltas.set(tx.accountId, roundMoney((deltas.get(tx.accountId) ?? 0) - amt));
    if (tx.toAccountId) {
      deltas.set(
        tx.toAccountId,
        roundMoney((deltas.get(tx.toAccountId) ?? 0) + amt)
      );
    }
  }

  return deltas;
}

export function mergeDeltas(...maps: Map<string, number>[]): Map<string, number> {
  const merged = new Map<string, number>();
  for (const map of maps) {
    for (const [accountId, delta] of map.entries()) {
      const next = roundMoney((merged.get(accountId) ?? 0) + delta);
      if (next === 0) {
        merged.delete(accountId);
      } else {
        merged.set(accountId, next);
      }
    }
  }
  return merged;
}

/**
 * Atomically applies account balance deltas inside an active Prisma transaction.
 * Batches account lookups into a single query and executes updates in parallel.
 */
export async function applyBalanceDeltas(
  tx: Prisma.TransactionClient,
  userId: string,
  deltas: Map<string, number>
): Promise<void> {
  const entries = Array.from(deltas.entries()).filter(([, delta]) => delta !== 0);
  if (entries.length === 0) return;

  const accountIds = entries.map(([id]) => id);
  const accounts = await tx.account.findMany({
    where: { id: { in: accountIds }, userId },
    select: { id: true, balance: true },
  });

  const accountMap = new Map(accounts.map((a) => [a.id, a.balance]));

  for (const [accountId] of entries) {
    if (!accountMap.has(accountId)) {
      throw new Error(`Account not found: ${accountId}`);
    }
  }

  await Promise.all(
    entries.map(([accountId, delta]) =>
      tx.account.update({
        where: { id: accountId },
        data: { balance: roundMoney(accountMap.get(accountId)! + delta) },
        select: { id: true },
      })
    )
  );
}
