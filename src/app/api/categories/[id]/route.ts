import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const CATEGORY_SELECT = {
  id: true,
  name: true,
  type: true,
  icon: true,
  color: true,
  keywords: true,
} as const;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const [{ id }, body] = await Promise.all([context.params, request.json()]);

    const existing = await prisma.category.findFirst({
      where: { id, userId: user.id },
      select: { id: true, name: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const trimmed = String(body.name).trim();
      if (!trimmed) {
        return NextResponse.json(
          { error: "Category name cannot be empty" },
          { status: 400 }
        );
      }
      if (trimmed !== existing.name) {
        const dup = await prisma.category.findUnique({
          where: { userId_name: { userId: user.id, name: trimmed } },
          select: { id: true },
        });
        if (dup) {
          return NextResponse.json(
            { error: `Category "${trimmed}" already exists` },
            { status: 409 }
          );
        }
      }
      data.name = trimmed;
    }
    if (body.type !== undefined) data.type = String(body.type).toUpperCase();
    if (body.icon !== undefined) data.icon = String(body.icon);
    if (body.color !== undefined) data.color = String(body.color);
    if (body.keywords !== undefined) data.keywords = String(body.keywords).trim();

    const category = await prisma.category.update({
      where: { id: existing.id },
      data,
      select: CATEGORY_SELECT,
    });

    return NextResponse.json({ category });
  } catch (err) {
    console.error("PATCH /api/categories/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update category" },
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
    const existing = await prisma.category.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }

    await prisma.category.delete({ where: { id: existing.id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/categories/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete category" },
      { status: 500 }
    );
  }
}
