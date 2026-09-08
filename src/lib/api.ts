// Shared helpers for Route Handlers under src/app/api/** (contract §5).
// Every (admin) API handler calls requireAdminApi() — which, unlike requireAdmin()
// (a redirect, for pages), returns a 401 JSON Response the handler re-throws.
// Public token endpoints (/t/*, unsubscribe submit) call NONE of these.
import { NextResponse } from "next/server";
import { ZodError, type ZodSchema } from "zod";
import { getSessionUser, type SessionUser } from "@/lib/auth";

/** Standard success envelope: { ok: true, data }. */
export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ ok: true, data }, init);
}

/** Standard error envelope: { ok: false, error }. */
export function fail(error: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error }, { status });
}

/** Thrown by requireAdminApi / parseBody to short-circuit a handler with a Response. */
export class HttpError extends Error {
  constructor(public response: NextResponse) {
    super("http-error");
  }
}

/** 401 JSON when unauthenticated; otherwise the admin user. Throws HttpError. */
export async function requireAdminApi(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new HttpError(fail("Unauthorized", 401));
  return user;
}

/** Parse + zod-validate a JSON body. Throws HttpError(400) on bad JSON/shape. */
export async function parseBody<T>(req: Request, schema: ZodSchema<T>): Promise<T> {
  const text = await req.text();
  let raw: unknown;
  if (!text.trim()) {
    raw = {}; // tolerate an empty body — schemas with all-optional fields still validate
  } else {
    try {
      raw = JSON.parse(text);
    } catch {
      throw new HttpError(fail("Invalid JSON body", 400));
    }
  }
  const result = schema.safeParse(raw);
  if (!result.success) throw new HttpError(fail(formatZod(result.error), 422));
  return result.data;
}

export function formatZod(err: ZodError): string {
  return err.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
}

/**
 * Wrap a handler so thrown HttpErrors become their Response, Prisma unique/not-found
 * errors become clean 409/404s, and anything else becomes a 500. Keeps handlers terse.
 */
export function handler<Ctx>(
  fn: (req: Request, ctx: Ctx) => Promise<NextResponse>,
): (req: Request, ctx: Ctx) => Promise<NextResponse> {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof HttpError) return err.response;
      const msg = err instanceof Error ? err.message : String(err);
      if (/Unique constraint|P2002/.test(msg)) return fail("A record with those unique fields already exists.", 409);
      if (/P2025|not found/i.test(msg)) return fail("Record not found.", 404);
      console.error("[api] unhandled error:", err);
      return fail("Internal server error", 500);
    }
  };
}
