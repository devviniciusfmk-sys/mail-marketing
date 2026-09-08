// Email rendering: merge-placeholder substitution + tracking rewrites.
// Shared by the queue worker (real sends) and the "send test" helpers.
// Placeholders locked by contract §A.5 (see src/lib/enums.ts TEMPLATE_PLACEHOLDERS):
//   {{name}} {{email}} {{unsubscribe_url}} {{tracking_pixel}} {{ content }}
import { env } from "@/lib/env";

export type MergeContext = {
  name: string;
  email: string;
  unsubscribeUrl: string;
  /** send_token — used to build the open pixel + click-redirect URLs. */
  sendToken: string;
  trackOpens: boolean;
  trackClicks: boolean;
};

const appUrl = () => env.APP_URL.replace(/\/+$/, "");

export function openPixelUrl(sendToken: string): string {
  return `${appUrl()}/t/o/${encodeURIComponent(sendToken)}`;
}

export function clickRedirectUrl(sendToken: string, targetUrl: string): string {
  return `${appUrl()}/t/c/${encodeURIComponent(sendToken)}?url=${encodeURIComponent(targetUrl)}`;
}

export function unsubscribeUrl(unsubscribeToken: string): string {
  return `${appUrl()}/unsubscribe/${encodeURIComponent(unsubscribeToken)}`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Rewrite <a href="http(s)://..."> to route through the click-tracking endpoint. */
export function rewriteLinksForClickTracking(html: string, sendToken: string, excludedUrl?: string): string {
  return html.replace(
    /(<a\b[^>]*\bhref=)(["'])(https?:\/\/[^"']+)\2/gi,
    (match, pre, quote, url) => url === excludedUrl ? match : `${pre}${quote}${clickRedirectUrl(sendToken, url)}${quote}`,
  );
}

/** Substitute the locked merge placeholders. Tolerates optional inner spaces. */
function substitutePlaceholders(body: string, ctx: MergeContext): string {
  const map: Record<string, string> = {
    name: escapeHtml(ctx.name || ""),
    email: escapeHtml(ctx.email),
    unsubscribe_url: ctx.unsubscribeUrl,
    tracking_pixel: ctx.trackOpens
      ? `<img src="${openPixelUrl(ctx.sendToken)}" width="1" height="1" alt="" style="display:none" />`
      : "",
  };
  return body.replace(/\{\{\s*(name|email|unsubscribe_url|tracking_pixel)\s*\}\}/g, (_m, key) =>
    key in map ? map[key] : _m,
  );
}

export type RenderInput = {
  subject: string;
  bodyHtml: string;
  bodyText?: string | null;
  /** Optional wrapper template body; if it contains {{ content }} the campaign body is injected. */
  templateHtml?: string | null;
  contentType: "html" | "markdown" | "plain";
};

export type RenderedEmail = { subject: string; html: string; text: string };

/** Produce the final per-recipient subject/html/text for one send. */
export function renderEmail(input: RenderInput, ctx: MergeContext): RenderedEmail {
  let html = input.bodyHtml ?? "";

  if (input.contentType === "plain") {
    // Wrap plain content so tracking + unsubscribe still apply.
    html = `<pre style="font-family:inherit;white-space:pre-wrap;margin:0">${escapeHtml(html)}</pre>`;
  }

  // Inject campaign body into the wrapping template if one is provided.
  if (input.templateHtml && /\{\{\s*content\s*\}\}/.test(input.templateHtml)) {
    html = input.templateHtml.replace(/\{\{\s*content\s*\}\}/g, () => html);
  }

  // Ensure a tracking pixel exists when tracking opens (append if not referenced).
  if (ctx.trackOpens && !/\{\{\s*tracking_pixel\s*\}\}/.test(html)) {
    html += `\n<img src="${openPixelUrl(ctx.sendToken)}" width="1" height="1" alt="" style="display:none" />`;
  }
  // Ensure an unsubscribe link exists (append a footer if not referenced).
  if (!/\{\{\s*unsubscribe_url\s*\}\}/.test(html)) {
    html += `\n<p style="font-size:12px;color:#888;margin-top:24px">If you no longer wish to receive these emails, <a href="${ctx.unsubscribeUrl}">unsubscribe</a>.</p>`;
  }

  html = substitutePlaceholders(html, ctx);
  if (ctx.trackClicks) html = rewriteLinksForClickTracking(html, ctx.sendToken, ctx.unsubscribeUrl);

  const subject = input.subject.replace(
    /\{\{\s*(name|email)\s*\}\}/g,
    (_m, key) => (key === "name" ? ctx.name || "" : ctx.email),
  );

  const text =
    (input.bodyText && input.bodyText.trim().length > 0
      ? input.bodyText
      : html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()) +
    `\n\nUnsubscribe: ${ctx.unsubscribeUrl}`;

  return { subject, html, text };
}
