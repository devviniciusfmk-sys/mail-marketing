// Queue decisions for common SMTP failures. A local fake server speaks SMTP.
// The database is an in-memory stand-in, so nothing is sent to a real mailbox.
import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";

Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://unused:unused@localhost/unused",
  SESSION_SECRET: "test-only-session-secret-at-least-32-chars",
  SMTP_HOST: "localhost",
  SMTP_FROM_EMAIL: "sender@example.test",
});

type SendState = {
  id: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  nextAttemptAt: Date;
};

const state = {
  contactStatus: "enabled",
  campaignStatus: "sending",
  failCount: 0,
  observeFinalize: false,
  send: {
    id: "send", status: "queued", attempts: 0, maxAttempts: 2,
    lastError: null, nextAttemptAt: new Date(0),
  } as SendState,
  smtp: {} as Record<string, unknown>,
};

const campaign = {
  id: "campaign", subject: "Hello", bodyHtml: "<p>Test</p>", bodyText: null, template: null,
  contentType: "html", trackOpens: false, trackClicks: false, fromName: null, fromEmail: null,
};

function applySend(data: Record<string, unknown>) {
  if (data.attempts && typeof data.attempts === "object" && "increment" in data.attempts) {
    state.send.attempts += Number((data.attempts as { increment: number }).increment);
  } else if (typeof data.attempts === "number") {
    state.send.attempts = data.attempts;
  }
  for (const [key, value] of Object.entries(data)) {
    if (key === "attempts") continue;
    if (value && typeof value === "object" && "increment" in value) continue;
    (state.send as unknown as Record<string, unknown>)[key] = value;
  }
}

(globalThis as unknown as { prisma: unknown }).prisma = {
  campaignSend: {
    findMany: async () => (
      state.campaignStatus === "sending" && state.send.status === "queued" ? [{ id: state.send.id }] : []
    ),
    findUnique: async () => ({
      ...state.send,
      email: "user@example.test",
      sendToken: "token",
      campaign: { ...campaign, status: state.campaignStatus },
      contact: {
        id: "contact", name: "User", email: "user@example.test",
        status: state.contactStatus, unsubscribeToken: "unsubscribe",
      },
    }),
    updateMany: async (args: { data: Record<string, unknown> }) => {
      if (state.send.status !== "queued" || state.campaignStatus !== "sending") return { count: 0 };
      applySend(args.data);
      return { count: 1 };
    },
    update: async (args: { data: Record<string, unknown> }) => applySend(args.data),
    count: async () => (["queued", "sending"].includes(state.send.status) ? 1 : 0),
  },
  campaign: {
    findMany: async (args?: { where?: { status?: string } }) => {
      if (!state.observeFinalize) return [];
      if (args?.where?.status === "sending" && state.campaignStatus === "sending") {
        return [{ id: campaign.id }];
      }
      return [];
    },
    update: async (args: { data: { status?: string; failCount?: { increment: number } | number } }) => {
      if (args.data.status) state.campaignStatus = args.data.status;
      const failCount = args.data.failCount;
      if (failCount && typeof failCount === "object" && "increment" in failCount) {
        state.failCount += failCount.increment;
      } else if (typeof failCount === "number") {
        state.failCount = failCount;
      }
    },
  },
  contact: {
    update: async (args: { data: { status: string } }) => { state.contactStatus = args.data.status; },
  },
  listMember: { count: async () => 1 },
  smtpSetting: { findFirst: async () => state.smtp },
  $transaction: async (operations: Promise<unknown>[]) => Promise.all(operations),
};

type Replies = { auth?: string; rcpt?: string; data?: string };

