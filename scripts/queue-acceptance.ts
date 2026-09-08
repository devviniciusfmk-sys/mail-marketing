// Run against the dedicated QA database with its Docker worker stopped.
import assert from "node:assert/strict";
import net from "node:net";
import { randomUUID } from "node:crypto";
Object.assign(process.env, {
  NODE_ENV: "test", DATABASE_URL: "postgres://qa:qa-local-only@127.0.0.1:55433/acceptance",
  SESSION_SECRET: "isolated-acceptance-only-secret-at-least-32-characters",
  SMTP_HOST: "localhost", SMTP_FROM_EMAIL: "sender@example.test", SEND_MAX_ATTEMPTS: "2",
});

async function main() {
  const { prisma } = await import("../src/lib/db");
  const queue = await import("../src/lib/queue");
  const { getTransport } = await import("../src/lib/mailer");
  const sockets = new Set<net.Socket>();
  let mode = "accept";
  let received = 0;
  const server = net.createServer(socket => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.write("220 localhost acceptance SMTP\r\n");
    let buffer = "";
    let inData = false;
    socket.on("data", chunk => {
      buffer += chunk.toString();
      let end;
      while ((end = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        if (inData) {
          if (line === ".") { inData = false; received++; socket.write("250 2.0.0 accepted\r\n"); }
        } else if (/^(EHLO|HELO)/.test(line)) socket.write("250 localhost\r\n");
        else if (/^RCPT TO/.test(line) && mode === "bounce") socket.write("550 5.1.1 User unknown\r\n");
        else if (/^RCPT TO/.test(line) && mode === "transient") socket.write("450 4.2.0 Try later\r\n");
        else if (line === "DATA") { inData = true; socket.write("354 End with dot\r\n"); }
        else if (line === "QUIT") socket.end("221 Bye\r\n");
        else socket.write("250 OK\r\n");
      }
    });
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as net.AddressInfo).port;
  const original = await prisma.smtpSetting.findFirst({ where: { isActive: true } }) ??
    await prisma.smtpSetting.create({ data: { host: "mailhog", port: 1025, security: "none", fromEmail: "sender@example.test" } });
  const campaigns: string[] = [], contacts: string[] = [], lists: string[] = [];
  async function fixture(scheduled = false) {
    const token = randomUUID();
    const contact = await prisma.contact.create({ data: { email: `${token}@example.test`,
      unsubscribeToken: randomUUID(), trackingToken: randomUUID() } });
    contacts.push(contact.id);
    const list = await prisma.list.create({ data: { name: token, members: { create: { contactId: contact.id, status: "confirmed" } } } });
    lists.push(list.id);
    const campaign = await prisma.campaign.create({ data: { name: token, subject: token, bodyHtml: "<p>Test</p>",
      status: scheduled ? "scheduled" : "draft", scheduledAt: scheduled ? new Date(0) : null,
      campaignLists: { create: { listId: list.id } } } });
    campaigns.push(campaign.id);
    if (scheduled) assert.equal(await queue.promoteDueScheduledCampaigns(), 1);
    else await queue.materializeCampaignSends(campaign.id);
    const send = await prisma.campaignSend.findFirstOrThrow({ where: { campaignId: campaign.id } });
    assert.equal(send.maxAttempts, 2);
    return { contact, campaign, send };
  }
  try {
    await prisma.smtpSetting.update({ where: { id: original.id }, data: { host: "127.0.0.1", port,
      username: null, password: null, security: "none", ratePerMinute: 1 } });
    const first = await fixture();
    await Promise.all([queue.drainOnce(1), queue.drainOnce(1)]);
    assert.equal(received, 1, "concurrent drain must send once");
    assert.equal((await prisma.campaign.findUniqueOrThrow({ where: { id: first.campaign.id } })).sentCount, 1);
    console.log("PASS atomic claim: concurrent drains deliver once");
    mode = "bounce";
    const bounce = await fixture();
    await queue.drainOnce(1);
    assert.equal((await prisma.contact.findUniqueOrThrow({ where: { id: bounce.contact.id } })).status, "bounced");
    assert.equal((await prisma.campaignSend.findUniqueOrThrow({ where: { id: bounce.send.id } })).status, "failed");
    console.log("PASS permanent recipient rejection suppresses contact");
    mode = "transient";
    const retry = await fixture();
    const before = Date.now();
    await queue.drainOnce(1);
    const queued = await prisma.campaignSend.findUniqueOrThrow({ where: { id: retry.send.id } });
    assert.equal(queued.status, "queued");
    assert.equal(queued.attempts, 1);
    assert.ok(queued.nextAttemptAt!.getTime() >= before + 59000);
    await prisma.campaignSend.update({ where: { id: retry.send.id }, data: { nextAttemptAt: new Date(0) } });
    await queue.drainOnce(1);
    assert.equal((await prisma.campaignSend.findUniqueOrThrow({ where: { id: retry.send.id } })).status, "failed");
    assert.equal((await prisma.contact.findUniqueOrThrow({ where: { id: retry.contact.id } })).status, "enabled");
    console.log("PASS retry backoff and exhaustion without false bounce");
    mode = "accept";
    const suppressed = await fixture();
    await prisma.contact.update({ where: { id: suppressed.contact.id }, data: { status: "unsubscribed" } });
    await queue.drainOnce(1);
    assert.equal((await prisma.campaignSend.findUniqueOrThrow({ where: { id: suppressed.send.id } })).status, "skipped");
    console.log("PASS unsubscribe after enqueue prevents delivery");
    const scheduled = await fixture(true);
    await prisma.campaign.update({ where: { id: scheduled.campaign.id }, data: { status: "paused" } });
    assert.equal((await queue.drainOnce(1)).picked, 0);
    await prisma.campaign.update({ where: { id: scheduled.campaign.id }, data: { status: "sending" } });
    await queue.drainOnce(1);
    assert.equal((await prisma.campaign.findUniqueOrThrow({ where: { id: scheduled.campaign.id } })).status, "sent");
    console.log("PASS scheduled promotion, pause, resume and completion");
    await fixture(); await fixture();
    const count = received;
    const worker = queue.startWorker();
    await new Promise(resolve => setTimeout(resolve, 11500));
    queue.stopWorker(); await worker;
    assert.equal(received - count, 1, "UI rate=1 must not dispatch on every tick");
    console.log("PASS database rate=1 limits multiple worker ticks");
  } finally {
    queue.stopWorker();
    await getTransport().then(({ transport }) => transport.close()).catch(() => {});
    for (const socket of sockets) socket.destroy();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await prisma.smtpSetting.update({ where: { id: original.id }, data: { host: original.host, port: original.port,
      username: original.username, password: original.password, security: original.security, ratePerMinute: original.ratePerMinute } });
    await prisma.campaign.deleteMany({ where: { id: { in: campaigns } } });
    await prisma.contact.deleteMany({ where: { id: { in: contacts } } });
    await prisma.list.deleteMany({ where: { id: { in: lists } } });
    await prisma.$disconnect();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
