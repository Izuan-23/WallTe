import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getDayBounds, roundMoney } from "@/lib/format";
import { requireAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const { start, end } = getDayBounds(new Date());

    // Run all 3 independent queries in parallel and only select needed fields
    const [accounts, todayGroups, recentTransactions] = await Promise.all([
      prisma.account.findMany({
        where: { userId: user.id, isArchived: false },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          type: true,
          balance: true,
          color: true,
          icon: true,
          isArchived: true,
          includeInTotal: true,
        },
      }),
      prisma.transaction.groupBy({
        by: ["type"],
        where: {
          userId: user.id,
          date: { gte: start, lte: end },
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.transaction.findMany({
        where: { userId: user.id },
        take: 25,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        select: {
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
        },
      }),
    ]);

    const totalBalance = roundMoney(
      accounts.reduce(
        (sum, acc) => (acc.includeInTotal ? sum + acc.balance : sum),
        0
      )
    );

    let spent = 0;
    let bankedIn = 0;
    let transactionCount = 0;
    for (const grp of todayGroups) {
      transactionCount += grp._count._all;
      if (grp.type === "EXPENSE") spent = grp._sum.amount ?? 0;
      else if (grp.type === "INCOME") bankedIn = grp._sum.amount ?? 0;
    }

    spent = roundMoney(spent);
    bankedIn = roundMoney(bankedIn);
    const net = roundMoney(bankedIn - spent);

    return NextResponse.json({
      totalBalance,
      accounts,
      today: {
        spent,
        bankedIn,
        net,
        transactionCount,
      },
      recentTransactions,
    });
  } catch (err) {
    console.error("GET /api/dashboard error:", err);
    return NextResponse.json(
      { error: "Failed to load dashboard data" },
      { status: 500 }
    );
  }
}