async function fakeSmtp(replies: Replies) {
  const sockets = new Set<net.Socket>();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => {});
    socket.write("220 localhost fake SMTP\r\n");
    let buffer = "";
    let inData = false;
    socket.on("data", (chunk) => {
      buffer += chunk.toString();
      let end;
      while ((end = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (inData) {
          if (line === ".") {
            inData = false;
            socket.write(`${replies.data ?? "250 2.0.0 accepted"}\r\n`);
          }
        } else if (/^(EHLO|HELO)/.test(line)) socket.write("250-localhost\r\n250 AUTH PLAIN\r\n");
        else if (/^AUTH/.test(line)) socket.write(`${replies.auth ?? "235 2.7.0 OK"}\r\n`);
        else if (/^RCPT TO/.test(line) && replies.rcpt) socket.write(`${replies.rcpt}\r\n`);
        else if (line === "DATA") {
          inData = true;
          socket.write("354 End with dot\r\n");
        } else if (line === "QUIT") socket.end("221 Bye\r\n");
        else socket.write("250 OK\r\n");
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: (server.address() as net.AddressInfo).port,
    close: () => new Promise<void>((resolve) => {
      for (const socket of sockets) socket.destroy();
      server.close(() => resolve());
    }),
  };
}

type Outcome = {
  send: string;
  attempts: number;
  contact: string;
  campaign: string;
  lastError: string | null;
  failCount: number;
};

async function deliver(
  replies: Replies,
  options: {
    port?: number; security?: string; refuse?: boolean; attempts?: number;
    finalize?: boolean; blankPassword?: boolean;
  } = {},
): Promise<Outcome> {
  const { drainOnce } = await import("../src/lib/queue");
  const { getTransport } = await import("../src/lib/mailer");
  const smtp = options.refuse ? null : await fakeSmtp(replies);
  state.contactStatus = "enabled";
  state.campaignStatus = "sending";
  state.failCount = 0;
  state.observeFinalize = options.finalize === true;
  Object.assign(state.send, {
    status: "queued", attempts: options.attempts ?? 0, lastError: null, nextAttemptAt: new Date(0),
  });
  state.smtp = {
    host: "127.0.0.1",
    port: options.port ?? smtp?.port,
    security: options.security ?? "none",
    fromEmail: "sender@example.test",
    fromName: null,
    username: options.blankPassword || replies.auth ? "smtp-user" : null,
    password: options.blankPassword ? "" : replies.auth ? "wrong-secret" : null,
    maxConnections: 1,
    ratePerMinute: 60,
    isActive: true,
  };
  try {
    for (let i = 0; i < 4 && state.send.status === "queued" && state.campaignStatus === "sending"; i++) {
      await drainOnce(1);
    }
  } finally {
    await getTransport().then(({ transport }) => transport.close()).catch(() => {});
    if (smtp) await smtp.close();
  }
  return {
    send: state.send.status,
    attempts: state.send.attempts,
    contact: state.contactStatus,
    campaign: state.campaignStatus,
    lastError: state.send.lastError,
    failCount: state.failCount,
  };
}

test("556 5.1.10 null MX bounces the contact", async () => {
  const result = await deliver({ rcpt: "556 5.1.10 Recipient address has null MX" });
  assert.equal(result.contact, "bounced");
  assert.equal(result.send, "failed");
});

test("a quoted 5.1.1 inside a 5.7.1 content reply does not bounce", async () => {
  const result = await deliver({ rcpt: "550 5.7.1 Message rejected as spam (earlier status 5.1.1)" });
  assert.equal(result.contact, "enabled");
  assert.equal(result.send, "failed");
  assert.equal(result.campaign, "sending");
});

test("550 5.1.1 at RCPT TO bounces the contact", async () => {
  const result = await deliver({ rcpt: "550 5.1.1 User unknown" });
  assert.equal(result.contact, "bounced");
  assert.equal(result.send, "failed");
  assert.equal(result.campaign, "sending");
});

test("535 wrong password pauses the campaign and does not spend an attempt", async () => {
  const result = await deliver({ auth: "535 5.7.8 Authentication credentials invalid" });
  assert.equal(result.contact, "enabled");
  assert.equal(result.campaign, "paused");
  assert.equal(result.attempts, 0);
  assert.match(result.lastError ?? "", /535/);
});

test("550 5.1.8 rejected sender pauses and does not bounce", async () => {
  const result = await deliver({ rcpt: "550 5.1.8 Bad sender's system address" });
  assert.equal(result.contact, "enabled");
  assert.equal(result.campaign, "paused");
  assert.equal(result.attempts, 0);
  assert.match(result.lastError ?? "", /5\.1\.8/);
});

test("553 5.1.7 rejected sender pauses and does not bounce", async () => {
  const result = await deliver({ rcpt: "553 5.1.7 Bad sender's mailbox address syntax" });
  assert.equal(result.contact, "enabled");
  assert.equal(result.campaign, "paused");
  assert.equal(result.attempts, 0);
});

test("550 5.7.1 spam fails the send and keeps the contact", async () => {
  const result = await deliver({ rcpt: "550 5.7.1 Message rejected as spam" });
  assert.equal(result.contact, "enabled");
  assert.equal(result.send, "failed");
  assert.equal(result.campaign, "sending");
  assert.equal(result.attempts, 1);
});

test("550 5.7.1 explicit sender refusal pauses and does not spend an attempt", async () => {
  const result = await deliver({ rcpt: "550 5.7.1 Sender rejected by domain policy" });
  assert.equal(result.contact, "enabled");
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.match(result.lastError ?? "", /Sender rejected/);
});

// One contact, one attempt already used. Finalization closes a finished
// recipient failure. A refusal of the sender pauses instead and gives the
// attempt back.
test("550 5.7.1 sender address blocked pauses and returns the attempt", async () => {
  const result = await deliver(
    { rcpt: "550 5.7.1 Sender address blocked by policy" },
    { attempts: 1, finalize: true },
  );
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 1);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 0);
  assert.match(result.lastError ?? "", /Sender address blocked by policy/);
});

