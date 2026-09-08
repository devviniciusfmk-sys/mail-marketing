// Idempotent seed / bootstrap. Safe to re-run on every boot (docker/entrypoint.sh).
//  1. First-admin bootstrap from ADMIN_EMAIL / ADMIN_PASSWORD (bcrypt), role 'admin'.
//  2. smtp_settings: upsert the single row from SMTP_* env (PR-2).
//  3. Demo data (only when the instance is empty): ~20 contacts, 3 lists with members,
//     3 templates (one default), 1 example campaign with materialized sends + events.
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function token(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "";

async function seedAdmin() {
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  const user = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: {}, // never clobber an existing admin's password on re-seed
    create: { email: ADMIN_EMAIL, name: "Administrator", passwordHash, role: "admin", isActive: true },
  });
  console.log(`[seed] admin ready: ${user.email}`);
}

async function seedSmtp() {
  const host = process.env.SMTP_HOST || "localhost";
  const port = Number(process.env.SMTP_PORT || 587);
  const security = (process.env.SMTP_SECURE || "starttls") as "none" | "starttls" | "ssl";
  const fromEmail = process.env.SMTP_FROM_EMAIL || "noreply@example.com";

  const data = {
    host,
    port,
    username: process.env.SMTP_USER || null,
    password: process.env.SMTP_PASS || null,
    security,
    fromName: process.env.SMTP_FROM_NAME || null,
    fromEmail,
    maxConnections: Number(process.env.SMTP_MAX_CONNECTIONS || 2),
    ratePerMinute: Number(process.env.SEND_RATE_PER_MINUTE || 60),
    isActive: true,
  };

  const existing = await prisma.smtpSetting.findFirst();
  if (existing) {
    await prisma.smtpSetting.update({ where: { id: existing.id }, data });
  } else {
    await prisma.smtpSetting.create({ data });
  }
  console.log(`[seed] smtp_settings upserted: ${host}:${port} (${security})`);
}

