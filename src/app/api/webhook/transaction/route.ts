import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/format";
import { applyBalanceDeltas, getAccountDeltas } from "@/lib/balance";
import { autoCategorize } from "@/lib/categorizer";
import type { TransactionType } from "@/lib/types";

export const dynamic = "force-dynamic";

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function parseWebhookAmount(raw: unknown): number {
  if (typeof raw === "number") return raw;
  if (typeof raw === "string") {
    const cleaned = raw.replace(/[^0-9.-]/g, "");
    return Number(cleaned);
  }
  return NaN;
}

export async function GET() {
  return NextResponse.json({
    service: "WallTe Transaction Webhook",
    status: "ready",
    method: "POST",
    authHeader: "x-api-key",
    authMode: "per-user webhookApiKey (with optional server WEBHOOK_API_KEY fallback)",
  });
}

export async function POST(request: NextRequest) {
  try {
    const providedKey = (request.headers.get("x-api-key") ?? "").trim();
    if (!providedKey) {
      return NextResponse.json(
        { error: "Unauthorized: missing x-api-key header" },
        { status: 401 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload" },
        { status: 400 }
      );
    }

    // 1. Primary path: authenticate via user's unique personal webhookApiKey
    let targetUser = await prisma.user.findUnique({
      where: { webhookApiKey: providedKey },
      select: { id: true, email: true },
    });

    // 2. Fallback path: authenticate via server-level WEBHOOK_API_KEY env var
    if (!targetUser) {
      const configuredKey = process.env.WEBHOOK_API_KEY;
      if (!configuredKey || !timingSafeEquals(providedKey, configuredKey)) {
        return NextResponse.json(
          { error: "Unauthorized: invalid x-api-key header" },
          { status: 401 }
        );
      }

      const requestedEmail = body.userEmail
        ? String(body.userEmail).trim().toLowerCase()
        : null;

      if (requestedEmail) {
        targetUser = await prisma.user.findUnique({
          where: { email: requestedEmail },
          select: { id: true, email: true },
        });
      } else {
        targetUser = await prisma.user.findFirst({
          orderBy: { createdAt: "asc" },
          select: { id: true, email: true },
        });
      }

      if (!targetUser) {
        return NextResponse.json(
          {
            error:
              "No matching WallTe user found. Sign up first or use your personal API key from Settings.",
          },
          { status: 400 }
        );
      }
    }

    const rawAmount = parseWebhookAmount(body.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      return NextResponse.json(
        { error: "Valid positive 'amount' is required" },
        { status: 400 }
      );
    }

    const amount = roundMoney(Math.abs(rawAmount));
    const rawType = String(body.type ?? "EXPENSE").trim().toUpperCase();
    const type: TransactionType =
      rawType === "INCOME" || rawType === "BANK_IN" || rawType === "DEPOSIT"
        ? "INCOME"
        : rawType === "TRANSFER"
        ? "TRANSFER"
        : "EXPENSE";

    const merchant =
      String(body.merchant ?? body.title ?? "").trim() ||
      "Apple Pay Transaction";
    const note = body.note
      ? String(body.note).trim()
      : "Auto-logged via iPhone Webhook";
    const requestedAccountName = String(body.accountName ?? "MAE").trim();
    const requestedToAccountName = body.toAccountName
      ? String(body.toAccountName).trim()
      : null;

    const date = body.date ? new Date(String(body.date)) : new Date();
    const txDate = Number.isNaN(date.getTime()) ? new Date() : date;

    const [accounts, allCats] = await Promise.all([
      prisma.account.findMany({
        where: { userId: targetUser.id, isArchived: false },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true },
      }),
      body.categoryName
        ? prisma.category.findMany({
            where: { userId: targetUser.id },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
    ]);

    if (accounts.length === 0) {
      return NextResponse.json(
        { error: "No active accounts found for this user in WallTe" },
        { status: 400 }
      );
    }

    const matchedAccount =
      accounts.find(
        (a) => a.name.toLowerCase() === requestedAccountName.toLowerCase()
      ) ||
      accounts.find((a) => a.name.toLowerCase() === "mae") ||
      accounts[0];

    let toAccountId: string | null = null;
    if (type === "TRANSFER" && requestedToAccountName) {
      const dest = accounts.find(
        (a) => a.name.toLowerCase() === requestedToAccountName.toLowerCase()
      );
      if (dest && dest.id !== matchedAccount.id) {
        toAccountId = dest.id;
      }
    }

    let categoryId: string | null = null;
    let matchedCategoryName = "Uncategorized";

    if (body.categoryName) {
      const requestedCat = String(body.categoryName).trim().toLowerCase();
      const explicit = allCats.find(
        (c) => c.name.toLowerCase() === requestedCat
      );
      if (explicit) {
        categoryId = explicit.id;
        matchedCategoryName = explicit.name;
      }
    }

    if (!categoryId) {
      const auto = await autoCategorize(
        prisma,
        targetUser.id,
        merchant,
        note,
        type
      );
      if (auto) {
        categoryId = auto.id;
        matchedCategoryName = auto.name;
      }
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const deltas = getAccountDeltas(
          {
            type,
            amount,
            accountId: matchedAccount.id,
            toAccountId,
          },
          1
        );
        await applyBalanceDeltas(tx, targetUser!.id, deltas);

        return tx.transaction.create({
          data: {
            userId: targetUser!.id,
            amount,
            type,
            merchant,
            note,
            date: txDate,
            source: "WEBHOOK",
            accountId: matchedAccount.id,
            toAccountId,
            categoryId,
          },
          include: {
            account: {
              select: { id: true, name: true, balance: true, color: true, icon: true },
            },
            toAccount: {
              select: { id: true, name: true, balance: true, color: true, icon: true },
            },
            category: {
              select: { id: true, name: true, color: true, icon: true },
            },
          },
        });
      },
      { maxWait: 10000, timeout: 15000 }
    );

    return NextResponse.json(
      {
        success: true,
        message: `Logged ${type} of RM ${amount.toFixed(2)} at ${merchant} (${matchedCategoryName})`,
        matchedCategory: matchedCategoryName,
        accountBalance: result.account.balance,
        transaction: result,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/webhook/transaction error:", err);
    return NextResponse.json(
      { error: "Failed to process webhook transaction" },
      { status: 500 }
    );
  }
}
