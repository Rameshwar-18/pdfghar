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
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
test.after(async () => {
  app.emit('shutdown');
  await fs.promises.rm(temp, { recursive: true, force: true, maxRetries: 3 });
});

test('browser uploads require a scoped one-time ticket', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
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

async function waitUntil(predicate, timeout = 4000) {
  const deadline = Date.now() + timeout;
  while (!predicate()) {
    if (Date.now() >= deadline) assert.fail('Timed out waiting for cleanup condition');
    await delay(30);
  }
}

test('orphan cleanup preserves recent, active and unrelated files, then deletes finished jobs', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const old = new Date(Date.now() - 61000);
  const stale = [path.join(temp, 'uploads', randomUUID()), path.join(temp, 'outputs', randomUUID()),
    path.join(temp, 'lo-profile-' + randomUUID())];
  const fresh = path.join(temp, 'uploads', randomUUID());
  const unrelated = path.join(temp, 'lo-profile-mine');
  for (const dir of [...stale, fresh, unrelated]) {
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'file'), 'fixture');
    if (dir !== fresh) fs.utimesSync(dir, old, old);
  }

  let complete, input, output;
  t.mock.method(require('node:child_process'), 'execFile', (cmd, args, options, cb) => {
    assert.equal(cmd, 'gs');
    input = args.at(-1);
    output = args.find(a => a.startsWith('-sOutputFile=')).slice(13);
    fs.writeFileSync(output, 'small');
    for (const dir of [path.dirname(input), path.dirname(output)]) fs.utimesSync(dir, old, old);
    complete = () => cb(null, '', '');
  });
  function convert(signal) {
    const body = new FormData();
    body.append('file', new Blob(['%PDF-sample'], {type: 'application/pdf'}), 'private-name.pdf');
    return fetch(base + '/compress-pdf', {
      method: 'POST', headers: { 'x-api-key': process.env.SERVER_API_KEY }, body, signal,
    });
  }
  const pending = convert();
  await waitUntil(() => !!complete);
  await waitUntil(() => stale.every(dir => !fs.existsSync(dir)));
  assert.ok([input, output, fresh, unrelated].every(p => fs.existsSync(p)));
  assert.equal(path.basename(input), 'document.pdf');
  assert.ok(!output.includes('private-name'));
  // A successful response must clean fresh files without waiting for expiration.
  const now = new Date();
  for (const dir of [path.dirname(input), path.dirname(output)]) fs.utimesSync(dir, now, now);
  complete();
  const response = await pending;
  assert.equal(response.headers.get('x-original-name'), 'private-name_compressed.pdf');
  assert.equal(await response.text(), 'small');
  const gone = () => !fs.existsSync(input) && !fs.existsSync(output);
  await waitUntil(gone);

  complete = undefined;
  const controller = new AbortController();
  const interrupted = convert(controller.signal);
  await waitUntil(() => !!complete);
  controller.abort();
  await assert.rejects(interrupted, {name: 'AbortError'});
  await waitUntil(gone);
  complete();
});