test("550 5.7.1 sender accepted and recipient rejected fails only that send", async () => {
  const result = await deliver(
    { rcpt: "550 5.7.1 Sender accepted, recipient rejected by policy" },
    { attempts: 1, finalize: true },
  );
  assert.equal(result.campaign, "sent");
  assert.equal(result.send, "failed");
  assert.equal(result.attempts, 2);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 1);
  assert.match(result.lastError ?? "", /recipient rejected by policy/);
});

test("550 5.7.1 sender inside the recipient address fails only that send", async () => {
  const result = await deliver(
    { rcpt: "550 5.7.1 <sender@example.invalid>: Recipient address rejected: Access denied" },
    { attempts: 1, finalize: true },
  );
  assert.equal(result.campaign, "sent");
  assert.equal(result.send, "failed");
  assert.equal(result.attempts, 2);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 1);
  assert.match(result.lastError ?? "", /Recipient address rejected/);
});

test("550 5.7.1 authenticated sender and spam rejection fails only that send", async () => {
  const result = await deliver(
    { rcpt: "550 5.7.1 Sender authenticated, message rejected as spam" },
    { attempts: 1, finalize: true },
  );
  assert.equal(result.campaign, "sent");
  assert.equal(result.send, "failed");
  assert.equal(result.attempts, 2);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 1);
  assert.match(result.lastError ?? "", /rejected as spam/);
});

test("550 5.7.1 relay refusal fails the send and keeps the contact", async () => {
  const result = await deliver({ rcpt: "550 5.7.1 Relay access denied" });
  assert.equal(result.contact, "enabled");
  assert.equal(result.send, "failed");
  assert.equal(result.campaign, "sending");
  assert.equal(result.attempts, 1);
});

test("552 5.3.4 large message fails the send and keeps the contact", async () => {
  const result = await deliver({ data: "552 5.3.4 Message size exceeds fixed limit" });
  assert.equal(result.contact, "enabled");
  assert.equal(result.send, "failed");
  assert.equal(result.campaign, "sending");
});

