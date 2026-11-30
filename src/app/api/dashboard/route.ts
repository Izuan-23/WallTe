import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getDayBounds, roundMoney } from "@/lib/format";
import { requireAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const accounts = await prisma.account.findMany({
      where: { userId: user.id, isArchived: false },
      orderBy: { createdAt: "asc" },
    });

    const totalBalance = roundMoney(
      accounts
        .filter((acc) => acc.includeInTotal)
        .reduce((sum, acc) => sum + acc.balance, 0)
    );

    const { start, end } = getDayBounds(new Date());

    const todayTransactions = await prisma.transaction.findMany({
      where: {
        userId: user.id,
        date: {
          gte: start,
          lte: end,
        },
      },
      select: {
        amount: true,
        type: true,
      },
    });

    let spent = 0;
    let bankedIn = 0;
    for (const tx of todayTransactions) {
      if (tx.type === "EXPENSE") spent += tx.amount;
      else if (tx.type === "INCOME") bankedIn += tx.amount;
    }

    spent = roundMoney(spent);
    bankedIn = roundMoney(bankedIn);
    const net = roundMoney(bankedIn - spent);

    const recentTransactions = await prisma.transaction.findMany({
      where: { userId: user.id },
      take: 25,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: {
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
    });

    return NextResponse.json({
      totalBalance,
      accounts,
      today: {
        spent,
        bankedIn,
        net,
        transactionCount: todayTransactions.length,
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