async function seedDemo() {
  const contactCount = await prisma.contact.count();
  if (contactCount > 0) {
    console.log("[seed] demo data already present — skipping demo seed");
    return;
  }

  // ~20 contacts (a couple suppressed to exercise the skip path).
  const firstNames = ["Ava", "Ben", "Cara", "Dan", "Eva", "Finn", "Gia", "Hugo", "Iris", "Jack",
    "Kim", "Leo", "Mia", "Noah", "Olga", "Paul", "Quin", "Rosa", "Sam", "Tina"];
  const contacts = [];
  for (let i = 0; i < firstNames.length; i++) {
    const name = firstNames[i];
    const email = `${name.toLowerCase()}@example.com`;
    const status = i === 18 ? "unsubscribed" : i === 19 ? "bounced" : "enabled";
    contacts.push(
      await prisma.contact.create({
        data: {
          email,
          name,
          status,
          attributes: { city: ["Lisbon", "Porto", "Braga"][i % 3] },
          unsubscribeToken: token(),
          trackingToken: token(),
        },
      }),
    );
  }
  console.log(`[seed] created ${contacts.length} contacts`);

  // 3 lists.
  const newsletter = await prisma.list.create({
    data: { name: "Newsletter", description: "General newsletter", type: "public", tags: ["main"] },
  });
  const customers = await prisma.list.create({
    data: { name: "Customers", description: "Paying customers", type: "private", tags: ["vip"] },
  });
  const betaList = await prisma.list.create({
    data: { name: "Beta testers", description: "Early access", type: "private", tags: ["beta"] },
  });

  // Memberships: everyone on Newsletter, first half on Customers, evens on Beta.
  for (let i = 0; i < contacts.length; i++) {
    await prisma.listMember.create({
      data: { contactId: contacts[i].id, listId: newsletter.id, status: "confirmed" },
    });
    if (i < 10) {
      await prisma.listMember.create({
        data: { contactId: contacts[i].id, listId: customers.id, status: "confirmed" },
      });
    }
    if (i % 2 === 0) {
      await prisma.listMember.create({
        data: { contactId: contacts[i].id, listId: betaList.id, status: "confirmed" },
      });
    }
  }
  console.log("[seed] created 3 lists with memberships");

  // 3 templates (one default).
  const baseTemplate = await prisma.template.create({
    data: {
      name: "Basic wrapper",
      type: "campaign",
      subject: "Hello {{name}}",
      bodyHtml:
        '<div style="font-family:sans-serif;max-width:600px;margin:auto">' +
        "<h1>{{name}}</h1>{{ content }}" +
        '<hr/><p style="font-size:12px;color:#888">You received this at {{email}}. ' +
        '<a href="{{unsubscribe_url}}">Unsubscribe</a>.</p>{{tracking_pixel}}</div>',
      isDefault: true,
    },
  });
  await prisma.template.create({
    data: { name: "Plain announcement", type: "campaign", bodyHtml: "<div>{{ content }}</div>", isDefault: false },
  });
  await prisma.template.create({
    data: { name: "Promo", type: "campaign", subject: "A deal for you", bodyHtml: "<div>{{ content }}</div>", isDefault: false },
  });
  console.log("[seed] created 3 templates");

  // 1 example campaign with materialized sends + a few events, presented as `sent`.
  const campaign = await prisma.campaign.create({
    data: {
      name: "Welcome blast",
      subject: "Welcome, {{name}}!",
      fromName: process.env.SMTP_FROM_NAME || "My Newsletter",
      fromEmail: process.env.SMTP_FROM_EMAIL || "noreply@example.com",
      templateId: baseTemplate.id,
      bodyHtml: "<p>Thanks for joining. Check out <a href=\"https://example.com/start\">getting started</a>.</p>",
      contentType: "html",
      status: "sent",
      trackOpens: true,
      trackClicks: true,
      startedAt: new Date(Date.now() - 3600_000),
      finishedAt: new Date(Date.now() - 3500_000),
      campaignLists: { create: [{ listId: newsletter.id }] },
    },
  });

  // Materialize sends for newsletter members, applying the suppression rule.
  const members = await prisma.listMember.findMany({
    where: { listId: newsletter.id, status: "confirmed" },
    include: { contact: true },
  });

  let sent = 0;
  let failed = 0;
  for (const [i, m] of members.entries()) {
    const c = m.contact;
    const suppressed =
      c.status === "unsubscribed" ? "contact unsubscribed" : c.status === "bounced" ? "contact bounced" : null;
    // Demo distribution: most sent, one failed, suppressed => skipped.
    const status = suppressed ? "skipped" : i === 5 ? "failed" : "sent";
    const send = await prisma.campaignSend.create({
      data: {
        campaignId: campaign.id,
        contactId: c.id,
        email: c.email,
        sendToken: token(),
        status,
        attempts: status === "sent" ? 1 : status === "failed" ? 3 : 0,
        lastError: status === "failed" ? "550 mailbox unavailable" : null,
        skippedReason: suppressed,
        sentAt: status === "sent" ? new Date(Date.now() - 3400_000) : null,
        nextAttemptAt: null,
      },
    });
    if (status === "sent") {
      sent++;
      // ~60% opens, ~30% clicks among sent.
      if (i % 5 !== 0) {
        await prisma.event.create({
          data: { campaignSendId: send.id, campaignId: campaign.id, contactId: c.id, type: "open" },
        });
      }
      if (i % 3 === 0) {
        await prisma.event.create({
          data: {
            campaignSendId: send.id,
            campaignId: campaign.id,
            contactId: c.id,
            type: "click",
            url: "https://example.com/start",
          },
        });
      }
    } else if (status === "failed") {
      failed++;
    }
  }

  await prisma.campaign.update({
    where: { id: campaign.id },
    data: { sentCount: sent, failCount: failed },
  });
  console.log(`[seed] created example campaign "Welcome blast" (${sent} sent, ${failed} failed)`);
}

async function main() {
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
    const reason = !ADMIN_PASSWORD
      ? "is empty"
      : `is too short (${ADMIN_PASSWORD.length} chars — minimum 12)`;
    console.error(
      `[seed] ERROR: ADMIN_PASSWORD ${reason}.\n` +
      `  Set a strong ADMIN_PASSWORD (>=12 characters) in your .env before seeding.\n` +
      `  Example:  ADMIN_PASSWORD=MyStr0ng!Pass2026`
    );
    process.exit(1);
  }

  await seedAdmin();
  await seedSmtp();
  await seedDemo();
  console.log("[seed] done.");
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
