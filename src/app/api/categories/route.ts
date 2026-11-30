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

export async function GET() {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const categories = await prisma.category.findMany({
      where: { userId: user.id },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: CATEGORY_SELECT,
    });
    return NextResponse.json({ categories });
  } catch (err) {
    console.error("GET /api/categories error:", err);
    return NextResponse.json(
      { error: "Failed to fetch categories" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const type = String(body.type ?? "EXPENSE").toUpperCase();
    const icon = String(body.icon ?? "tag");
    const color = String(body.color ?? "#64748b");
    const keywords = String(body.keywords ?? "").trim();

    if (!name) {
      return NextResponse.json(
        { error: "Category name is required" },
        { status: 400 }
      );
    }

    const existing = await prisma.category.findUnique({
      where: { userId_name: { userId: user.id, name } },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: `Category "${name}" already exists` },
        { status: 409 }
      );
    }

    const category = await prisma.category.create({
      data: { userId: user.id, name, type, icon, color, keywords },
      select: CATEGORY_SELECT,
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    console.error("POST /api/categories error:", err);
    return NextResponse.json(
      { error: "Failed to create category" },
      { status: 500 }
    );
  }
}
