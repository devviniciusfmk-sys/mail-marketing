// Client-side email preview. Mirrors the server assembly in src/lib/render.ts
// (renderEmail) with SAMPLE merge values so the composer sees roughly what a
// recipient gets. Preview only; real tracking-pixel injection, link rewriting,
// and per-recipient tokens are applied server-side at send time and are omitted
// here on purpose.
import type { CampaignContentType } from "@/lib/enums";

/** Sample values used to fill merge placeholders in the preview. */
const SAMPLE = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  unsubscribe_url: "#unsubscribe",
} as const;

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Substitute the supported merge placeholders with sample values. The tracking
 *  pixel resolves to empty (invisible), matching a real send visually. */
function substitutePlaceholders(html: string): string {
  const map: Record<string, string> = {
    name: escapeHtml(SAMPLE.name),
    email: escapeHtml(SAMPLE.email),
    unsubscribe_url: SAMPLE.unsubscribe_url,
    tracking_pixel: "",
  };
  return html.replace(
    /\{\{\s*(name|email|unsubscribe_url|tracking_pixel)\s*\}\}/g,
    (_m, key: string) => (key in map ? map[key] : _m),
  );
}

export type PreviewInput = {
  bodyHtml: string;
  contentType: CampaignContentType;
  /** Chosen template's wrapper HTML, or null for "no template (raw body)". */
  templateHtml: string | null;
};

/**
 * Build the final preview HTML: wrap plain content, inject the campaign body
 * into the template's {{ content }} slot, append a sample unsubscribe footer
 * when the body has none, then fill placeholders. The {{ content }} gate matches
 * render.ts exactly (literal `{{ content }}`).
 */
export function buildPreviewHtml({ bodyHtml, contentType, templateHtml }: PreviewInput): string {
  let html = bodyHtml ?? "";

  if (contentType === "plain") {
    html = `<pre style="font-family:inherit;white-space:pre-wrap;margin:0">${escapeHtml(html)}</pre>`;
  }

  if (templateHtml && templateHtml.includes("{{ content }}")) {
    html = templateHtml.replace(/\{\{\s*content\s*\}\}/g, html);
  }

  if (!/\{\{\s*unsubscribe_url\s*\}\}/.test(html)) {
    html +=
      '\n<p style="font-size:12px;color:#888;margin-top:24px">If you no longer wish to receive these emails, <a href="#unsubscribe">unsubscribe</a>.</p>';
  }

  return substitutePlaceholders(html);
}

/** Subject line preview: {{name}}/{{email}} filled with sample values. */
export function buildPreviewSubject(subject: string): string {
  return subject.replace(/\{\{\s*(name|email)\s*\}\}/g, (_m, key: string) =>
    key === "name" ? SAMPLE.name : SAMPLE.email,
  );
}
