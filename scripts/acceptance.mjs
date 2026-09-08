// Exercises only the isolated docker-compose.qa.yml stack and its own fixtures.
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
const base = 'http://127.0.0.1:3100';
const prisma = new PrismaClient({ datasourceUrl: 'postgres://qa:qa-local-only@127.0.0.1:55433/acceptance' });
const tag = `acceptance-${Date.now()}`;
let cookie = '';
const ids = { contacts: [], campaigns: [], lists: [], templates: [] };
async function request(path, method = 'GET', body, expected = 200, auth = true) {
  const res = await fetch(base + path, { method, redirect: 'manual', headers: {
    'Content-Type': 'application/json', ...(auth && cookie ? { Cookie: cookie } : {}),
  }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  assert.equal(res.status, expected, `${method} ${path}: ${(await res.clone().text()).slice(0, 300)}`);
  return res;
}
async function data(path, method, body, expected) {
  const res = await request(path, method, body, expected);
  return (await res.json()).data;
}
try {
  const health = await (await request('/api/health', 'GET', undefined, 200, false)).json();
  assert.equal(health.service, 'mail-marketing', 'verify service identity before login');
  const login = await request('/api/auth/login', 'POST', { email: 'qa@example.test', password: 'isolated-qa-password-only' });
  cookie = login.headers.get('set-cookie').split(';')[0];
  await request('/api/contacts', 'GET', undefined, 401, false);
  await request('/dashboard');
  console.log('PASS authentication and dashboard');
  const list = await data('/api/lists', 'POST', { name: tag }, 201);
  ids.lists.push(list.id);
  const email = `${tag}@example.test`;
  const first = await data('/api/contacts/import', 'POST', { csv: `email,name,city\n${email},Alice,Porto\n`, listIds: [list.id] });
  assert.equal(first.added, 1);
  const contact = await prisma.contact.findUniqueOrThrow({ where: { email } });
  ids.contacts.push(contact.id);
  const second = await data('/api/contacts/import', 'POST', { csv: `email,name,plan\n${email},Alice,gold\n`, listIds: [list.id] });
  assert.equal(second.updated, 1);
  assert.deepEqual((await prisma.contact.findUniqueOrThrow({ where: { email } })).attributes, { city: 'Porto', plan: 'gold' });
  const invalidEmail = `invalid-${email}`;
  await request('/api/contacts/import', 'POST', { csv: `email\n${invalidEmail}\n`, listIds: ['00000000-0000-0000-0000-000000000000'] }, 422);
  assert.equal(await prisma.contact.count({ where: { email: invalidEmail } }), 0);
  console.log('PASS CSV merge, list validation and counters');
  const template = await data('/api/templates', 'POST', { name: tag, bodyHtml: '<article>{{content}}</article>' }, 201);
  ids.templates.push(template.id);
  const campaign = await data('/api/campaigns', 'POST', { name: tag, subject: tag, templateId: template.id,
    bodyHtml: '<p>Acceptance delivery</p><a href="https://example.test/offer">Offer</a>', listIds: [list.id] }, 201);
  ids.campaigns.push(campaign.id);
  for (const path of ['/contacts', '/contacts/new', '/contacts/import', `/contacts/${contact.id}`,
    '/lists', `/lists/${list.id}`, '/templates', '/templates/new', `/templates/${template.id}/edit`,
    '/campaigns', '/campaigns/new', `/campaigns/${campaign.id}/edit`, `/campaigns/${campaign.id}/send`,
    `/campaigns/${campaign.id}/report`, '/settings/smtp', '/settings/users', `/unsubscribe/${contact.unsubscribeToken}`]) {
    await request(path);
  }
  console.log('PASS admin and public page rendering after framework upgrade');
  await request(`/api/campaigns/${campaign.id}/send`, 'POST');
  let send;
  for (let attempt = 0; attempt < 30; attempt++) {
    send = await prisma.campaignSend.findFirst({ where: { campaignId: campaign.id } });
    if (send?.status === 'sent') break;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert.equal(send?.status, 'sent');
  const mailbox = await (await fetch('http://127.0.0.1:18025/api/v2/messages?limit=100')).json();
  const message = mailbox.items.find(item => item.Content.Headers.Subject?.[0] === tag);
  assert.ok(message, 'SMTP message received by MailHog');
  assert.match(message.Content.Body, /Acceptance delivery/);
  console.log('PASS campaign API -> standalone worker -> SMTP -> MailHog');
  await request(`/t/o/${send.sendToken}`);
  const click = await request(`/t/c/${send.sendToken}?url=${encodeURIComponent('https://example.test/offer')}`, 'GET', undefined, 302);
  assert.equal(click.headers.get('location'), 'https://example.test/offer');
  await request(`/t/c/${send.sendToken}?url=${encodeURIComponent('https://evil.example.test/')}`, 'GET', undefined, 400);
  assert.equal(await prisma.event.count({ where: { campaignSendId: send.id, type: 'click' } }), 1);
  assert.equal(await prisma.event.count({ where: { campaignSendId: send.id, type: 'open' } }), 1);
  await request(`/api/unsubscribe/${contact.unsubscribeToken}`, 'POST', {});
  assert.equal((await prisma.contact.findUniqueOrThrow({ where: { id: contact.id } })).status, 'unsubscribed');
  const next = await data('/api/campaigns', 'POST', { name: `${tag}-suppressed`, subject: tag, bodyHtml: '<p>Suppressed</p>', listIds: [list.id] }, 201);
  ids.campaigns.push(next.id);
  const materialized = await data(`/api/campaigns/${next.id}/send`, 'POST');
  assert.equal(materialized.queued, 0);
  console.log('PASS open/click events, injected redirect rejection, unsubscribe and future suppression');
} finally {
  await prisma.campaign.deleteMany({ where: { id: { in: ids.campaigns } } });
  await prisma.contact.deleteMany({ where: { id: { in: ids.contacts } } });
  await prisma.list.deleteMany({ where: { id: { in: ids.lists } } });
  await prisma.template.deleteMany({ where: { id: { in: ids.templates } } });
  await prisma.$disconnect();
}
