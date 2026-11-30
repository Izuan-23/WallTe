import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getDayKey,
  getMonthBounds,
  getMonthKey,
  roundMoney,
} from "@/lib/format";
import { requireAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const sp = request.nextUrl.searchParams;
    const daysParam = Number(sp.get("days") ?? 7);
    const days = daysParam === 30 ? 30 : 7;
    const month = sp.get("month") || getMonthKey(new Date());

    const today = new Date();
    const startRange = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - (days - 1),
      0,
      0,
      0,
      0
    );
    const endRange = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
      23,
      59,
      59,
      999
    );
    const { start: monthStart, end: monthEnd } = getMonthBounds(month);

    // Run all 3 independent analytics queries in parallel with narrow selects
    const [rangeTransactions, monthTransactions, rawBudgets] = await Promise.all([
      prisma.transaction.findMany({
        where: {
          userId: user.id,
          date: { gte: startRange, lte: endRange },
          type: { in: ["EXPENSE", "INCOME"] },
        },
        select: { amount: true, type: true, date: true },
      }),
      prisma.transaction.findMany({
        where: {
          userId: user.id,
          date: { gte: monthStart, lte: monthEnd },
          type: { in: ["EXPENSE", "INCOME"] },
        },
        select: {
          amount: true,
          type: true,
          category: {
            select: { id: true, name: true, color: true, icon: true, type: true },
          },
        },
      }),
      prisma.budget.findMany({
        where: { userId: user.id, month },
        select: {
          id: true,
          categoryId: true,
          amount: true,
          month: true,
          category: {
            select: { id: true, name: true, color: true, icon: true, type: true },
          },
        },
        orderBy: { amount: "desc" },
      }),
    ]);

    // 1. Daily Cashflow over last N days
    const dailyBuckets = new Map<
      string,
      { date: string; label: string; spent: number; bankedIn: number }
    >();

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - i
      );
      const key = getDayKey(d);
      const label =
        days <= 7
          ? d.toLocaleDateString("en-MY", { weekday: "short" })
          : d.toLocaleDateString("en-MY", { day: "numeric", month: "short" });
      dailyBuckets.set(key, {
        date: key,
        label,
        spent: 0,
        bankedIn: 0,
      });
    }

    for (const tx of rangeTransactions) {
      const key = getDayKey(tx.date);
      const bucket = dailyBuckets.get(key);
      if (!bucket) continue;
      if (tx.type === "EXPENSE") {
        bucket.spent = roundMoney(bucket.spent + tx.amount);
      } else if (tx.type === "INCOME") {
        bucket.bankedIn = roundMoney(bucket.bankedIn + tx.amount);
      }
    }

    const dailyCashflow = Array.from(dailyBuckets.values());

    // 2. Selected Month Spending by Category & Monthly Totals
    let monthlySpent = 0;
    let monthlyBankedIn = 0;

    const categoryTotals = new Map<
      string,
      {
        categoryId: string;
        name: string;
        color: string;
        icon: string;
        total: number;
      }
    >();

    for (const tx of monthTransactions) {
      if (tx.type === "INCOME") {
        monthlyBankedIn += tx.amount;
        continue;
      }
      monthlySpent += tx.amount;
      const catId = tx.category?.id ?? "uncategorized";
      const current = categoryTotals.get(catId) ?? {
        categoryId: catId,
        name: tx.category?.name ?? "Uncategorized",
        color: tx.category?.color ?? "#64748b",
        icon: tx.category?.icon ?? "circle-help",
        total: 0,
      };
      current.total = roundMoney(current.total + tx.amount);
      categoryTotals.set(catId, current);
    }

    monthlySpent = roundMoney(monthlySpent);
    monthlyBankedIn = roundMoney(monthlyBankedIn);

    const spendingByCategory = Array.from(categoryTotals.values())
      .sort((a, b) => b.total - a.total)
      .map((item) => ({
        ...item,
        percentage:
          monthlySpent > 0
            ? Math.round((item.total / monthlySpent) * 1000) / 10
            : 0,
      }));

    // 3. Monthly Budgets with actual spend
    const budgets = rawBudgets.map((b) => ({
      id: b.id,
      categoryId: b.categoryId,
      category: b.category,
      amount: b.amount,
      spent: categoryTotals.get(b.categoryId)?.total ?? 0,
      month: b.month,
    }));

    return NextResponse.json({
      month,
      days,
      dailyCashflow,
      spendingByCategory,
      monthlyTotals: {
        spent: monthlySpent,
        bankedIn: monthlyBankedIn,
        net: roundMoney(monthlyBankedIn - monthlySpent),
      },
      budgets,
    });
  } catch (err) {
    console.error("GET /api/analytics error:", err);
    return NextResponse.json(
      { error: "Failed to load analytics" },
      { status: 500 }
    );
  }
}
