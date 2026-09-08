// POST /api/auth/login — programmatic login (JSON). Mirrors the login page action.
// Body: { email, password } -> sets session cookie, returns the session user.
import { NextResponse } from "next/server";
import { z } from "zod";
import { login } from "@/lib/auth";
import { handler, ok, fail, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const POST = handler(async (req: Request): Promise<NextResponse> => {
  const body = await parseBody(req, loginSchema);
  const result = await login(body.email, body.password);
  if (!result.ok) return fail(result.error, 401);
  return ok({ user: result.user });
});
