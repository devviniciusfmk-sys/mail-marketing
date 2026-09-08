// POST /api/contacts/import — CSV import (contract §5, flow 2). Admin-only.
// Accepts either multipart/form-data (field `file` + optional `listIds`, `status`)
// or JSON { csv, listIds?, status? }. Runs synchronously (single-instance tool) and
// returns { added, updated, skipped, errors }. Upserts contacts + memberships.
import { NextResponse } from "next/server";
import Papa from "papaparse";
import { prisma } from "@/lib/db";
import { generateToken } from "@/lib/tokens";
import { CONTACT_STATUS } from "@/lib/enums";
import type { ContactStatus } from "@/lib/enums";
import { handler, ok, fail, requireAdminApi } from "@/lib/api";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

type Row = Record<string, string>;

const RESERVED = new Set(["email", "name", "attributes"]);

function buildAttributes(row: Row): Record<string, unknown> {
  const attrs: Record<string, unknown> = {};
  if (row.attributes) {
    try {
      const parsed = JSON.parse(row.attributes);
      if (parsed && typeof parsed === "object") Object.assign(attrs, parsed);
    } catch {
      /* ignore malformed attributes JSON — extra columns still captured below */
    }
  }
  for (const [k, v] of Object.entries(row)) {
    if (!RESERVED.has(k.toLowerCase()) && v !== "" && v != null) attrs[k] = v;
  }
  return attrs;
}

export const POST = handler(async (req: Request): Promise<NextResponse> => {
  await requireAdminApi();

  let csv = "";
  let listIds: string[] = [];
  let status: ContactStatus = "enabled";

  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    if (file && typeof file !== "string") csv = await file.text();
    else if (typeof form.get("csv") === "string") csv = String(form.get("csv"));
    const rawLists = form.get("listIds");
    if (typeof rawLists === "string" && rawLists.trim()) {
      listIds = rawLists.split(",").map((s) => s.trim()).filter(Boolean);
    }
    const rawStatus = form.get("status");
    if (typeof rawStatus === "string" && CONTACT_STATUS.includes(rawStatus as never)) {
      status = rawStatus as ContactStatus;
    }
  } else {
    let body: { csv?: string; listIds?: string[]; status?: string };
    try {
      body = await req.json();
    } catch {
      return fail("Invalid JSON body", 400);
    }
    csv = body.csv ?? "";
    listIds = Array.isArray(body.listIds) ? body.listIds : [];
    if (body.status && CONTACT_STATUS.includes(body.status as never)) status = body.status as ContactStatus;
  }

  if (!csv.trim()) return fail("No CSV content provided.", 422);

  // F-202: validate target list ids up-front. Persisting contacts and then
  // failing the listMember upsert per-row leaves contacts in the DB without the
  // requested membership and yields incoherent counters (added++ then skipped++).
  // Reject unknown/malformed list ids before writing anything.
  if (listIds.length > 0) {
    let existingLists: { id: string }[];
    try {
      existingLists = await prisma.list.findMany({
        where: { id: { in: listIds } },
        select: { id: true },
      });
    } catch {
      return fail("One or more list ids are invalid.", 422);
    }
    const known = new Set(existingLists.map((l) => l.id));
    const missing = listIds.filter((id) => !known.has(id));
    if (missing.length > 0) {
      return fail(`Unknown list id(s): ${missing.join(", ")}`, 422);
    }
  }

  const parsed = Papa.parse<Row>(csv, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim().toLowerCase(),
  });

  const rows = parsed.data ?? [];
  let added = 0;
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const [i, row] of rows.entries()) {
    const email = (row.email ?? "").trim().toLowerCase();
    if (!email) {
      // F-203: previously the `if (email)` guard swallowed this case, leaving an
      // empty errors[] when the CSV has no populated `email` column.
      skipped++;
      errors.push(`Row ${i + 1}: missing email`);
      continue;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      skipped++;
      errors.push(`Row ${i + 1}: invalid email "${email}"`);
      continue;
    }
    const name = (row.name ?? "").trim() || null;
    const attributes = buildAttributes(row);
    const attributesJson = attributes as Prisma.InputJsonValue;

    try {
      const wasUpdated = await prisma.$transaction(async (tx) => {
      const existing = await tx.contact.findUnique({
        where: { email },
        select: { id: true, attributes: true },
      });
      // F-201: merge new attributes into the existing JSONB instead of replacing
      // it wholesale, so columns from a prior import are not silently dropped.
      const existingAttrs =
        existing && existing.attributes && typeof existing.attributes === "object" && !Array.isArray(existing.attributes)
          ? (existing.attributes as Record<string, unknown>)
          : {};
      const mergedAttrs = { ...existingAttrs, ...attributes };
      const contact = existing
        ? await tx.contact.update({
            where: { email },
            data: {
              ...(name ? { name } : {}),
              ...(Object.keys(attributes).length
                ? { attributes: mergedAttrs as Prisma.InputJsonValue }
                : {}),
            },
          })
        : await tx.contact.create({
            data: {
              email,
              name,
              status,
              attributes: attributesJson,
              unsubscribeToken: generateToken(),
              trackingToken: generateToken(),
            },
          });
      for (const listId of listIds) {
        await tx.listMember.upsert({
          where: { contactId_listId: { contactId: contact.id, listId } },
          update: {},
          create: { contactId: contact.id, listId, status: "confirmed" },
        });
      }
      return Boolean(existing);
      });
      if (wasUpdated) updated++;
      else added++;
    } catch {
      skipped++;
      errors.push(`Row ${i + 1} (${email}): could not save contact and memberships; no changes applied.`);
    }
  }

  return ok({ total: rows.length, added, updated, skipped, errors: errors.slice(0, 50) });
});
