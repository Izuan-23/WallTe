import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getMonthBounds, getMonthKey, roundMoney } from "@/lib/format";
import { requireAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const month = request.nextUrl.searchParams.get("month") || getMonthKey();
    const { start, end } = getMonthBounds(month);

    const [budgets, expenses] = await Promise.all([
      prisma.budget.findMany({
        where: { userId: user.id, month },
        include: {
          category: {
            select: { id: true, name: true, color: true, icon: true, type: true },
          },
        },
        orderBy: { amount: "desc" },
      }),
      prisma.transaction.groupBy({
        by: ["categoryId"],
        where: {
          userId: user.id,
          type: "EXPENSE",
          date: { gte: start, lte: end },
          categoryId: { not: null },
        },
        _sum: { amount: true },
      }),
    ]);

    const spentByCategory = new Map<string, number>();
    for (const row of expenses) {
      if (row.categoryId) {
        spentByCategory.set(row.categoryId, roundMoney(row._sum.amount ?? 0));
      }
    }

    const enriched = budgets.map((b) => ({
      id: b.id,
      categoryId: b.categoryId,
      category: b.category,
      amount: b.amount,
      spent: spentByCategory.get(b.categoryId) ?? 0,
      month: b.month,
    }));

    return NextResponse.json({ month, budgets: enriched });
  } catch (err) {
    console.error("GET /api/budgets error:", err);
    return NextResponse.json(
      { error: "Failed to fetch budgets" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const body = await request.json();
    const categoryId = String(body.categoryId ?? "").trim();
    const amount = Number(body.amount);
    const month = String(body.month ?? getMonthKey()).trim();

    if (!categoryId) {
      return NextResponse.json(
        { error: "Category is required" },
        { status: 400 }
      );
    }

    const ownedCat = await prisma.category.findFirst({
      where: { id: categoryId, userId: user.id },
      select: { id: true },
    });
    if (!ownedCat) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404 }
      );
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Budget limit must be a positive number" },
        { status: 400 }
      );
    }

    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json(
        { error: "Month must be in YYYY-MM format" },
        { status: 400 }
      );
    }

    const budget = await prisma.budget.upsert({
      where: {
        userId_categoryId_month: {
          userId: user.id,
          categoryId,
          month,
        },
      },
      update: { amount: roundMoney(amount) },
      create: {
        userId: user.id,
        categoryId,
        month,
        amount: roundMoney(amount),
      },
      include: {
        category: {
          select: { id: true, name: true, color: true, icon: true, type: true },
        },
      },
    });

    return NextResponse.json({ budget }, { status: 201 });
  } catch (err) {
    console.error("POST /api/budgets error:", err);
    return NextResponse.json(
      { error: "Failed to save budget" },
      { status: 500 }
    );
  }
}
