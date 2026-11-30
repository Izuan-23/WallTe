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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const [{ id }, body] = await Promise.all([context.params, request.json()]);

    const existing = await prisma.account.findFirst({
      where: { id, userId: user.id },
      select: { id: true, name: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const trimmed = String(body.name).trim();
      if (!trimmed) {
        return NextResponse.json(
          { error: "Account name cannot be empty" },
          { status: 400 }
        );
      }
      if (trimmed !== existing.name) {
        const dup = await prisma.account.findUnique({
          where: { userId_name: { userId: user.id, name: trimmed } },
          select: { id: true },
        });
        if (dup) {
          return NextResponse.json(
            { error: `An account named "${trimmed}" already exists` },
            { status: 409 }
          );
        }
      }
      data.name = trimmed;
    }
    if (body.type !== undefined) data.type = String(body.type).toUpperCase();
    if (body.balance !== undefined) {
      const num = roundMoney(Number(body.balance));
      if (!Number.isFinite(num)) {
        return NextResponse.json(
          { error: "Invalid balance value" },
          { status: 400 }
        );
      }
      data.balance = num;
    }
    if (body.color !== undefined) data.color = String(body.color);
    if (body.icon !== undefined) data.icon = String(body.icon);
    if (body.isArchived !== undefined) data.isArchived = Boolean(body.isArchived);
    if (body.includeInTotal !== undefined)
      data.includeInTotal = Boolean(body.includeInTotal);

    const account = await prisma.account.update({
      where: { id: existing.id },
      data,
      select: ACCOUNT_SELECT,
    });

    return NextResponse.json({ account });
  } catch (err) {
    console.error("PATCH /api/accounts/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update account" },
      { status: 500 }
    );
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
    const [existing, count] = await Promise.all([
      prisma.account.findFirst({
        where: { id, userId: user.id },
        select: { id: true },
      }),
      prisma.account.count({
        where: { userId: user.id, isArchived: false },
      }),
    ]);

    if (!existing) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }
    if (count <= 1) {
      return NextResponse.json(
        { error: "You must keep at least one active account" },
        { status: 400 }
      );
    }

    await prisma.account.delete({ where: { id: existing.id } });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /api/accounts/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete account" },
      { status: 500 }
    );
  }
}
