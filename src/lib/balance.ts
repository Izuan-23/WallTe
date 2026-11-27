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
 * Atomically applies account balance deltas inside an active Prisma transaction,
 * verifying every account belongs to userId and rounding to 2 decimal places.
 */
export async function applyBalanceDeltas(
  tx: Prisma.TransactionClient,
  userId: string,
  deltas: Map<string, number>
): Promise<void> {
  for (const [accountId, delta] of deltas.entries()) {
    if (delta === 0) continue;
    const account = await tx.account.findFirst({
      where: { id: accountId, userId },
    });
    if (!account) {
      throw new Error(`Account not found: ${accountId}`);
    }
    const nextBalance = roundMoney(account.balance + delta);
    await tx.account.update({
      where: { id: account.id },
      data: { balance: nextBalance },
    });
  }
}