test("450 mailbox busy retries and never bounces", async () => {
  const result = await deliver({ rcpt: "450 4.2.0 Mailbox temporarily unavailable" });
  assert.equal(result.contact, "enabled");
  assert.equal(result.send, "failed");
  assert.equal(result.attempts, 2);
  assert.equal(result.campaign, "sending");
});

test("421 service not available retries and never bounces", async () => {
  const result = await deliver({ rcpt: "421 4.4.2 Temporary server error" });
  assert.equal(result.contact, "enabled");
  assert.equal(result.send, "failed");
  assert.equal(result.attempts, 2);
});

test("invalid certificate does not bounce and is not read as a 5xx reply", async () => {
  const result = await deliver({}, { security: "ssl" });
  assert.equal(result.contact, "enabled");
  assert.equal(result.campaign, "sending");
  assert.notEqual(result.send, "sent");
});

test("550 Sender verify failed pauses and does not spend an attempt", async () => {
  const result = await deliver({ rcpt: "550 Sender verify failed" }, { finalize: true });
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 0);
  assert.match(result.lastError ?? "", /Sender verify failed/);
});

test("550 5.7.1 Sender not allowed pauses and does not spend an attempt", async () => {
  const result = await deliver({ rcpt: "550 5.7.1 Sender not allowed" }, { finalize: true });
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.match(result.lastError ?? "", /Sender not allowed/);
});

test("554 SendAsDenied at the end of DATA pauses and does not spend an attempt", async () => {
  const result = await deliver(
    { data: "554 5.2.252 SendAsDenied; mailbox is not allowed to send as other@example.test" },
    { finalize: true },
  );
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.match(result.lastError ?? "", /SendAsDenied/);
});

test("550 5.7.60 send-as permission at the end of DATA pauses", async () => {
  const result = await deliver(
    { data: "550 5.7.60 Client does not have permissions to send as this sender" },
    { finalize: true },
  );
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.match(result.lastError ?? "", /permissions to send as this sender/);
});

test("a saved username with an empty password pauses and does not spend an attempt", async () => {
  const result = await deliver({}, { blankPassword: true, finalize: true });
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 0);
  assert.match(result.lastError ?? "", /Missing credentials for "PLAIN"/);
});

test("ECONNREFUSED on port 587 does not bounce", async () => {
  const result = await deliver({}, { refuse: true, port: 587 });
  assert.equal(result.contact, "enabled");
  assert.equal(result.send, "failed");
  assert.equal(result.attempts, 2);
  assert.match(result.lastError ?? "", /ECONNREFUSED/);
  assert.match(result.lastError ?? "", /:587/);
});

// A recognized sender refusal pauses the campaign, restores the attempt, and
// keeps the SMTP text. A recognized recipient-policy refusal fails only that
// send. An unknown address can still bounce.
test("554 SendAsDeniedException pauses the campaign and does not spend an attempt", async () => {
  const result = await deliver(
    { data: "554 5.2.252 SendAsDeniedException.MapiExceptionSendAsDenied" },
    { finalize: true },
  );
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 0);
  assert.match(result.lastError ?? "", /SendAsDeniedException\.MapiExceptionSendAsDenied/);
});

test("550 Sender verification failed pauses the campaign and does not spend an attempt", async () => {
  const result = await deliver({ rcpt: "550 Sender verification failed" }, { finalize: true });
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 0);
  assert.match(result.lastError ?? "", /Sender verification failed/);
});

test("553 5.7.1 sender is not allowed from this account pauses", async () => {
  const result = await deliver(
    { rcpt: "553 5.7.1 Sender is not allowed to send from this account" },
    { finalize: true },
  );
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.match(result.lastError ?? "", /not allowed to send from this account/);
});

test("554 sender address rejected at the end of DATA pauses the campaign", async () => {
  const result = await deliver(
    { data: "554 5.7.1 <news@example.test>: Sender address rejected: not owned by user" },
    { finalize: true },
  );
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.match(result.lastError ?? "", /Sender address rejected/);
});

