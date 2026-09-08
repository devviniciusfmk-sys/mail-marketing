// Opaque token generation for send/unsubscribe/tracking tokens.
// URL-safe, unguessable; the token is the only credential on public endpoints.
import { randomBytes } from "crypto";

export function generateToken(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}
