import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/format";
import {
  applyBalanceDeltas,
  getAccountDeltas,
  mergeDeltas,
} from "@/lib/balance";
import { requireAuthUser } from "@/lib/auth";
import type { TransactionType } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_TYPES: TransactionType[] = ["EXPENSE", "INCOME", "TRANSFER"];

const TRANSACTION_SELECT = {
  id: true,
  amount: true,
  type: true,
  merchant: true,
  note: true,
  date: true,
  source: true,
  accountId: true,
  toAccountId: true,
  categoryId: true,
  account: {
    select: { id: true, name: true, color: true, icon: true, type: true },
  },
  toAccount: {
    select: { id: true, name: true, color: true, icon: true, type: true },
  },
  category: {
    select: { id: true, name: true, color: true, icon: true, type: true },
  },
} as const;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const { id } = await context.params;
    const transaction = await prisma.transaction.findFirst({
      where: { id, userId: user.id },
      select: TRANSACTION_SELECT,
    });
    if (!transaction) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({ transaction });
  } catch (err) {
    console.error("GET /api/transactions/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to fetch transaction" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const [{ id }, body] = await Promise.all([context.params, request.json()]);

    const requestedCategoryId =
      body.categoryId !== undefined && body.categoryId
        ? String(body.categoryId).trim()
        : null;

    const [existing, ownedCat] = await Promise.all([
      prisma.transaction.findFirst({
        where: { id, userId: user.id },
        select: {
          id: true,
          type: true,
          amount: true,
          merchant: true,
          note: true,
          date: true,
          accountId: true,
          toAccountId: true,
          categoryId: true,
        },
      }),
      requestedCategoryId
        ? prisma.category.findFirst({
            where: { id: requestedCategoryId, userId: user.id },
            select: { id: true },
          })
        : Promise.resolve({ id: "unused" }),
    ]);

    if (!existing) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 }
      );
    }

    if (requestedCategoryId && !ownedCat) {
      return NextResponse.json(
        { error: "Selected category not found" },
        { status: 400 }
      );
    }

    const nextType = (
      body.type !== undefined
        ? String(body.type).toUpperCase()
        : existing.type
    ) as TransactionType;

    if (!VALID_TYPES.includes(nextType)) {
      return NextResponse.json(
        { error: "Invalid transaction type" },
        { status: 400 }
      );
    }

    const nextAmount =
      body.amount !== undefined
        ? roundMoney(Number(body.amount))
        : existing.amount;
    if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
      return NextResponse.json(
        { error: "Amount must be a positive number" },
        { status: 400 }
      );
    }

    const nextAccountId =
      body.accountId !== undefined
        ? String(body.accountId).trim()
        : existing.accountId;

    const nextToAccountId =
      nextType === "TRANSFER"
        ? body.toAccountId !== undefined
          ? body.toAccountId
            ? String(body.toAccountId).trim()
            : null
          : existing.toAccountId
        : null;

    if (nextType === "TRANSFER") {
      if (!nextToAccountId) {
        return NextResponse.json(
          { error: "Destination account is required for transfers" },
          { status: 400 }
        );
      }
      if (nextToAccountId === nextAccountId) {
        return NextResponse.json(
          { error: "Source and destination accounts must be different" },
          { status: 400 }
        );
      }
    }

    const nextMerchant =
      body.merchant !== undefined
        ? String(body.merchant).trim() || "Untitled"
        : existing.merchant;

    const nextNote =
      body.note !== undefined
        ? body.note
          ? String(body.note).trim()
          : null
        : existing.note;

    const nextCategoryId =
      body.categoryId !== undefined
        ? requestedCategoryId
        : existing.categoryId;

    const nextDate =
      body.date !== undefined ? new Date(body.date) : existing.date;
    if (Number.isNaN(nextDate.getTime())) {
      return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    }

    const updated = await prisma.$transaction(
      async (tx) => {
        const reverseOld = getAccountDeltas(existing, -1);
        const applyNew = getAccountDeltas(
          {
            type: nextType,
            amount: nextAmount,
            accountId: nextAccountId,
            toAccountId: nextToAccountId,
          },
          1
        );
        const netDeltas = mergeDeltas(reverseOld, applyNew);
        await applyBalanceDeltas(tx, user.id, netDeltas);

        return tx.transaction.update({
          where: { id: existing.id },
          data: {
            type: nextType,
            amount: nextAmount,
            merchant: nextMerchant,
            note: nextNote,
            date: nextDate,
            accountId: nextAccountId,
            toAccountId: nextToAccountId,
            categoryId: nextCategoryId,
          },
          select: TRANSACTION_SELECT,
        });
      },
      { maxWait: 10000, timeout: 15000 }
    );

    return NextResponse.json({ transaction: updated });
  } catch (err) {
    console.error("PATCH /api/transactions/[id] error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to update transaction";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const { id } = await context.params;
    const existing = await prisma.transaction.findFirst({
      where: { id, userId: user.id },
      select: {
        id: true,
        type: true,
        amount: true,
        accountId: true,
        toAccountId: true,
      },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 }
      );
    }

    await prisma.$transaction(
      async (tx) => {
        const reverseDeltas = getAccountDeltas(existing, -1);
        await applyBalanceDeltas(tx, user.id, reverseDeltas);
        await tx.transaction.delete({ where: { id: existing.id } });
      },
      { maxWait: 10000, timeout: 15000 }
    );

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/transactions/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete transaction" },
      { status: 500 }
    );
  }
}