test("550 Sender denied at the end of DATA pauses the campaign", async () => {
  const result = await deliver(
    { data: "550 5.7.1 Sender denied" },
    { finalize: true },
  );
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.match(result.lastError ?? "", /Sender denied/);
});

test("550 5.7.1 sender not allowed to send to this recipient fails only that send", async () => {
  const result = await deliver(
    { rcpt: "550 5.7.1 Sender not allowed to send to this recipient" },
    { finalize: true },
  );
  assert.equal(result.campaign, "sent");
  assert.equal(result.send, "failed");
  assert.equal(result.attempts, 1);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 1);
});

test("550 5.7.1 sender not allowed by recipient policy fails only that send", async () => {
  const result = await deliver(
    { rcpt: "550 5.7.1 <x@dest.test>: Sender not allowed by recipient policy" },
    { finalize: true },
  );
  assert.equal(result.campaign, "sent");
  assert.equal(result.send, "failed");
  assert.equal(result.attempts, 1);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 1);
});

test("550 5.7.1 sender blocked by this recipient fails only that send", async () => {
  const result = await deliver(
    { rcpt: "550 5.7.1 Sender blocked by this recipient" },
    { finalize: true },
  );
  assert.equal(result.campaign, "sent");
  assert.equal(result.send, "failed");
  assert.equal(result.attempts, 1);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 1);
});

test("550 5.7.1 sender blocked by recipient fails only that send", async () => {
  const result = await deliver(
    { rcpt: "550 5.7.1 Sender blocked by recipient" },
    { finalize: true },
  );
  assert.equal(result.campaign, "sent");
  assert.equal(result.send, "failed");
  assert.equal(result.attempts, 1);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 1);
});

test("550 5.7.1 sender rejected by the recipient block list fails only that send", async () => {
  const result = await deliver(
    { rcpt: "550 5.7.1 Sender rejected by recipient's personal block list" },
    { finalize: true },
  );
  assert.equal(result.campaign, "sent");
  assert.equal(result.send, "failed");
  assert.equal(result.attempts, 1);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 1);
});

// An unverified sending identity is the account. The same SES sentence that
// names only this recipient is that send, not a pause.
test("554 unverified SES sender pauses and does not spend an attempt", async () => {
  const result = await deliver(
    {
      data: "554 Message rejected: Email address is not verified. The following identities failed the check in region US-EAST-1: news@example.test",
    },
    { finalize: true },
  );
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 0);
  assert.match(result.lastError ?? "", /Email address is not verified/);
});

test("550 Brevo sender is not valid pauses and does not spend an attempt", async () => {
  const result = await deliver(
    {
      data: "550 Sending has been rejected because the sender you used is not valid. Validate your sender or authenticate your domain",
    },
    { finalize: true },
  );
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 0);
  assert.match(result.lastError ?? "", /sender you used is not valid/);
});

test("550 SendGrid unverified sender identity pauses and does not spend an attempt", async () => {
  const result = await deliver(
    {
      data: "550 The from address does not match a verified Sender Identity. Mail cannot be sent until this error is resolved.",
    },
    { finalize: true },
  );
  assert.equal(result.campaign, "paused");
  assert.equal(result.send, "queued");
  assert.equal(result.attempts, 0);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 0);
  assert.match(result.lastError ?? "", /verified Sender Identity/);
});

test("554 SES unverified recipient only fails that send", async () => {
  const result = await deliver(
    {
      data: "554 Message rejected: Email address is not verified. The following identities failed the check in region US-EAST-1: user@example.test",
    },
    { finalize: true },
  );
  assert.equal(result.campaign, "sent");
  assert.equal(result.send, "failed");
  assert.equal(result.attempts, 1);
  assert.equal(result.contact, "enabled");
  assert.equal(result.failCount, 1);
});
