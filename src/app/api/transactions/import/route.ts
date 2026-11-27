import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/format";
import { applyBalanceDeltas, getAccountDeltas, mergeDeltas } from "@/lib/balance";
import { autoCategorize } from "@/lib/categorizer";
import { requireAuthUser } from "@/lib/auth";
import type { TransactionType } from "@/lib/types";

export const dynamic = "force-dynamic";

interface ImportRow {
  date?: string;
  merchant: string;
  amount: number | string;
  type?: string;
  accountName?: string;
  categoryName?: string;
  note?: string;
}

function parseAmount(raw: number | string): number {
  if (typeof raw === "number") return raw;
  const cleaned = String(raw).replace(/[^0-9.-]/g, "");
  return Number(cleaned);
}

export async function POST(request: NextRequest) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const body = await request.json();
    const rows: ImportRow[] = Array.isArray(body.rows) ? body.rows : [];
    const defaultAccountId = body.defaultAccountId
      ? String(body.defaultAccountId)
      : null;

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "No transaction rows provided" },
        { status: 400 }
      );
    }

    if (rows.length > 500) {
      return NextResponse.json(
        { error: "Maximum 500 rows per batch import" },
        { status: 400 }
      );
    }

    const [accounts, categories] = await Promise.all([
      prisma.account.findMany({
        where: { userId: user.id, isArchived: false },
      }),
      prisma.category.findMany({ where: { userId: user.id } }),
    ]);

    if (accounts.length === 0) {
      return NextResponse.json(
        { error: "Create at least one account before importing" },
        { status: 400 }
      );
    }

    const fallbackAccount =
      (defaultAccountId && accounts.find((a) => a.id === defaultAccountId)) ||
      accounts.find((a) => a.name.toLowerCase() === "mae") ||
      accounts[0];

    const prepared: {
      userId: string;
      amount: number;
      type: TransactionType;
      merchant: string;
      note: string | null;
      date: Date;
      accountId: string;
      categoryId: string | null;
    }[] = [];

    const skipped: { index: number; reason: string }[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const merchant = String(row.merchant ?? "").trim();
      const rawNum = parseAmount(row.amount);

      if (!merchant || !Number.isFinite(rawNum) || rawNum === 0) {
        skipped.push({
          index: i + 1,
          reason: "Missing merchant or invalid amount",
        });
        continue;
      }

      let type: TransactionType = "EXPENSE";
      const explicitType = String(row.type ?? "").trim().toUpperCase();
      if (
        explicitType === "INCOME" ||
        explicitType === "CREDIT" ||
        explicitType === "CR"
      ) {
        type = "INCOME";
      } else if (
        explicitType === "EXPENSE" ||
        explicitType === "DEBIT" ||
        explicitType === "DR"
      ) {
        type = "EXPENSE";
      } else if (rawNum > 0 && String(row.amount).trim().startsWith("+")) {
        type = "INCOME";
      }

      const amount = roundMoney(Math.abs(rawNum));
      const parsedDate = row.date ? new Date(row.date) : new Date();
      const date = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

      const matchedAccount = row.accountName
        ? accounts.find(
            (a) =>
              a.name.toLowerCase() === row.accountName!.trim().toLowerCase()
          ) ?? fallbackAccount
        : fallbackAccount;

      let categoryId: string | null = null;
      if (row.categoryName) {
        const matchedCat = categories.find(
          (c) =>
            c.name.toLowerCase() === row.categoryName!.trim().toLowerCase()
        );
        categoryId = matchedCat?.id ?? null;
      }
      if (!categoryId) {
        const auto = await autoCategorize(
          prisma,
          user.id,
          merchant,
          row.note,
          type
        );
        categoryId = auto?.id ?? null;
      }

      prepared.push({
        userId: user.id,
        amount,
        type,
        merchant,
        note: row.note ? String(row.note).trim() : "Imported from CSV statement",
        date,
        accountId: matchedAccount.id,
        categoryId,
      });
    }

    if (prepared.length === 0) {
      return NextResponse.json(
        { error: "No valid rows to import", skipped },
        { status: 400 }
      );
    }

    await prisma.$transaction(
      async (tx) => {
        await tx.transaction.createMany({
          data: prepared.map((item) => ({
            ...item,
            source: "CSV_IMPORT",
          })),
        });

        const deltaMaps = prepared.map((item) =>
          getAccountDeltas(
            {
              type: item.type,
              amount: item.amount,
              accountId: item.accountId,
            },
            1
          )
        );
        const combinedDeltas = mergeDeltas(...deltaMaps);
        await applyBalanceDeltas(tx, user.id, combinedDeltas);
      },
      { maxWait: 10000, timeout: 20000 }
    );

    return NextResponse.json(
      {
        importedCount: prepared.length,
        skippedCount: skipped.length,
        skipped,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/transactions/import error:", err);
    return NextResponse.json(
      { error: "Failed to import transactions" },
      { status: 500 }
    );
  }
}
