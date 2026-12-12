const assert = require('node:assert/strict');
const { test } = require('node:test');
const { once } = require('node:events');
const fs = require('node:fs');

const origin = 'https://pdfghar.in';
const oldKey = 'retired-browser-key';
Object.assign(process.env, {
  API_KEY: oldKey, SERVER_API_KEY: 'private-test-key-'.repeat(3),
  REDIS_URL: '', SUPABASE_URL: '', ALLOWED_ORIGINS: origin, TRUST_NGINX: 'true',
});
const temp = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'pdfghar-test-'));
process.env.PDFGHAR_TEMP_DIR = temp;
const app = require('./server');

test('browser uploads require a scoped one-time ticket', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    await fs.promises.rm(temp, { recursive: true, force: true });
  });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, headers, body) => fetch(base + path, { method: 'POST', headers, body });
  const issue = (route, site = origin) => post('/conversion-ticket',
    { Origin: site, 'Content-Type': 'application/json' }, JSON.stringify({ route }));
  assert.equal((await issue('admin/health')).status, 400);
  assert.equal((await issue('split-pdf', 'https://untrusted.invalid')).status, 403);
  assert.equal((await post('/split-pdf', { 'x-api-key': oldKey })).status, 401);
  assert.equal((await post('/split-pdf', { Origin: origin, 'x-api-key': process.env.SERVER_API_KEY })).status, 401);
  const grant = await issue('compress-pdf');
  assert.equal(grant.headers.get('cache-control'), 'no-store');
  const { ticket } = await grant.json();
  assert.match(ticket, /^[a-f0-9]{64}$/);
  const headers = { Origin: origin, 'X-Conversion-Ticket': ticket };
  assert.equal((await fetch(base + '/admin/health', { headers })).status, 401);
  assert.equal((await post('/split-pdf', headers)).status, 401);
  assert.equal((await post('/compress-pdf', { ...headers, 'X-Forwarded-For': '192.0.2.10' })).status, 401);
  // Only one simultaneous request can pass authorization and reach the missing-file check.
  const attempts = await Promise.all([post('/compress-pdf', headers), post('/compress-pdf', headers)]);
  assert.deepEqual(attempts.map(r => r.status).sort(), [400, 401]);
  const next = await (await issue('compress-pdf')).json();
  const now = Date.now();
  t.mock.method(Date, 'now', () => now + 121000);
  assert.equal((await post('/compress-pdf', { ...headers, 'X-Conversion-Ticket': next.ticket })).status, 401);
});
