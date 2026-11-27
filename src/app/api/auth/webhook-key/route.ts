import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateWebhookApiKey, requireAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  const { user, error } = await requireAuthUser();
  if (error) return error;

  try {
    const webhookApiKey = generateWebhookApiKey();
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { webhookApiKey },
      select: {
        id: true,
        email: true,
        name: true,
        webhookApiKey: true,
      },
    });
    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("POST /api/auth/webhook-key error:", err);
    return NextResponse.json(
      { error: "Failed to rotate webhook API key" },
      { status: 500 }
    );
  }
}
