// SMTP transport (nodemailer). Built from the active smtp_settings row; env SMTP_*
// seed that row on boot (see prisma/seed.ts). Applies the connection pool
// (max_connections) and maps security -> secure/STARTTLS.
import nodemailer, { type Transporter } from "nodemailer";
import { prisma } from "@/lib/db";
import type { SmtpSecurity } from "@/lib/enums";

export type SmtpConfig = {
  host: string;
  port: number;
  username: string | null;
  password: string | null;
  security: SmtpSecurity;
  fromName: string | null;
  fromEmail: string;
  maxConnections: number;
  ratePerMinute: number;
};

export async function getActiveSmtpSetting() {
  return prisma.smtpSetting.findFirst({
    where: { isActive: true },
    orderBy: { updatedAt: "desc" },
  });
}

function toConfig(row: NonNullable<Awaited<ReturnType<typeof getActiveSmtpSetting>>>): SmtpConfig {
  return {
    host: row.host,
    port: row.port,
    username: row.username,
    password: row.password,
    security: row.security as SmtpSecurity,
    fromName: row.fromName,
    fromEmail: row.fromEmail,
    maxConnections: row.maxConnections,
    ratePerMinute: row.ratePerMinute,
  };
}

/** Build a nodemailer transport from an SMTP config. */
export function buildTransport(cfg: SmtpConfig): Transporter {
  const secure = cfg.security === "ssl"; // ssl => implicit TLS (port 465)
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure,
    requireTLS: cfg.security === "starttls",
    auth: cfg.username ? { user: cfg.username, pass: cfg.password ?? "" } : undefined,
    pool: true,
    maxConnections: Math.max(1, cfg.maxConnections),
  });
}

// Cache the transport keyed by a signature so config changes rebuild it.
let cache: { key: string; transport: Transporter } | null = null;

function signature(cfg: SmtpConfig): string {
  return JSON.stringify([cfg.host, cfg.port, cfg.security, cfg.username, cfg.password, cfg.maxConnections]);
}

/** Get (config, transport) for the active SMTP row. Throws if none configured. */
export async function getTransport(): Promise<{ transport: Transporter; config: SmtpConfig }> {
  const row = await getActiveSmtpSetting();
  if (!row) throw new Error("No active SMTP settings configured.");
  const config = toConfig(row);
  const key = signature(config);
  if (!cache || cache.key !== key) {
    if (cache) cache.transport.close();
    cache = { key, transport: buildTransport(config) };
  }
  return { transport: cache.transport, config };
}

export function formatFrom(cfg: SmtpConfig, overrideName?: string | null, overrideEmail?: string | null): string {
  const email = overrideEmail || cfg.fromEmail;
  const name = overrideName ?? cfg.fromName;
  return name ? `"${name.replace(/"/g, "")}" <${email}>` : email;
}

export type SendMailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  fromName?: string | null;
  fromEmail?: string | null;
};

export type SendMailResult =
  | { ok: true; messageId: string }
  | {
      ok: false;
      error: string;
      hardBounce?: boolean;
      responseCode?: number;
      command?: string;
      response?: string;
    };

// RFC 3463 / RFC 7505 codes that blame the destination address. Read only the
// status glued to the reply code: a later quote of 5.1.1 must not count, and
// 5.1.7 / 5.1.8 blame the sender.
const RECIPIENT_ADDRESS_STATUS = new Set(["5.1.1", "5.1.2", "5.1.3", "5.1.6", "5.1.10"]);

export function isHardBounce(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const smtp = err as { command?: string; responseCode?: number; response?: string };
  const status = /^\d{3}[ -](5\.\d{1,3}\.\d{1,3})\b/.exec(smtp.response ?? "")?.[1];
  // Only a permanent recipient rejection suppresses an address. Auth failures,
  // sender rejections, outages and exhausted transient retries do not.
  return smtp.command === "RCPT TO" && (smtp.responseCode ?? 0) >= 500 &&
    (smtp.responseCode ?? 0) < 600 && RECIPIENT_ADDRESS_STATUS.has(status ?? "");
}

/** Send one email via the active SMTP transport. Never throws — returns a result. */
export async function sendMail(input: SendMailInput): Promise<SendMailResult> {
  try {
    const { transport, config } = await getTransport();
    const info = await transport.sendMail({
      from: formatFrom(config, input.fromName, input.fromEmail),
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    const smtp = err && typeof err === "object"
      ? err as { responseCode?: number; command?: string; response?: string }
      : {};
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      hardBounce: isHardBounce(err),
      responseCode: typeof smtp.responseCode === "number" ? smtp.responseCode : undefined,
      command: typeof smtp.command === "string" ? smtp.command : undefined,
      response: typeof smtp.response === "string" ? smtp.response : undefined,
    };
  }
}

/** Verify the transport and send a test email to `to`. */
export async function sendTestEmail(to: string): Promise<SendMailResult> {
  try {
    const { transport, config } = await getTransport();
    await transport.verify();
    const info = await transport.sendMail({
      from: formatFrom(config),
      to,
      subject: "SMTP test — mail-marketing",
      text: "This is a test email confirming your SMTP settings work.",
      html: "<p>This is a test email confirming your SMTP settings work.</p>",
    });
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
