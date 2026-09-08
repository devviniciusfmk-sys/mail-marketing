// Client-side fetch helper for the campaigns screens. Talks to the route handlers
// under /api/campaigns/** which return the { ok, data } | { ok, error } envelope
// (see src/lib/api.ts). This module is browser-safe — it imports NO server module,
// so it may be used from "use client" components.

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Call a JSON API route and normalize the response to ApiResult. */
export async function apiFetch<T = unknown>(
  input: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(input, {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
      cache: "no-store",
    });

    let payload: unknown = null;
    const text = await res.text();
    if (text.trim()) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }

    if (payload && typeof payload === "object" && "ok" in payload) {
      const env = payload as { ok: boolean; data?: T; error?: string };
      if (env.ok) return { ok: true, data: env.data as T };
      return { ok: false, error: env.error || `Request failed (${res.status}).` };
    }

    if (!res.ok) return { ok: false, error: `Request failed (${res.status}).` };
    return { ok: true, data: payload as T };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Network error." };
  }
}

/** POST JSON convenience. */
export function apiPost<T = unknown>(input: string, body?: unknown): Promise<ApiResult<T>> {
  return apiFetch<T>(input, { method: "POST", body: body == null ? undefined : JSON.stringify(body) });
}

/** PATCH JSON convenience. */
export function apiPatch<T = unknown>(input: string, body?: unknown): Promise<ApiResult<T>> {
  return apiFetch<T>(input, { method: "PATCH", body: body == null ? undefined : JSON.stringify(body) });
}

/** DELETE convenience. */
export function apiDelete<T = unknown>(input: string): Promise<ApiResult<T>> {
  return apiFetch<T>(input, { method: "DELETE" });
}
