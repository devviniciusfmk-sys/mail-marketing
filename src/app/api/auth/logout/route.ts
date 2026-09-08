// POST /api/auth/logout — destroy the admin session cookie.
import { NextResponse } from "next/server";
import { logout } from "@/lib/auth";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(): Promise<NextResponse> {
  await logout();
  return ok({ loggedOut: true });
}
