import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createSession,
  generateWebhookApiKey,
  hashPassword,
} from "@/lib/auth";
import { initializeNewUserData } from "@/lib/defaults";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const name = body.name ? String(body.name).trim().slice(0, 80) : null;

    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address" },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long" },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const webhookApiKey = generateWebhookApiKey();

    const user = await prisma.$transaction(
      async (tx) => {
        const created = await tx.user.create({
          data: {
            email,
            name: name || null,
            passwordHash,
            webhookApiKey,
          },
          select: {
            id: true,
            email: true,
            name: true,
            webhookApiKey: true,
          },
        });

        await initializeNewUserData(tx, created.id);
        return created;
      },
      { maxWait: 10000, timeout: 15000 }
    );

    await createSession(user.id);

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    console.error("POST /api/auth/signup error:", error);
    return NextResponse.json(
      { error: "Failed to create account" },
      { status: 500 }
    );
  }
}
