import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/format";
import { requireAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ACCOUNT_SELECT = {
  id: true,
  name: true,
  type: true,
  balance: true,
  color: true,
  icon: true,
  isArchived: true,
  includeInTotal: true,
} as const;

export async function GET() {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const accounts = await prisma.account.findMany({
      where: { userId: user.id, isArchived: false },
      orderBy: { createdAt: "asc" },
      select: ACCOUNT_SELECT,
    });

    const totalBalance = roundMoney(
      accounts.reduce(
        (sum, acc) => (acc.includeInTotal ? sum + acc.balance : sum),
        0
      )
    );

    return NextResponse.json({ accounts, totalBalance });
  } catch (err) {
    console.error("GET /api/accounts error:", err);
    return NextResponse.json(
      { error: "Failed to fetch accounts" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json(
        { error: "Account name is required" },
        { status: 400 }
      );
    }

    const balance = roundMoney(Number(body.balance ?? 0));
    if (!Number.isFinite(balance)) {
      return NextResponse.json(
        { error: "Balance must be a valid number" },
        { status: 400 }
      );
    }

    const existing = await prisma.account.findUnique({
      where: { userId_name: { userId: user.id, name } },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: `An account named "${name}" already exists` },
        { status: 409 }
      );
    }

    const account = await prisma.account.create({
      data: {
        userId: user.id,
        name,
        type: String(body.type || "BANK").toUpperCase(),
        balance,
        color: String(body.color || "#10b981"),
        icon: String(body.icon || "wallet"),
        includeInTotal:
          body.includeInTotal === undefined ? true : Boolean(body.includeInTotal),
      },
      select: ACCOUNT_SELECT,
    });

    return NextResponse.json({ account }, { status: 201 });
  } catch (err) {
    console.error("POST /api/accounts error:", err);
    return NextResponse.json(
      { error: "Failed to create account" },
      { status: 500 }
    );
  }
}
