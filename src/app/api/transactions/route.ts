import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/format";
import { applyBalanceDeltas, getAccountDeltas } from "@/lib/balance";
import { autoCategorize } from "@/lib/categorizer";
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

export async function GET(request: NextRequest) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const sp = request.nextUrl.searchParams;
    const search = (sp.get("search") ?? "").trim();
    const accountId = (sp.get("accountId") ?? "").trim();
    const type = (sp.get("type") ?? "").trim().toUpperCase();
    const categoryId = (sp.get("categoryId") ?? "").trim();
    const from = (sp.get("from") ?? "").trim();
    const to = (sp.get("to") ?? "").trim();
    const limitParam = Number(sp.get("limit") ?? 200);
    const take = Number.isFinite(limitParam)
      ? Math.min(Math.max(limitParam, 1), 500)
      : 200;

    const where: Prisma.TransactionWhereInput = { userId: user.id };
    const andConditions: Prisma.TransactionWhereInput[] = [];

    if (search) {
      andConditions.push({
        OR: [
          { merchant: { contains: search, mode: "insensitive" } },
          { note: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    if (accountId) {
      andConditions.push({
        OR: [{ accountId }, { toAccountId: accountId }],
      });
    }

    if (type && VALID_TYPES.includes(type as TransactionType)) {
      where.type = type;
    }

    if (categoryId) {
      where.categoryId = categoryId;
    }

    if (from || to) {
      const dateFilter: Prisma.DateTimeFilter = {};
      if (from) {
        const d = new Date(from);
        if (!Number.isNaN(d.getTime())) {
          if (from.length <= 10) d.setHours(0, 0, 0, 0);
          dateFilter.gte = d;
        }
      }
      if (to) {
        const d = new Date(to);
        if (!Number.isNaN(d.getTime())) {
          if (to.length <= 10) d.setHours(23, 59, 59, 999);
          dateFilter.lte = d;
        }
      }
      where.date = dateFilter;
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const transactions = await prisma.transaction.findMany({
      where,
      take,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      select: TRANSACTION_SELECT,
    });

    let totalExpense = 0;
    let totalIncome = 0;
    for (const tx of transactions) {
      if (tx.type === "EXPENSE") totalExpense += tx.amount;
      else if (tx.type === "INCOME") totalIncome += tx.amount;
    }

    return NextResponse.json({
      transactions,
      summary: {
        count: transactions.length,
        totalExpense: roundMoney(totalExpense),
        totalIncome: roundMoney(totalIncome),
        net: roundMoney(totalIncome - totalExpense),
      },
    });
  } catch (err) {
    console.error("GET /api/transactions error:", err);
    return NextResponse.json(
      { error: "Failed to fetch transactions" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const body = await request.json();
    const rawAmount = Number(body.amount);
    const type = String(body.type ?? "EXPENSE").toUpperCase() as TransactionType;
    const merchant = String(body.merchant ?? "").trim();
    const note = body.note ? String(body.note).trim() : null;
    const accountId = String(body.accountId ?? "").trim();
    const toAccountId =
      type === "TRANSFER" && body.toAccountId
        ? String(body.toAccountId).trim()
        : null;
    const date = body.date ? new Date(body.date) : new Date();
    const source = String(body.source ?? "MANUAL").toUpperCase();

    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      return NextResponse.json(
        { error: "Amount must be a positive number" },
        { status: 400 }
      );
    }

    if (!VALID_TYPES.includes(type)) {
      return NextResponse.json(
        { error: "Invalid transaction type" },
        { status: 400 }
      );
    }

    if (!accountId) {
      return NextResponse.json(
        { error: "Account is required" },
        { status: 400 }
      );
    }

    if (type === "TRANSFER") {
      if (!toAccountId) {
        return NextResponse.json(
          { error: "Destination account is required for transfers" },
          { status: 400 }
        );
      }
      if (toAccountId === accountId) {
        return NextResponse.json(
          { error: "Source and destination accounts must be different" },
          { status: 400 }
        );
      }
    }

    if (Number.isNaN(date.getTime())) {
      return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    }

    const amount = roundMoney(rawAmount);
    const resolvedMerchant =
      merchant || (type === "TRANSFER" ? "Account Transfer" : "Untitled");

    let categoryId: string | null = body.categoryId
      ? String(body.categoryId).trim()
      : null;

    if (categoryId) {
      const ownedCat = await prisma.category.findFirst({
        where: { id: categoryId, userId: user.id },
        select: { id: true },
      });
      if (!ownedCat) {
        return NextResponse.json(
          { error: "Selected category not found" },
          { status: 400 }
        );
      }
    } else {
      const matched = await autoCategorize(
        prisma,
        user.id,
        resolvedMerchant,
        note,
        type
      );
      categoryId = matched?.id ?? null;
    }

    const created = await prisma.$transaction(
      async (tx) => {
        const deltas = getAccountDeltas(
          { type, amount, accountId, toAccountId },
          1
        );
        await applyBalanceDeltas(tx, user.id, deltas);

        return tx.transaction.create({
          data: {
            userId: user.id,
            amount,
            type,
            merchant: resolvedMerchant,
            note,
            date,
            source,
            accountId,
            toAccountId,
            categoryId,
          },
          select: TRANSACTION_SELECT,
        });
      },
      { maxWait: 10000, timeout: 15000 }
    );

    return NextResponse.json({ transaction: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/transactions error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to create transaction";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
