import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, error } = await requireAuthUser();
  if (error) return error;
  return NextResponse.json({ user });
}
